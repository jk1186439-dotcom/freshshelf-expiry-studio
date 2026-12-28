'use strict';
const C = window.FreshCore;
const $ = id => document.getElementById(id);
const KEY = 'freshshelf-v1';
let state = load();
let editingId = null;
let undoSnapshot = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); if (Array.isArray(s.items)) return { items: s.items, log: s.log || [] }; }
  } catch (e) { /* corrupted storage -> start fresh */ }
  return { items: [], log: [] };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('浏览器存储已满，请先导出备份'); } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => C.todayUTC();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => '¥' + (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, '');

let toastTimer = null;
function toast(msg, undo) {
  const el = $('toast');
  el.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button" id="undoBtn">撤销</button>' : '');
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 5000);
  if (undo) $('undoBtn').onclick = () => {
    if (undoSnapshot) { state = undoSnapshot; undoSnapshot = null; save(); render(); }
    el.classList.add('hidden');
  };
}
function snapshot() { undoSnapshot = JSON.parse(JSON.stringify(state)); }

/* theme: light default, remember choice, else follow system */
function applyTheme(mode) {
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('themeBtn').textContent = dark ? '浅色' : '深色';
  localStorage.setItem('freshshelf-theme', mode);
}
applyTheme(localStorage.getItem('freshshelf-theme') || 'system');
$('themeBtn').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

function fillSelect(el, values, withAll) {
  el.innerHTML = (withAll ? '<option>全部</option>' : '') + values.map(v => '<option>' + esc(v) + '</option>').join('');
}
fillSelect($('fCategory'), C.CATEGORIES); fillSelect($('fLocation'), C.LOCATIONS);
fillSelect($('filterCategory'), C.CATEGORIES, true); fillSelect($('filterLocation'), C.LOCATIONS, true);

function render() {
  const t = today();
  const s = C.stats(state.items, t, state.log);
  $('stats').innerHTML = [
    ['glass stat', s.kinds + ' 种', '在库 ' + s.total + ' 件'],
    ['glass stat alert', s.expired + s.today, '已过期 / 今天到期'],
    ['glass stat warn', s.within7, '7 天内到期'],
    ['glass stat money', money(s.valueAtRisk), '7 天内临期金额' + (s.wastedValue ? ' · 已浪费 ' + money(s.wastedValue) : '')]
  ].map(x => '<div class="' + x[0] + '"><b>' + esc(x[1]) + '</b><span>' + esc(x[2]) + '</span></div>').join('');

  const eat = C.eatFirst(state.items, t, 8);
  $('eatEmpty').classList.toggle('hidden', eat.length > 0);
  $('eatList').innerHTML = eat.map((i, n) =>
    '<li><span class="rank">' + (n + 1) + '</span><div class="grow"><strong>' + esc(i.name) + '</strong> ×' + i.qty + esc(i.unit) +
    '<small>' + esc(i.location) + ' · ' + esc(i.category) + (C.expirySource(i) === 'opened' ? ' · 按开封日算' : '') + '</small></div>' +
    '<span class="badge ' + C.statusOf(i, t) + '">' + esc(C.statusLabel(i, t)) + '</span></li>').join('');

  const filtered = C.sortItems(C.filterItems(state.items, {
    query: $('search').value, category: $('filterCategory').value,
    location: $('filterLocation').value, status: $('filterStatus').value
  }, t), $('sortMode').value, t);
  $('countLabel').textContent = '共 ' + state.items.length + ' 种，显示 ' + filtered.length + ' 种';
  $('gridEmpty').classList.toggle('hidden', filtered.length > 0);
  $('itemGrid').innerHTML = filtered.map(i => {
    const st = C.statusOf(i, t), p = C.progress(i, t);
    const eff = C.fmtDate(C.effectiveExpiry(i));
    return '<article class="card s-' + st + '"><div><span class="badge ' + st + '">' + esc(C.statusLabel(i, t)) + '</span></div>' +
      '<h3>' + esc(i.name) + '</h3>' +
      '<div class="meta">' + esc(i.category) + ' · ' + esc(i.location) + ' · ×' + i.qty + esc(i.unit) +
      (i.price ? ' · ' + money(i.price) + '/' + esc(i.unit) : '') + '<br>到期 ' + eff +
      (C.expirySource(i) === 'opened' ? '（开封 ' + esc(i.openedDate) + ' + ' + i.afterOpenDays + ' 天）' : '') +
      (i.note ? '<br>' + esc(i.note) : '') + '</div>' +
      (p != null ? '<div class="bar" aria-hidden="true"><i style="width:' + Math.round(p * 100) + '%"></i></div>' : '') +
      '<div class="actions">' +
      '<button type="button" class="use" data-act="use" data-id="' + i.id + '">用掉 1</button>' +
      '<button type="button" data-act="open" data-id="' + i.id + '">今天开封</button>' +
      '<button type="button" data-act="edit" data-id="' + i.id + '">编辑</button>' +
      '<button type="button" class="waste" data-act="waste" data-id="' + i.id + '">已浪费</button>' +
      '<button type="button" data-act="del" data-id="' + i.id + '">删除</button></div></article>';
  }).join('');

  $('logEmpty').classList.toggle('hidden', state.log.length > 0);
  $('logList').innerHTML = state.log.slice(-12).reverse().map(e =>
    '<li><span>' + (e.type === 'use' ? '用掉' : '浪费') + ' ' + esc(e.name) + ' ×' + e.qty + esc(e.unit || '件') + '</span>' +
    '<span class="muted">' + esc(e.date) + (e.price ? ' · ' + money(e.price * e.qty) : '') + '</span></li>').join('');
}

function readForm() {
  return {
    name: $('fName').value, category: $('fCategory').value, location: $('fLocation').value,
    qty: $('fQty').value, unit: $('fUnit').value, price: $('fPrice').value,
    expiry: $('fExpiry').value, openedDate: $('fOpened').value, afterOpenDays: $('fAfter').value,
    note: $('fNote').value
  };
}
function resetForm() {
  editingId = null;
  $('itemForm').reset(); $('fQty').value = 1; $('fUnit').value = '件';
  $('formTitle').textContent = '添加物品'; $('submitBtn').textContent = '加入鲜仓';
  $('cancelEdit').classList.add('hidden'); $('formError').textContent = '';
}
$('itemForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const raw = readForm();
  const errors = C.validateItem(raw);
  if (errors.length) { $('formError').textContent = errors.join('；'); return; }
  snapshot();
  if (editingId) {
    const idx = state.items.findIndex(i => i.id === editingId);
    if (idx >= 0) state.items[idx] = C.normalizeItem(Object.assign({}, state.items[idx], raw), uid);
    toast('已更新');
  } else {
    state.items.push(C.normalizeItem(raw, uid));
    toast('已加入鲜仓');
  }
  save(); resetForm(); render();
});
$('cancelEdit').onclick = resetForm;
document.querySelectorAll('.quick [data-days]').forEach(btn => btn.onclick = () => {
  $('fExpiry').value = C.fmtDate(C.addDays(today(), +btn.dataset.days));
});
$('openedToday').onclick = () => { $('fOpened').value = C.fmtDate(today()); if (!$('fAfter').value) $('fAfter').value = 30; };

$('batchToggle').onclick = () => $('batchBox').classList.toggle('hidden');
$('batchImport').onclick = () => {
  const r = C.parseBatch($('batchText').value, today());
  if (!r.items.length) { $('batchResult').textContent = r.errors.join('；') || '没有可导入的行'; return; }
  snapshot();
  r.items.forEach(i => state.items.push(C.normalizeItem(i, uid)));
  save(); render();
  $('batchResult').textContent = '已导入 ' + r.items.length + ' 件' + (r.errors.length ? '；跳过：' + r.errors.join('；') : '');
  $('batchText').value = '';
};

$('itemGrid').addEventListener('click', ev => {
  const btn = ev.target.closest('button[data-act]'); if (!btn) return;
  const item = state.items.find(i => i.id === btn.dataset.id); if (!item) return;
  const act = btn.dataset.act;
  if (act === 'edit') {
    editingId = item.id;
    $('fName').value = item.name; $('fCategory').value = item.category; $('fLocation').value = item.location;
    $('fQty').value = item.qty; $('fUnit').value = item.unit; $('fPrice').value = item.price || '';
    $('fExpiry').value = item.expiry; $('fOpened').value = item.openedDate;
    $('fAfter').value = item.afterOpenDays || ''; $('fNote').value = item.note;
    $('formTitle').textContent = '编辑：' + item.name; $('submitBtn').textContent = '保存修改';
    $('cancelEdit').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  snapshot();
  if (act === 'use' || act === 'waste') {
    const take = Math.min(1, item.qty);
    item.qty = Math.round((item.qty - take) * 100) / 100;
    state.log.push({ type: act, name: item.name, qty: take, unit: item.unit, price: item.price, date: C.fmtDate(today()) });
    if (item.qty <= 0) state.items = state.items.filter(i => i.id !== item.id);
    toast(act === 'use' ? '已用掉 1' + item.unit : '已记入浪费账本', true);
  } else if (act === 'open') {
    item.openedDate = C.fmtDate(today());
    if (!item.afterOpenDays) item.afterOpenDays = 30;
    toast('已标记今天开封，开封后 ' + item.afterOpenDays + ' 天内用完', true);
  } else if (act === 'del') {
    state.items = state.items.filter(i => i.id !== item.id);
    toast('已删除「' + item.name + '」', true);
  }
  save(); render();
});

['search', 'filterCategory', 'filterLocation', 'filterStatus', 'sortMode'].forEach(id =>
  $(id).addEventListener('input', render));

$('copyEatBtn').onclick = async () => {
  const text = C.eatFirstText(state.items, today());
  try { await navigator.clipboard.writeText(text); toast('先吃清单已复制'); }
  catch (e) { toast('复制失败，请手动截图清单'); }
};

function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('exportJson').onclick = () => download('freshshelf-backup.json', JSON.stringify(state, null, 2), 'application/json');
$('exportCsv').onclick = () => download('freshshelf.csv', C.toCSV(state.items, today()), 'text/csv;charset=utf-8');
$('importFile').addEventListener('change', ev => {
  const file = ev.target.files[0]; if (!file) return;
  file.text().then(text => {
    const s = JSON.parse(text);
    if (!Array.isArray(s.items)) throw new Error('bad');
    snapshot();
    state = { items: s.items.map(i => C.normalizeItem(i, uid)), log: Array.isArray(s.log) ? s.log : [] };
    save(); render(); toast('备份已导入', true);
  }).catch(() => toast('导入失败：不是有效的鲜仓备份文件'));
  ev.target.value = '';
});
$('clearAll').onclick = () => {
  if (!state.items.length && !state.log.length) { toast('已经是空的'); return; }
  snapshot(); state = { items: [], log: [] }; save(); render(); toast('已清空全部数据', true);
};
$('sampleBtn').onclick = () => {
  snapshot();
  const t = today(), d = n => C.fmtDate(C.addDays(t, n));
  const samples = [
    { name: '纯牛奶（示例）', category: '食材', location: '冰箱', qty: 2, unit: '盒', price: 6.5, expiry: d(2) },
    { name: '鸡蛋（示例）', category: '食材', location: '冰箱', qty: 8, unit: '个', price: 0.8, expiry: d(6) },
    { name: '保湿面霜（示例）', category: '美妆护肤', location: '梳妆台', qty: 1, unit: '瓶', price: 89, expiry: d(400), openedDate: d(-70), afterOpenDays: 90 },
    { name: '感冒药（示例）', category: '药品', location: '药箱', qty: 1, unit: '盒', price: 24, expiry: d(45) },
    { name: '速冻饺子（示例）', category: '冷冻', location: '冷冻室', qty: 3, unit: '袋', price: 15, expiry: d(120) },
    { name: '酸奶（示例）', category: '食材', location: '冰箱', qty: 1, unit: '杯', price: 5, expiry: d(-1) }
  ];
  samples.forEach(s => state.items.push(C.normalizeItem(Object.assign({ addedDate: d(-10) }, s), uid)));
  save(); render(); toast('示例数据已载入（虚构，可一键清空）', true);
};

render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
