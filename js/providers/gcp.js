(function () {
  'use strict';

  var CRM_BASE = 'https://cloudresourcemanager.googleapis.com/v1';
  var STORAGE_BASE = 'https://storage.googleapis.com/storage/v1';
  var SQL_BASE = 'https://sqladmin.googleapis.com/v1';

  function GCPScanner() {
    this.accessToken = '';
    this.headers = {};
    this.results = {};
    this.scanTiming = null;
    this.onProgress = null;
  }

  GCPScanner.prototype.validateCredentials = function (credentials) {
    var t = credentials && credentials.accessToken ? String(credentials.accessToken).trim() : '';
    if (!t) {
      throw new Error('GCP OAuth access token is required (e.g. gcloud auth print-access-token)');
    }
  };

  GCPScanner.prototype.setCredentials = function (credentials) {
    this.validateCredentials(credentials);
    this.accessToken = String(credentials.accessToken).trim();
    this.headers = {
      Authorization: 'Bearer ' + this.accessToken,
      Accept: 'application/json'
    };
  };

  GCPScanner.prototype.fetchJson = async function (url) {
    var res = await fetch(url, { method: 'GET', headers: this.headers });
    if (!res.ok) {
      var text = '';
      try {
        text = await res.text();
      } catch (e) {
        text = '';
      }
      throw new Error('HTTP ' + res.status + ': ' + res.statusText + (text ? ' — ' + text.slice(0, 240) : ''));
    }
    return await res.json();
  };

  GCPScanner.prototype.listAllProjects = async function () {
    var projects = [];
    var url = CRM_BASE + '/projects';
    while (url) {
      var json = await this.fetchJson(url);
      var chunk = json.projects || [];
      for (var i = 0; i < chunk.length; i++) {
        projects.push(chunk[i]);
      }
      if (json.nextPageToken) {
        url = CRM_BASE + '/projects?pageToken=' + encodeURIComponent(json.nextPageToken);
      } else {
        url = null;
      }
    }
    return projects;
  };

  GCPScanner.prototype.listBucketsForProject = async function (projectId) {
    var buckets = [];
    var url = STORAGE_BASE + '/b?project=' + encodeURIComponent(projectId);
    while (url) {
      var json = await this.fetchJson(url);
      var chunk = json.items || [];
      for (var i = 0; i < chunk.length; i++) {
        buckets.push(chunk[i]);
      }
      if (json.nextPageToken) {
        url =
          STORAGE_BASE +
          '/b?project=' +
          encodeURIComponent(projectId) +
          '&pageToken=' +
          encodeURIComponent(json.nextPageToken);
      } else {
        url = null;
      }
    }
    return buckets;
  };

  GCPScanner.prototype.listSqlInstancesForProject = async function (projectId) {
    var instances = [];
    var url = SQL_BASE + '/projects/' + encodeURIComponent(projectId) + '/instances';
    while (url) {
      var json = await this.fetchJson(url);
      var chunk = json.items || [];
      for (var i = 0; i < chunk.length; i++) {
        instances.push(chunk[i]);
      }
      if (json.nextPageToken) {
        url =
          SQL_BASE +
          '/projects/' +
          encodeURIComponent(projectId) +
          '/instances?pageToken=' +
          encodeURIComponent(json.nextPageToken);
      } else {
        url = null;
      }
    }
    return instances;
  };

  GCPScanner.prototype.testConnection = async function (credentials) {
    try {
      this.setCredentials(credentials);
      var url = CRM_BASE + '/projects';
      var json = await this.fetchJson(url);
      var count = (json.projects || []).length;
      return {
        success: true,
        message: 'CRM reachable' + (count ? ' (' + count + ' on first page)' : ''),
        hint: 'If this fails with a network/CORS error, GCP APIs may block your page origin — try another host or a measured proxy (not part of this app).'
      };
    } catch (e) {
      return {
        success: false,
        error: e.message || String(e)
      };
    }
  };

  GCPScanner.prototype.emitProgress = function (completed, total, label) {
    if (typeof this.onProgress === 'function') {
      this.onProgress({
        completed: completed,
        total: total,
        name: label || 'GCP',
        phase: 'gcp'
      });
    }
  };

  GCPScanner.prototype.scan = async function (credentials) {
    var t0 = Date.now();
    this.results = {};
    this.setCredentials(credentials);

    this.emitProgress(0, 3, 'Listing projects…');

    var projects = await this.listAllProjects();
    var projRows = projects.map(function (p) {
      return {
        projectId: p.projectId,
        name: p.name,
        lifecycleState: p.lifecycleState,
        parent: p.parent
      };
    });
    this.results.projects = {
      name: 'Projects',
      totalResources: projRows.length,
      items: projRows
    };
    this.emitProgress(1, 3, 'Projects (' + projRows.length + ') — Storage & SQL…');

    var allBuckets = [];
    var allSql = [];
    for (var pi = 0; pi < projRows.length; pi++) {
      var pid = projRows[pi].projectId;
      try {
        var b = await this.listBucketsForProject(pid);
        for (var bi = 0; bi < b.length; bi++) {
          allBuckets.push({
            projectId: pid,
            name: b[bi].name,
            location: b[bi].location,
            storageClass: b[bi].storageClass
          });
        }
      } catch (e) {
        allBuckets.push({
          projectId: pid,
          error: e.message || String(e)
        });
      }
      try {
        var s = await this.listSqlInstancesForProject(pid);
        for (var si = 0; si < s.length; si++) {
          allSql.push({
            projectId: pid,
            name: s[si].name,
            region: s[si].region,
            state: s[si].state,
            databaseVersion: s[si].databaseVersion
          });
        }
      } catch (e2) {
        allSql.push({
          projectId: pid,
          error: e2.message || String(e2)
        });
      }
    }

    this.emitProgress(2, 3, 'Aggregating results…');

    this.results.storage_buckets = {
      name: 'Cloud Storage buckets',
      totalResources: allBuckets.filter(function (x) {
        return !x.error;
      }).length,
      items: allBuckets
    };
    this.results.cloud_sql = {
      name: 'Cloud SQL instances',
      totalResources: allSql.filter(function (x) {
        return !x.error;
      }).length,
      items: allSql
    };

    this.emitProgress(3, 3, 'Complete');

    var t1 = Date.now();
    this.scanTiming = {
      startTime: t0,
      endTime: t1,
      totalDuration: t1 - t0,
      formattedDuration:
        window.Utils && window.Utils.formatDuration
          ? window.Utils.formatDuration(t1 - t0)
          : String(t1 - t0) + 'ms'
    };

    var out = {
      scan_timing: this.scanTiming,
      provider: 'gcp',
      cors_note:
        'Many Google Cloud REST APIs enforce strict CORS. If calls fail only in the browser, validate from your deployment origin or reduce scope.'
    };
    var keys = Object.keys(this.results);
    for (var ki = 0; ki < keys.length; ki++) {
      out[keys[ki]] = this.results[keys[ki]];
    }
    return out;
  };

  window.GCPScanner = GCPScanner;
})();
