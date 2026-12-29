/* GSAT.EXE — countdown.js
 * 倒數計算：每次都以「目標時間 − 裝置目前時間」重新計算，不做累減，
 * 因此重新整理、瀏覽器休眠或切換分頁後都會自動校正。
 */
(function (root) {
  'use strict';

  var MINUTE = 60 * 1000;
  var DAY_MIN = 24 * 60;

  /** 取得某時區在某時刻相對 UTC 的位移（毫秒）。 */
  function tzOffsetMs(epochMs, timeZone) {
    var dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    var p = {};
    dtf.formatToParts(new Date(epochMs)).forEach(function (x) { p[x.type] = x.value; });
    var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return asUTC - Math.floor(epochMs / 1000) * 1000;
  }

  /**
   * 解析設定檔中的目標時間。
   * - 字串本身帶 Z 或 ±hh:mm 時，直接採用。
   * - 否則視為 timeZone 的當地時間（例如 "2027-01-22T09:20" + Asia/Taipei）。
   */
  function parseTarget(str, timeZone) {
    if (typeof str !== 'string') return NaN;
    var s = str.trim();
    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) return Date.parse(s);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!m) return NaN;
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    var tz = timeZone || 'Asia/Taipei';
    var off = tzOffsetMs(guess, tz);
    var t = guess - off;
    var off2 = tzOffsetMs(t, tz);           // 處理日光節約時間邊界
    if (off2 !== off) t = guess - off2;
    return t;
  }

  /** 剩餘時間：以分鐘為最小單位，不足一分鐘向上取整；結束後不會出現負數。 */
  function computeRemaining(targetMs, nowMs) {
    var msLeft = targetMs - nowMs;
    if (!(msLeft > 0)) {
      return { ended: true, msLeft: 0, totalMinutes: 0, days: 0, hours: 0, minutes: 0 };
    }
    var total = Math.ceil(msLeft / MINUTE);
    return {
      ended: false,
      msLeft: msLeft,
      totalMinutes: total,
      days: Math.floor(total / DAY_MIN),
      hours: Math.floor((total % DAY_MIN) / 60),
      minutes: total % 60
    };
  }

  /**
   * 倒數階段（依規格書 3.4）：
   *   > 100 天          SYSTEM READY
   *   31 ～ 100 天      STUDY MODE
   *   8 ～ 30 天        WARNING: EXAM APPROACHING
   *   2 ～ 7 天（≥48h） FINAL STAGE
   *   < 48 小時         FINAL COUNTDOWN
   *   結束              MISSION START
   * 「天」以顯示中的天數（整天）判斷，與畫面一致。
   */
  function getStage(rem) {
    if (rem.ended) return { code: 'mission', label: 'MISSION START', level: 'normal' };
    if (rem.msLeft < 48 * 60 * MINUTE) return { code: 'final-countdown', label: 'FINAL COUNTDOWN', level: 'urgent' };
    var d = rem.days;
    if (d > 100) return { code: 'ready', label: 'SYSTEM READY', level: 'normal' };
    if (d >= 31) return { code: 'study', label: 'STUDY MODE', level: 'normal' };
    if (d >= 8) return { code: 'warning', label: 'WARNING: EXAM APPROACHING', level: 'warn' };
    return { code: 'final-stage', label: 'FINAL STAGE', level: 'warn' };
  }

  /**
   * 倒數控制器：每秒重新計算，僅在顯示內容改變時呼叫 onChange。
   * 分頁恢復顯示、視窗取得焦點、從 bfcache 返回時立即校正。
   */
  function createCountdown(opts) {
    var targetMs = opts.targetMs;
    var onChange = opts.onChange;
    var now = opts.now || function () { return Date.now(); };
    var lastKey = null;
    var timer = null;

    function tick(force) {
      var rem = computeRemaining(targetMs, now());
      var stage = getStage(rem);
      var key = rem.ended ? 'ended' : rem.days + '|' + rem.hours + '|' + rem.minutes + '|' + stage.code;
      if (force === true || key !== lastKey) {
        lastKey = key;
        onChange(rem, stage);
      }
    }
    function onWake() { tick(); }

    return {
      start: function () {
        tick(true);
        if (timer) clearInterval(timer);
        timer = setInterval(tick, 1000);
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', onWake);
          window.addEventListener('focus', onWake);
          window.addEventListener('pageshow', onWake);
        }
      },
      stop: function () {
        if (timer) clearInterval(timer);
        timer = null;
      },
      tick: tick
    };
  }

  var api = {
    tzOffsetMs: tzOffsetMs,
    parseTarget: parseTarget,
    computeRemaining: computeRemaining,
    getStage: getStage,
    createCountdown: createCountdown
  };
  root.GSAT = root.GSAT || {};
  root.GSAT.Countdown = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
