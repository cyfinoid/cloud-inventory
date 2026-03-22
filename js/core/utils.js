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

  window.Utils = {
    notify: notify,
    showLoading: showLoading,
    hideLoading: hideLoading,
    formatDuration: formatDuration,
    formatNumber: formatNumber,
    downloadFile: downloadFile,
    debounce: debounce,
    sanitizeHTML: sanitizeHTML
  };
})();
