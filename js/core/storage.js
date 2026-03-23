(function () {
  'use strict';

  var DB_NAME = 'cloud-inventory-db';
  var DB_VERSION = 1;
  var STORE_NAME = 'scans';
  var LEGACY_PREFIX = 'cloud-inventory-scan-';
  var KNOWN_PROVIDERS = ['aws', 'azure', 'gcp'];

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
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'provider' });
        }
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
              toMigrate.push({
                legacyKey: key,
                record: {
                  provider: prov,
                  savedAt: parsed.savedAt || new Date().toISOString(),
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

  function fallbackSave(provider, results) {
    return Promise.resolve(window.Utils && window.Utils.saveScanResults(provider, results));
  }

  function fallbackLoad(provider) {
    return Promise.resolve(
      window.Utils && window.Utils.loadScanResults ? window.Utils.loadScanResults(provider) : null
    );
  }

  function fallbackHas(provider) {
    return Promise.resolve(
      !!(window.Utils && window.Utils.hasSavedScan && window.Utils.hasSavedScan(provider))
    );
  }

  function fallbackRemove(provider) {
    try {
      if (window.Utils && window.Utils.clearSavedScan) {
        window.Utils.clearSavedScan(provider);
      }
    } catch (e) {
      /* ignore */
    }
    return Promise.resolve();
  }

  window.ScanStorage = {
    open: function () {
      return openDb().catch(function () {
        return null;
      });
    },

    save: function (provider, results) {
      return openDb()
        .then(function (db) {
          if (!db) {
            return fallbackSave(provider, results);
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readwrite');
            var store = tx.objectStore(STORE_NAME);
            var record = {
              provider: provider || 'unknown',
              savedAt: new Date().toISOString(),
              data: results
            };
            var req = store.put(record);
            req.onsuccess = function () {
              resolve(true);
            };
            req.onerror = function () {
              fallbackSave(provider, results).then(resolve);
            };
          });
        })
        .catch(function () {
          return fallbackSave(provider, results);
        });
    },

    load: function (provider) {
      return openDb()
        .then(function (db) {
          if (!db) {
            return fallbackLoad(provider);
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readonly');
            var store = tx.objectStore(STORE_NAME);
            var req = store.get(provider || 'unknown');
            req.onsuccess = function () {
              var rec = req.result;
              if (!rec || !rec.data) {
                fallbackLoad(provider).then(resolve);
                return;
              }
              resolve({
                provider: rec.provider,
                savedAt: rec.savedAt,
                data: rec.data
              });
            };
            req.onerror = function () {
              fallbackLoad(provider).then(resolve);
            };
          });
        })
        .catch(function () {
          return fallbackLoad(provider);
        });
    },

    has: function (provider) {
      return openDb()
        .then(function (db) {
          if (!db) {
            return fallbackHas(provider);
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readonly');
            var store = tx.objectStore(STORE_NAME);
            var req = store.get(provider || 'unknown');
            req.onsuccess = function () {
              resolve(!!(req.result && req.result.data));
            };
            req.onerror = function () {
              resolve(fallbackHas(provider));
            };
          });
        })
        .catch(function () {
          return fallbackHas(provider);
        });
    },

    remove: function (provider) {
      return openDb()
        .then(function (db) {
          if (!db) {
            return fallbackRemove(provider);
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readwrite');
            var store = tx.objectStore(STORE_NAME);
            var req = store.delete(provider || 'unknown');
            req.onsuccess = function () {
              resolve();
            };
            req.onerror = function () {
              fallbackRemove(provider).then(resolve);
            };
          });
        })
        .catch(function () {
          return fallbackRemove(provider);
        });
    },

    listAll: function () {
      return openDb()
        .then(function (db) {
          if (!db) {
            return Promise.resolve([]);
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE_NAME, 'readonly');
            var store = tx.objectStore(STORE_NAME);
            var req = store.getAll();
            req.onsuccess = function () {
              resolve(req.result || []);
            };
            req.onerror = function () {
              resolve([]);
            };
          });
        })
        .catch(function () {
          return [];
        });
    }
  };
})();
