(function () {
  'use strict';

  var THEME_KEY = 'cloud-inventory-theme';
  var AZURE_STEPS = 7;
  var GCP_STEPS = 3;
  var MAX_DATA_COLS = 6;
  var MAX_CELL_CHARS = 60;

  var COLUMN_PRIORITY = [
    'Name',
    'name',
    'displayName',
    'FunctionName',
    'BucketName',
    'TableName',
    'InstanceId',
    'ReservationId',
    'VpcId',
    'SubnetId',
    'GroupId',
    'GroupName',
    'UserName',
    'RoleName',
    'PolicyName',
    'QueueUrl',
    'TopicArn',
    'KeyId',
    'AliasArn',
    'SecretName',
    'RepositoryName',
    'ClusterArn',
    'repositoryName',
    'LoadBalancerName',
    'LoadBalancerArn',
    'DBInstanceIdentifier',
    'DBClusterIdentifier',
    'HostedZoneId',
    'Id',
    'StackName',
    'StackId',
    'projectId',
    'subscriptionId',
    'id',
    'Arn',
    'ResourceId',
    'InstanceType',
    'Runtime',
    'Engine',
    'EngineVersion',
    'State',
    'Status',
    'InstanceState',
    'LifecycleState',
    'HealthStatus',
    'CreationDate',
    'CreateDate',
    'LaunchTime',
    'CreatedTime',
    'LocationConstraint',
    'AvailabilityZone',
    'region',
    'location',
    'size',
    'osType',
    'Version',
    'Description'
  ];

  function isScalar(val) {
    if (val == null) {
      return true;
    }
    var t = typeof val;
    return t !== 'object';
  }

  function scalarKeysFromObject(obj) {
    if (!obj || typeof obj !== 'object') {
      return [];
    }
    var keys = Object.keys(obj);
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      if (isScalar(obj[keys[i]])) {
        out.push(keys[i]);
      }
    }
    return out;
  }

  function pickColumnsForItem(sample, maxCols) {
    maxCols = maxCols || MAX_DATA_COLS;
    if (!sample || typeof sample !== 'object') {
      return [];
    }
    var available = scalarKeysFromObject(sample);
    var picked = [];
    var used = {};
    var p;
    for (p = 0; p < COLUMN_PRIORITY.length && picked.length < maxCols; p++) {
      var want = COLUMN_PRIORITY[p];
      if (available.indexOf(want) >= 0 && !used[want]) {
        picked.push(want);
        used[want] = true;
      }
    }
    for (var a = 0; a < available.length && picked.length < maxCols; a++) {
      var k = available[a];
      if (!used[k]) {
        picked.push(k);
        used[k] = true;
      }
    }
    return picked;
  }

  function normalizeRowsForTable(raw) {
    if (!Array.isArray(raw) || raw.length === 0) {
      return [];
    }
    var first = raw[0];
    if (typeof first === 'string' || typeof first === 'number' || typeof first === 'boolean') {
      return raw.map(function (x) {
        return { Value: String(x) };
      });
    }
    if (
      first &&
      typeof first === 'object' &&
      Array.isArray(first.Instances) &&
      first.Instances.length
    ) {
      var out = [];
      for (var i = 0; i < raw.length; i++) {
        var res = raw[i];
        var insts = res.Instances || [];
        for (var j = 0; j < insts.length; j++) {
          out.push(insts[j]);
        }
      }
      return out.length ? out : raw;
    }
    return raw;
  }

  function formatCellValue(obj, key) {
    if (obj == null) {
      return '';
    }
    var v = obj[key];
    if (v == null) {
      return '';
    }
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      return String(v);
    }
    if (typeof v === 'object') {
      if (v.Name != null) {
        return String(v.Name);
      }
      if (v.Code != null && v.Name != null) {
        return String(v.Name);
      }
      if (v.value != null) {
        return String(v.value);
      }
      try {
        return JSON.stringify(v);
      } catch (e) {
        return String(v);
      }
    }
    return String(v);
  }

  function truncateCell(s) {
    s = String(s);
    if (s.length <= MAX_CELL_CHARS) {
      return { text: s, full: s };
    }
    return { text: s.slice(0, MAX_CELL_CHARS - 1) + '…', full: s };
  }

  function buildDataTable(rows, columns) {
    var table = document.createElement('table');
    table.className = 'result-table';
    var thead = document.createElement('thead');
    var trh = document.createElement('tr');
    for (var c = 0; c < columns.length; c++) {
      var th = document.createElement('th');
      th.textContent = columns[c];
      trh.appendChild(th);
    }
    thead.appendChild(trh);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var tr = document.createElement('tr');
      for (var col = 0; col < columns.length; col++) {
        var td = document.createElement('td');
        var txt = formatCellValue(row, columns[col]);
        var trun = truncateCell(txt);
        td.textContent = trun.text;
        if (trun.full !== trun.text) {
          td.title = trun.full;
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    return table;
  }

  function buildAwsApiTable(pairs, columns) {
    var table = document.createElement('table');
    table.className = 'result-table';
    var thead = document.createElement('thead');
    var trh = document.createElement('tr');
    var thR = document.createElement('th');
    thR.textContent = 'Region';
    trh.appendChild(thR);
    for (var c = 0; c < columns.length; c++) {
      var th = document.createElement('th');
      th.textContent = columns[c];
      trh.appendChild(th);
    }
    thead.appendChild(trh);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    for (var r = 0; r < pairs.length; r++) {
      var p = pairs[r];
      var tr = document.createElement('tr');
      var tdR = document.createElement('td');
      tdR.textContent = p.region;
      tdR.className = 'cell-region';
      tr.appendChild(tdR);
      for (var col = 0; col < columns.length; col++) {
        var td = document.createElement('td');
        var txt = formatCellValue(p.row, columns[col]);
        var trun = truncateCell(txt);
        td.textContent = trun.text;
        if (trun.full !== trun.text) {
          td.title = trun.full;
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    return table;
  }

  function aggregateAwsApiRows(data) {
    var map = {};
    var rkeys = data.regions && typeof data.regions === 'object' ? Object.keys(data.regions) : [];
    for (var ri = 0; ri < rkeys.length; ri++) {
      var reg = rkeys[ri];
      var rdata = data.regions[reg];
      if (!rdata || rdata.error || !rdata.apis) {
        continue;
      }
      var apiNames = Object.keys(rdata.apis);
      for (var ai = 0; ai < apiNames.length; ai++) {
        var apiName = apiNames[ai];
        var payload = rdata.apis[apiName];
        if (payload && typeof payload === 'object' && payload.error) {
          continue;
        }
        if (!map[apiName]) {
          map[apiName] = [];
        }
        var arr = Array.isArray(payload) ? payload : [];
        var norm = normalizeRowsForTable(arr);
        for (var ni = 0; ni < norm.length; ni++) {
          map[apiName].push({ region: reg, row: norm[ni] });
        }
      }
    }
    return map;
  }

  function renderAwsServiceTables(body, data) {
    var map = aggregateAwsApiRows(data);
    var apiNames = Object.keys(map).sort();
    if (apiNames.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'result-empty';
      empty.textContent = 'No resources found.';
      body.appendChild(empty);
      return;
    }
    var anyTable = false;
    for (var j = 0; j < apiNames.length; j++) {
      var api = apiNames[j];
      var pairs = map[api];
      if (pairs.length === 0) {
        continue;
      }
      anyTable = true;
      var h4 = document.createElement('h4');
      h4.className = 'result-api-label';
      h4.textContent = api + ' (' + pairs.length + ')';
      body.appendChild(h4);
      var sample = pairs[0].row;
      var cols = pickColumnsForItem(sample, MAX_DATA_COLS);
      if (cols.length === 0) {
        cols = Object.keys(sample || {}).slice(0, MAX_DATA_COLS);
      }
      if (cols.length === 0) {
        cols = ['(row)'];
      }
      var wrap = document.createElement('div');
      wrap.className = 'result-table-wrap';
      wrap.appendChild(buildAwsApiTable(pairs, cols));
      body.appendChild(wrap);
    }
    if (!anyTable) {
      var empty2 = document.createElement('p');
      empty2.className = 'result-empty';
      empty2.textContent = 'No resources found.';
      body.appendChild(empty2);
    }
  }

  function renderItemsTable(body, data) {
    var items = data.items;
    if (!Array.isArray(items) || items.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'result-empty';
      empty.textContent = 'No resources found.';
      body.appendChild(empty);
      return;
    }
    var norm = normalizeRowsForTable(items);
    var cols = pickColumnsForItem(norm[0], MAX_DATA_COLS);
    if (cols.length === 0) {
      cols = Object.keys(norm[0] || {}).filter(function (k) {
        return isScalar(norm[0][k]);
      });
      cols = cols.slice(0, MAX_DATA_COLS);
    }
    if (cols.length === 0) {
      cols = ['Value'];
    }
    var wrap = document.createElement('div');
    wrap.className = 'result-table-wrap';
    wrap.appendChild(buildDataTable(norm, cols));
    body.appendChild(wrap);
  }

  function appendErrorList(body, errors) {
    if (!errors || !errors.length) {
      return;
    }
    var ul = document.createElement('ul');
    ul.className = 'result-error-list';
    for (var i = 0; i < errors.length; i++) {
      var li = document.createElement('li');
      li.textContent = String(errors[i]);
      ul.appendChild(li);
    }
    body.appendChild(ul);
  }

  function appendRawJsonToggle(body, data) {
    var section = document.createElement('div');
    section.className = 'raw-json-section';
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'raw-json-toggle';
    toggle.textContent = 'Show raw JSON';
    var pre = document.createElement('pre');
    pre.className = 'raw-json-pre hidden';
    try {
      pre.textContent = JSON.stringify(data, null, 2);
    } catch (e) {
      pre.textContent = String(data);
    }
    toggle.addEventListener('click', function () {
      pre.classList.toggle('hidden');
      toggle.textContent = pre.classList.contains('hidden') ? 'Show raw JSON' : 'Hide raw JSON';
    });
    section.appendChild(toggle);
    section.appendChild(pre);
    body.appendChild(section);
  }

  function buildSummaryTable(results) {
    var table = document.createElement('table');
    table.className = 'result-table result-summary-table';
    var tbody = document.createElement('tbody');
    function addRow(label, value) {
      if (value == null || value === '') {
        return;
      }
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.className = 'summary-label';
      th.textContent = label;
      var td = document.createElement('td');
      var s = String(value);
      var trun = truncateCell(s);
      td.textContent = trun.text;
      if (trun.full !== trun.text) {
        td.title = trun.full;
      }
      tr.appendChild(th);
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    var ai = results.account_info;
    if (ai) {
      addRow('Account ID', ai.accountId);
      addRow('User ID', ai.userId);
      addRow('ARN', ai.arn);
    }
    var st = results.scan_timing;
    if (st) {
      addRow('Duration', st.formattedDuration != null ? st.formattedDuration : st.totalDuration);
      addRow('Scan mode', st.scanMode);
      addRow('Deep region', st.deepRegion);
      var planTotal =
        st.servicesInPlan != null ? st.servicesInPlan : st.servicesScanned;
      var corsCt =
        typeof st.corsBlockedCount === 'number' ? st.corsBlockedCount : 0;
      var probed = st.servicesApiProbed;
      if (typeof probed !== 'number' && typeof planTotal === 'number') {
        probed = planTotal - corsCt;
      }
      if (typeof planTotal === 'number') {
        addRow(
          'Services in this run',
          planTotal +
            ' (all slots for this scan mode; includes CORS skips)'
        );
      }
      var exN =
        typeof st.excludedNotInventoryCount === 'number'
          ? st.excludedNotInventoryCount
          : 0;
      if (exN > 0) {
        addRow(
          'Excluded (not inventory)',
          exN + ' (pricing, quotas, governance metadata, etc.)'
        );
      }
      if (st.excludedNotInventoryServices && st.excludedNotInventoryServices.length) {
        addRow('Excluded service keys', st.excludedNotInventoryServices.join(', '));
      }
      if (typeof probed === 'number' && probed >= 0) {
        addRow(
          'Probed via browser API',
          probed + ' (AWS calls from this page)'
        );
      }
      if (corsCt > 0) {
        addRow(
          'Skipped (CORS)',
          corsCt + ' (not called — known browser CORS limits)'
        );
      }
      if (st.corsBlockedServices && st.corsBlockedServices.length) {
        addRow('CORS service keys', st.corsBlockedServices.join(', '));
      }
    }
    if (results.provider) {
      addRow('Provider', results.provider);
    }
    table.appendChild(tbody);
    return table;
  }

  function hasItemLevelErrors(entry) {
    if (!entry || !entry.items || !Array.isArray(entry.items)) {
      return false;
    }
    for (var i = 0; i < entry.items.length; i++) {
      if (entry.items[i] && entry.items[i].error) {
        return true;
      }
    }
    return false;
  }

  function classifyServiceEntry(key, entry) {
    if (!entry || typeof entry !== 'object') {
      return 'error';
    }
    if (entry.corsBlocked) {
      return 'cors';
    }
    if (entry.error) {
      return 'error';
    }
    var tr =
      typeof entry.totalResources === 'number'
        ? entry.totalResources
        : entry.items && Array.isArray(entry.items)
          ? entry.items.length
          : 0;
    var errLen = entry.errors && entry.errors.length ? entry.errors.length : 0;
    if (tr > 0) {
      return 'assets';
    }
    if (errLen > 0 || hasItemLevelErrors(entry)) {
      return 'error';
    }
    return 'empty';
  }

  function extractErrorDetail(entry) {
    if (!entry) {
      return '';
    }
    if (entry.error) {
      return String(entry.error);
    }
    if (entry.errors && entry.errors.length) {
      return String(entry.errors[0]);
    }
    if (entry.items && Array.isArray(entry.items)) {
      for (var i = 0; i < entry.items.length; i++) {
        if (entry.items[i] && entry.items[i].error) {
          return String(entry.items[i].error);
        }
      }
    }
    return '';
  }

  /** Same pattern as "Services with resources": section heading + visible list body. */
  function appendResultsSectionList(container, titleText, countLabel, lines, bodyExtraClass) {
    var h2 = document.createElement('h2');
    h2.className = 'results-section-title';
    h2.appendChild(document.createTextNode(titleText));
    if (countLabel) {
      var cnt = document.createElement('span');
      cnt.className = 'results-section-count';
      cnt.textContent = ' · ' + countLabel;
      h2.appendChild(cnt);
    }
    var listWrap = document.createElement('div');
    listWrap.className = 'results-section-body' + (bodyExtraClass ? ' ' + bodyExtraClass : '');
    var ul = document.createElement('ul');
    ul.className = 'results-group-list';
    for (var i = 0; i < lines.length; i++) {
      var li = document.createElement('li');
      var strong = document.createElement('strong');
      strong.textContent = lines[i].primary;
      li.appendChild(strong);
      if (lines[i].secondary) {
        var sub = document.createElement('div');
        sub.className = 'results-group-list-detail';
        sub.textContent = lines[i].secondary;
        li.appendChild(sub);
      }
      ul.appendChild(li);
    }
    listWrap.appendChild(ul);
    container.appendChild(h2);
    container.appendChild(listWrap);
  }

  function CloudInventoryApp() {
    this.scanners = { aws: null, azure: null, gcp: null };
    this.currentProvider = 'aws';
    this.connectionOk = { aws: false, azure: false, gcp: false };
    this.lastResults = { aws: null, azure: null, gcp: null };
    this.els = {};
    this._elapsedTimerId = null;
  }

  CloudInventoryApp.prototype.init = function () {
    this.cacheElements();
    this.loadTheme();
    this.setupEventListeners();
    this.switchProvider(this.currentProvider);
    this.syncAwsDeepRegionRow();
    if (window.ScanStorage && window.ScanStorage.open) {
      window.ScanStorage.open();
    }
  };

  CloudInventoryApp.prototype.cacheElements = function () {
    this.els.providerTabs = document.querySelectorAll('.provider-tab');
    this.els.panels = document.querySelectorAll('.panel-provider');

    this.els.awsForm = document.getElementById('aws-form');
    this.els.accessKey = document.getElementById('aws-access-key');
    this.els.secretKey = document.getElementById('aws-secret-key');
    this.els.sessionToken = document.getElementById('aws-session-token');
    this.els.btnTest = document.getElementById('btn-test-connection');
    this.els.btnScan = document.getElementById('btn-start-scan');
    this.els.connectionStatusAws = document.getElementById('connection-status-aws');

    this.els.azureForm = document.getElementById('azure-form');
    this.els.azureToken = document.getElementById('azure-access-token');
    this.els.btnAzureTest = document.getElementById('btn-azure-test');
    this.els.btnAzureScan = document.getElementById('btn-azure-scan');
    this.els.connectionStatusAzure = document.getElementById('connection-status-azure');

    this.els.gcpForm = document.getElementById('gcp-form');
    this.els.gcpToken = document.getElementById('gcp-access-token');
    this.els.btnGcpTest = document.getElementById('btn-gcp-test');
    this.els.btnGcpScan = document.getElementById('btn-gcp-scan');
    this.els.connectionStatusGcp = document.getElementById('connection-status-gcp');

    this.els.appError = document.getElementById('app-error');
    this.els.resultsTree = document.getElementById('results-tree');
    this.els.resultsPlaceholder = document.getElementById('results-placeholder');
    this.els.btnClear = document.getElementById('btn-clear-results');
    this.els.btnExportJson = document.getElementById('btn-export-json');
    this.els.btnExportCsv = document.getElementById('btn-export-csv');
    this.els.btnSavedScans = document.getElementById('btn-saved-scans');
    this.els.btnImportJson = document.getElementById('btn-import-json');
    this.els.importJsonInput = document.getElementById('import-json-input');
    this.els.scanListPanel = document.getElementById('scan-list-panel');
    this.els.scanListProvider = document.getElementById('scan-list-provider');
    this.els.scanListBody = document.getElementById('scan-list-body');
    this.els.btnCloseScanList = document.getElementById('btn-close-scan-list');
    this.els.themeToggle = document.getElementById('theme-toggle');

    this.els.progressFill = document.getElementById('progress-fill');
    this.els.progressCurrent = document.getElementById('progress-current');
    this.els.progressTotal = document.getElementById('progress-total');
    this.els.progressPct = document.getElementById('progress-percentage');
    this.els.progressRegionFill = document.getElementById('progress-region-fill');
    this.els.progressRegionCurrent = document.getElementById('progress-region-current');
    this.els.progressRegionTotal = document.getElementById('progress-region-total');
    this.els.progressRegionPct = document.getElementById('progress-region-percentage');
    this.els.progressRegionBlock = document.getElementById('progress-region-block');
    this.els.scanElapsed = document.getElementById('scan-elapsed');
    this.els.awsScanMode = document.getElementById('aws-scan-mode');
    this.els.awsDeepRegionRow = document.getElementById('aws-deep-region-row');
    this.els.awsDeepRegion = document.getElementById('aws-deep-region');
    this.els.currentServiceName = document.getElementById('current-service-name');
    this.els.currentServiceStatus = document.getElementById('current-service-status');
    this.els.statsCompleted = document.getElementById('stats-completed');
    this.els.statsFailed = document.getElementById('stats-failed');
    this.els.statsRate = document.getElementById('stats-success-rate');
    this.els.scanStatusTitle = document.getElementById('scan-status-title');
    this.els.scanStatusMessage = document.getElementById('scan-status-message');
  };

  CloudInventoryApp.prototype.loadTheme = function () {
    var stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      if (this.els.themeToggle) {
        this.els.themeToggle.textContent = 'Light';
      }
    }
  };

  CloudInventoryApp.prototype.toggleTheme = function () {
    var root = document.documentElement;
    var isDark = root.getAttribute('data-theme') === 'dark';
    if (isDark) {
      root.removeAttribute('data-theme');
      localStorage.setItem(THEME_KEY, 'light');
      if (this.els.themeToggle) {
        this.els.themeToggle.textContent = 'Dark';
      }
    } else {
      root.setAttribute('data-theme', 'dark');
      localStorage.setItem(THEME_KEY, 'dark');
      if (this.els.themeToggle) {
        this.els.themeToggle.textContent = 'Light';
      }
    }
  };

  CloudInventoryApp.prototype.getScannerFor = function (provider) {
    if (!this.scanners[provider]) {
      if (provider === 'aws') {
        this.scanners.aws = new window.AWSScanner();
      } else if (provider === 'azure') {
        this.scanners.azure = new window.AzureScanner();
      } else if (provider === 'gcp') {
        this.scanners.gcp = new window.GCPScanner();
      }
    }
    return this.scanners[provider];
  };

  CloudInventoryApp.prototype.hideError = function () {
    if (this.els.appError) {
      this.els.appError.classList.add('hidden');
      this.els.appError.textContent = '';
    }
  };

  CloudInventoryApp.prototype.showError = function (msg) {
    if (this.els.appError) {
      this.els.appError.textContent = msg;
      this.els.appError.classList.remove('hidden');
    }
    if (window.Utils && window.Utils.notify) {
      window.Utils.notify(msg, 'error');
    }
  };

  CloudInventoryApp.prototype.switchProvider = function (provider) {
    this.currentProvider = provider;
    var tabs = this.els.providerTabs || [];
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var isSel = t.getAttribute('data-provider') === provider;
      t.classList.toggle('active', isSel);
      t.setAttribute('aria-selected', isSel ? 'true' : 'false');
    }
    var panels = this.els.panels || [];
    for (var j = 0; j < panels.length; j++) {
      var p = panels[j];
      var match = p.getAttribute('data-provider') === provider;
      p.classList.toggle('hidden', !match);
    }
    this.hideError();
    this.refreshResultsView();
    this.closeScanList();
    this.updateExportButtons();
  };

  CloudInventoryApp.prototype.refreshResultsView = function () {
    var p = this.currentProvider;
    var data = this.lastResults[p];
    if (data) {
      this.displayResults(data, p);
    } else {
      this.clearResultsDomOnly();
    }
    this.updateExportButtons();
  };

  CloudInventoryApp.prototype.clearResultsDomOnly = function () {
    if (this.els.resultsTree) {
      this.els.resultsTree.innerHTML = '';
      this.els.resultsTree.classList.add('hidden');
    }
    if (this.els.resultsPlaceholder) {
      this.els.resultsPlaceholder.classList.remove('hidden');
    }
    if (this.els.btnClear) {
      this.els.btnClear.classList.add('hidden');
    }
    if (this.els.btnExportJson) {
      this.els.btnExportJson.classList.add('hidden');
    }
    if (this.els.btnExportCsv) {
      this.els.btnExportCsv.classList.add('hidden');
    }
  };

  CloudInventoryApp.prototype.clearConnectionStatus = function (provider) {
    this.connectionOk[provider] = false;
    var wrap = null;
    var btnScan = null;
    if (provider === 'aws') {
      wrap = this.els.connectionStatusAws;
      btnScan = this.els.btnScan;
    } else if (provider === 'azure') {
      wrap = this.els.connectionStatusAzure;
      btnScan = this.els.btnAzureScan;
    } else if (provider === 'gcp') {
      wrap = this.els.connectionStatusGcp;
      btnScan = this.els.btnGcpScan;
    }
    if (btnScan) {
      btnScan.disabled = true;
    }
    if (wrap) {
      wrap.classList.add('hidden');
      wrap.classList.remove('success');
      wrap.innerHTML = '';
    }
  };

  CloudInventoryApp.prototype.renderAwsConnectionStatus = function (info) {
    if (!this.els.connectionStatusAws) {
      return;
    }
    this.els.connectionStatusAws.classList.remove('hidden');
    this.els.connectionStatusAws.classList.add('success');
    this.els.connectionStatusAws.innerHTML =
      '<strong>Connected</strong>' +
      '<p class="mono">Account: ' +
      window.Utils.sanitizeHTML(info.accountId) +
      '</p>' +
      '<p class="mono">ARN: ' +
      window.Utils.sanitizeHTML(info.arn) +
      '</p>';
  };

  CloudInventoryApp.prototype.renderAzureConnectionStatus = function (result) {
    if (!this.els.connectionStatusAzure) {
      return;
    }
    this.els.connectionStatusAzure.classList.remove('hidden');
    this.els.connectionStatusAzure.classList.add('success');
    var msg = window.Utils.sanitizeHTML(result.message || 'OK');
    this.els.connectionStatusAzure.innerHTML = '<strong>Connected</strong><p>' + msg + '</p>';
  };

  CloudInventoryApp.prototype.renderGcpConnectionStatus = function (result) {
    if (!this.els.connectionStatusGcp) {
      return;
    }
    this.els.connectionStatusGcp.classList.remove('hidden');
    this.els.connectionStatusGcp.classList.add('success');
    var msg = window.Utils.sanitizeHTML(result.message || 'OK');
    var hint = result.hint ? '<p class="cors-hint">' + window.Utils.sanitizeHTML(result.hint) + '</p>' : '';
    this.els.connectionStatusGcp.innerHTML = '<strong>Token accepted</strong><p>' + msg + '</p>' + hint;
  };

  CloudInventoryApp.prototype.setupEventListeners = function () {
    var self = this;

    if (this.els.themeToggle) {
      this.els.themeToggle.addEventListener('click', function () {
        self.toggleTheme();
      });
    }

    var tabs = this.els.providerTabs || [];
    for (var ti = 0; ti < tabs.length; ti++) {
      tabs[ti].addEventListener('click', function (ev) {
        var prov = ev.currentTarget.getAttribute('data-provider');
        if (prov) {
          self.switchProvider(prov);
        }
      });
    }

    if (this.els.btnTest) {
      this.els.btnTest.addEventListener('click', function () {
        self.runAwsTestConnection();
      });
    }
    if (this.els.awsScanMode) {
      this.els.awsScanMode.addEventListener('change', function () {
        self.syncAwsDeepRegionRow();
      });
    }
    if (this.els.awsForm) {
      this.els.awsForm.addEventListener('submit', function (e) {
        e.preventDefault();
        self.startAwsScan();
      });
    }
    ['aws-access-key', 'aws-secret-key', 'aws-session-token'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', function () {
          self.clearConnectionStatus('aws');
          self.hideError();
        });
      }
    });

    if (this.els.btnAzureTest) {
      this.els.btnAzureTest.addEventListener('click', function () {
        self.runAzureTestConnection();
      });
    }
    if (this.els.azureForm) {
      this.els.azureForm.addEventListener('submit', function (e) {
        e.preventDefault();
        self.startAzureScan();
      });
    }
    if (this.els.azureToken) {
      this.els.azureToken.addEventListener('input', function () {
        self.clearConnectionStatus('azure');
        self.hideError();
      });
    }

    if (this.els.btnGcpTest) {
      this.els.btnGcpTest.addEventListener('click', function () {
        self.runGcpTestConnection();
      });
    }
    if (this.els.gcpForm) {
      this.els.gcpForm.addEventListener('submit', function (e) {
        e.preventDefault();
        self.startGcpScan();
      });
    }
    if (this.els.gcpToken) {
      this.els.gcpToken.addEventListener('input', function () {
        self.clearConnectionStatus('gcp');
        self.hideError();
      });
    }

    if (this.els.btnClear) {
      this.els.btnClear.addEventListener('click', function () {
        self.clearResults();
      });
    }
    if (this.els.btnExportJson) {
      this.els.btnExportJson.addEventListener('click', function () {
        self.exportJson();
      });
    }
    if (this.els.btnExportCsv) {
      this.els.btnExportCsv.addEventListener('click', function () {
        self.exportCsv();
      });
    }
    if (this.els.btnSavedScans) {
      this.els.btnSavedScans.addEventListener('click', function () {
        self.toggleScanList();
      });
    }
    if (this.els.btnCloseScanList) {
      this.els.btnCloseScanList.addEventListener('click', function () {
        self.closeScanList();
      });
    }
    if (this.els.btnImportJson) {
      this.els.btnImportJson.addEventListener('click', function () {
        if (self.els.importJsonInput) {
          self.els.importJsonInput.value = '';
          self.els.importJsonInput.click();
        }
      });
    }
    if (this.els.importJsonInput) {
      this.els.importJsonInput.addEventListener('change', function (ev) {
        self.handleImportJson(ev);
      });
    }
  };

  CloudInventoryApp.prototype.getAwsCredentials = function () {
    return {
      accessKeyId: (this.els.accessKey && this.els.accessKey.value.trim()) || '',
      secretAccessKey: (this.els.secretKey && this.els.secretKey.value) || '',
      sessionToken: (this.els.sessionToken && this.els.sessionToken.value.trim()) || ''
    };
  };

  CloudInventoryApp.prototype.pickDefaultAwsRegion = function (regions) {
    if (!regions || !regions.length) {
      return '';
    }
    if (regions.indexOf('us-east-1') >= 0) {
      return 'us-east-1';
    }
    return regions[0];
  };

  CloudInventoryApp.prototype.populateAwsDeepRegionSelect = function (regions) {
    var sel = this.els.awsDeepRegion;
    if (!sel) {
      return;
    }
    var prev = sel.value;
    sel.innerHTML = '';
    var list = regions && regions.length ? regions : [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      sel.appendChild(opt);
    }
    var def = this.pickDefaultAwsRegion(list);
    if (def) {
      sel.value = def;
    } else if (prev && sel.querySelector('option[value="' + prev + '"]')) {
      sel.value = prev;
    }
  };

  CloudInventoryApp.prototype.syncAwsDeepRegionRow = function () {
    var row = this.els.awsDeepRegionRow;
    if (!row) {
      return;
    }
    var sel = this.els.awsScanMode;
    var mode = sel && sel.value ? sel.value : 'full';
    row.classList.toggle('hidden', mode !== 'deep');
  };

  CloudInventoryApp.prototype.getAwsScanOptions = function () {
    var sel = this.els.awsScanMode;
    var mode = sel && sel.value ? sel.value : 'full';
    var sel = this.els.awsDeepRegion;
    var deepRegion = sel && sel.value ? String(sel.value).trim() : '';
    if (mode !== 'deep') {
      deepRegion = '';
    }
    return { mode: mode, deepRegion: deepRegion };
  };

  CloudInventoryApp.prototype.startElapsedTimer = function () {
    this.stopElapsedTimer();
    var self = this;
    var start = Date.now();
    function tick() {
      var sec = Math.floor((Date.now() - start) / 1000);
      if (self.els.scanElapsed) {
        self.els.scanElapsed.textContent = window.Utils.formatElapsedClock
          ? window.Utils.formatElapsedClock(sec)
          : String(sec) + 's';
      }
    }
    tick();
    this._elapsedTimerId = setInterval(tick, 1000);
  };

  CloudInventoryApp.prototype.stopElapsedTimer = function () {
    if (this._elapsedTimerId) {
      clearInterval(this._elapsedTimerId);
      this._elapsedTimerId = null;
    }
    if (this.els.scanElapsed) {
      this.els.scanElapsed.textContent = window.Utils.formatElapsedClock
        ? window.Utils.formatElapsedClock(0)
        : '0s';
    }
  };

  CloudInventoryApp.prototype.getAzureCredentials = function () {
    return {
      accessToken: (this.els.azureToken && this.els.azureToken.value.trim()) || ''
    };
  };

  CloudInventoryApp.prototype.getGcpCredentials = function () {
    return {
      accessToken: (this.els.gcpToken && this.els.gcpToken.value.trim()) || ''
    };
  };

  CloudInventoryApp.prototype.runAwsTestConnection = async function () {
    this.hideError();
    var creds = this.getAwsCredentials();
    if (!creds.accessKeyId || !creds.secretAccessKey) {
      this.showError('Enter Access Key ID and Secret Access Key.');
      return;
    }
    this.els.btnTest.disabled = true;
    try {
      var scanner = this.getScannerFor('aws');
      var result = await scanner.testConnection(creds);
      if (result.success) {
        this.connectionOk.aws = true;
        this.renderAwsConnectionStatus(result.accountInfo);
        this.populateAwsDeepRegionSelect(result.regions || scanner.regions || []);
        this.syncAwsDeepRegionRow();
        if (this.els.btnScan) {
          this.els.btnScan.disabled = false;
        }
        window.Utils.notify('AWS connection successful.', 'success');
      } else {
        this.clearConnectionStatus('aws');
        this.showError(result.error || 'Connection failed.');
      }
    } catch (e) {
      this.clearConnectionStatus('aws');
      this.showError(e.message || String(e));
    } finally {
      this.els.btnTest.disabled = false;
    }
  };

  CloudInventoryApp.prototype.runAzureTestConnection = async function () {
    this.hideError();
    var creds = this.getAzureCredentials();
    if (!creds.accessToken) {
      this.showError('Paste an Azure management access token.');
      return;
    }
    this.els.btnAzureTest.disabled = true;
    try {
      var scanner = this.getScannerFor('azure');
      var result = await scanner.testConnection(creds);
      if (result.success) {
        this.connectionOk.azure = true;
        this.renderAzureConnectionStatus(result);
        if (this.els.btnAzureScan) {
          this.els.btnAzureScan.disabled = false;
        }
        window.Utils.notify('Azure connection successful.', 'success');
      } else {
        this.clearConnectionStatus('azure');
        this.showError(result.error || 'Connection failed.');
      }
    } catch (e) {
      this.clearConnectionStatus('azure');
      this.showError(e.message || String(e));
    } finally {
      this.els.btnAzureTest.disabled = false;
    }
  };

  CloudInventoryApp.prototype.runGcpTestConnection = async function () {
    this.hideError();
    var creds = this.getGcpCredentials();
    if (!creds.accessToken) {
      this.showError('Paste a GCP access token.');
      return;
    }
    this.els.btnGcpTest.disabled = true;
    try {
      var scanner = this.getScannerFor('gcp');
      var result = await scanner.testConnection(creds);
      if (result.success) {
        this.connectionOk.gcp = true;
        this.renderGcpConnectionStatus(result);
        if (this.els.btnGcpScan) {
          this.els.btnGcpScan.disabled = false;
        }
        window.Utils.notify('GCP token validated.', 'success');
      } else {
        this.clearConnectionStatus('gcp');
        this.showError(result.error || 'Connection failed.');
      }
    } catch (e) {
      this.clearConnectionStatus('gcp');
      this.showError(e.message || String(e));
    } finally {
      this.els.btnGcpTest.disabled = false;
    }
  };

  CloudInventoryApp.prototype.initScanProgress = function (serviceTotal, message, extra) {
    extra = extra || {};
    var showRegionBar = !!extra.showRegionProgress;

    if (this.els.progressTotal) {
      this.els.progressTotal.textContent = String(serviceTotal);
    }
    if (this.els.progressCurrent) {
      this.els.progressCurrent.textContent = '0';
    }
    if (this.els.progressPct) {
      this.els.progressPct.textContent = '0%';
    }
    if (this.els.progressFill) {
      this.els.progressFill.style.width = '0%';
    }

    if (this.els.progressRegionBlock) {
      this.els.progressRegionBlock.classList.toggle('hidden', !showRegionBar);
    }
    if (this.els.progressRegionTotal) {
      this.els.progressRegionTotal.textContent = '0';
    }
    if (this.els.progressRegionCurrent) {
      this.els.progressRegionCurrent.textContent = '0';
    }
    if (this.els.progressRegionPct) {
      this.els.progressRegionPct.textContent = '0%';
    }
    if (this.els.progressRegionFill) {
      this.els.progressRegionFill.style.width = '0%';
    }

    if (this.els.statsCompleted) {
      this.els.statsCompleted.textContent = '0';
    }
    if (this.els.statsFailed) {
      this.els.statsFailed.textContent = '0';
    }
    if (this.els.statsRate) {
      this.els.statsRate.textContent = '0%';
    }
    if (this.els.currentServiceName) {
      this.els.currentServiceName.textContent = 'Starting…';
    }
    if (this.els.currentServiceStatus) {
      this.els.currentServiceStatus.textContent = message || 'Initializing';
    }
    if (this.els.scanStatusTitle) {
      this.els.scanStatusTitle.textContent = 'Scanning…';
    }
    if (this.els.scanStatusMessage) {
      this.els.scanStatusMessage.textContent = message || '';
    }
  };

  CloudInventoryApp.prototype.updateProgress = function (data) {
    if (data && data.kind === 'region') {
      var rt = data.total || 1;
      var rc = data.completed || 0;
      var rpct = rt > 0 ? Math.round((rc / rt) * 100) : 0;
      if (this.els.progressRegionTotal) {
        this.els.progressRegionTotal.textContent = String(rt);
      }
      if (this.els.progressRegionCurrent) {
        this.els.progressRegionCurrent.textContent = String(rc);
      }
      if (this.els.progressRegionPct) {
        this.els.progressRegionPct.textContent = rpct + '%';
      }
      if (this.els.progressRegionFill) {
        this.els.progressRegionFill.style.width = rpct + '%';
      }
      if (data.name && this.els.currentServiceName) {
        this.els.currentServiceName.textContent = data.name;
      }
      if (this.els.currentServiceStatus) {
        var statusMsg = data.region
          ? data.name + ' · ' + data.region + ' (' + rc + '/' + rt + ')'
          : data.name + ' · regions ' + rc + '/' + rt;
        this.els.currentServiceStatus.textContent = statusMsg;
      }
      return;
    }

    var total = data.total || 1;
    var completed = data.completed || 0;
    var pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    if (this.els.progressCurrent) {
      this.els.progressCurrent.textContent = String(completed);
    }
    if (this.els.progressPct) {
      this.els.progressPct.textContent = pct + '%';
    }
    if (this.els.progressFill) {
      this.els.progressFill.style.width = pct + '%';
    }

    var failed = 0;
    var scanner = this.getScannerFor(this.currentProvider);
    if (this.currentProvider === 'aws' && scanner && scanner.results) {
      var rkeys = Object.keys(scanner.results);
      for (var j = 0; j < rkeys.length; j++) {
        var r = scanner.results[rkeys[j]];
        if (!r) {
          continue;
        }
        if (r.error) {
          failed++;
        } else if (r.errors && r.errors.length) {
          failed++;
        }
      }
    }

    var ok = completed - failed;
    if (ok < 0) {
      ok = 0;
    }
    if (this.els.statsCompleted) {
      this.els.statsCompleted.textContent = String(ok);
    }
    if (this.els.statsFailed) {
      this.els.statsFailed.textContent = String(failed);
    }
    if (this.els.statsRate && completed > 0) {
      this.els.statsRate.textContent = Math.round((ok / completed) * 100) + '%';
    }

    if (data.name && this.els.currentServiceName) {
      this.els.currentServiceName.textContent = data.name;
    }
    if (this.els.currentServiceStatus) {
      this.els.currentServiceStatus.textContent =
        'Services ' + completed + ' / ' + total;
    }
  };

  CloudInventoryApp.prototype.startAwsScan = async function () {
    this.hideError();
    if (this.currentProvider !== 'aws') {
      return;
    }
    if (!this.connectionOk.aws) {
      this.showError('Test connection first.');
      return;
    }
    var creds = this.getAwsCredentials();
    if (!creds.accessKeyId || !creds.secretAccessKey) {
      this.showError('Enter credentials.');
      return;
    }
    var scanOpts = this.getAwsScanOptions();
    var scanner = this.getScannerFor('aws');

    try {
      scanner.validateCredentials(creds);
      scanner.initSDK(creds, 'us-east-1');
      scanner.scanMode = scanOpts.mode;
      scanner.deepRegion = scanOpts.deepRegion || null;
      await scanner.discoverRegions();
      if (scanner.scanMode === 'deep') {
        if (!scanner.deepRegion && scanner.regions.length) {
          scanner.deepRegion =
            scanner.regions.indexOf('us-east-1') >= 0 ? 'us-east-1' : scanner.regions[0];
          if (this.els.awsDeepRegion && scanner.deepRegion) {
            this.els.awsDeepRegion.value = scanner.deepRegion;
          }
        }
      }
    } catch (e) {
      this.showError(e.message || String(e));
      return;
    }

    var serviceKeys = scanner.getServiceKeysForScan();
    var corsCount = scanner.getCorsBlockedServiceKeys().length;
    var serviceTotal = serviceKeys.length;

    var scanMsg =
      scanOpts.mode === 'quick'
        ? 'Quick scan: top ' + serviceTotal + ' services…'
        : scanOpts.mode === 'deep'
          ? 'Deep scan: all services in one region…'
          : 'Full scan: all services × all regions…';
    if (corsCount > 0) {
      scanMsg += ' (' + corsCount + ' CORS-blocked services will be skipped)';
    }

    this.initScanProgress(serviceTotal, scanMsg, {
      showRegionProgress: scanOpts.mode !== 'deep'
    });
    window.Utils.showLoading();
    this.startElapsedTimer();

    var self = this;
    scanner.onProgress = function (payload) {
      self.updateProgress(payload);
    };

    try {
      var results = await scanner.scan(creds, {
        mode: scanOpts.mode,
        deepRegion: scanner.deepRegion
      });
      this.finishScanSuccess('aws', results);
    } catch (e) {
      this.showError(e.message || String(e));
    } finally {
      this.stopElapsedTimer();
      window.Utils.hideLoading();
    }
  };

  CloudInventoryApp.prototype.startAzureScan = async function () {
    this.hideError();
    if (!this.connectionOk.azure) {
      this.showError('Test connection first.');
      return;
    }
    var creds = this.getAzureCredentials();
    if (!creds.accessToken) {
      this.showError('Paste a token.');
      return;
    }
    this.initScanProgress(AZURE_STEPS, 'Azure ARM inventory (subscriptions → resources)…', {
      showRegionProgress: false
    });
    window.Utils.showLoading();
    this.startElapsedTimer();

    var scanner = this.getScannerFor('azure');
    var self = this;
    scanner.onProgress = function (payload) {
      self.updateProgress(payload);
    };

    try {
      var results = await scanner.scan(creds);
      this.finishScanSuccess('azure', results);
    } catch (e) {
      this.showError(e.message || String(e));
    } finally {
      this.stopElapsedTimer();
      window.Utils.hideLoading();
    }
  };

  CloudInventoryApp.prototype.startGcpScan = async function () {
    this.hideError();
    if (!this.connectionOk.gcp) {
      this.showError('Test connection first.');
      return;
    }
    var creds = this.getGcpCredentials();
    if (!creds.accessToken) {
      this.showError('Paste a token.');
      return;
    }
    this.initScanProgress(GCP_STEPS, 'GCP: projects, Storage buckets, Cloud SQL…', {
      showRegionProgress: false
    });
    window.Utils.showLoading();
    this.startElapsedTimer();

    var scanner = this.getScannerFor('gcp');
    var self = this;
    scanner.onProgress = function (payload) {
      self.updateProgress(payload);
    };

    try {
      var results = await scanner.scan(creds);
      this.finishScanSuccess('gcp', results);
    } catch (e) {
      this.showError(e.message || String(e));
    } finally {
      this.stopElapsedTimer();
      window.Utils.hideLoading();
    }
  };

  CloudInventoryApp.prototype.finishScanSuccess = function (provider, results) {
    this.lastResults[provider] = results;
    if (window.ScanStorage && window.ScanStorage.save) {
      window.ScanStorage.save(provider, results);
    }
    this.displayResults(results, provider);
    this.updateExportButtons();
    window.Utils.notify('Scan complete.', 'success');
  };

  CloudInventoryApp.prototype.updateExportButtons = function () {
    var has = !!this.lastResults[this.currentProvider];
    if (this.els.btnExportJson) {
      this.els.btnExportJson.classList.toggle('hidden', !has);
    }
    if (this.els.btnExportCsv) {
      this.els.btnExportCsv.classList.toggle('hidden', !has);
    }
    if (this.els.btnClear) {
      this.els.btnClear.classList.toggle('hidden', !has);
    }
  };

  CloudInventoryApp.prototype.toggleScanList = function () {
    if (!this.els.scanListPanel) return;
    var isHidden = this.els.scanListPanel.classList.contains('hidden');
    if (isHidden) {
      this.openScanList();
    } else {
      this.closeScanList();
    }
  };

  CloudInventoryApp.prototype.closeScanList = function () {
    if (this.els.scanListPanel) {
      this.els.scanListPanel.classList.add('hidden');
    }
  };

  CloudInventoryApp.prototype.openScanList = function () {
    var self = this;
    var provider = this.currentProvider;
    if (this.els.scanListProvider) {
      this.els.scanListProvider.textContent = '(' + provider.toUpperCase() + ')';
    }
    if (!window.ScanStorage || !window.ScanStorage.list) {
      this.renderScanList([]);
      return;
    }
    window.ScanStorage.list(provider).then(function (scans) {
      self.renderScanList(scans);
    });
  };

  CloudInventoryApp.prototype.renderScanList = function (scans) {
    var body = this.els.scanListBody;
    if (!body) return;
    body.innerHTML = '';

    if (!scans || scans.length === 0) {
      body.innerHTML = '<p class="scan-list-empty">No saved scans for this provider.</p>';
      if (this.els.scanListPanel) {
        this.els.scanListPanel.classList.remove('hidden');
      }
      return;
    }

    var self = this;
    for (var i = 0; i < scans.length; i++) {
      (function (scan) {
        var row = document.createElement('div');
        row.className = 'scan-list-item';

        var d = new Date(scan.savedAt);
        var dateStr = d.toLocaleDateString(undefined, {
          year: 'numeric', month: 'short', day: 'numeric'
        });
        var timeStr = d.toLocaleTimeString(undefined, {
          hour: '2-digit', minute: '2-digit'
        });

        var detail = '';
        if (scan.scanMode) detail += scan.scanMode;
        if (scan.servicesCount) detail += ' \u00b7 ' + scan.servicesCount + ' services';

        var meta = document.createElement('div');
        meta.className = 'scan-list-meta';
        meta.innerHTML =
          '<div class="scan-list-date">' + window.Utils.sanitizeHTML(dateStr + ' ' + timeStr) + '</div>' +
          (detail ? '<div class="scan-list-detail">' + window.Utils.sanitizeHTML(detail) + '</div>' : '');

        var actions = document.createElement('div');
        actions.className = 'scan-list-actions';

        var btnLoad = document.createElement('button');
        btnLoad.type = 'button';
        btnLoad.className = 'btn btn-ghost';
        btnLoad.textContent = 'Load';
        btnLoad.addEventListener('click', function () {
          self.loadScanById(scan.id);
        });

        var btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'btn btn-danger-ghost';
        btnDel.textContent = 'Delete';
        btnDel.addEventListener('click', function () {
          self.deleteScanById(scan.id);
        });

        actions.appendChild(btnLoad);
        actions.appendChild(btnDel);
        row.appendChild(meta);
        row.appendChild(actions);
        body.appendChild(row);
      })(scans[i]);
    }

    if (this.els.scanListPanel) {
      this.els.scanListPanel.classList.remove('hidden');
    }
  };

  CloudInventoryApp.prototype.loadScanById = function (id) {
    var self = this;
    if (!window.ScanStorage || !window.ScanStorage.load) return;
    window.ScanStorage.load(id).then(function (rec) {
      if (!rec || !rec.data) {
        window.Utils.notify('Could not load scan.', 'error');
        return;
      }
      self.lastResults[self.currentProvider] = rec.data;
      self.displayResults(rec.data, self.currentProvider);
      self.updateExportButtons();
      self.closeScanList();
      window.Utils.notify('Loaded scan from ' + (rec.savedAt || 'storage'), 'success');
    });
  };

  CloudInventoryApp.prototype.deleteScanById = function (id) {
    var self = this;
    if (!window.ScanStorage || !window.ScanStorage.remove) return;
    window.ScanStorage.remove(id).then(function () {
      self.openScanList();
      window.Utils.notify('Scan deleted.', 'info');
    });
  };

  CloudInventoryApp.prototype.handleImportJson = function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var self = this;
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var raw = JSON.parse(e.target.result);
        var data = raw;
        if (raw && raw.data && typeof raw.data === 'object') {
          data = raw.data;
        }
        if (!data || typeof data !== 'object') {
          throw new Error('Invalid scan data');
        }
        self.lastResults[self.currentProvider] = data;
        self.displayResults(data, self.currentProvider);
        self.updateExportButtons();
        window.Utils.notify('Imported scan from ' + file.name, 'success');
      } catch (err) {
        window.Utils.notify('Failed to parse JSON: ' + err.message, 'error');
      }
    };
    reader.onerror = function () {
      window.Utils.notify('Failed to read file.', 'error');
    };
    reader.readAsText(file);
  };

  CloudInventoryApp.prototype.exportJson = function () {
    var data = this.lastResults[this.currentProvider];
    if (!data) {
      return;
    }
    var body = JSON.stringify(data, null, 2);
    var name =
      'cloud-inventory-' + this.currentProvider + '-' + new Date().toISOString().slice(0, 10) + '.json';
    window.Utils.downloadFile(body, name, 'application/json');
  };

  CloudInventoryApp.prototype.exportCsv = function () {
    var data = this.lastResults[this.currentProvider];
    if (!data) {
      return;
    }
    var csv = window.Utils.resultsToCsv(this.currentProvider, data);
    var name =
      'cloud-inventory-' + this.currentProvider + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    window.Utils.downloadFile(csv, name, 'text/csv;charset=utf-8');
  };

  CloudInventoryApp.prototype.clearResults = function () {
    this.lastResults[this.currentProvider] = null;
    this.clearResultsDomOnly();
    this.updateExportButtons();
  };

  CloudInventoryApp.prototype.displayResults = function (results, providerHint) {
    var provider = providerHint || this.currentProvider;
    if (!this.els.resultsTree || !this.els.resultsPlaceholder) {
      return;
    }
    this.els.resultsPlaceholder.classList.add('hidden');
    this.els.resultsTree.classList.remove('hidden');
    if (this.els.btnClear) {
      this.els.btnClear.classList.remove('hidden');
    }
    if (this.els.btnExportJson) {
      this.els.btnExportJson.classList.remove('hidden');
    }
    if (this.els.btnExportCsv) {
      this.els.btnExportCsv.classList.remove('hidden');
    }
    this.els.resultsTree.innerHTML = '';

    var metaKeys = {
      account_info: true,
      scan_timing: true,
      provider: true,
      cors_note: true
    };

    var keys = Object.keys(results).filter(function (k) {
      return !metaKeys[k];
    });

    var assetKeys = [];
    var emptyLines = [];
    var errorLines = [];
    var corsLines = [];

    for (var ki = 0; ki < keys.length; ki++) {
      var skey = keys[ki];
      var sentry = results[skey];
      var displayName = (sentry && sentry.name) || skey;
      var cat = classifyServiceEntry(skey, sentry);
      if (cat === 'cors') {
        corsLines.push({ primary: displayName });
      } else if (cat === 'assets') {
        assetKeys.push(skey);
      } else if (cat === 'empty') {
        emptyLines.push({ primary: displayName });
      } else {
        errorLines.push({
          primary: displayName,
          secondary: extractErrorDetail(sentry)
        });
      }
    }

    function sortLines(arr) {
      arr.sort(function (a, b) {
        return String(a.primary).localeCompare(String(b.primary));
      });
    }
    sortLines(emptyLines);
    sortLines(errorLines);
    sortLines(corsLines);

    assetKeys.sort(function (a, b) {
      var na = (results[a] && results[a].name) || a;
      var nb = (results[b] && results[b].name) || b;
      return String(na).localeCompare(String(nb));
    });

    if (results.account_info || results.scan_timing) {
      var summary = document.createElement('div');
      summary.className = 'result-card';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-card-header';
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML =
        '<span class="result-card-title">Scan summary</span>' +
        '<span class="result-card-meta">Timing / account</span>';
      var body = document.createElement('div');
      body.className = 'result-card-body hidden';
      var sumWrap = document.createElement('div');
      sumWrap.className = 'result-table-wrap';
      sumWrap.appendChild(buildSummaryTable(results));
      body.appendChild(sumWrap);
      appendRawJsonToggle(body, {
        account_info: results.account_info,
        scan_timing: results.scan_timing,
        provider: results.provider
      });
      btn.addEventListener('click', function () {
        body.classList.toggle('hidden');
        btn.setAttribute('aria-expanded', String(!body.classList.contains('hidden')));
      });
      summary.appendChild(btn);
      summary.appendChild(body);
      this.els.resultsTree.insertBefore(summary, this.els.resultsTree.firstChild);
      if (results.cors_note && provider === 'gcp') {
        var gcpNote = document.createElement('p');
        gcpNote.className = 'cors-hint';
        gcpNote.textContent = results.cors_note;
        this.els.resultsTree.insertBefore(gcpNote, summary.nextSibling);
      }
    } else if (results.cors_note && provider === 'gcp') {
      var gcpNoteOnly = document.createElement('p');
      gcpNoteOnly.className = 'cors-hint';
      gcpNoteOnly.textContent = results.cors_note;
      this.els.resultsTree.appendChild(gcpNoteOnly);
    }

    if (assetKeys.length) {
      var secTitle = document.createElement('h2');
      secTitle.className = 'results-section-title';
      secTitle.appendChild(document.createTextNode('Services with resources'));
      var assetCnt = document.createElement('span');
      assetCnt.className = 'results-section-count';
      assetCnt.textContent = ' · ' + assetKeys.length + ' services';
      secTitle.appendChild(assetCnt);
      this.els.resultsTree.appendChild(secTitle);
      for (var ai = 0; ai < assetKeys.length; ai++) {
        this.els.resultsTree.appendChild(
          this.renderServiceCard(assetKeys[ai], results[assetKeys[ai]])
        );
      }
    }

    if (emptyLines.length) {
      appendResultsSectionList(
        this.els.resultsTree,
        'No resources found',
        String(emptyLines.length) + ' services',
        emptyLines,
        'results-section-body-muted'
      );
    }
    if (errorLines.length) {
      appendResultsSectionList(
        this.els.resultsTree,
        'Services with errors',
        String(errorLines.length) + ' services',
        errorLines,
        'results-section-body-errors'
      );
    }
    if (corsLines.length) {
      appendResultsSectionList(
        this.els.resultsTree,
        'Skipped (browser CORS)',
        String(corsLines.length) + ' services',
        corsLines,
        'results-section-body-cors'
      );
    }
  };

  CloudInventoryApp.prototype.renderServiceCard = function (key, data) {
    var card = document.createElement('div');
    card.className = 'result-card';

    var title = (data && data.name) || key;
    var hasError = !!(data && data.error);
    var errCount = data && data.errors && data.errors.length ? data.errors.length : 0;
    var totalRes =
      data && typeof data.totalResources === 'number'
        ? data.totalResources
        : data && data.items && Array.isArray(data.items)
          ? data.items.length
          : 0;

    var header = document.createElement('button');
    header.type = 'button';
    header.className = 'result-card-header';
    header.setAttribute('aria-expanded', 'false');

    var isCors = !!(data && data.corsBlocked);
    var badgeClass, badgeText;
    if (isCors) {
      badgeClass = 'badge badge-cors';
      badgeText = 'CORS';
    } else if (hasError || errCount) {
      badgeClass = 'badge badge-err';
      badgeText = 'Issues';
    } else {
      badgeClass = 'badge badge-ok';
      badgeText = 'OK';
    }

    header.innerHTML =
      '<span class="result-card-title">' +
      window.Utils.sanitizeHTML(title) +
      '</span>' +
      '<span class="' +
      badgeClass +
      '">' +
      badgeText +
      '</span>' +
      '<span class="result-card-meta">' +
      window.Utils.formatNumber(totalRes) +
      ' resources</span>';

    var body = document.createElement('div');
    body.className = 'result-card-body hidden';

    if (data && data.error) {
      var preErr = document.createElement('pre');
      preErr.className = 'result-error-pre';
      preErr.textContent = data.error;
      body.appendChild(preErr);
    } else if (data && data.regions && typeof data.regions === 'object') {
      appendErrorList(body, data.errors);
      renderAwsServiceTables(body, data);
      appendRawJsonToggle(body, data);
    } else if (data && Array.isArray(data.items)) {
      appendErrorList(body, data.errors);
      renderItemsTable(body, data);
      appendRawJsonToggle(body, data);
    } else {
      var unk = document.createElement('p');
      unk.className = 'result-empty';
      unk.textContent = 'No tabular view for this section.';
      body.appendChild(unk);
      appendRawJsonToggle(body, data);
    }

    header.addEventListener('click', function () {
      body.classList.toggle('hidden');
      header.setAttribute('aria-expanded', String(!body.classList.contains('hidden')));
    });

    card.appendChild(header);
    card.appendChild(body);
    return card;
  };

  window.CloudInventoryApp = CloudInventoryApp;
})();
