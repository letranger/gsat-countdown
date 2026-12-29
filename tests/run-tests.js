// 基本功能測試：node tests/run-tests.js
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const C = require('../js/countdown.js');
const Q = require('../js/quotes.js');

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; console.log('  FAIL  ' + name + '\n        ' + e.message); }
}
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const config = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/config.json'), 'utf8'));
const db = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/quotes.json'), 'utf8'));
const T = C.parseTarget(config.targetDate, config.timezone);

console.log('[countdown]');
test('targetDate 解讀為台北時間 2027-01-22 09:20（= 01:20Z）', () => {
  assert.strictEqual(new Date(T).toISOString(), '2027-01-22T01:20:00.000Z');
});
test('帶時區位移的字串直接採用', () => {
  assert.strictEqual(C.parseTarget('2027-01-22T09:20:00+08:00'), T);
});
test('格式錯誤回傳 NaN', () => {
  assert.ok(Number.isNaN(C.parseTarget('待確認', 'Asia/Taipei')));
});
test('天/時/分計算正確', () => {
  const r = C.computeRemaining(T, T - (3 * DAY + 4 * HOUR + 5 * MIN));
  assert.deepStrictEqual([r.days, r.hours, r.minutes], [3, 4, 5]);
});
test('不足一分鐘向上取整（剩 1 秒 → 1 分）', () => {
  const r = C.computeRemaining(T, T - 1000);
  assert.deepStrictEqual([r.ended, r.days, r.hours, r.minutes], [false, 0, 0, 1]);
});
test('剩 59 分 1 秒 → 顯示 1 小時 0 分', () => {
  const r = C.computeRemaining(T, T - (59 * MIN + 1000));
  assert.deepStrictEqual([r.hours, r.minutes], [1, 0]);
});
test('到點與超過後為 ended，且無負數', () => {
  for (const d of [0, 1, MIN, 30 * DAY]) {
    const r = C.computeRemaining(T, T + d);
    assert.strictEqual(r.ended, true);
    assert.ok(r.days === 0 && r.hours === 0 && r.minutes === 0);
  }
});
test('以裝置時間重新計算（重新整理後結果相同）', () => {
  const now = T - 12345678;
  assert.deepStrictEqual(C.computeRemaining(T, now), C.computeRemaining(T, now));
});
test('2026-12-10 10:00 台北 → 42 天 23 小時 20 分', () => {
  const now = C.parseTarget('2026-12-10T10:00', 'Asia/Taipei');
  const r = C.computeRemaining(T, now);
  assert.deepStrictEqual([r.days, r.hours, r.minutes], [42, 23, 20]);
});

console.log('[stages]');
const stageAt = (ms) => C.getStage(C.computeRemaining(T, T - ms)).label;
test('101 天 → SYSTEM READY', () => assert.strictEqual(stageAt(101 * DAY), 'SYSTEM READY'));
test('100 天 → STUDY MODE', () => assert.strictEqual(stageAt(100 * DAY), 'STUDY MODE'));
test('31 天 → STUDY MODE', () => assert.strictEqual(stageAt(31 * DAY), 'STUDY MODE'));
test('30 天 → WARNING', () => assert.strictEqual(stageAt(30 * DAY), 'WARNING: EXAM APPROACHING'));
test('8 天 → WARNING', () => assert.strictEqual(stageAt(8 * DAY), 'WARNING: EXAM APPROACHING'));
test('7 天 → FINAL STAGE', () => assert.strictEqual(stageAt(7 * DAY), 'FINAL STAGE'));
test('剛好 48 小時 → FINAL STAGE', () => assert.strictEqual(stageAt(48 * HOUR), 'FINAL STAGE'));
test('47h59m → FINAL COUNTDOWN', () => assert.strictEqual(stageAt(48 * HOUR - MIN), 'FINAL COUNTDOWN'));
test('結束 → MISSION START', () => assert.strictEqual(stageAt(-1), 'MISSION START'));

console.log('[controller]');
test('只在顯示值改變時觸發 onChange', () => {
  let now = T - (2 * DAY + 30 * 1000); let calls = 0;
  const cd = C.createCountdown({ targetMs: T, now: () => now, onChange: () => calls++ });
  cd.tick(true);
  for (let i = 0; i < 25; i++) { now += 1000; cd.tick(); } // 同一分鐘內
  assert.strictEqual(calls, 1);
  now += 10 * 1000; cd.tick();                         // 跨分鐘
  assert.strictEqual(calls, 2);
});
test('模擬 24 小時連續運作：每分鐘恰好一次更新、數值連續遞減', () => {
  let now = T - 3 * DAY; const seen = [];
  const cd = C.createCountdown({ targetMs: T, now: () => now, onChange: (r) => seen.push(r.totalMinutes) });
  cd.tick(true);
  for (let s = 0; s < 24 * 3600; s++) { now += 1000; cd.tick(); }
  assert.strictEqual(seen.length, 24 * 60 + 1);
  for (let i = 1; i < seen.length; i++) assert.strictEqual(seen[i - 1] - seen[i], 1);
});
test('休眠後跳過大段時間，立即校正', () => {
  let now = T - 10 * DAY; let last;
  const cd = C.createCountdown({ targetMs: T, now: () => now, onChange: (r) => last = r });
  cd.tick(true);
  now += 3 * DAY + 5 * HOUR; cd.tick();
  assert.deepStrictEqual([last.days, last.hours, last.minutes], [6, 19, 0]);
});

console.log('[quotes]');
test('語錄至少 100 則', () => assert.ok(db.quotes.length >= 100, db.quotes.length));
test('ID 唯一、欄位完整、分類有定義', () => {
  const ids = new Set();
  for (const q of db.quotes) {
    assert.ok(q.id && q.category && q.text, JSON.stringify(q));
    assert.ok(!ids.has(q.id), 'duplicate ' + q.id); ids.add(q.id);
    assert.ok(db.categories[q.category], 'unknown category ' + q.category);
  }
});
test('五種分類皆有語錄', () => {
  const cats = new Set(db.quotes.map((q) => q.category));
  assert.strictEqual(cats.size, 5);
});
test('洗牌：一輪內不重複且涵蓋全部', () => {
  const bag = new Q.ShuffleBag(db.quotes);
  for (let round = 0; round < 5; round++) {
    const ids = new Set();
    for (let i = 0; i < db.quotes.length; i++) ids.add(bag.next().id);
    assert.strictEqual(ids.size, db.quotes.length);
  }
});
test('洗牌：跨輪不連續重複（1000 輪）', () => {
  const bag = new Q.ShuffleBag([1, 2, 3]);
  let prev = bag.next();
  for (let i = 0; i < 3000; i++) { const x = bag.next(); assert.notStrictEqual(x, prev); prev = x; }
});
test('起始語錄隨機（200 次開啟至少出現 50 種起點）', () => {
  const starts = new Set();
  for (let i = 0; i < 200; i++) starts.add(new Q.ShuffleBag(db.quotes).next().id);
  assert.ok(starts.size >= 50, starts.size);
});
test('shuffle=false 時依序播放、起點隨機', () => {
  const bag = new Q.ShuffleBag([1, 2, 3, 4], { shuffle: false, random: () => 0.5 });
  assert.deepStrictEqual([bag.next(), bag.next(), bag.next(), bag.next(), bag.next()], [3, 4, 1, 2, 3]);
});

console.log('[config]');
test('config 欄位齊全', () => {
  for (const k of ['examName', 'examYear', 'targetDate', 'timezone', 'quoteInterval', 'shuffleQuotes', 'crtEffect', 'typingEffect', 'soundEnabled'])
    assert.ok(k in config, k);
  assert.strictEqual(config.quoteInterval, 15000);
  assert.strictEqual(config.timezone, 'Asia/Taipei');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
