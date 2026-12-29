/* GSAT.EXE — app.js
 * 主程式：載入設定與語錄 → 啟動倒數、語錄輪播、狀態列、快捷鍵。
 */
(function () {
  'use strict';

  var VERSION = 'v1.0';
  var G = window.GSAT;
  var $ = function (sel) { return document.querySelector(sel); };
  var reducedMotionMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  /* ---------- 資料載入 ---------- */

  // 資料來源優先順序：
  //  1. window.GSAT_EMBEDDED：單檔離線版（build 工具內嵌）
  //  2. data/config.json、data/quotes.json：經網頁伺服器開啟時（修改 JSON 立即生效）
  //  3. window.GSAT_DATA_SNAPSHOT（data/data.js）：直接雙擊 index.html 時，瀏覽器會擋 JSON 讀取，改用此快照
  function loadData() {
    if (window.GSAT_EMBEDDED) return Promise.resolve(window.GSAT_EMBEDDED);
    function getJSON(url) {
      return fetch(url, { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
        return r.json();
      });
    }
    var viaFetch = location.protocol === 'file:'
      ? Promise.reject(new Error('file:// 無法讀取 JSON'))
      : Promise.all([getJSON('data/config.json'), getJSON('data/quotes.json')])
          .then(function (res) { return { config: res[0], quotes: res[1] }; });
    return viaFetch.catch(function (err) {
      if (window.GSAT_DATA_SNAPSHOT) return window.GSAT_DATA_SNAPSHOT;
      throw err;
    });
  }

  function validQuotes(db) {
    var seen = {};
    return (db.quotes || []).filter(function (q) {
      if (!q || typeof q.text !== 'string' || !q.text.trim() || seen[q.id]) return false;
      seen[q.id] = true;
      return true;
    });
  }

  /* ---------- 共用格式 ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function makeDateFormatter(tz) {
    var dtf = new Intl.DateTimeFormat('zh-TW', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
      hour: '2-digit', minute: '2-digit'
    });
    return function (ms) {
      var p = {};
      dtf.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
      return p.year + '-' + p.month + '-' + p.day + ' (' + p.weekday.replace('週', '') + ') ' + p.hour + ':' + p.minute;
    };
  }

  function utcLabel(ms, tz) {
    var off = G.Countdown.tzOffsetMs(ms, tz) / 60000;
    var sign = off >= 0 ? '+' : '-';
    off = Math.abs(off);
    return 'UTC' + sign + Math.floor(off / 60) + (off % 60 ? ':' + pad2(off % 60) : '');
  }

  /* ---------- 錯誤畫面 ---------- */

  function showFatal(msg) {
    document.body.classList.add('is-error');
    $('#cd-lead').textContent = 'FATAL ERROR';
    $('#cd-days').textContent = 'ERR';
    document.querySelector('.cd-hm').hidden = true;
    document.querySelector('.cd-days .unit').hidden = true;
    $('#cd-stage').textContent = '> ' + msg;
    $('#quote-typed').textContent = '無法載入資料檔。請確認 data/ 資料夾完整（含 data.js），或改用 dist/gsat-offline.html 單檔離線版。';
    $('#quote-rest').textContent = '';
  }

  /* ---------- 主程式 ---------- */

  function init(data) {
    var config = data.config || {};
    var tz = config.timezone || 'Asia/Taipei';
    var targetMs = G.Countdown.parseTarget(config.targetDate, tz);
    if (!isFinite(targetMs)) {
      showFatal('config.json 的 targetDate 格式錯誤：' + config.targetDate);
      return;
    }
    var quotes = validQuotes(data.quotes || {});
    var categories = (data.quotes && data.quotes.categories) || {};
    var fmtDate = makeDateFormatter(tz);
    var examLabel = (config.examYear ? config.examYear + ' ' : '') + '學測';

    document.title = 'GSAT.EXE — ' + examLabel + '倒數';
    $('#cd-lead').textContent = '距離 ' + examLabel + '還有';
    $('#cd-target').textContent = 'TARGET: ' + fmtDate(targetMs) + ' ' + utcLabel(targetMs, tz);
    $('#cd-prompt').textContent = 'countdown --exam ' + (config.examYear || '') ;
    $('#ver').textContent = 'GSAT.EXE ' + VERSION + ' // ' + (config.examName || '') ;
    $('#sys-quotes').textContent = 'QUOTES.DB: ' + quotes.length + ' LOADED';

    /* --- 測試用：網址加上 ?simulate=2027-01-21T10:00 可模擬當時的畫面（不影響一般使用） --- */
    var now = function () { return Date.now(); };
    var simParam = new URLSearchParams(location.search).get('simulate');
    if (simParam) {
      var simStart = G.Countdown.parseTarget(simParam, tz);
      if (isFinite(simStart)) {
        var realStart = Date.now();
        now = function () { return simStart + (Date.now() - realStart); };
        document.body.classList.add('is-simulated');
      }
    }

    /* --- 倒數 --- */
    var els = {
      days: $('#cd-days'), hours: $('#cd-hours'), mins: $('#cd-mins'),
      stage: $('#cd-stage'), badge: $('#stage-badge'),
      running: $('#cd-running'), ended: $('#cd-ended')
    };
    var countdown = G.Countdown.createCountdown({
      targetMs: targetMs,
      now: now,
      onChange: function (rem, stage) {
        document.body.dataset.level = stage.level;
        document.body.dataset.stage = stage.code;
        els.badge.textContent = stage.label;
        if (rem.ended) {
          els.running.hidden = true;
          els.ended.hidden = false;
          return;
        }
        els.running.hidden = false;
        els.ended.hidden = true;
        els.days.textContent = String(rem.days);
        els.days.dataset.digits = String(rem.days).length;
        els.hours.textContent = pad2(rem.hours);
        els.mins.textContent = pad2(rem.minutes);
        els.stage.textContent = '> ' + stage.label;
      }
    });
    countdown.start();

    /* --- 時鐘（以分鐘為單位更新） --- */
    var clockEl = $('#clock');
    var lastClock = '';
    function updateClock() {
      var s = fmtDate(now()) + (simParam ? ' [SIM]' : '');
      if (s !== lastClock) { lastClock = s; clockEl.textContent = s; }
    }
    updateClock();
    setInterval(updateClock, 1000);

    /* --- 狀態訊息輪播（純裝飾） --- */
    var statusEl = $('#status-msg');
    var statusBag = new G.Quotes.ShuffleBag(
      (config.statusMessages && config.statusMessages.length) ? config.statusMessages : ['STATUS: STUDYING...'],
      { shuffle: true }
    );
    function nextStatus() { statusEl.textContent = statusBag.next(); }
    nextStatus();
    setInterval(nextStatus, Math.max(3000, Number(config.statusInterval) || 9000));

    /* --- 語錄輪播與設定 --- */
    var rotator = null;
    var settings = G.Settings.createSettings(config, $('#settings'), function (s, key) {
      document.body.classList.toggle('crt', !!s.crtEffect);
      document.documentElement.style.setProperty('--brightness', String(s.brightness / 100));
      if (!rotator) return;
      if (key === 'quoteInterval' || key === 'reset') rotator.setInterval(s.quoteInterval);
      if (key === 'typingEffect' || key === 'reset') rotator.setTyping(s.typingEffect);
    });

    if (quotes.length) {
      var initial = settings.get();
      rotator = new G.Quotes.QuoteRotator({
        bag: new G.Quotes.ShuffleBag(quotes, { shuffle: config.shuffleQuotes !== false }),
        categories: categories,
        interval: initial.quoteInterval,
        typing: initial.typingEffect,
        reducedMotion: reducedMotionMQ.matches,
        elements: {
          box: $('#quote-box'), text: $('#quote-text'),
          typed: $('#quote-typed'), rest: $('#quote-rest'),
          meta: $('#quote-meta'), file: $('#quote-file'),
          progress: $('#quote-progress'), paused: $('#quote-paused')
        }
      });
      rotator.start();
      if (reducedMotionMQ.addEventListener) {
        reducedMotionMQ.addEventListener('change', function (e) { rotator.reducedMotion = e.matches; });
      }
    } else {
      $('#quote-typed').textContent = 'ERROR: QUOTES.DB IS EMPTY';
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && rotator) rotator.wake();
    });

    /* --- 視窗大小改變時重新計算語錄字級 --- */
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (rotator) rotator.refit(); }, 150);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { if (rotator) rotator.refit(); });
    }

    /* --- 快捷鍵 --- */
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var inForm = /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test((e.target && e.target.tagName) || '');
      var k = e.key;
      if (k === 'Escape') {
        if (settings.isOpen()) { settings.close(); e.preventDefault(); }
        return;
      }
      if (inForm && (k === ' ' || k === 'Enter')) return;
      switch (k.toLowerCase()) {
        case 'f':
          toggleFullscreen(); e.preventDefault(); break;
        case ' ':
          if (rotator) rotator.next(); e.preventDefault(); break;
        case 'p':
          if (rotator) rotator.togglePause(); e.preventDefault(); break;
        case 's':
          settings.toggle(); e.preventDefault(); break;
      }
    });
  }

  function toggleFullscreen() {
    var d = document, el = d.documentElement;
    var fsEl = d.fullscreenElement || d.webkitFullscreenElement;
    try {
      if (fsEl) {
        (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      } else {
        var req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (req) {
          var p = req.call(el);
          if (p && p.catch) p.catch(function () {});
        }
      }
    } catch (e) { /* 瀏覽器不支援時忽略 */ }
  }

  function boot() {
    loadData().then(init).catch(function (err) {
      showFatal(String(err && err.message || err));
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
