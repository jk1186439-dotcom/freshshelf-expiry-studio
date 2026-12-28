/* FreshShelf core — pure logic, no DOM. Works in browser (window.FreshCore) and Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FreshCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000;
  const CATEGORIES = ['食材', '饮料', '零食', '药品', '美妆护肤', '日用品', '冷冻', '其他'];
  const LOCATIONS = ['冰箱', '冷冻室', '储物柜', '药箱', '梳妆台', '宿舍', '其他'];

  function parseDate(s) {
    if (typeof s !== 'string') return null;
    const m = s.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const t = Date.UTC(y, mo - 1, d);
    const dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return t;
  }
  function fmtDate(t) {
    if (t == null || !isFinite(t)) return '';
    const d = new Date(t);
    const p = n => String(n).padStart(2, '0');
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }
  function todayUTC(now) {
    const d = now ? new Date(now) : new Date();
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const addDays = (t, n) => t + n * DAY;
  const daysBetween = (a, b) => Math.round((b - a) / DAY);

  /* Effective expiry = earlier of printed expiry and openedDate + afterOpenDays. */
  function effectiveExpiry(item) {
    let exp = parseDate(item.expiry);
    const opened = parseDate(item.openedDate);
    const after = Number(item.afterOpenDays);
    if (opened != null && isFinite(after) && after > 0) {
      const openExp = addDays(opened, after);
      if (exp == null || openExp < exp) exp = openExp;
    }
    return exp;
  }
  function expirySource(item) {
    const exp = parseDate(item.expiry);
    const opened = parseDate(item.openedDate);
    const after = Number(item.afterOpenDays);
    if (opened != null && isFinite(after) && after > 0) {
      const openExp = addDays(opened, after);
      if (exp == null || openExp < exp) return 'opened';
    }
    return exp == null ? 'none' : 'printed';
  }
  function daysLeft(item, today) {
    const exp = effectiveExpiry(item);
    return exp == null ? null : daysBetween(today, exp);
  }
  function statusOf(item, today) {
    const left = daysLeft(item, today);
    if (left == null) return 'nodate';
    if (left < 0) return 'expired';
    if (left === 0) return 'today';
    if (left <= 3) return 'urgent';
    if (left <= 7) return 'soon';
    if (left <= 30) return 'month';
    return 'ok';
  }
  const STATUS_LABEL = { expired: '已过期', today: '今天到期', urgent: '3天内', soon: '7天内', month: '30天内', ok: '充足', nodate: '无日期' };
  function statusLabel(item, today) {
    const left = daysLeft(item, today);
    if (left == null) return '未填日期';
    if (left < 0) return '过期 ' + (-left) + ' 天';
    if (left === 0) return '今天到期';
    if (left === 1) return '明天到期';
    return '还剩 ' + left + ' 天';
  }
  /* Shelf-life progress 0..1 from addedDate (or opened) to effective expiry. */
  function progress(item, today) {
    const exp = effectiveExpiry(item);
    if (exp == null) return null;
    let start = parseDate(item.addedDate);
    if (start == null || start >= exp) start = addDays(exp, -30);
    const p = (today - start) / (exp - start);
    return Math.max(0, Math.min(1, p));
  }
  function validateItem(item) {
    const errors = [];
    if (!item || !String(item.name || '').trim()) errors.push('名称不能为空');
    if (item.expiry && parseDate(item.expiry) == null) errors.push('到期日格式应为 YYYY-MM-DD');
    if (item.openedDate && parseDate(item.openedDate) == null) errors.push('开封日格式应为 YYYY-MM-DD');
    const q = Number(item.qty);
    if (!isFinite(q) || q <= 0) errors.push('数量必须大于 0');
    const price = Number(item.price || 0);
    if (!isFinite(price) || price < 0) errors.push('单价不能为负');
    const after = Number(item.afterOpenDays || 0);
    if (!isFinite(after) || after < 0) errors.push('开封后天数不能为负');
    if (!item.expiry && !(item.openedDate && after > 0)) errors.push('请填到期日，或开封日+开封后天数');
    return errors;
  }
  function normalizeItem(raw, idGen) {
    return {
      id: raw.id || idGen(),
      name: String(raw.name || '').trim(),
      category: CATEGORIES.includes(raw.category) ? raw.category : '其他',
      location: LOCATIONS.includes(raw.location) ? raw.location : '其他',
      qty: Math.max(0, Number(raw.qty) || 1),
      unit: String(raw.unit || '件').slice(0, 6) || '件',
      price: Math.max(0, Number(raw.price) || 0),
      expiry: raw.expiry ? fmtDate(parseDate(raw.expiry)) : '',
      openedDate: raw.openedDate ? fmtDate(parseDate(raw.openedDate)) : '',
      afterOpenDays: Math.max(0, Math.round(Number(raw.afterOpenDays) || 0)),
      addedDate: raw.addedDate && parseDate(raw.addedDate) != null ? fmtDate(parseDate(raw.addedDate)) : fmtDate(todayUTC()),
      note: String(raw.note || '').slice(0, 120)
    };
  }
  /* FEFO: first-expiry-first-out. Undated items go last. */
  function sortFEFO(items, today) {
    return items.slice().sort((a, b) => {
      const ea = effectiveExpiry(a), eb = effectiveExpiry(b);
      if (ea == null && eb == null) return a.name.localeCompare(b.name, 'zh');
      if (ea == null) return 1;
      if (eb == null) return -1;
      if (ea !== eb) return ea - eb;
      return a.name.localeCompare(b.name, 'zh');
    });
  }
  function eatFirst(items, today, limit) {
    return sortFEFO(items.filter(i => i.qty > 0), today)
      .filter(i => { const l = daysLeft(i, today); return l != null && l <= 30; })
      .slice(0, limit || 8);
  }
  function stats(items, today, log) {
    const s = { total: 0, kinds: 0, expired: 0, today: 0, within7: 0, within30: 0, valueAtRisk: 0, expiredValue: 0, lowStock: 0 };
    for (const i of items) {
      if (i.qty <= 0) continue;
      s.kinds++; s.total += i.qty;
      const left = daysLeft(i, today);
      const value = (Number(i.price) || 0) * i.qty;
      if (left != null && left < 0) { s.expired++; s.expiredValue += value; }
      if (left === 0) s.today++;
      if (left != null && left >= 0 && left <= 7) { s.within7++; s.valueAtRisk += value; }
      if (left != null && left >= 0 && left <= 30) s.within30++;
      if (i.qty <= 1) s.lowStock++;
    }
    s.valueAtRisk = Math.round(s.valueAtRisk * 100) / 100;
    s.expiredValue = Math.round(s.expiredValue * 100) / 100;
    let wasted = 0, consumed = 0, wastedValue = 0;
    for (const e of log || []) {
      if (e.type === 'waste') { wasted += e.qty || 0; wastedValue += (e.price || 0) * (e.qty || 0); }
      if (e.type === 'use') consumed += e.qty || 0;
    }
    s.wasted = wasted; s.consumed = consumed;
    s.wastedValue = Math.round(wastedValue * 100) / 100;
    return s;
  }
  /* Parse pasted lines like: 牛奶 2027-01-05 2盒 冰箱 / 鸡蛋 x12 2027/1/3 / 面霜 开封2026-12-20 90天 */
  function parseBatch(text, today) {
    const out = [], errors = [];
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    lines.forEach((line, idx) => {
      let rest = ' ' + line + ' ';
      let expiry = '', openedDate = '', afterOpenDays = 0, qty = 1, unit = '件', location = '其他', category = '其他';
      const openM = rest.match(/开封\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})(?:\s*(\d+)\s*天)?/);
      if (openM) { openedDate = fmtDate(parseDate(openM[1])); afterOpenDays = openM[2] ? +openM[2] : 0; rest = rest.replace(openM[0], ' '); }
      const dateM = rest.match(/(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/);
      if (dateM) { expiry = fmtDate(parseDate(dateM[1])); rest = rest.replace(dateM[0], ' '); }
      const relM = rest.match(/(?:还有|剩)?\s*(\d+)\s*天(?:后)?(?:到期)?/);
      if (!expiry && relM && !openedDate) { expiry = fmtDate(addDays(today, +relM[1])); rest = rest.replace(relM[0], ' '); }
      const qtyM = rest.match(/(?:x|×|\*)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(盒|瓶|袋|包|个|件|罐|支|片|kg|g|升|ml)/i);
      if (qtyM) { qty = +(qtyM[1] || qtyM[2]); if (qtyM[3]) unit = qtyM[3]; rest = rest.replace(qtyM[0], ' '); }
      for (const loc of LOCATIONS) if (rest.includes(loc)) { location = loc; rest = rest.replace(loc, ' '); break; }
      for (const cat of CATEGORIES) if (rest.includes(cat)) { category = cat; rest = rest.replace(cat, ' '); break; }
      const name = rest.replace(/[,，、|]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!name) { errors.push('第' + (idx + 1) + '行没识别出名称：' + line); return; }
      if (!expiry && !openedDate) { errors.push('第' + (idx + 1) + '行缺到期日：' + line); return; }
      out.push({ name, category, location, qty, unit, price: 0, expiry, openedDate, afterOpenDays, addedDate: fmtDate(today), note: '' });
    });
    return { items: out, errors };
  }
  function filterItems(items, opts, today) {
    const q = (opts.query || '').trim().toLowerCase();
    return items.filter(i => {
      if (opts.category && opts.category !== '全部' && i.category !== opts.category) return false;
      if (opts.location && opts.location !== '全部' && i.location !== opts.location) return false;
      if (opts.status && opts.status !== '全部' && statusOf(i, today) !== opts.status) return false;
      if (q && !(i.name + i.note + i.category + i.location).toLowerCase().includes(q)) return false;
      return true;
    });
  }
  function sortItems(items, mode, today) {
    const arr = items.slice();
    if (mode === 'name') return arr.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
    if (mode === 'qty') return arr.sort((a, b) => b.qty - a.qty);
    if (mode === 'value') return arr.sort((a, b) => (b.price * b.qty) - (a.price * a.qty));
    if (mode === 'added') return arr.sort((a, b) => (parseDate(b.addedDate) || 0) - (parseDate(a.addedDate) || 0));
    return sortFEFO(arr, today);
  }
  const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function toCSV(items, today) {
    const head = ['名称', '分类', '位置', '数量', '单位', '单价', '到期日', '开封日', '开封后天数', '实际到期', '状态', '备注'];
    const rows = sortFEFO(items, today).map(i => [
      i.name, i.category, i.location, i.qty, i.unit, i.price, i.expiry, i.openedDate,
      i.afterOpenDays || '', fmtDate(effectiveExpiry(i)), statusLabel(i, today), i.note
    ].map(csvCell).join(','));
    return '﻿' + [head.map(csvCell).join(',')].concat(rows).join('\r\n');
  }
  function eatFirstText(items, today) {
    const list = eatFirst(items, today, 20);
    if (!list.length) return '先吃清单：30 天内没有临期物品。';
    return '先吃清单（' + fmtDate(today) + '）\n' + list.map((i, n) =>
      (n + 1) + '. ' + i.name + ' ×' + i.qty + i.unit + ' · ' + statusLabel(i, today) + ' · ' + i.location).join('\n');
  }
  return { DAY, CATEGORIES, LOCATIONS, STATUS_LABEL, parseDate, fmtDate, todayUTC, addDays, daysBetween,
    effectiveExpiry, expirySource, daysLeft, statusOf, statusLabel, progress, validateItem, normalizeItem,
    sortFEFO, eatFirst, stats, parseBatch, filterItems, sortItems, toCSV, eatFirstText };
});
