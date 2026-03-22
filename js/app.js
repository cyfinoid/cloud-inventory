(function () {
  'use strict';

  var THEME_KEY = 'cloud-inventory-theme';

  function CloudInventoryApp() {
    this.scanner = null;
    this.connectionOk = false;
    this.lastResults = null;
    this.els = {};
  }

  CloudInventoryApp.prototype.init = function () {
    this.cacheElements();
    this.loadTheme();
    this.setupEventListeners();
  };

  CloudInventoryApp.prototype.cacheElements = function () {
    this.els.form = document.getElementById('aws-form');
    this.els.accessKey = document.getElementById('aws-access-key');
    this.els.secretKey = document.getElementById('aws-secret-key');
    this.els.sessionToken = document.getElementById('aws-session-token');
    this.els.btnTest = document.getElementById('btn-test-connection');
    this.els.btnScan = document.getElementById('btn-start-scan');
    this.els.connectionStatus = document.getElementById('connection-status');
    this.els.appError = document.getElementById('app-error');
    this.els.resultsSection = document.getElementById('scan-results');
    this.els.resultsTree = document.getElementById('results-tree');
    this.els.resultsPlaceholder = document.getElementById('results-placeholder');
    this.els.btnClear = document.getElementById('btn-clear-results');
    this.els.themeToggle = document.getElementById('theme-toggle');
    this.els.overlay = document.getElementById('loadingOverlay');
    this.els.progressFill = document.getElementById('progress-fill');
    this.els.progressCurrent = document.getElementById('progress-current');
    this.els.progressTotal = document.getElementById('progress-total');
    this.els.progressPct = document.getElementById('progress-percentage');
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

  CloudInventoryApp.prototype.getCredentials = function () {
    return {
      accessKeyId: (this.els.accessKey && this.els.accessKey.value.trim()) || '',
      secretAccessKey: (this.els.secretKey && this.els.secretKey.value) || '',
      sessionToken: (this.els.sessionToken && this.els.sessionToken.value.trim()) || ''
    };
  };

  CloudInventoryApp.prototype.getScanner = function () {
    if (!this.scanner) {
      this.scanner = new window.AWSScanner();
    }
    return this.scanner;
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

  CloudInventoryApp.prototype.renderConnectionStatus = function (info) {
    if (!this.els.connectionStatus) {
      return;
    }
    this.els.connectionStatus.classList.remove('hidden');
    this.els.connectionStatus.classList.add('success');
    this.els.connectionStatus.innerHTML =
      '<strong>Connected</strong>' +
      '<p class="mono">Account: ' +
      window.Utils.sanitizeHTML(info.accountId) +
      '</p>' +
      '<p class="mono">ARN: ' +
      window.Utils.sanitizeHTML(info.arn) +
      '</p>';
  };

  CloudInventoryApp.prototype.clearConnectionStatus = function () {
    this.connectionOk = false;
    if (this.els.btnScan) {
      this.els.btnScan.disabled = true;
    }
    if (this.els.connectionStatus) {
      this.els.connectionStatus.classList.add('hidden');
      this.els.connectionStatus.classList.remove('success');
      this.els.connectionStatus.innerHTML = '';
    }
  };

  CloudInventoryApp.prototype.setupEventListeners = function () {
    var self = this;

    if (this.els.themeToggle) {
      this.els.themeToggle.addEventListener('click', function () {
        self.toggleTheme();
      });
    }

    if (this.els.btnTest) {
      this.els.btnTest.addEventListener('click', function () {
        self.runTestConnection();
      });
    }

    if (this.els.form) {
      this.els.form.addEventListener('submit', function (e) {
        e.preventDefault();
        self.startScan();
      });
    }

    ['aws-access-key', 'aws-secret-key', 'aws-session-token'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', function () {
          self.clearConnectionStatus();
          self.hideError();
        });
      }
    });

    if (this.els.btnClear) {
      this.els.btnClear.addEventListener('click', function () {
        self.clearResults();
      });
    }
  };

  CloudInventoryApp.prototype.runTestConnection = async function () {
    this.hideError();
    var creds = this.getCredentials();
    if (!creds.accessKeyId || !creds.secretAccessKey) {
      this.showError('Enter Access Key ID and Secret Access Key.');
      return;
    }

    this.els.btnTest.disabled = true;
    try {
      var scanner = this.getScanner();
      var result = await scanner.testConnection(creds);
      if (result.success) {
        this.connectionOk = true;
        this.renderConnectionStatus(result.accountInfo);
        if (this.els.btnScan) {
          this.els.btnScan.disabled = false;
        }
        window.Utils.notify('Connection successful.', 'success');
      } else {
        this.clearConnectionStatus();
        this.showError(result.error || 'Connection failed.');
      }
    } catch (e) {
      this.clearConnectionStatus();
      this.showError(e.message || String(e));
    } finally {
      this.els.btnTest.disabled = false;
    }
  };

  CloudInventoryApp.prototype.initScanProgress = function (total) {
    if (this.els.progressTotal) {
      this.els.progressTotal.textContent = String(total);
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
      this.els.currentServiceStatus.textContent = 'Initializing scan';
    }
    if (this.els.scanStatusTitle) {
      this.els.scanStatusTitle.textContent = 'Scanning…';
    }
    if (this.els.scanStatusMessage) {
      this.els.scanStatusMessage.textContent = 'Enumerating AWS services across regions…';
    }
  };

  CloudInventoryApp.prototype.updateProgress = function (data) {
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
    if (this.scanner && this.scanner.results) {
      var rkeys = Object.keys(this.scanner.results);
      for (var j = 0; j < rkeys.length; j++) {
        var r = this.scanner.results[rkeys[j]];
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
        'Finished ' + completed + ' / ' + total + ' services';
    }
  };

  CloudInventoryApp.prototype.startScan = async function () {
    this.hideError();
    if (!this.connectionOk) {
      this.showError('Test connection first.');
      return;
    }
    var creds = this.getCredentials();
    if (!creds.accessKeyId || !creds.secretAccessKey) {
      this.showError('Enter credentials.');
      return;
    }

    var catalog = window.AWS_SERVICES;
    var total = Object.keys(catalog).length;
    this.initScanProgress(total);
    window.Utils.showLoading();

    var scanner = this.getScanner();
    var self = this;
    scanner.onProgress = function (payload) {
      self.updateProgress(payload);
    };

    try {
      var results = await scanner.scan(creds);
      this.lastResults = results;
      this.displayResults(results);
      window.Utils.notify('Scan complete.', 'success');
    } catch (e) {
      this.showError(e.message || String(e));
    } finally {
      window.Utils.hideLoading();
    }
  };

  CloudInventoryApp.prototype.clearResults = function () {
    this.lastResults = null;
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
  };

  CloudInventoryApp.prototype.displayResults = function (results) {
    if (!this.els.resultsTree || !this.els.resultsPlaceholder) {
      return;
    }
    this.els.resultsPlaceholder.classList.add('hidden');
    this.els.resultsTree.classList.remove('hidden');
    if (this.els.btnClear) {
      this.els.btnClear.classList.remove('hidden');
    }
    this.els.resultsTree.innerHTML = '';

    var metaKeys = { account_info: true, scan_timing: true };
    var keys = Object.keys(results).filter(function (k) {
      return !metaKeys[k];
    });

    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      this.els.resultsTree.appendChild(this.renderServiceCard(key, results[key]));
    }

    if (results.account_info || results.scan_timing) {
      var summary = document.createElement('div');
      summary.className = 'result-card';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-card-header';
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML =
        '<span class="result-card-title">Scan summary</span>' +
        '<span class="result-card-meta">Account / timing</span>';
      var body = document.createElement('div');
      body.className = 'result-card-body hidden';
      var pre = document.createElement('pre');
      pre.textContent = JSON.stringify(
        {
          account_info: results.account_info,
          scan_timing: results.scan_timing
        },
        null,
        2
      );
      body.appendChild(pre);
      btn.addEventListener('click', function () {
        body.classList.toggle('hidden');
        btn.setAttribute('aria-expanded', String(!body.classList.contains('hidden')));
      });
      summary.appendChild(btn);
      summary.appendChild(body);
      this.els.resultsTree.insertBefore(summary, this.els.resultsTree.firstChild);
    }
  };

  CloudInventoryApp.prototype.renderServiceCard = function (key, data) {
    var card = document.createElement('div');
    card.className = 'result-card';

    var title = (data && data.name) || key;
    var hasError = !!(data && data.error);
    var errCount = data && data.errors && data.errors.length ? data.errors.length : 0;
    var totalRes = data && typeof data.totalResources === 'number' ? data.totalResources : 0;

    var header = document.createElement('button');
    header.type = 'button';
    header.className = 'result-card-header';
    header.setAttribute('aria-expanded', 'false');

    var badgeClass = hasError || errCount ? 'badge badge-err' : 'badge badge-ok';
    var badgeText = hasError || errCount ? 'Issues' : 'OK';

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
    var pre = document.createElement('pre');
    if (data && data.error) {
      pre.textContent = data.error;
    } else {
      try {
        pre.textContent = JSON.stringify(data, null, 2);
      } catch (e) {
        pre.textContent = String(data);
      }
    }
    body.appendChild(pre);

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
