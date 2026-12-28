'use strict';
const assert = require('assert');
const C = require('../core.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const today = C.parseDate('2026-12-29');

t('parseDate valid/invalid', () => {
  assert.strictEqual(C.fmtDate(C.parseDate('2027/1/5')), '2027-01-05');
  assert.strictEqual(C.parseDate('2027-02-30'), null);
  assert.strictEqual(C.parseDate('2027-13-01'), null);
  assert.strictEqual(C.parseDate('hello'), null);
});
t('effectiveExpiry printed only', () => {
  assert.strictEqual(C.fmtDate(C.effectiveExpiry({ expiry: '2027-03-01' })), '2027-03-01');
  assert.strictEqual(C.expirySource({ expiry: '2027-03-01' }), 'printed');
});
t('opened earlier wins', () => {
  const item = { expiry: '2027-12-01', openedDate: '2026-12-20', afterOpenDays: 90 };
  assert.strictEqual(C.fmtDate(C.effectiveExpiry(item)), '2027-03-20');
  assert.strictEqual(C.expirySource(item), 'opened');
});
t('printed earlier than opened window', () => {
  const item = { expiry: '2027-01-10', openedDate: '2026-12-20', afterOpenDays: 90 };
  assert.strictEqual(C.fmtDate(C.effectiveExpiry(item)), '2027-01-10');
});
t('status tiers', () => {
  const mk = d => ({ expiry: C.fmtDate(C.addDays(today, d)) });
  assert.strictEqual(C.statusOf(mk(-1), today), 'expired');
  assert.strictEqual(C.statusOf(mk(0), today), 'today');
  assert.strictEqual(C.statusOf(mk(3), today), 'urgent');
  assert.strictEqual(C.statusOf(mk(7), today), 'soon');
  assert.strictEqual(C.statusOf(mk(30), today), 'month');
  assert.strictEqual(C.statusOf(mk(31), today), 'ok');
  assert.strictEqual(C.statusLabel(mk(-2), today), '过期 2 天');
  assert.strictEqual(C.statusLabel(mk(1), today), '明天到期');
});
t('progress clamped', () => {
  const item = { expiry: '2027-01-28', addedDate: '2026-12-29' };
  assert.strictEqual(C.progress(item, today), 0);
  assert.strictEqual(C.progress(item, C.addDays(today, 15)), 0.5);
  assert.strictEqual(C.progress(item, C.addDays(today, 99)), 1);
});
t('validate', () => {
  assert.ok(C.validateItem({ name: '', qty: 1, expiry: '2027-01-01' }).length);
  assert.ok(C.validateItem({ name: '奶', qty: 0, expiry: '2027-01-01' }).length);
  assert.ok(C.validateItem({ name: '奶', qty: 1 }).length);
  assert.strictEqual(C.validateItem({ name: '奶', qty: 1, openedDate: '2026-12-01', afterOpenDays: 30 }).length, 0);
});
t('FEFO sort undated last', () => {
  const items = [{ name: 'b', expiry: '2027-02-01' }, { name: 'a' }, { name: 'c', expiry: '2027-01-01' }];
  assert.deepStrictEqual(C.sortFEFO(items, today).map(i => i.name), ['c', 'b', 'a']);
});
t('eatFirst within 30d only', () => {
  const items = [
    { name: '远', qty: 1, expiry: '2027-06-01' },
    { name: '近', qty: 1, expiry: '2027-01-05' },
    { name: '空', qty: 0, expiry: '2027-01-01' }
  ];
  assert.deepStrictEqual(C.eatFirst(items, today).map(i => i.name), ['近']);
});
t('stats value at risk and waste log', () => {
  const items = [
    { name: '奶', qty: 2, price: 10, expiry: '2027-01-02' },
    { name: '蛋', qty: 1, price: 5, expiry: '2026-12-20' },
    { name: '米', qty: 1, price: 50, expiry: '2027-12-01' }
  ];
  const s = C.stats(items, today, [{ type: 'waste', qty: 1, price: 8 }, { type: 'use', qty: 3 }]);
  assert.strictEqual(s.within7, 1); assert.strictEqual(s.valueAtRisk, 20);
  assert.strictEqual(s.expired, 1); assert.strictEqual(s.expiredValue, 5);
  assert.strictEqual(s.wastedValue, 8); assert.strictEqual(s.consumed, 3);
});
t('parseBatch lines', () => {
  const r = C.parseBatch('牛奶 2027-01-05 2盒 冰箱\n鸡蛋 x12 2027/1/3\n面霜 开封2026-12-20 90天 梳妆台\n酸奶 还有5天\n没日期的东西', today);
  assert.strictEqual(r.items.length, 4);
  assert.strictEqual(r.errors.length, 1);
  assert.strictEqual(r.items[0].name, '牛奶'); assert.strictEqual(r.items[0].qty, 2); assert.strictEqual(r.items[0].location, '冰箱');
  assert.strictEqual(r.items[1].qty, 12);
  assert.strictEqual(r.items[2].openedDate, '2026-12-20'); assert.strictEqual(r.items[2].afterOpenDays, 90);
  assert.strictEqual(r.items[3].expiry, '2027-01-03');
});
t('filter and sort modes', () => {
  const items = [
    { name: '牛奶', category: '食材', location: '冰箱', qty: 1, price: 10, expiry: '2027-01-05', note: '' },
    { name: '面霜', category: '美妆护肤', location: '梳妆台', qty: 3, price: 100, expiry: '2027-06-01', note: '' }
  ];
  assert.strictEqual(C.filterItems(items, { query: '牛' }, today).length, 1);
  assert.strictEqual(C.filterItems(items, { status: 'soon' }, today).length, 1);
  assert.strictEqual(C.sortItems(items, 'value', today)[0].name, '面霜');
});
t('CSV escaping and eatFirstText', () => {
  const items = [{ name: '奶"茶', category: '饮料', location: '冰箱', qty: 1, unit: '瓶', price: 6, expiry: '2027-01-02', note: 'a,b' }];
  const csv = C.toCSV(items, today);
  assert.ok(csv.includes('"奶""茶"')); assert.ok(csv.includes('还剩 4 天'));
  assert.ok(C.eatFirstText(items, today).includes('奶"茶'));
});
t('fuzz: status matches daysLeft sign', () => {
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 500; k++) {
    const d = Math.floor(rnd() * 400) - 60;
    const item = { expiry: C.fmtDate(C.addDays(today, d)) };
    assert.strictEqual(C.daysLeft(item, today), d);
    assert.strictEqual(C.statusOf(item, today) === 'expired', d < 0);
  }
});
console.log(n + ' tests passed');
