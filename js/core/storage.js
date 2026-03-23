(function () {
  'use strict';

  var DB_NAME = 'cloud-inventory-db';
  var DB_VERSION = 2;
  var STORE_NAME = 'scans';
  var LEGACY_PREFIX = 'cloud-inventory-scan-';
  var KNOWN_PROVIDERS = ['aws', 'azure', 'gcp'];
  var MAX_SCANS_PER_PROVIDER = 5;

  var dbPromise = null;

  function openDb() {
    if (dbPromise) {
      return dbPromise;
    }
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onerror = function () {
        resolve(null);
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (db.objectStoreNames.contains(STORE_NAME)) {
          db.deleteObjectStore(STORE_NAME);
        }
        var store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('provider', 'provider', { unique: false });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      };
    }).then(function (db) {
      if (!db) {
        return null;
      }
      return migrateFromLocalStorage(db).then(function () {
        return db;
      });
    });
    return dbPromise;
  }

  function migrateFromLocalStorage(db) {
    return new Promise(function (resolve) {
      var toMigrate = [];
      try {
        if (!window.localStorage) {
          resolve();
          return;
        }
        for (var i = 0; i < KNOWN_PROVIDERS.length; i++) {
          var prov = KNOWN_PROVIDERS[i];
          var key = LEGACY_PREFIX + prov;
          var raw = localStorage.getItem(key);
          if (!raw) {
            continue;
          }
          try {
            var parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.data) {
              var ts = parsed.savedAt || new Date().toISOString();
              toMigrate.push({
                legacyKey: key,
                record: {
                  id: prov + '_' + ts,
                  provider: prov,
                  savedAt: ts,
                  data: parsed.data
                }
              });
            }
          } catch (e) {
            /* ignore corrupt */
          }
        }
      } catch (e) {
        resolve();
        return;
      }
      if (toMigrate.length === 0) {
        resolve();
        return;
      }
      try {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        var store = tx.objectStore(STORE_NAME);
        tx.oncomplete = function () {
          for (var j = 0; j < toMigrate.length; j++) {
            try {
              localStorage.removeItem(toMigrate[j].legacyKey);
            } catch (e2) {
              /* ignore */
            }
          }
          resolve();
        };
        tx.onerror = function () {
          resolve();
        };
        tx.onabort = function () {
          resolve();
        };
        for (var m = 0; m < toMigrate.length; m++) {
          store.put(toMigrate[m].record);
        }
      } catch (e3) {
        resolve();
      }
    });
  }

  /** Trim oldest scans for a provider to keep at most MAX_SCANS_PER_PROVIDER. */
  function trimOldScans(db, provider) {
    return new Promise(function (resolve) {
      var tx = db.transaction(STORE_NAME, 'readwrite');
      var store = tx.objectStore(STORE_NAME);
      var idx = store.index('provider');
      var req = idx.getAll(provider);
      req.onsuccess = function () {
        var recs = req.result || [];
        if (recs.length <= MAX_SCANS_PER_PROVIDER) {
          resolve();
          return;
        }
        recs.sort(function (a, b) {
          return a.savedAt < b.savedAt ? -1 : a.savedAt > b.savedAt ? 1 : 0;
        });
        var toDelete = recs.slice(0, recs.length - MAX_SCANS_PER_PROVIDER);
        for (var i = 0; i < toDelete.length; i++) {
          store.delete(toDelete[i].id);
        }
        resolve();
      };
      req.onerror = function () {
        resolve();
      };
    });
  }

  function fallbackSave(provider, results) {
    return Promise.resolve(window.Utils && window.Utils.saveScanResults(provider, results));
  }

  function fallbackList() {
    var out = [];
    try {
      if (!window.localStorage) return out;
      for (var i = 0; i < KNOWN_PROVIDERS.length; i++) {
        var prov = KNOWN_PROVIDERS[i];
        var raw = localStorage.getItem(LEGACY_PREFIX + prov);
        if (!raw) continue;
        var p = JSON.parse(raw);
        if (p && p.data) {
          out.push({
            id: prov + '_legacy',
            provider: prov,
            savedAt: p.savedAt || 'unknown'
          });
        }
      }
    } catch (e) { /* ignore */ }
    return out;
  }

  window.ScanStorage = {
    open: function () {
      return openDb().catch(function () {
        return null;
      });
    },

    /**
     * Save a scan, auto-generate an ID from provider + timestamp.
     * Returns the record's id.
     */
    save: function (provider, results) {
      var ts = new Date().toISOString();
      var id = (provider || 'unknown') + '_' + ts;
      var record = {
        id: id,
        provider: provider || 'unknown',
        savedAt: ts,
        data: results
      };
      return openDb()
        .then(function (db) {
          if (!db) {
            fallbackSave(provider, results);
            return id;
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readwrite');
            var store = tx.objectStore(STORE_NAME);
            var req = store.put(record);
            req.onsuccess = function () {
              trimOldScans(db, provider).then(function () {
                resolve(id);
              });
            };
            req.onerror = function () {
              fallbackSave(provider, results);
              resolve(id);
            };
          });
        })
        .catch(function () {
          fallbackSave(provider, results);
          return id;
        });
    },

    /** Load a specific scan by id. */
    load: function (id) {
      return openDb()
        .then(function (db) {
          if (!db) return null;
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readonly');
            var store = tx.objectStore(STORE_NAME);
            var req = store.get(id);
            req.onsuccess = function () {
              resolve(req.result || null);
            };
            req.onerror = function () {
              resolve(null);
            };
          });
        })
        .catch(function () {
          return null;
        });
    },

    /** List saved scans for a provider (metadata only, no data payload). */
    list: function (provider) {
      return openDb()
        .then(function (db) {
          if (!db) {
            return fallbackList().filter(function (r) {
              return r.provider === provider;
            });
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readonly');
            var store = tx.objectStore(STORE_NAME);
            var idx = store.index('provider');
            var req = idx.getAll(provider);
            req.onsuccess = function () {
              var recs = req.result || [];
              recs.sort(function (a, b) {
                return a.savedAt > b.savedAt ? -1 : a.savedAt < b.savedAt ? 1 : 0;
              });
              resolve(
                recs.map(function (r) {
                  var mode = '';
                  var services = '';
                  if (r.data && r.data.scan_timing) {
                    mode = r.data.scan_timing.scanMode || '';
                    services = r.data.scan_timing.servicesInPlan || r.data.scan_timing.servicesScanned || '';
                  }
                  return {
                    id: r.id,
                    provider: r.provider,
                    savedAt: r.savedAt,
                    scanMode: mode,
                    servicesCount: services
                  };
                })
              );
            };
            req.onerror = function () {
              resolve([]);
            };
          });
        })
        .catch(function () {
          return [];
        });
    },

    /** Delete a specific scan by id. */
    remove: function (id) {
      return openDb()
        .then(function (db) {
          if (!db) return;
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readwrite');
            var store = tx.objectStore(STORE_NAME);
            var req = store.delete(id);
            req.onsuccess = function () {
              resolve();
            };
            req.onerror = function () {
              resolve();
            };
          });
        })
        .catch(function () {});
    },

    /** Delete ALL scans for a provider. */
    removeAll: function (provider) {
      return openDb()
        .then(function (db) {
          if (!db) return;
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readwrite');
            var store = tx.objectStore(STORE_NAME);
            var idx = store.index('provider');
            var req = idx.getAll(provider);
            req.onsuccess = function () {
              var recs = req.result || [];
              for (var i = 0; i < recs.length; i++) {
                store.delete(recs[i].id);
              }
              resolve();
            };
            req.onerror = function () {
              resolve();
            };
          });
        })
        .catch(function () {});
    }
  };
})();
