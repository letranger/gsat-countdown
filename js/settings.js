/* GSAT.EXE — settings.js
 * 個人設定：預設值來自 data/config.json，使用者調整後存於 localStorage（僅本機，不含個人資料）。
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'gsat-countdown.settings.v1';
  var LIMITS = { intervalMin: 5000, intervalMax: 120000, brightnessMin: 40, brightnessMax: 100 };

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function defaultsFrom(config) {
    return {
      quoteInterval: clamp(Number(config.quoteInterval) || 15000, LIMITS.intervalMin, LIMITS.intervalMax),
      crtEffect: config.crtEffect !== false,
      typingEffect: config.typingEffect !== false,
      brightness: 100
    };
  }

  function readStored() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function writeStored(obj) {
    try { root.localStorage && root.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch (e) { /* 無法儲存時忽略 */ }
  }

  function sanitize(s, d) {
    return {
      quoteInterval: clamp(Number(s.quoteInterval) || d.quoteInterval, LIMITS.intervalMin, LIMITS.intervalMax),
      crtEffect: typeof s.crtEffect === 'boolean' ? s.crtEffect : d.crtEffect,
      typingEffect: typeof s.typingEffect === 'boolean' ? s.typingEffect : d.typingEffect,
      brightness: clamp(Number(s.brightness) || d.brightness, LIMITS.brightnessMin, LIMITS.brightnessMax)
    };
  }

  /**
   * 建立設定管理器並綁定設定面板。
   * onChange(settings, changedKey) 在每次變更時呼叫（初始化時 changedKey 為 null）。
   */
  function createSettings(config, panelEl, onChange) {
    var defaults = defaultsFrom(config);
    var state = sanitize(readStored(), defaults);

    var f = {
      interval: panelEl.querySelector('#set-interval'),
      intervalOut: panelEl.querySelector('#set-interval-out'),
      crt: panelEl.querySelector('#set-crt'),
      typing: panelEl.querySelector('#set-typing'),
      brightness: panelEl.querySelector('#set-brightness'),
      brightnessOut: panelEl.querySelector('#set-brightness-out'),
      reset: panelEl.querySelector('#set-reset'),
      close: panelEl.querySelector('#set-close')
    };

    f.interval.min = LIMITS.intervalMin / 1000;
    f.interval.max = LIMITS.intervalMax / 1000;
    f.brightness.min = LIMITS.brightnessMin;
    f.brightness.max = LIMITS.brightnessMax;

    function syncForm() {
      f.interval.value = Math.round(state.quoteInterval / 1000);
      f.intervalOut.textContent = Math.round(state.quoteInterval / 1000) + ' 秒';
      f.crt.checked = state.crtEffect;
      f.typing.checked = state.typingEffect;
      f.brightness.value = state.brightness;
      f.brightnessOut.textContent = state.brightness + '%';
    }

    function set(key, value) {
      var next = Object.assign({}, state);
      next[key] = value;
      state = sanitize(next, defaults);
      writeStored(state);
      syncForm();
      onChange(state, key);
    }

    f.interval.addEventListener('input', function () { set('quoteInterval', Number(f.interval.value) * 1000); });
    f.crt.addEventListener('change', function () { set('crtEffect', f.crt.checked); });
    f.typing.addEventListener('change', function () { set('typingEffect', f.typing.checked); });
    f.brightness.addEventListener('input', function () { set('brightness', Number(f.brightness.value)); });
    f.reset.addEventListener('click', function () {
      state = Object.assign({}, defaults);
      try { root.localStorage && root.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
      syncForm();
      onChange(state, 'reset');
    });

    var lastFocus = null;
    var api = {
      get: function () { return Object.assign({}, state); },
      isOpen: function () { return !panelEl.hidden; },
      open: function () {
        lastFocus = document.activeElement;
        panelEl.hidden = false;
        f.interval.focus();
      },
      close: function () {
        panelEl.hidden = true;
        if (lastFocus && lastFocus.focus) lastFocus.focus();
        else if (document.activeElement) document.activeElement.blur();
      },
      toggle: function () { if (api.isOpen()) api.close(); else api.open(); }
    };
    f.close.addEventListener('click', api.close);

    syncForm();
    onChange(state, null);
    return api;
  }

  root.GSAT = root.GSAT || {};
  root.GSAT.Settings = { createSettings: createSettings, STORAGE_KEY: STORAGE_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
