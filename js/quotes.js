/* GSAT.EXE — quotes.js
 * 語錄輪播：洗牌袋（一輪播完前不重複）＋ 淡出／打字機動畫 ＋ 倒數進度條 ＋ 自動縮字。
 */
(function (root) {
  'use strict';

  /** 0 ≤ r < 1 的亂數；優先使用 crypto，讓每台電腦各自獨立隨機。 */
  function defaultRandom() {
    var c = root.crypto;
    if (c && c.getRandomValues) {
      var a = new Uint32Array(1);
      c.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }

  function shuffled(arr, random) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /**
   * 洗牌袋：
   * - shuffle=true：每輪隨機排列，一輪播完才重洗；新一輪第一則不會與上一則相同。
   * - shuffle=false：依資料順序播放，但起點隨機。
   */
  function ShuffleBag(items, opts) {
    opts = opts || {};
    this.items = items.slice();
    this.shuffle = opts.shuffle !== false;
    this.random = opts.random || defaultRandom;
    this.bag = [];
    this.last = null;
    this.seqIndex = Math.floor(this.random() * Math.max(1, this.items.length));
  }
  ShuffleBag.prototype.next = function () {
    var n = this.items.length;
    if (n === 0) return null;
    var item;
    if (!this.shuffle) {
      item = this.items[this.seqIndex % n];
      this.seqIndex = (this.seqIndex + 1) % n;
    } else {
      if (this.bag.length === 0) {
        this.bag = shuffled(this.items, this.random);
        if (n > 1 && this.bag[this.bag.length - 1] === this.last) {
          // bag 從尾端取出；避免跨輪連續重複
          var k = Math.floor(this.random() * (n - 1));
          var t = this.bag[n - 1]; this.bag[n - 1] = this.bag[k]; this.bag[k] = t;
        }
      }
      item = this.bag.pop();
    }
    this.last = item;
    return item;
  };
  ShuffleBag.prototype.setShuffle = function (on) {
    this.shuffle = !!on;
    this.bag = [];
  };

  /* ---------------- DOM 輪播器 ---------------- */

  var FADE_MS = 220;
  var TYPE_MAX_MS = 1800; // 規格：打字動畫不得超過 2 秒
  var TYPE_CHAR_MS = 45;

  function QuoteRotator(opts) {
    this.bag = opts.bag;
    this.categories = opts.categories || {};
    this.el = opts.elements; // { box, text, typed, rest, meta, file, progress, paused }
    this.interval = opts.interval || 15000;
    this.typing = opts.typing !== false;
    this.reducedMotion = !!opts.reducedMotion;
    this.onShow = opts.onShow || function () {};
    this.current = null;
    this.paused = false;
    this.deadline = 0;
    this.remaining = this.interval;
    this.cycleTimer = null;
    this.fadeTimer = null;
    this.typeTimer = null;
    this.fitFrame = null;
    this.fontPx = 0;
  }

  QuoteRotator.prototype.start = function () {
    this.next();
  };

  QuoteRotator.prototype._clearTimers = function () {
    clearTimeout(this.cycleTimer); this.cycleTimer = null;
    clearTimeout(this.fadeTimer); this.fadeTimer = null;
    clearTimeout(this.typeTimer); this.typeTimer = null;
  };

  /** 切換到下一則（自動或按 Space）。 */
  QuoteRotator.prototype.next = function () {
    var q = this.bag.next();
    if (!q) return;
    this._clearTimers();
    var self = this;
    var animate = !this.reducedMotion && this.current !== null;
    if (animate) {
      this.el.text.classList.add('is-fading');
      this.fadeTimer = setTimeout(function () { self._render(q); }, FADE_MS);
    } else {
      this._render(q);
    }
    this._restartCycle();
  };

  QuoteRotator.prototype._render = function (q) {
    this.current = q;
    var el = this.el;
    var chars = Array.from(q.text);
    if (el.file) el.file.textContent = 'quote_' + q.id + '.txt';
    if (el.meta) el.meta.textContent = '[' + (this.categories[q.category] || q.category) + '] #' + q.id;
    // 先放入完整文字以計算字級，排版在打字過程中不會跳動
    el.typed.textContent = '';
    el.rest.textContent = q.text;
    this.fit();
    el.text.classList.remove('is-fading');
    el.text.setAttribute('aria-label', q.text);
    this.onShow(q);

    if (!this.typing || this.reducedMotion) {
      el.typed.textContent = q.text;
      el.rest.textContent = '';
      el.text.classList.add('is-done');
      return;
    }
    el.text.classList.remove('is-done');
    var duration = Math.min(TYPE_MAX_MS, chars.length * TYPE_CHAR_MS);
    var t0 = Date.now();
    var self = this;
    var shown = 0;
    (function step() {
      var i = Math.min(chars.length, Math.ceil((Date.now() - t0) / duration * chars.length));
      if (i !== shown) {
        shown = i;
        el.typed.textContent = chars.slice(0, i).join('');
        el.rest.textContent = chars.slice(i).join('');
      }
      if (i < chars.length) {
        self.typeTimer = setTimeout(step, 33);
      } else {
        self.typeTimer = null;
        el.text.classList.add('is-done');
      }
    })();
  };

  /** 依容器大小以二分搜尋找出不會溢出的最大字級。 */
  QuoteRotator.prototype.fit = function () {
    var box = this.el.box, text = this.el.text;
    var w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    var hi = Math.max(14, Math.min(h * 0.24, w * 0.085));
    var lo = Math.min(12, hi);
    text.style.fontSize = hi + 'px';
    if (text.scrollHeight <= h && text.scrollWidth <= w) { this.fontPx = hi; return; }
    for (var n = 0; n < 12 && hi - lo > 0.5; n++) {
      var mid = (hi + lo) / 2;
      text.style.fontSize = mid + 'px';
      if (text.scrollHeight <= h && text.scrollWidth <= w) lo = mid; else hi = mid;
    }
    this.fontPx = lo;
    text.style.fontSize = lo + 'px';
  };

  /** 以完整文字重新計算字級（視窗大小改變時）。 */
  QuoteRotator.prototype.refit = function () {
    if (!this.current) return;
    var el = this.el;
    var typed = el.typed.textContent, rest = el.rest.textContent;
    this.fit();
    el.typed.textContent = typed; el.rest.textContent = rest;
  };

  QuoteRotator.prototype._restartCycle = function () {
    this.remaining = this.interval;
    this._restartProgress();
    if (this.paused) {
      this._setProgressPaused(true);
    } else {
      this._arm(this.interval);
    }
  };

  QuoteRotator.prototype._arm = function (ms) {
    var self = this;
    clearTimeout(this.cycleTimer);
    this.deadline = Date.now() + ms;
    this.cycleTimer = setTimeout(function () { self.next(); }, ms);
  };

  QuoteRotator.prototype._restartProgress = function () {
    var p = this.el.progress;
    p.style.animation = 'none';
    void p.offsetWidth; // 重新觸發動畫
    p.style.animation = 'gsat-progress ' + this.interval + 'ms linear forwards';
    p.style.animationPlayState = 'running';
  };

  QuoteRotator.prototype._setProgressPaused = function (on) {
    this.el.progress.style.animationPlayState = on ? 'paused' : 'running';
  };

  QuoteRotator.prototype.pause = function () {
    if (this.paused) return;
    this.paused = true;
    this.remaining = Math.max(0, this.deadline - Date.now());
    clearTimeout(this.cycleTimer); this.cycleTimer = null;
    this._setProgressPaused(true);
    this.el.paused.hidden = false;
  };

  QuoteRotator.prototype.resume = function () {
    if (!this.paused) return;
    this.paused = false;
    this.el.paused.hidden = true;
    this._setProgressPaused(false);
    this._arm(this.remaining);
  };

  QuoteRotator.prototype.togglePause = function () {
    if (this.paused) this.resume(); else this.pause();
    return this.paused;
  };

  QuoteRotator.prototype.setInterval = function (ms) {
    if (ms === this.interval) return;
    this.interval = ms;
    this._restartCycle();
  };

  QuoteRotator.prototype.setTyping = function (on) {
    this.typing = !!on;
    if (!this.typing && this.current) {
      clearTimeout(this.typeTimer); this.typeTimer = null;
      this.el.typed.textContent = this.current.text;
      this.el.rest.textContent = '';
      this.el.text.classList.add('is-done');
    }
  };

  /** 分頁從背景回來時：若早已超過切換時間就直接換下一則。 */
  QuoteRotator.prototype.wake = function () {
    if (!this.paused && this.current && Date.now() >= this.deadline) this.next();
  };

  var api = { ShuffleBag: ShuffleBag, QuoteRotator: QuoteRotator, shuffled: shuffled };
  root.GSAT = root.GSAT || {};
  root.GSAT.Quotes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
