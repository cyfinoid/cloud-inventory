(function () {
  'use strict';

  function ensureToastContainer() {
    var id = 'ci-toast-container';
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'ci-toast-container';
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  function notify(message, type) {
    type = type || 'info';
    var container = ensureToastContainer();
    var toast = document.createElement('div');
    toast.className = 'ci-toast ' + type;
    toast.textContent = message;
    container.appendChild(toast);
    var ms = type === 'error' ? 6000 : 4000;
    setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, ms);
  }

  function showLoading() {
    var overlay = document.getElementById('loadingOverlay');
    if (overlay) {
      overlay.classList.remove('hidden');
      overlay.setAttribute('aria-hidden', 'false');
    }
  }

  function hideLoading() {
    var overlay = document.getElementById('loadingOverlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.setAttribute('aria-hidden', 'true');
    }
  }

  /** Wall-clock style for live timers: m:ss or h:mm:ss */
  function formatElapsedClock(totalSeconds) {
    if (totalSeconds == null || totalSeconds < 0) {
      totalSeconds = 0;
    }
    var s = Math.floor(totalSeconds);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var mm = String(m);
    var rr = String(r);
    if (r < 10) {
      rr = '0' + r;
    }
    if (h > 0) {
      if (m < 10) {
        mm = '0' + m;
      }
      return h + ':' + mm + ':' + rr;
    }
    return mm + ':' + rr;
  }

  function formatDuration(ms) {
    if (ms == null || ms < 0) {
      return '0s';
    }
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    var h = Math.floor(m / 60);
    s = s % 60;
    m = m % 60;
    var parts = [];
    if (h > 0) {
      parts.push(h + 'h');
    }
    if (m > 0) {
      parts.push(m + 'm');
    }
    if (s > 0 || parts.length === 0) {
      parts.push(s + 's');
    }
    return parts.join(' ');
  }

  function formatNumber(n) {
    if (typeof n !== 'number' || isNaN(n)) {
      return String(n);
    }
    return n.toLocaleString();
  }

  function downloadFile(content, filename, mimeType) {
    mimeType = mimeType || 'application/octet-stream';
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var ctx = this;
      var args = arguments;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(ctx, args);
      }, ms);
    };
  }

  function sanitizeHTML(str) {
    if (str == null) {
      return '';
    }
    var div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }

  var STORAGE_PREFIX = 'cloud-inventory-scan-';

  function storageKey(provider) {
    return STORAGE_PREFIX + (provider || 'unknown');
  }

  /**
   * Persist last scan JSON (results only — never credentials).
   */
  function saveScanResults(provider, results) {
    try {
      var payload = {
        provider: provider,
        savedAt: new Date().toISOString(),
        data: results
      };
      localStorage.setItem(storageKey(provider), JSON.stringify(payload));
      return true;
    } catch (e) {
      console.warn('saveScanResults failed', e);
      return false;
    }
  }

  function loadScanResults(provider) {
    try {
      var raw = localStorage.getItem(storageKey(provider));
      if (!raw) {
        return null;
      }
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function hasSavedScan(provider) {
    return !!localStorage.getItem(storageKey(provider));
  }

  function clearSavedScan(provider) {
    try {
      localStorage.removeItem(storageKey(provider));
    } catch (e) {
      /* ignore */
    }
  }

  function escapeCsvCell(val) {
    var s = val == null ? '' : String(val);
    if (/[",\n\r]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  /**
   * Summary CSV: one row per top-level section with counts (Phase 2 export).
   */
  function resultsToCsv(provider, results) {
    var rows = [];
    rows.push(['provider', 'section', 'display_name', 'resource_count', 'notes'].map(escapeCsvCell).join(','));
    if (!results || typeof results !== 'object') {
      return rows.join('\n');
    }
    var skip = {
      provider: true,
      cors_note: true
    };
    var keys = Object.keys(results);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (skip[k]) {
        continue;
      }
      if (k === 'scan_timing') {
        var st = results.scan_timing;
        var dur = st && (st.formattedDuration != null ? st.formattedDuration : st.totalDuration);
        rows.push(
          [provider, 'scan_timing', 'duration', dur != null ? dur : '', ''].map(escapeCsvCell).join(',')
        );
        continue;
      }
      var v = results[k];
      if (!v || typeof v !== 'object') {
        rows.push([provider, k, '', '', JSON.stringify(v)].map(escapeCsvCell).join(','));
        continue;
      }
      var display = v.name || k;
      var cnt =
        typeof v.totalResources === 'number'
          ? v.totalResources
          : v.items && Array.isArray(v.items)
            ? v.items.length
            : '';
      var note = v.error || '';
      rows.push([provider, k, display, cnt, note].map(escapeCsvCell).join(','));
    }
    return rows.join('\n');
  }

  window.Utils = {
    notify: notify,
    showLoading: showLoading,
    hideLoading: hideLoading,
    formatElapsedClock: formatElapsedClock,
    formatDuration: formatDuration,
    formatNumber: formatNumber,
    downloadFile: downloadFile,
    debounce: debounce,
    sanitizeHTML: sanitizeHTML,
    saveScanResults: saveScanResults,
    loadScanResults: loadScanResults,
    hasSavedScan: hasSavedScan,
    clearSavedScan: clearSavedScan,
    resultsToCsv: resultsToCsv
  };
})();
