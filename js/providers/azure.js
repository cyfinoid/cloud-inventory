(function () {
  'use strict';

  var ARM = 'https://management.azure.com';

  function AzureScanner() {
    this.accessToken = '';
    this.headers = {};
    this.results = {};
    this.scanTiming = null;
    this.onProgress = null;
  }

  AzureScanner.prototype.validateCredentials = function (credentials) {
    var t = credentials && credentials.accessToken ? String(credentials.accessToken).trim() : '';
    if (!t) {
      throw new Error('Azure access token is required (management.azure.com scope)');
    }
  };

  AzureScanner.prototype.setCredentials = function (credentials) {
    this.validateCredentials(credentials);
    this.accessToken = String(credentials.accessToken).trim();
    this.headers = {
      Authorization: 'Bearer ' + this.accessToken,
      'Content-Type': 'application/json'
    };
  };

  AzureScanner.prototype.fetchJson = async function (url) {
    var res = await fetch(url, { method: 'GET', headers: this.headers });
    if (!res.ok) {
      var text = '';
      try {
        text = await res.text();
      } catch (e) {
        text = '';
      }
      throw new Error('HTTP ' + res.status + ': ' + res.statusText + (text ? ' — ' + text.slice(0, 200) : ''));
    }
    return await res.json();
  };

  /**
   * Follow ARM OData-style @odata.nextLink or nextLink until exhausted.
   */
  AzureScanner.prototype.fetchAllPages = async function (firstUrl) {
    var items = [];
    var next = firstUrl;
    while (next) {
      var json = await this.fetchJson(next);
      var chunk = json.value || [];
      for (var i = 0; i < chunk.length; i++) {
        items.push(chunk[i]);
      }
      next = json.nextLink || json['@odata.nextLink'] || null;
    }
    return items;
  };

  AzureScanner.prototype.testConnection = async function (credentials) {
    try {
      this.setCredentials(credentials);
      var url = ARM + '/subscriptions?api-version=2020-01-01';
      var json = await this.fetchJson(url);
      var self = this;
      var subs = (json.value || [])
        .map(function (s) {
          return {
            id: self.subscriptionIdFrom(s),
            name: s.displayName,
            state: s.state
          };
        })
        .filter(function (x) {
          return !!x.id;
        });
      return {
        success: true,
        subscriptions: subs,
        message: subs.length + ' subscription(s) visible'
      };
    } catch (e) {
      return { success: false, error: e.message || String(e) };
    }
  };

  AzureScanner.prototype.subscriptionIdFrom = function (sub) {
    if (sub.subscriptionId) {
      return sub.subscriptionId;
    }
    if (sub.id && typeof sub.id === 'string') {
      var m = sub.id.match(/subscriptions\/([^/]+)/i);
      if (m) {
        return m[1];
      }
    }
    return null;
  };

  AzureScanner.prototype.emitProgress = function (step, total, label) {
    if (typeof this.onProgress === 'function') {
      this.onProgress({
        completed: step,
        total: total,
        name: label || 'Azure',
        phase: 'azure'
      });
    }
  };

  AzureScanner.prototype.scan = async function (credentials) {
    var t0 = Date.now();
    this.results = {};
    this.setCredentials(credentials);

    var steps = [
      'subscriptions',
      'resourcegroups',
      'virtualmachines',
      'websites',
      'storageaccounts',
      'sqldatabases',
      'keyvaults'
    ];
    var totalSteps = steps.length;

    this.emitProgress(0, totalSteps, 'Starting…');

    var subscriptions = await this.fetchAllPages(ARM + '/subscriptions?api-version=2020-01-01');
    var subMeta = subscriptions.map(
      function (s) {
        return {
          id: this.subscriptionIdFrom(s),
          name: s.displayName,
          state: s.state
        };
      }.bind(this)
    );
    this.results.subscriptions = {
      name: 'Subscriptions',
      totalResources: subMeta.length,
      items: subMeta
    };
    this.emitProgress(1, totalSteps, 'Subscriptions');

    var allRg = [];
    for (var si = 0; si < subscriptions.length; si++) {
      var sub = subscriptions[si];
      var sid = this.subscriptionIdFrom(sub);
      if (!sid) {
        continue;
      }
      var rgUrl =
        ARM + '/subscriptions/' + sid + '/resourcegroups?api-version=2020-06-01';
      var rgs = await this.fetchAllPages(rgUrl);
      for (var ri = 0; ri < rgs.length; ri++) {
        var rg = rgs[ri];
        allRg.push({
          name: rg.name,
          location: rg.location,
          subscriptionId: sid,
          subscriptionName: sub.displayName || ''
        });
      }
    }
    this.results.resourcegroups = {
      name: 'Resource groups',
      totalResources: allRg.length,
      items: allRg
    };
    this.emitProgress(2, totalSteps, 'Resource groups');

    var vms = [];
    for (var vi = 0; vi < subscriptions.length; vi++) {
      var s1 = subscriptions[vi];
      var sid1 = this.subscriptionIdFrom(s1);
      if (!sid1) {
        continue;
      }
      var vmUrl =
        ARM +
        '/subscriptions/' +
        sid1 +
        '/providers/Microsoft.Compute/virtualMachines?api-version=2021-04-01';
      var vlist = await this.fetchAllPages(vmUrl);
      for (var vj = 0; vj < vlist.length; vj++) {
        var vm = vlist[vj];
        vms.push({
          id: vm.id,
          name: vm.name,
          location: vm.location,
          size: vm.properties && vm.properties.hardwareProfile && vm.properties.hardwareProfile.vmSize,
          osType:
            vm.properties &&
            vm.properties.storageProfile &&
            vm.properties.storageProfile.osDisk &&
            vm.properties.storageProfile.osDisk.osType,
          subscriptionId: sid1,
          subscriptionName: s1.displayName
        });
      }
    }
    this.results.virtualmachines = {
      name: 'Virtual machines',
      totalResources: vms.length,
      items: vms
    };
    this.emitProgress(3, totalSteps, 'Virtual machines');

    var appServices = [];
    var functions = [];
    for (var wi = 0; wi < subscriptions.length; wi++) {
      var s2 = subscriptions[wi];
      var sid2 = this.subscriptionIdFrom(s2);
      if (!sid2) {
        continue;
      }
      var webUrl =
        ARM +
        '/subscriptions/' +
        sid2 +
        '/providers/Microsoft.Web/sites?api-version=2021-02-01';
      var sites = await this.fetchAllPages(webUrl);
      for (var wj = 0; wj < sites.length; wj++) {
        var app = sites[wj];
        var kind = (app.kind && String(app.kind).toLowerCase()) || '';
        var row = {
          id: app.id,
          name: app.name,
          location: app.location,
          kind: app.kind,
          state: app.properties && app.properties.state,
          subscriptionId: sid2,
          subscriptionName: s2.displayName
        };
        if (kind.indexOf('functionapp') !== -1) {
          functions.push(row);
        } else {
          appServices.push(row);
        }
      }
    }
    this.results.appservices = {
      name: 'App Services',
      totalResources: appServices.length,
      items: appServices
    };
    this.results.functions = {
      name: 'Function Apps',
      totalResources: functions.length,
      items: functions
    };
    this.emitProgress(4, totalSteps, 'App Services / Functions');

    var storageAccounts = [];
    for (var bi = 0; bi < subscriptions.length; bi++) {
      var s3 = subscriptions[bi];
      var sid3 = this.subscriptionIdFrom(s3);
      if (!sid3) {
        continue;
      }
      var stUrl =
        ARM +
        '/subscriptions/' +
        sid3 +
        '/providers/Microsoft.Storage/storageAccounts?api-version=2021-04-01';
      var accounts = await this.fetchAllPages(stUrl);
      for (var bj = 0; bj < accounts.length; bj++) {
        var acc = accounts[bj];
        storageAccounts.push({
          id: acc.id,
          name: acc.name,
          location: acc.location,
          kind: acc.kind,
          sku: acc.sku && acc.sku.name,
          subscriptionId: sid3,
          subscriptionName: s3.displayName
        });
      }
    }
    this.results.storageaccounts = {
      name: 'Storage accounts',
      totalResources: storageAccounts.length,
      items: storageAccounts
    };
    this.emitProgress(5, totalSteps, 'Storage accounts');

    var databases = [];
    for (var qi = 0; qi < subscriptions.length; qi++) {
      var s4 = subscriptions[qi];
      var sid4 = this.subscriptionIdFrom(s4);
      if (!sid4) {
        continue;
      }
      var sqlUrl =
        ARM +
        '/subscriptions/' +
        sid4 +
        '/providers/Microsoft.Sql/servers?api-version=2021-02-01-preview';
      var servers = await this.fetchAllPages(sqlUrl);
      for (var qj = 0; qj < servers.length; qj++) {
        var server = servers[qj];
        var dbUrl = ARM + server.id + '/databases?api-version=2021-02-01-preview';
        var dbs = await this.fetchAllPages(dbUrl);
        for (var qk = 0; qk < dbs.length; qk++) {
          var db = dbs[qk];
          databases.push({
            id: db.id,
            name: db.name,
            serverName: server.name,
            location: db.location,
            status: db.properties && db.properties.status,
            subscriptionId: sid4,
            subscriptionName: s4.displayName
          });
        }
      }
    }
    this.results.sqldatabases = {
      name: 'SQL databases',
      totalResources: databases.length,
      items: databases
    };
    this.emitProgress(6, totalSteps, 'SQL databases');

    var keyVaults = [];
    for (var ki = 0; ki < subscriptions.length; ki++) {
      var s5 = subscriptions[ki];
      var sid5 = this.subscriptionIdFrom(s5);
      if (!sid5) {
        continue;
      }
      var kvUrl =
        ARM +
        '/subscriptions/' +
        sid5 +
        '/providers/Microsoft.KeyVault/vaults?api-version=2021-06-01-preview';
      var vaults = await this.fetchAllPages(kvUrl);
      for (var kj = 0; kj < vaults.length; kj++) {
        var v = vaults[kj];
        keyVaults.push({
          id: v.id,
          name: v.name,
          location: v.location,
          sku: v.properties && v.properties.sku && v.properties.sku.name,
          subscriptionId: sid5,
          subscriptionName: s5.displayName
        });
      }
    }
    this.results.keyvaults = {
      name: 'Key vaults',
      totalResources: keyVaults.length,
      items: keyVaults
    };
    this.emitProgress(7, totalSteps, 'Key vaults');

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

    var out = { scan_timing: this.scanTiming, provider: 'azure' };
    var keys = Object.keys(this.results);
    for (var oi = 0; oi < keys.length; oi++) {
      out[keys[oi]] = this.results[keys[oi]];
    }
    return out;
  };

  window.AzureScanner = AzureScanner;
})();
