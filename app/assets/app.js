/* Sakhi – Period & Cycle Tracker. All data stays on the device. */
(function () {
'use strict';

var VERSION = '1.1.0';
var DAY = 86400000;
var NB = window.Android || null;          // native bridge (null when testing in a browser)

/* ---------------- date helpers (day numbers, timezone-safe) ---------------- */
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function dn(s) { var p = s.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / DAY); }
function ds(n) { var d = new Date(n * DAY); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); }
function todayN() { var d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); }
function ymd(n) { var d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() }; }
function locale() { return { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN-u-nu-latn' }[S.profile.lang] || 'en-IN'; }
function fmt(n, opt) {
  try { return new Intl.DateTimeFormat(locale(), Object.assign({ timeZone: 'UTC' }, opt)).format(new Date(n * DAY)); }
  catch (e) { return ds(n); }
}
function fDate(n) { return fmt(n, { day: 'numeric', month: 'short' }); }
function fDateY(n) { return fmt(n, { day: 'numeric', month: 'short', year: 'numeric' }); }
function fDow(n) { return fmt(n, { weekday: 'short' }); }
function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
function sdev(a) { if (a.length < 2) return 0; var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / (a.length - 1)); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ---------------- state ---------------- */
var DEFAULTS = {
  v: 1,
  profile: { name: '', lang: 'en', cycleLen: 28, periodLen: 5, luteal: 14, auto: true, weekStart: 0, tempUnit: 'F', onboarded: false },
  periodDays: [],
  logs: {},
  reminders: { period: true, before: [2, 1, 0], time: '09:00', late: true, fertile: false, ovu: false,
               pill: false, pillTime: '21:00', change: false, changeHours: 4, log: false, logTime: '21:00', discreet: false },
  lock: { enabled: false, hash: '', hint: '' },
  lastBackup: '',   // '' not null: merge() drops a saved value when the default is null (fixed in 1.1.0)
  update: { auto: false, last: '', lastVer: '' }   // '' not null: merge() keeps a saved value only when the default has the same type
};
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function merge(def, val) {
  if (Array.isArray(def)) return Array.isArray(val) ? val : clone(def);
  if (def && typeof def === 'object') {
    var out = {}, k; val = (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
    for (k in def) out[k] = merge(def[k], val[k]);
    for (k in val) if (!(k in def)) out[k] = val[k];
    return out;
  }
  return (val === undefined || val === null || typeof val !== typeof def) ? def : val;
}
var S;
function load() {
  var raw = null;
  try { raw = NB ? NB.loadData() : localStorage.getItem('sakhi_data'); } catch (e) {}
  var obj = null;
  try { obj = raw ? JSON.parse(raw) : null; } catch (e) { obj = null; }
  S = merge(DEFAULTS, obj || {});
  S.logs = (S.logs && typeof S.logs === 'object') ? S.logs : {};
  cleanDays();
}
function cleanDays() {
  var seen = {}, out = [];
  S.periodDays.forEach(function (d) { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !seen[d]) { seen[d] = 1; out.push(d); } });
  out.sort(); S.periodDays = out;
}
var remTimer = null;
function save(noRem) {
  cleanDays();
  var s = JSON.stringify(S);
  try { if (NB) NB.saveData(s); else localStorage.setItem('sakhi_data', s); } catch (e) {}
  if (!noRem) { clearTimeout(remTimer); remTimer = setTimeout(scheduleReminders, 400); }
}

/* ---------------- i18n ---------------- */
function t(k, vars) {
  var L = T[S.profile.lang] || T.en, s = (k in L) ? L[k] : (T.en[k] != null ? T.en[k] : k);
  if (vars) for (var v in vars) s = s.split('{' + v + '}').join(vars[v]);
  return s;
}
function tDays(n) { return n === 1 ? t('st_1day') : t('st_days', { n: n }); }

/* ---------------- cycle engine ---------------- */
function groups() {
  var arr = S.periodDays.map(dn).sort(function (a, b) { return a - b; }), g = [];
  arr.forEach(function (d) {
    var last = g[g.length - 1];
    if (last && d - last.end <= 2) last.end = d; else g.push({ start: d, end: d });
  });
  g.forEach(function (x) { x.len = x.end - x.start + 1; });
  return g;
}
function compute() {
  var P = S.profile, td = todayN(), g = groups();
  var past = g.filter(function (x) { return x.start <= td; });
  var cycles = [];
  for (var i = 1; i < past.length; i++) {
    var L = past[i].start - past[i - 1].start;
    cycles.push({ start: past[i - 1].start, len: L, plen: past[i - 1].len, valid: L >= 15 && L <= 90 });
  }
  var valid = cycles.filter(function (c) { return c.valid; }).slice(-6).map(function (c) { return c.len; });
  var done = past.filter(function (x) { return x.end < td; }).slice(-6).map(function (x) { return x.len; })
                 .filter(function (l) { return l >= 1 && l <= 15; });
  var avgC = (P.auto && valid.length) ? Math.round(mean(valid)) : P.cycleLen;
  var avgP = (P.auto && done.length) ? Math.round(mean(done)) : P.periodLen;
  avgC = clamp(avgC, 15, 90); avgP = clamp(avgP, 1, 15);
  var lut = clamp(P.luteal, 8, 20);
  if (lut >= avgC - 3) lut = Math.max(5, avgC - 7);
  var sd = valid.length >= 3 ? sdev(valid) : 0;
  var last = past[past.length - 1] || null;
  var M = { td: td, groups: g, past: past, cycles: cycles, avgC: avgC, avgP: avgP, sd: sd, lut: lut,
            last: last, has: !!last, inPeriod: false, late: 0, preds: [], validCount: valid.length };
  if (!last) return M;
  M.inPeriod = td >= last.start && td <= last.end;
  M.cycleDay = td - last.start + 1;
  M.nextStart = last.start + avgC;
  M.late = (!M.inPeriod && td > M.nextStart) ? td - M.nextStart : 0;
  var first = M.late > 0 ? td : M.nextStart;
  for (var k = 0; k < 8; k++) {
    var s = first + k * avgC, ov = s - lut;
    M.preds.push({ start: s, end: s + avgP - 1, ovu: ov, fStart: ov - 5, fEnd: ov + 1 });
  }
  // current cycle ovulation uses the real next start (not the "late" shifted one)
  M.cur = { ovu: M.nextStart - lut, fStart: M.nextStart - lut - 5, fEnd: M.nextStart - lut + 1 };
  return M;
}
var _M = null;
function model() { if (!_M) _M = compute(); return _M; }
function invalidate() { _M = null; }

function isPeriodDay(n) { return S.periodDays.indexOf(ds(n)) >= 0; }
function dayInfo(n, M) {
  M = M || model();
  var info = { per: isPeriodDay(n), pred: false, fer: false, ovu: false, chance: 'low', log: !!S.logs[ds(n)] };
  if (!M.has) return info;
  if (info.per) return info;
  var lastEnd = M.last.end;
  if (n > lastEnd && n >= M.td) {
    for (var i = 0; i < M.preds.length; i++) {
      var p = M.preds[i];
      if (n >= p.start && n <= p.end) { info.pred = true; break; }
    }
  }
  if (!info.pred && n >= M.last.start) {
    var wins = [M.cur].concat(M.preds.slice(M.late > 0 ? 0 : 1));
    for (var j = 0; j < wins.length; j++) {
      var w = wins[j];
      if (n === w.ovu) { info.ovu = true; info.fer = true; info.chance = 'high'; break; }
      if (n >= w.fStart && n <= w.fEnd) { info.fer = true; info.chance = (n >= w.ovu - 2 && n <= w.ovu) ? 'high' : 'medium'; break; }
    }
  }
  return info;
}
function phase(M) {
  if (!M.has) return null;
  if (M.inPeriod) return 'menstrual';
  var td = M.td, c = M.cur;
  if (M.late > 0) return 'luteal';
  if (td === c.ovu) return 'ovulation';
  if (td >= c.fStart && td <= c.fEnd) return 'fertile';
  if (td < c.fStart) return 'follicular';
  return 'luteal';
}

/* ---------------- period editing ---------------- */
function addDay(n) { var s = ds(n); if (S.periodDays.indexOf(s) < 0) S.periodDays.push(s); }
function delDay(n) { var s = ds(n), i = S.periodDays.indexOf(s); if (i >= 0) S.periodDays.splice(i, 1); }
function startPeriod(n) {
  var M = model();
  for (var i = 0; i < M.avgP; i++) addDay(n + i);
  invalidate(); save(); toast(t('saved')); render();
}
function endPeriod(n) {
  var M = model(), g = null;
  M.groups.forEach(function (x) { if (x.start <= n && x.end >= n - 2) g = x; });
  if (!g) { M.groups.forEach(function (x) { if (x.start <= n) g = x; }); }
  if (!g) return;
  for (var d = g.start; d <= Math.max(g.end, n); d++) { if (d <= n) addDay(d); else delDay(d); }
  invalidate(); save(); toast(t('saved')); render();
}
function toggleDay(n) {
  if (isPeriodDay(n)) { delDay(n); }
  else {
    var near = isPeriodDay(n - 1) || isPeriodDay(n - 2) || isPeriodDay(n + 1);
    if (near) addDay(n);
    else { var M = model(); for (var i = 0; i < M.avgP; i++) addDay(n + i); }
  }
  invalidate(); save();
}
function deleteGroup(g) { for (var d = g.start; d <= g.end; d++) delDay(d); invalidate(); save(); }

/* ---------------- UI plumbing ---------------- */
var $ = function (id) { return document.getElementById(id); };
var tab = 'today', calMonth = null;
function toast(msg) {
  var el = $('toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
}
function dialog(msg, buttons, input) {
  var w = $('dialogWrap'), d = $('dialog');
  var h = '<div class="msg">' + esc(msg) + '</div>';
  if (input) h += '<input id="dlgIn" type="' + (input.type || 'text') + '" placeholder="' + esc(input.ph || '') + '" value="' + esc(input.value || '') + '">';
  h += '<div class="btns" style="margin:0">';
  buttons.forEach(function (b, i) { h += '<button class="btn ' + (b.cls || 'sec') + '" data-i="' + i + '">' + esc(b.label) + '</button>'; });
  d.innerHTML = h + '</div>';
  w.classList.remove('hidden');
  d.querySelectorAll('button[data-i]').forEach(function (btn) {
    btn.onclick = function () {
      var b = buttons[+btn.getAttribute('data-i')], val = input ? $('dlgIn').value : null;
      w.classList.add('hidden');
      if (b.fn) b.fn(val);
    };
  });
}
function confirmBox(msg, yes, danger) {
  dialog(msg, [{ label: t('cancel') }, { label: t('ok'), cls: danger ? 'danger' : 'pri', fn: yes }]);
}
function openSheet(html, onMount) {
  $('sheet').innerHTML = '<div class="grab"></div>' + html;
  $('sheetWrap').classList.remove('hidden');
  $('sheet').scrollTop = 0;
  if (onMount) onMount($('sheet'));
}
function closeSheet() { $('sheetWrap').classList.add('hidden'); $('sheet').innerHTML = ''; }
$('sheetBg').onclick = closeSheet;

function applyStatic() {
  document.documentElement.lang = S.profile.lang;
  document.querySelectorAll('[data-t]').forEach(function (el) { el.textContent = t(el.getAttribute('data-t')); });
  $('hdrTitle').textContent = t('app');
  $('hdrSub').textContent = t('tagline');
}
function setTab(name) {
  tab = name;
  document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === name); });
  render(); $('view').scrollTop = 0;
}
document.querySelectorAll('#tabs button').forEach(function (b) { b.onclick = function () { setTab(b.getAttribute('data-tab')); }; });

function render() {
  invalidate(); applyStatic();
  var v = $('view');
  if (tab === 'today') v.innerHTML = viewToday();
  else if (tab === 'calendar') v.innerHTML = viewCalendar();
  else if (tab === 'insights') v.innerHTML = viewInsights();
  else v.innerHTML = viewSettings();
  bind(v);
}

/* ---------------- TODAY ---------------- */
var TIPS = { menstrual: ['tip_m1', 'tip_m2', 'tip_m3', 'tip_m4'], follicular: ['tip_f1', 'tip_f2'],
             fertile: ['tip_o1', 'tip_o2'], ovulation: ['tip_o1', 'tip_o2'], luteal: ['tip_l1', 'tip_l2', 'tip_l3'] };
function viewToday() {
  var M = model(), P = S.profile, h = '';
  h += '<div class="greet">' + esc(P.name ? t('hello', { name: P.name }) : t('hello_noname')) + ' 🌸</div>';
  var cls = '', lbl = '', big = '', sub = '', prog = 0, color = 'var(--rose)';
  if (!M.has) {
    big = t('st_none'); cls = 'none'; sub = t('st_none_sub');
  } else if (M.inPeriod) {
    cls = 'period'; lbl = ''; big = t('st_period_day', { n: M.cycleDay }); sub = t('st_of_period');
    prog = M.cycleDay / Math.max(M.last.len, 1); color = 'var(--red)';
  } else if (M.late > 0) {
    cls = 'late'; lbl = t('next_period'); big = M.late === 1 ? t('st_late1') : t('st_late', { n: M.late }); sub = t('st_late_sub');
    prog = 1; color = 'var(--gold)';
  } else {
    var d = M.nextStart - M.td;
    lbl = t('next_period');
    if (d === 0) { big = t('st_today'); sub = t('st_may_start'); }
    else { big = tDays(d); sub = t('st_until'); }
    prog = clamp((M.cycleDay - 1) / M.avgC, 0, 1);
  }
  var deg = Math.round(prog * 360);
  h += '<div class="hero ' + cls + '"><div class="ring" style="background:conic-gradient(' + color + ' ' + deg + 'deg, var(--rose-l) 0)"></div><div class="inner"></div>' +
       '<div class="txt">' + (lbl ? '<div class="lbl">' + esc(lbl) + '</div>' : '') +
       '<div class="big' + (big.length > 9 ? ' sm' : '') + '">' + esc(big) + '</div><div class="sub2">' + esc(sub) + '</div></div></div>';
  if (M.has) {
    var ph = phase(M), di = dayInfo(M.td, M);
    h += '<div class="chips"><span class="pill"><b>' + esc(t('cycle_day', { n: M.cycleDay })) + '</b></span>' +
         '<span class="pill"><b>' + esc(t('phase_' + ph)) + '</b></span>' +
         '<span class="pill ' + (di.chance === 'high' ? 'hi' : di.chance === 'medium' ? 'md' : 'lo') + '">' + esc(t('chance')) + ': <b>' + esc(t(M.inPeriod ? 'low' : di.chance)) + '</b></span></div>';
    if (M.sd >= 4 && !M.inPeriod) {
      var r = Math.round(M.sd);
      h += '<div class="muted" style="text-align:center">' + esc(t('st_range', { a: fDate(M.nextStart - r), b: fDate(M.nextStart + r) })) + '</div>';
    }
  }
  h += '<div class="btns">';
  var justEnded = M.has && !M.inPeriod && M.td > M.last.end && M.td - M.last.end <= 2;
  if (M.inPeriod && M.td < M.last.end) h += '<button class="btn pri" data-act="endToday">✔ ' + esc(t('btn_period_end')) + '</button>';
  else if (M.inPeriod) h += '<div class="btn ghost" style="font-weight:600;font-size:13.5px">✔ ' + esc(t('last_day')) + '</div>';
  else if (justEnded) h += '<button class="btn pri" data-act="extendToday">🩸 ' + esc(t('btn_still')) + '</button>';
  else h += '<button class="btn pri" data-act="startToday">🩸 ' + esc(t('btn_period_start')) + '</button>';
  h += '<button class="btn sec" data-act="logToday">✏️ ' + esc(t('btn_log_today')) + '</button></div>';
  h += '<button class="link" data-act="' + (M.inPeriod ? 'endOther' : 'startOther') + '">' + esc(t('btn_other_day')) + '</button>';

  if (M.has) {
    var items = [];
    if (M.late === 0) { var p0 = M.preds[0]; items.push({ ic: '🩸', c: 'bg-rose', t1: t('next_period'), t2: fDow(p0.start) + ', ' + fDateY(p0.start), d: p0.start }); }
    var fw = null;
    for (var wi = 0; wi < M.preds.length && !fw; wi++) if (M.preds[wi].fEnd >= M.td) fw = M.preds[wi];
    if (fw) {
      items.push({ ic: '🌱', c: 'bg-teal', t1: t('fertile_window'), t2: fDate(fw.fStart) + ' – ' + fDate(fw.fEnd), d: Math.max(fw.fStart, M.td) });
      if (fw.ovu >= M.td) items.push({ ic: '🥚', c: 'bg-teal', t1: t('ovulation'), t2: fDow(fw.ovu) + ', ' + fDate(fw.ovu), d: fw.ovu });
    }
    items.sort(function (a, b) { return a.d - b.d; });
    h += '<div class="card"><h3>📌 ' + esc(t('upcoming')) + '</h3><div class="upc">';
    items.forEach(function (it) {
      var dd = it.d - M.td, rt = dd <= 0 ? t('today') : tDays(dd);
      h += '<div class="it"><div class="dot ' + it.c + '">' + it.ic + '</div><div><div class="t1">' + esc(it.t1) + '</div><div class="t2">' + esc(it.t2) + '</div></div><div class="rt">' + esc(rt) + '</div></div>';
    });
    h += '</div></div>';
    var list = TIPS[phase(M)] || TIPS.follicular, tip = list[M.td % list.length];
    h += '<div class="tip"><div class="h">💡 ' + esc(t('tip_title')) + '</div>' + esc(t(tip)) + '</div>';
  }
  return h;
}

/* ---------------- CALENDAR ---------------- */
function viewCalendar() {
  var M = model(), td = M.td;
  if (!calMonth) { var y = ymd(td); calMonth = { y: y.y, m: y.m }; }
  var first = Math.round(Date.UTC(calMonth.y, calMonth.m, 1) / DAY);
  var ws = S.profile.weekStart, fw = ymd(first).w;
  var start = first - ((fw - ws + 7) % 7);
  var h = '<div class="calhdr"><button data-act="calPrev">‹</button><div class="m">' +
          esc(fmt(first, { month: 'long', year: 'numeric' })) + '</div><button data-act="calNext">›</button></div>';
  h += '<div class="wk">';
  for (var i = 0; i < 7; i++) h += '<div>' + esc(fmt(start + i, { weekday: 'narrow' })) + '</div>';
  h += '</div><div class="cal" id="calGrid">';
  var dim = Math.round(Date.UTC(calMonth.y, calMonth.m + 1, 1) / DAY) - first;
  var cells = Math.ceil((first - start + dim) / 7) * 7;
  for (var c = 0; c < cells; c++) {
    var n = start + c, y2 = ymd(n), di = dayInfo(n, M), cl = 'cd';
    if (y2.m !== calMonth.m) cl += ' out';
    if (di.per) cl += ' per'; else if (di.pred) cl += ' pred'; else if (di.ovu) cl += ' ovu'; else if (di.fer) cl += ' fer';
    if (n === td) cl += ' today';
    h += '<button class="' + cl + '" data-day="' + n + '">' + y2.d + (di.log ? '<span class="lg"></span>' : '') + '</button>';
  }
  h += '</div><div class="legend">' +
    '<span><i style="background:var(--red)"></i>' + esc(t('period')) + '</span>' +
    '<span><i style="border:2px dashed var(--red)"></i>' + esc(t('predicted')) + '</span>' +
    '<span><i style="background:var(--teal-l)"></i>' + esc(t('fertile_window')) + '</span>' +
    '<span><i style="background:var(--teal)"></i>' + esc(t('ovulation')) + '</span>' +
    '<span><i style="border:2px solid var(--gold)"></i>' + esc(t('today')) + '</span>' +
    '<span><i style="width:6px;height:6px;background:var(--rose2)"></i>' + esc(t('logged')) + '</span></div>';
  if (M.has) {
    h += '<div class="card"><h3>🗓️ ' + esc(t('months_pred')) + '</h3><div class="upc">';
    M.preds.slice(0, 6).forEach(function (p) {
      h += '<div class="it"><div class="dot bg-rose">🩸</div><div><div class="t1">' + esc(fDateY(p.start)) + '</div><div class="t2">' +
           esc(fDate(p.start) + ' – ' + fDate(p.end)) + ' · 🌱 ' + esc(fDate(p.fStart) + ' – ' + fDate(p.fEnd)) + '</div></div></div>';
    });
    h += '</div></div>';
  }
  return h;
}

/* ---------------- DAY SHEET ---------------- */
var SYM = ['cramps', 'headache', 'backpain', 'bloating', 'breast', 'acne', 'fatigue', 'nausea', 'cravings', 'dizzy', 'legpain', 'constipation', 'diarrhoea', 'insomnia', 'severe', 'clots'];
var MOOD = ['happy', 'calm', 'energetic', 'sad', 'irritable', 'anxious', 'angry', 'emotional', 'lowenergy'];
var MOOD_IC = { happy: '😊', calm: '😌', energetic: '⚡', sad: '😢', irritable: '😤', anxious: '😟', angry: '😠', emotional: '🥺', lowenergy: '🥱' };
var FLOW = ['spotting', 'light', 'medium', 'heavy'];
var DIS = ['none', 'sticky', 'creamy', 'eggwhite', 'watery', 'unusual'];
var INT = ['none', 'protected', 'unprotected'];
var PROD = ['pad', 'cloth', 'cup', 'tampon', 'underwear'];

function openDay(n) {
  var M = model(), key = ds(n), L = clone(S.logs[key] || {}), future = n > M.td;
  L.sym = L.sym || []; L.mood = L.mood || []; L.prod = L.prod || [];
  var draft = { per: isPeriodDay(n) };
  function opts(name, list, prefix, multi, teal) {
    var hh = '<div class="opts">';
    list.forEach(function (k) {
      var on = multi ? L[name].indexOf(k) >= 0 : L[name] === k;
      hh += '<button class="opt' + (teal ? ' t' : '') + (on ? ' on' : '') + '" data-f="' + name + '" data-v="' + k + '" data-m="' + (multi ? 1 : 0) + '">' +
            (name === 'mood' ? MOOD_IC[k] + ' ' : '') + esc(t(prefix + k)) + '</button>';
    });
    return hh + '</div>';
  }
  function html() {
    var di = dayInfo(n, M), hh = '<h2>' + esc(fmt(n, { weekday: 'long', day: 'numeric', month: 'long' })) + '</h2>';
    if (di.pred) hh += '<div class="note-info r">🩸 ' + esc(t('day_pred_period')) + '</div>';
    if (di.ovu) hh += '<div class="note-info">🥚 ' + esc(t('day_ovu')) + '</div>';
    else if (di.fer && !draft.per) hh += '<div class="note-info">🌱 ' + esc(t('day_fertile')) + '</div>';
    if (future) {
      hh += '<div class="note-info r" style="background:#fff;color:var(--ink2)">' + esc(t('future_day')) + '</div>';
      hh += '<div class="btns"><button class="btn sec" data-a="close">' + esc(t('close')) + '</button></div>';
      return hh;
    }
    hh += '<div class="bigtoggle tap' + (draft.per ? ' on' : '') + '" data-a="togglePer"><div class="drop">🩸</div><div class="lb" style="flex:1"><div style="font-weight:700">' +
          esc(t('ds_period')) + '</div><div class="muted">' + esc(t('ds_period_sub')) + '</div></div><span class="sw v"><input type="checkbox" ' + (draft.per ? 'checked' : '') + ' tabindex="-1"><i></i></span></div>';
    if (draft.per) {
      hh += '<div class="sec">' + esc(t('flow')) + '</div>' + opts('flow', FLOW, 'flow_', false);
      hh += '<div class="sec">' + esc(t('product')) + '</div>' + opts('prod', PROD, 'p_', true);
    }
    hh += '<div class="sec">' + esc(t('symptoms')) + '</div>' + opts('sym', SYM, 's_', true);
    hh += '<div class="sec">' + esc(t('mood')) + '</div>' + opts('mood', MOOD, 'm_', true);
    hh += '<div class="sec">' + esc(t('discharge')) + '</div>' + opts('dis', DIS, 'd_', false, true);
    hh += '<div class="sec">' + esc(t('intimacy')) + '</div>' + opts('sex', INT, 'i_', false, true);
    hh += '<div class="sec">💊</div><div class="bigtoggle" data-a="pill" style="margin-top:0"><div class="lb" style="flex:1;font-weight:600">' + esc(t('pill')) +
          '</div><span class="sw v"><input type="checkbox" ' + (L.pill ? 'checked' : '') + ' tabindex="-1"><i></i></span></div>';
    hh += '<div class="sec">' + esc(t('water')) + '</div><div class="water">';
    for (var w = 1; w <= 10; w++) hh += '<button data-a="water" data-v="' + w + '" class="' + ((L.water || 0) >= w ? 'on' : '') + '">💧</button>';
    hh += '</div>';
    hh += '<div class="sec"></div><div class="nums"><div><label>' + esc(t('weight')) + '</label><input id="inW" type="number" inputmode="decimal" step="0.1" value="' + (L.weight || '') + '"></div>' +
          '<div><label>' + esc(t('temp')) + ' (°' + S.profile.tempUnit + ')</label><input id="inT" type="number" inputmode="decimal" step="0.1" value="' + (L.temp || '') + '"></div></div>';
    hh += '<div class="sec">' + esc(t('note')) + '</div><textarea id="inN" placeholder="' + esc(t('note_ph')) + '">' + esc(L.note || '') + '</textarea>';
    hh += '<div class="btns"><button class="btn sec" data-a="close">' + esc(t('cancel')) + '</button><button class="btn pri" data-a="save">' + esc(t('save')) + '</button></div>';
    var g = null; M.groups.forEach(function (x) { if (n >= x.start && n <= x.end) g = x; });
    if (g && draft.per === isPeriodDay(n)) hh += '<button class="link" style="color:#C62828" data-a="delGroup">🗑 ' + esc(t('del_period')) + '</button>';
    return hh;
  }
  function collect() {
    if (future) return;
    var w = $('inW'), tt = $('inT'), nn = $('inN');
    if (w) L.weight = w.value ? Math.round(parseFloat(w.value) * 10) / 10 : null;
    if (tt) L.temp = tt.value ? Math.round(parseFloat(tt.value) * 10) / 10 : null;
    if (nn) L.note = nn.value.trim();
  }
  function mount(sh) {
    sh.onclick = function (e) {
      var b = e.target.closest('[data-f],[data-a]'); if (!b) return;
      var f = b.getAttribute('data-f');
      if (f) {
        var v = b.getAttribute('data-v');
        if (b.getAttribute('data-m') === '1') { var i = L[f].indexOf(v); if (i >= 0) L[f].splice(i, 1); else L[f].push(v); }
        else L[f] = (L[f] === v ? null : v);
        b.classList.toggle('on'); if (b.getAttribute('data-m') !== '1') b.parentNode.querySelectorAll('.opt').forEach(function (o) { if (o !== b) o.classList.remove('on'); });
        return;
      }
      var a = b.getAttribute('data-a');
      if (a === 'close') closeSheet();
      else if (a === 'togglePer') { collect(); draft.per = !draft.per; var st = sh.scrollTop; sh.innerHTML = '<div class="grab"></div>' + html(); sh.scrollTop = st; }
      else if (a === 'pill') { L.pill = !L.pill; b.querySelector('input').checked = L.pill; }
      else if (a === 'water') { var wv = +b.getAttribute('data-v'); L.water = (L.water === wv ? wv - 1 : wv); sh.querySelectorAll('[data-a=water]').forEach(function (x) { x.classList.toggle('on', +x.getAttribute('data-v') <= L.water); }); }
      else if (a === 'save') {
        collect();
        if (draft.per !== isPeriodDay(n)) toggleDay(n);
        if (!draft.per) { delete L.flow; L.prod = []; }
        var empty = !L.flow && !L.sym.length && !L.mood.length && !L.dis && !L.sex && !L.pill && !L.water && !L.weight && !L.temp && !L.note && !L.prod.length;
        if (empty) delete S.logs[key]; else S.logs[key] = L;
        invalidate(); save(); closeSheet(); toast(t('saved')); render();
      } else if (a === 'delGroup') {
        var g = null; model().groups.forEach(function (x) { if (n >= x.start && n <= x.end) g = x; });
        if (g) confirmBox(t('del_period_q', { a: fDate(g.start), b: fDate(g.end) }), function () { deleteGroup(g); closeSheet(); render(); }, true);
      }
    };
  }
  openSheet(html(), mount);
}

/* ---------------- INSIGHTS ---------------- */
function viewInsights() {
  var M = model(), h = '';
  var vc = M.cycles.filter(function (c) { return c.valid; });
  var lens = vc.slice(-6).map(function (c) { return c.len; });
  var varr = lens.length >= 2 ? Math.max.apply(null, lens) - Math.min.apply(null, lens) : 0;
  h += '<div class="grid2">' +
       '<div class="stat"><div class="v">' + M.avgC + ' <small>' + esc(t('days_short')) + '</small></div><div class="k">' + esc(t('avg_cycle')) + '</div></div>' +
       '<div class="stat"><div class="v">' + M.avgP + ' <small>' + esc(t('days_short')) + '</small></div><div class="k">' + esc(t('avg_period')) + '</div></div>' +
       '<div class="stat"><div class="v">' + vc.length + '</div><div class="k">' + esc(t('cycles_logged')) + '</div></div>' +
       '<div class="stat"><div class="v">' + (lens.length >= 2 ? '±' + Math.round(varr / 2) : '–') + ' <small>' + (lens.length >= 2 ? esc(t('days_short')) : '') + '</small></div><div class="k">' + esc(t('variation')) + '</div></div></div>';
  // health check
  var msgs = [];
  if (M.has && M.td - M.last.start > 60 && !M.inPeriod) msgs.push(['warn', 'ins_missed']);
  if (lens.length >= 2) {
    var a = mean(lens);
    if (a < 21) msgs.push(['warn', 'ins_short']);
    if (a > 35) msgs.push(['warn', 'ins_long']);
    if (lens.length >= 3 && varr > 9) msgs.push(['warn', 'ins_irregular']);
    if (M.avgP > 7) msgs.push(['warn', 'ins_longperiod']);
  }
  var symCount = {}, severe = 0;
  Object.keys(S.logs).forEach(function (k) { (S.logs[k].sym || []).forEach(function (s) { symCount[s] = (symCount[s] || 0) + 1; if (s === 'severe') severe++; }); });
  if (severe >= 3) msgs.push(['warn', 'ins_pain']);
  h += '<div class="card"><h3>🩺 ' + esc(t('health')) + '</h3>';
  if (M.past.length < 2) h += '<div class="alert ok">' + esc(t('ins_need')) + '</div>';
  else if (!msgs.length) h += '<div class="alert ok">' + esc(t('ins_ok')) + '</div>';
  msgs.forEach(function (m) { h += '<div class="alert ' + m[0] + '">⚠️ ' + esc(t(m[1])) + '</div>'; });
  h += '</div>';
  // chart
  var recent = M.cycles.slice(-6);
  if (recent.length) {
    var mx = Math.max.apply(null, recent.map(function (c) { return c.len; }).concat([35]));
    h += '<div class="card"><h3>📈 ' + esc(t('history')) + '</h3><div class="bars">';
    recent.forEach(function (c) {
      var hp = Math.round(c.len / mx * 100), pp = Math.round(Math.min(c.plen, c.len) / c.len * 100);
      h += '<div class="bar"><div class="n">' + c.len + '</div><div class="b" style="height:' + hp + '%"><div class="p" style="height:' + pp + '%"></div></div><div>' + esc(fmt(c.start, { month: 'short' })) + '</div></div>';
    });
    h += '</div><div class="hist" style="margin-top:10px">';
    M.past.slice().reverse().slice(0, 12).forEach(function (g, i, arr) {
      var nxt = M.past[M.past.indexOf(g) + 1];
      var cl = nxt ? (nxt.start - g.start) + ' ' + t('days_short') : t('ongoing');
      h += '<div class="it"><span>🩸 ' + esc(fDateY(g.start)) + '</span><span class="muted">' + esc(t('period_len')) + ' ' + g.len + ' · ' + esc(t('cycle_len')) + ' ' + esc(cl) + '</span></div>';
    });
    h += '</div></div>';
  }
  // symptoms
  var top = Object.keys(symCount).sort(function (a, b) { return symCount[b] - symCount[a]; }).slice(0, 5);
  if (top.length) {
    var mxs = symCount[top[0]];
    h += '<div class="card"><h3>🤕 ' + esc(t('top_symptoms')) + '</h3>';
    top.forEach(function (s) {
      h += '<div class="symrow"><span>' + esc(t('s_' + s)) + '</span><span class="muted">' + esc(t('times', { n: symCount[s] })) + '</span></div><div class="symbar"><i style="width:' + Math.round(symCount[s] / mxs * 100) + '%"></i></div>';
    });
    h += '</div>';
  }
  // plan ahead
  h += '<div class="card"><h3>🎉 ' + esc(t('plan')) + '</h3><div class="muted">' + esc(t('plan_desc')) + '</div>' +
       '<div class="row" style="margin-top:10px"><input id="planDate" type="date" style="flex:1;border:1.5px solid var(--line);border-radius:12px;padding:10px;font-size:15px" value="' + ds(M.td + 30) + '">' +
       '<button class="btn pri" style="flex:0 0 auto;padding:11px 14px" data-act="plan">' + esc(t('plan_check')) + '</button></div><div id="planRes"></div></div>';
  // info cards
  h += '<div class="card"><h3>🥬 ' + esc(t('iron')) + '</h3><div class="muted" style="margin-bottom:6px">' + esc(t('iron_desc')) + '</div><ul class="dl">';
  t('iron_list').split(' · ').forEach(function (x) { h += '<li>' + esc(x) + '</li>'; });
  h += '</ul><div class="alert ok" style="margin-top:10px">🍋 ' + esc(t('iron_tip')) + '</div></div>';
  h += '<div class="card"><h3>♨️ ' + esc(t('cramps')) + '</h3><ul class="dl">';
  t('cramps_list').split(' · ').forEach(function (x) { h += '<li>' + esc(x) + '</li>'; });
  h += '</ul><div class="muted" style="margin-top:8px">' + esc(t('cramps_tip')) + '</div></div>';
  h += '<div class="card"><h3>👩‍⚕️ ' + esc(t('doctor')) + '</h3><ul class="dl">';
  for (var i = 1; i <= 6; i++) h += '<li>' + esc(t('doc' + i)) + '</li>';
  h += '</ul></div>';
  return h;
}
function planCheck() {
  var M = model(), v = $('planDate').value, out = $('planRes');
  if (!v) return;
  if (!M.has) { out.innerHTML = '<div class="alert warn">' + esc(t('plan_nodata')) + '</div>'; return; }
  var n = dn(v), di = dayInfo(n, M), res, cls = 'warn';
  if (di.per || di.pred) res = t('plan_in');
  else {
    var near = false;
    for (var k = -2; k <= 2; k++) { var d2 = dayInfo(n + k, M); if (d2.per || d2.pred) near = true; }
    if (near) res = t('plan_near');
    else if (di.fer) { res = t('plan_fertile'); cls = 'ok'; }
    else { res = t('plan_free'); cls = 'ok'; }
  }
  if (M.sd >= 4) res += ' (±' + Math.round(M.sd) + ' ' + t('days_short') + ')';
  out.innerHTML = '<div class="alert ' + cls + '" style="margin-top:10px"><b>' + esc(fDateY(n)) + '</b><br>' + esc(res) + '</div>';
}

/* ---------------- SETTINGS ---------------- */
function sw(id, on) { return '<label class="sw"><input type="checkbox" id="' + id + '" ' + (on ? 'checked' : '') + '><i></i></label>'; }
function stepper(id, v) { return '<div class="stepper"><button data-step="' + id + '" data-d="-1">−</button><span id="' + id + '">' + v + '</span><button data-step="' + id + '" data-d="1">+</button></div>'; }
function viewSettings() {
  var P = S.profile, R = S.reminders, h = '';
  h += '<div class="set"><div class="hd">👤 ' + esc(t('set_profile')) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('name')) + '</div></div><input type="text" id="sName" maxlength="30" value="' + esc(P.name) + '"></div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('language')) + '</div></div><div class="seg" id="sLang">' +
       ['en', 'hi', 'bn'].map(function (l) { return '<button data-lang="' + l + '" class="' + (P.lang === l ? 'on' : '') + '">' + { en: 'English', hi: 'हिन्दी', bn: 'বাংলা' }[l] + '</button>'; }).join('') + '</div></div></div>';

  h += '<div class="set"><div class="hd">🔄 ' + esc(t('set_cycle')) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('auto_calc')) + '</div><div class="d">' + esc(t('auto_calc_sub')) + '</div></div>' + sw('sAuto', P.auto) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('cycle_length')) + '</div></div>' + stepper('cycleLen', P.cycleLen) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('period_length')) + '</div></div>' + stepper('periodLen', P.periodLen) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('luteal')) + '</div><div class="d">' + esc(t('luteal_sub')) + '</div></div>' + stepper('luteal', P.luteal) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('week_start')) + '</div></div><div class="seg" id="sWeek"><button data-w="0" class="' + (P.weekStart === 0 ? 'on' : '') + '">' + esc(t('sunday')) + '</button><button data-w="1" class="' + (P.weekStart === 1 ? 'on' : '') + '">' + esc(t('monday')) + '</button></div></div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('temp_unit')) + '</div></div><div class="seg" id="sTemp"><button data-u="F" class="' + (P.tempUnit === 'F' ? 'on' : '') + '">°F</button><button data-u="C" class="' + (P.tempUnit === 'C' ? 'on' : '') + '">°C</button></div></div></div>';

  h += '<div class="set"><div class="hd">🔔 ' + esc(t('set_rem')) + '</div>';
  if (NB && !notifOk()) h += '<div class="warnbar tap" data-act="askNotif">⚠️ ' + esc(t('notif_blocked')) + '</div>';
  h += '<div class="si"><div class="lb"><div class="t">🩸 ' + esc(t('rem_period')) + '</div></div>' + sw('rPeriod', R.period) + '</div>';
  if (R.period) {
    h += '<div class="si sub"><div class="lb"><div class="t">' + esc(t('rem_before')) + '</div><div class="chk" id="rBefore" style="margin-top:8px">' +
         [3, 2, 1, 0].map(function (b) { return '<button data-b="' + b + '" class="' + (R.before.indexOf(b) >= 0 ? 'on' : '') + '">' + esc(t('rem_b' + b)) + '</button>'; }).join('') + '</div></div></div>';
  }
  h += '<div class="si sub"><div class="lb"><div class="t">' + esc(t('rem_time')) + '</div></div><input type="time" id="rTime" value="' + R.time + '"></div>';
  h += '<div class="si"><div class="lb"><div class="t">⏰ ' + esc(t('rem_late')) + '</div></div>' + sw('rLate', R.late) + '</div>';
  h += '<div class="si"><div class="lb"><div class="t">🌱 ' + esc(t('rem_fertile')) + '</div></div>' + sw('rFertile', R.fertile) + '</div>';
  h += '<div class="si"><div class="lb"><div class="t">🥚 ' + esc(t('rem_ovu')) + '</div></div>' + sw('rOvu', R.ovu) + '</div>';
  h += '<div class="si"><div class="lb"><div class="t">🧻 ' + esc(t('rem_change')) + '</div><div class="d">' + esc(t('rem_change_sub')) + '</div></div>' + sw('rChange', R.change) + '</div>';
  if (R.change) h += '<div class="si sub"><div class="lb"><div class="t">' + esc(t('rem_every', { n: R.changeHours })) + '</div></div>' + stepper('changeHours', R.changeHours) + '</div>';
  h += '<div class="si"><div class="lb"><div class="t">💊 ' + esc(t('rem_pill')) + '</div></div>' + sw('rPill', R.pill) + '</div>';
  if (R.pill) h += '<div class="si sub"><div class="lb"><div class="t">' + esc(t('rem_pill_time')) + '</div></div><input type="time" id="rPillTime" value="' + R.pillTime + '"></div>';
  h += '<div class="si"><div class="lb"><div class="t">📝 ' + esc(t('rem_log')) + '</div></div>' + sw('rLog', R.log) + '</div>';
  if (R.log) h += '<div class="si sub"><div class="lb"><div class="t">' + esc(t('rem_log_time')) + '</div></div><input type="time" id="rLogTime" value="' + R.logTime + '"></div>';
  h += '<div class="si"><div class="lb"><div class="t">🤫 ' + esc(t('discreet')) + '</div><div class="d">' + esc(t('discreet_sub')) + '</div></div>' + sw('rDiscreet', R.discreet) + '</div>';
  if (NB) h += '<div class="si tap" data-act="testNotif"><div class="lb"><div class="t" style="color:var(--rose2);font-weight:600">🔔 ' + esc(t('rem_test')) + '</div></div></div>';
  h += '</div>';

  h += '<div class="set"><div class="hd">🔒 ' + esc(t('set_privacy')) + '</div>' +
       '<div class="si"><div class="lb"><div class="t">' + esc(t('pin')) + '</div><div class="d">' + esc(t('pin_sub')) + '</div></div>' + sw('sPin', S.lock.enabled) + '</div>' +
       '<div class="si"><div class="lb"><div class="d" style="font-size:13px">' + esc(t('privacy_note')) + '</div></div></div></div>';

  h += '<div class="set"><div class="hd">💾 ' + esc(t('set_backup')) + '</div>' +
       '<div class="si"><div class="lb"><div class="d" style="font-size:13px">' + esc(t('backup_tip')) + '<br>' + esc(t('last_backup', { d: S.lastBackup ? fDateY(dn(S.lastBackup)) : t('never') })) + '</div></div></div>' +
       '<div class="si tap" data-act="export"><div class="lb"><div class="t">📤 ' + esc(t('export')) + '</div></div><span>›</span></div>' +
       '<div class="si tap" data-act="import"><div class="lb"><div class="t">📥 ' + esc(t('import')) + '</div></div><span>›</span></div></div>';

  h += '<div class="set"><div class="hd">🗑 ' + esc(t('set_data')) + '</div><div class="si tap" data-act="delAll"><div class="lb"><div class="t" style="color:#C62828">' + esc(t('del_all')) + '</div></div></div></div>';

  h += '<div class="set"><div class="hd">⬆️ ' + esc(t('set_updates')) + '</div>' +
       '<div class="si tap" data-act="updCheck"><div class="lb"><div class="t">🔄 ' + esc(t('upd_check')) + '</div><div class="d">' + esc(t('version', { v: VERSION })) + ' · ' + esc(updLastTxt()) + '</div></div><span>›</span></div>' +
       '<div class="si"><div class="lb"><div class="t">📅 ' + esc(t('upd_weekly')) + '</div><div class="d">' + esc(t(S.update.auto ? 'upd_weekly_on' : 'upd_weekly_off')) + '</div></div>' + sw('uAuto', S.update.auto) + '</div>' +
       '<div class="si"><div class="lb"><div class="d" style="font-size:13px">' + esc(t('upd_privacy')) + '</div></div></div></div>';

  h += '<div class="set"><div class="hd">ℹ️ ' + esc(t('set_about')) + '</div><div class="si"><div class="lb"><div class="t">' + esc(t('app')) + ' · ' + esc(t('version', { v: VERSION })) + '</div>' +
       '<div class="d" style="margin-top:4px">' + esc(t('disclaimer')) + '</div><div class="d" style="margin-top:8px;color:var(--rose2)">' + esc(t('made_with')) + '</div></div></div></div>';
  return h;
}
var LIMITS = { cycleLen: [18, 60], periodLen: [1, 12], luteal: [9, 18], changeHours: [2, 8] };
function bindSettings(v) {
  function on(id, fn) { var el = $(id); if (el) el.onchange = function () { fn(el); }; }
  on('sName', function (el) { S.profile.name = el.value.trim().slice(0, 30); save(true); });
  on('sAuto', function (el) { S.profile.auto = el.checked; save(); });
  on('rPeriod', function (el) { S.reminders.period = el.checked; if (el.checked) askNotif(); save(); render(); });
  on('rTime', function (el) { if (el.value) S.reminders.time = el.value; save(); });
  on('rLate', function (el) { S.reminders.late = el.checked; if (el.checked) askNotif(); save(); });
  on('rFertile', function (el) { S.reminders.fertile = el.checked; if (el.checked) askNotif(); save(); });
  on('rOvu', function (el) { S.reminders.ovu = el.checked; if (el.checked) askNotif(); save(); });
  on('rChange', function (el) { S.reminders.change = el.checked; if (el.checked) askNotif(); save(); render(); });
  on('rPill', function (el) { S.reminders.pill = el.checked; if (el.checked) askNotif(); save(); render(); });
  on('rPillTime', function (el) { if (el.value) S.reminders.pillTime = el.value; save(); });
  on('rLog', function (el) { S.reminders.log = el.checked; if (el.checked) askNotif(); save(); render(); });
  on('rLogTime', function (el) { if (el.value) S.reminders.logTime = el.value; save(); });
  on('rDiscreet', function (el) { S.reminders.discreet = el.checked; save(); });
  on('uAuto', function (el) { S.update.auto = el.checked; save(true); toast(t(el.checked ? 'upd_weekly_on_t' : 'upd_weekly_off_t')); render(); });
  on('sPin', function (el) {
    if (el.checked) { el.checked = false; setupPin(); }
    else { S.lock = { enabled: false, hash: '', hint: '' }; save(true); }
  });
  v.querySelectorAll('[data-lang]').forEach(function (b) { b.onclick = function () { S.profile.lang = b.getAttribute('data-lang'); save(); render(); }; });
  v.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { S.profile.weekStart = +b.getAttribute('data-w'); save(true); render(); }; });
  v.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { S.profile.tempUnit = b.getAttribute('data-u'); save(true); render(); }; });
  v.querySelectorAll('[data-b]').forEach(function (b) {
    b.onclick = function () {
      var x = +b.getAttribute('data-b'), arr = S.reminders.before, i = arr.indexOf(x);
      if (i >= 0) arr.splice(i, 1); else arr.push(x);
      b.classList.toggle('on'); save();
    };
  });
  v.querySelectorAll('[data-step]').forEach(function (b) {
    b.onclick = function () {
      var k = b.getAttribute('data-step'), d = +b.getAttribute('data-d'), lim = LIMITS[k];
      var obj = k === 'changeHours' ? S.reminders : S.profile;
      obj[k] = clamp(obj[k] + d, lim[0], lim[1]); $(k).textContent = obj[k];
      save(); if (k === 'changeHours') render();
    };
  });
}

/* ---------------- actions ---------------- */
function pickDate(title, max, fn) {
  dialog(title, [{ label: t('cancel') }, { label: t('ok'), cls: 'pri', fn: function (v) { if (v) { var n = dn(v); if (n > max) n = max; fn(n); } } }],
    { type: 'date', value: ds(todayN()) });
  var inp = $('dlgIn'); if (inp) inp.max = ds(max);
}
function bind(v) {
  v.onclick = function (e) {
    var dEl = e.target.closest('[data-day]');
    if (dEl) { openDay(+dEl.getAttribute('data-day')); return; }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act'), M = model();
    if (a === 'startToday') startPeriod(M.td);
    else if (a === 'endToday') endPeriod(M.td);
    else if (a === 'extendToday') { for (var x = M.last.end + 1; x <= M.td; x++) addDay(x); invalidate(); save(); toast(t('saved')); render(); }
    else if (a === 'startOther') pickDate(t('pick_start'), M.td, startPeriod);
    else if (a === 'endOther') pickDate(t('pick_end'), M.td, endPeriod);
    else if (a === 'logToday') openDay(M.td);
    else if (a === 'calPrev' || a === 'calNext') {
      var m = calMonth.m + (a === 'calNext' ? 1 : -1), y = calMonth.y;
      if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
      calMonth = { y: y, m: m }; render();
    }
    else if (a === 'plan') planCheck();
    else if (a === 'askNotif') { if (NB) NB.requestNotificationPermission(); }
    else if (a === 'testNotif') { askNotif(); if (NB) NB.testNotification(t('n_test'), t('n_test_body')); }
    else if (a === 'updCheck') checkUpdate(true);
    else if (a === 'export') doExport();
    else if (a === 'import') confirmBox(t('import_q'), function () { if (NB) NB.importBackup(); else browserImport(); });
    else if (a === 'delAll') confirmBox(t('del_all_q'), function () {
      confirmBox(t('del_all_q2'), function () {
        var lang = S.profile.lang; S = clone(DEFAULTS); S.profile.lang = lang; save(); location.reload();
      }, true);
    }, true);
  };
  if (tab === 'settings') bindSettings(v);
  if (tab === 'calendar') swipe($('calGrid'));
}
function swipe(el) {
  if (!el) return; var x0 = null;
  el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 60) { var m = calMonth.m + (dx < 0 ? 1 : -1), y = calMonth.y; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } calMonth = { y: y, m: m }; render(); }
  }, { passive: true });
}
function notifOk() { try { return NB ? NB.notificationsEnabled() : true; } catch (e) { return true; } }
function askNotif() { try { if (NB && !NB.notificationsEnabled()) NB.requestNotificationPermission(); } catch (e) {} }
window.onNotifPermission = function () { if (tab === 'settings') render(); scheduleReminders(); };

function backupJson() { return JSON.stringify({ app: 'sakhi', exported: new Date().toISOString(), data: S }, null, 1); }
function doExport() {
  var name = 'Sakhi-backup-' + ds(todayN()) + '.json';
  if (NB) NB.exportBackup(backupJson(), name);
  else { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backupJson()], { type: 'application/json' })); a.download = name; a.click(); window.onExportResult(true); }
}
window.onExportResult = function (ok) {
  if (ok) { S.lastBackup = ds(todayN()); save(true); toast(t('export_ok')); if (tab === 'settings') render(); }
  else toast(t('export_fail'));
};
window.onImportResult = function (text) {
  try {
    var o = JSON.parse(text);
    var d = o && o.app === 'sakhi' ? o.data : null;
    if (!d || !Array.isArray(d.periodDays) || !d.profile) throw 0;
    var lock = S.lock;
    S = merge(DEFAULTS, d); S.lock = lock; cleanDays(); save(); toast(t('import_ok')); render();
  } catch (e) { toast(t('import_fail')); }
};
function browserImport() {
  var i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = function () { var r = new FileReader(); r.onload = function () { window.onImportResult(r.result); }; r.readAsText(i.files[0]); };
  i.click();
}

/* ---------------- reminders ---------------- */
function atTime(n, hm) {
  var p = (hm || '09:00').split(':'), y = ymd(n);
  return new Date(y.y, y.m, y.d, +p[0] || 0, +p[1] || 0, 0, 0).getTime();
}
function buildAlarms() {
  var R = S.reminders, M = compute(), now = Date.now(), once = [], daily = [];
  var D = R.discreet;
  function push(time, tk, bk, vars) {
    if (time <= now + 30000) return;
    once.push({ t: time, title: D ? t('n_discreet') : t(tk, vars), body: D ? t('n_discreet_body') : t(bk) });
  }
  if (M.has) {
    var k0 = M.late > 0 ? 1 : 0;
    for (var k = k0; k < k0 + 3; k++) {
      var p = M.preds[k];
      if (R.period) R.before.forEach(function (b) {
        var tk = b === 0 ? 'n_period_0' : b === 1 ? 'n_period_1' : 'n_period_n';
        push(atTime(p.start - b, R.time), tk, 'n_period_body', { n: b });
      });
    }
    for (var q = 0; q < 4; q++) {
      if (R.fertile) push(atTime(M.preds[q].fStart, R.time), 'n_fertile', 'n_fertile_body');
      if (R.ovu) push(atTime(M.preds[q].ovu, R.time), 'n_ovu', 'n_ovu_body');
    }
    if (R.late && !M.inPeriod) {
      [2, 5].forEach(function (x) { push(atTime(M.nextStart + x, R.time), 'n_late', 'n_late_body'); });
    }
    if (R.change && M.inPeriod) {
      for (var d = M.td; d <= M.last.end; d++) {
        for (var hr = 7; hr <= 22; hr += R.changeHours) push(atTime(d, pad2(hr) + ':00'), 'n_change', 'n_change_body');
      }
    }
  }
  function dailyItem(id, hm, tk, bk) {
    var p = hm.split(':');
    daily.push({ id: id, h: +p[0], m: +p[1], title: D ? t('n_discreet') : t(tk), body: D ? t('n_discreet_body') : t(bk) });
  }
  if (R.pill) dailyItem(1, R.pillTime, 'n_pill', 'n_pill_body');
  if (R.log) dailyItem(2, R.logTime, 'n_log', 'n_log_body');
  // de-duplicate identical times, keep soonest 250
  var seen = {}; once = once.filter(function (a) { var k = a.t + a.title; if (seen[k]) return false; seen[k] = 1; return true; });
  once.sort(function (a, b) { return a.t - b.t; });
  return { once: once.slice(0, 250), daily: daily, channel: t('set_rem') };
}
function scheduleReminders() {
  try { var a = buildAlarms(); if (NB) NB.setAlarms(JSON.stringify(a)); else window._alarms = a; } catch (e) { console.error(e); }
}

/* ---------------- PIN lock ---------------- */
function sha256(str) {
  function r(n, x) { return (x >>> n) | (x << (32 - n)); }
  var K = [], H = [], i, j, primes = 0, c = 2;
  function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
  while (primes < 64) { var ip = true; for (j = 2; j * j <= c; j++) if (c % j === 0) { ip = false; break; } if (ip) { if (primes < 8) H[primes] = frac(Math.pow(c, 1 / 2)); K[primes] = frac(Math.pow(c, 1 / 3)); primes++; } c++; }
  var bytes = unescape(encodeURIComponent(str)), l = bytes.length, words = [];
  for (i = 0; i < l; i++) words[i >> 2] |= bytes.charCodeAt(i) << ((3 - i % 4) * 8);
  words[l >> 2] |= 0x80 << ((3 - l % 4) * 8);
  words[((l + 8 >> 6) << 4) + 15] = l * 8;
  for (i = 0; i < words.length; i += 16) {
    var w = [], a = H.slice(0);
    for (j = 0; j < 64; j++) {
      if (j < 16) w[j] = words[i + j] | 0;
      else { var s0 = r(7, w[j - 15]) ^ r(18, w[j - 15]) ^ (w[j - 15] >>> 3), s1 = r(17, w[j - 2]) ^ r(19, w[j - 2]) ^ (w[j - 2] >>> 10); w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0; }
      var t1 = (a[7] + (r(6, a[4]) ^ r(11, a[4]) ^ r(25, a[4])) + ((a[4] & a[5]) ^ (~a[4] & a[6])) + K[j] + w[j]) | 0;
      var t2 = ((r(2, a[0]) ^ r(13, a[0]) ^ r(22, a[0])) + ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]))) | 0;
      a = [(t1 + t2) | 0].concat(a); a[4] = (a[4] + t1) | 0; a.pop();
    }
    for (j = 0; j < 8; j++) H[j] = (H[j] + a[j]) | 0;
  }
  return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
}
function pinHash(p) { return sha256('sakhi-salt:' + p); }
function pinPad(title, onDone, extra) {
  var el = $('lock'), entered = '';
  el.innerHTML = '<img class="logo" src="icon.png" alt=""><h2 style="margin:4px 0" id="pinTitle">' + esc(title) + '</h2><div class="dots" id="pinDots"><i></i><i></i><i></i><i></i></div>' +
    '<div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-k="' + n + '">' + n + '</button>'; }).join('') +
    '<button class="x" data-k="x">' + (extra ? '✕' : '') + '</button><button data-k="0">0</button><button class="x" data-k="b">⌫</button></div>' +
    (extra && extra.forgot ? '<button class="link" data-k="f" style="margin-top:18px">' + esc(t('forgot')) + '</button>' : '');
  el.classList.remove('hidden');
  function paint() { el.querySelectorAll('#pinDots i').forEach(function (d, i) { d.classList.toggle('f', i < entered.length); }); }
  el.onclick = function (e) {
    var b = e.target.closest('[data-k]'); if (!b) return; var k = b.getAttribute('data-k');
    if (k === 'b') entered = entered.slice(0, -1);
    else if (k === 'x') { if (extra && extra.cancel) { el.classList.add('hidden'); extra.cancel(); } return; }
    else if (k === 'f') { dialog(t('forgot_msg', { h: S.lock.hint || t('no_hint') }), [{ label: t('ok'), cls: 'pri' }]); return; }
    else if (entered.length < 4) entered += k;
    paint();
    if (entered.length === 4) {
      var val = entered;
      setTimeout(function () {
        var res = onDone(val);
        if (res === false) { entered = ''; paint(); var d = $('pinDots'); d.classList.add('shake'); setTimeout(function () { d.classList.remove('shake'); }, 400); }
      }, 120);
    }
  };
}
function showLock() {
  if (!S.lock.enabled) return;
  pinPad(t('enter_pin'), function (p) {
    if (pinHash(p) === S.lock.hash) { $('lock').classList.add('hidden'); return true; }
    $('pinTitle').textContent = t('wrong_pin'); return false;
  }, { forgot: true });
}
function setupPin() {
  pinPad(t('new_pin'), function (p1) {
    pinPad(t('confirm_pin'), function (p2) {
      if (p1 !== p2) { $('pinTitle').textContent = t('pin_mismatch'); setTimeout(setupPin, 900); return true; }
      $('lock').classList.add('hidden');
      dialog(t('pin_hint_q'), [{ label: t('save'), cls: 'pri', fn: function (h) {
        S.lock = { enabled: true, hash: pinHash(p1), hint: (h || '').slice(0, 60) }; save(true); toast(t('pin_set')); render();
      } }], { ph: '' });
      return true;
    }, { cancel: function () { render(); } });
    return true;
  }, { cancel: function () { render(); } });
}
var hiddenAt = 0;
document.addEventListener('visibilitychange', function () {
  if (document.hidden) hiddenAt = Date.now();
  else {
    if (S.lock.enabled && hiddenAt && Date.now() - hiddenAt > 60000 && $('lock').classList.contains('hidden')) showLock();
    invalidate(); if (todayN() !== render._day) render();
    scheduleReminders();
    updResume();
  }
});

/* ---------------- app updates (v1.1.0) ---------------- */
// Check / download / install are done by the Android side (Updater.java, the only code that uses the internet):
// it reads the latest GitHub release, checks the APK's SHA-256, package, version and signing key, then opens
// Android's installer. Nothing about the user or her cycle is ever sent.
function updHas() { return !!(NB && NB.updCheck); }
var UPD = { st: 'idle', info: null, pct: 0, got: 0, err: '', manual: false };
var UPD_ERR = ['net', 'rate', 'norelease', 'noasset', 'host', 'hash', 'bad', 'old', 'sig', 'nosum', 'nofile', 'nocheck',
               'install', 'settings', 'cancelled', 'conflict', 'incompatible', 'storage', 'blocked', 'failed'];
function updErrText(c) { return t('upd_e_' + (UPD_ERR.indexOf(c) >= 0 ? c : 'failed')); }
function updSize(b) { return !b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function updNotes(x) {
  x = String(x || '').replace(/\r/g, '').replace(/[*`#]+/g, '').replace(/^\s*[-\u2022]\s+/gm, '\u2022 ').replace(/^\s+|\s+$/g, '');
  if (x.length > 1200) x = x.slice(0, 1200) + '\u2026';
  return x ? esc(x).replace(/\n+/g, '<br>') : '';
}
function updLastTxt() { return S.update.last ? t('upd_last', { d: fDateY(dn(S.update.last)) }) : t('upd_never'); }
function checkUpdate(manual) {
  if (!updHas()) { if (manual) toast(t('upd_android_only')); return; }
  if (UPD.st === 'checking' || UPD.st === 'downloading' || UPD.st === 'installing' || UPD.st === 'ready' || UPD.st === 'needperm') {
    if (manual) updSheet(); return;
  }
  UPD.manual = !!manual; UPD.st = 'checking'; UPD.err = '';
  if (manual) updSheet();
  try { NB.updCheck(); } catch (e) { window.onUpdErr('net'); }
}
function updHead() {
  var i = UPD.info || {};
  return '<div class="card upd-card"><div class="upd-v">' + esc(t('upd_new', { v: i.ver || '' })) + '</div>' +
    '<div class="upd-s">' + esc(t('upd_installed', { v: VERSION })) + (i.size ? ' \u00b7 ' + updSize(i.size) : '') + '</div>' +
    (i.notes ? '<div class="upd-notes">' + updNotes(i.notes) + '</div>' : '') + '</div>';
}
function updBody() {
  var st = UPD.st;
  if (st === 'checking') return '<div class="note-info">\uD83D\uDD04 ' + esc(t('upd_checking')) + '</div><p class="upd-p">' + esc(t('upd_checking_sub', { v: VERSION })) + '</p>';
  if (st === 'latest') return '<div class="note-info">\u2705 ' + esc(t('upd_latest', { v: VERSION })) + '</div><p class="upd-p">' + esc(updLastTxt()) + '</p>';
  if (st === 'error') return '<div class="note-info r">\u26A0\uFE0F ' + esc(UPD.err) + '</div><div class="btns"><button class="btn sec" data-upd="retry">\uD83D\uDD04 ' + esc(t('upd_retry')) + '</button></div>';
  if (st === 'available') return updHead() + '<div class="btns"><button class="btn pri" data-upd="download">\u2B07\uFE0F ' + esc(t('upd_download')) + '</button></div><p class="upd-p">' + esc(t('upd_dl_note')) + '</p>';
  if (st === 'downloading') return updHead() + '<div class="upd-meter"><i style="width:' + Math.max(2, UPD.pct) + '%"></i></div><p class="upd-p">' +
    esc(t('upd_downloading', { p: UPD.pct >= 0 ? UPD.pct + '%' : '' })) + (UPD.got ? ' \u00b7 ' + updSize(UPD.got) : '') + '</p>' +
    '<div class="btns"><button class="btn sec" data-upd="cancel">\u2715 ' + esc(t('cancel')) + '</button></div>';
  if (st === 'ready') return updHead() + '<div class="note-info">\uD83D\uDEE1\uFE0F ' + esc(t('upd_checked')) + '</div><div class="btns"><button class="btn pri" data-upd="install">\u2714 ' + esc(t('upd_install')) + '</button></div><p class="upd-p">' + esc(t('upd_install_note')) + '</p>';
  if (st === 'needperm') return updHead() + '<div class="note-info r">\u2139\uFE0F ' + esc(t('upd_perm')) + '</div><div class="btns"><button class="btn pri" data-upd="perm">\u2699\uFE0F ' + esc(t('upd_perm_btn')) + '</button></div>';
  if (st === 'installing') return updHead() + '<div class="note-info">\uD83D\uDD04 ' + esc(t('upd_waiting')) + '</div>';
  return '<p class="upd-p">' + esc(updLastTxt()) + '</p>';
}
function updSheet() {
  openSheet('<h3 class="upd-title">\u2B06\uFE0F ' + esc(t('upd_title')) + '</h3><div id="updBody">' + updBody() + '</div>', function (sh) {
    var b = sh.querySelector('#updBody');
    b.onclick = function (e) {
      var el = e.target.closest('[data-upd]'); if (!el) return;
      var a = el.getAttribute('data-upd');
      if (a === 'retry') { UPD.st = 'idle'; checkUpdate(true); }
      else if (a === 'download') updDownload();
      else if (a === 'cancel') { try { NB.updCancel(); } catch (x) {} }
      else if (a === 'install') updInstall();
      else if (a === 'perm') { try { NB.updOpenSettings(); } catch (x) { window.onUpdErr('settings'); } }
    };
  });
}
function updRender() {
  var b = $('updBody');
  if (b && !$('sheetWrap').classList.contains('hidden')) b.innerHTML = updBody();
}
function updDownload() { UPD.st = 'downloading'; UPD.pct = 0; UPD.got = 0; updRender(); try { NB.updDownload(); } catch (e) { window.onUpdErr('net'); } }
function updInstall() {
  try {
    if (!NB.updCanInstall()) { UPD.st = 'needperm'; updRender(); return; }
    UPD.st = 'installing'; updRender(); NB.updInstall();
  } catch (e) { window.onUpdErr('install'); }
}
window.onUpdCheck = function (j) {
  var r; try { r = JSON.parse(j); } catch (e) { return window.onUpdErr('net'); }
  S.update.last = ds(todayN()); save(true); UPD.info = r;
  if (r.status === 'new') { UPD.st = 'available'; if (UPD.manual) updRender(); else toast(t('upd_available', { v: r.ver })); }
  else if (r.status === 'noasset') { if (UPD.manual) { UPD.st = 'error'; UPD.err = updErrText('noasset'); } else UPD.st = 'idle'; updRender(); }
  else { UPD.st = UPD.manual ? 'latest' : 'idle'; updRender(); }
  if (tab === 'settings' && $('sheetWrap').classList.contains('hidden')) render();
};
window.onUpdProgress = function (p, g) { UPD.pct = p; UPD.got = g; if (UPD.st === 'downloading') updRender(); };
window.onUpdReady = function () { UPD.st = 'ready'; updRender(); if (!$('updBody')) toast(t('upd_ready_toast')); };
window.onUpdNeedPerm = function () { UPD.st = 'needperm'; updSheet(); };
window.onUpdErr = function (c) {
  var auto = !UPD.manual && UPD.st === 'checking';
  if (c === 'cancel') { UPD.st = (UPD.info && UPD.info.status === 'new') ? 'available' : 'idle'; updRender(); toast(t('upd_e_cancel')); return; }
  if (auto) { UPD.st = 'idle'; return; }
  UPD.st = 'error'; UPD.err = updErrText(c);
  if ($('updBody') && !$('sheetWrap').classList.contains('hidden')) updRender(); else updSheet();
};
window.onUpdInstall = function (c) {
  if (c === 'started') return;
  if (c === 'success') { toast(t('upd_restart')); return; }
  UPD.st = 'ready'; updRender(); toast(updErrText(c));
};
function updResume() {
  if (UPD.st === 'needperm' && updHas()) { try { if (NB.updCanInstall()) updInstall(); } catch (e) {} }
}
function updStartup() {
  var u = S.update;
  if (u.lastVer !== VERSION) {
    if (u.lastVer) setTimeout(function () { toast(t('upd_updated', { v: VERSION })); }, 1200);
    u.lastVer = VERSION;
    if (S.profile.onboarded) save(true); // never write a file on a fresh install
  }
  if (u.auto && updHas() && (!u.last || todayN() - dn(u.last) >= 7)) setTimeout(function () { checkUpdate(false); }, 5000);
}

/* ---------------- onboarding ---------------- */
function onboarding() {
  var el = $('onboard'), step = 0, d = { last: ds(todayN() - 10), plen: 5, clen: 28 };
  function draw() {
    var h = '<img class="logo" src="icon.png" alt=""><div class="prog">';
    for (var i = 0; i < 6; i++) h += '<i class="' + (i <= step ? 'on' : '') + '"></i>';
    h += '</div>';
    if (step === 0) {
      h += '<h1>' + esc(t('ob_welcome')) + '</h1><p>' + esc(t('ob_desc')) + '</p><h2>' + esc(t('ob_lang')) + '</h2><div class="box langs">' +
           ['en', 'hi', 'bn'].map(function (l) { return '<button data-l="' + l + '" class="' + (S.profile.lang === l ? 'on' : '') + '">' + { en: 'English', hi: 'हिन्दी', bn: 'বাংলা' }[l] + '</button>'; }).join('') + '</div>';
    } else if (step === 1) {
      h += '<h2>' + esc(t('ob_name')) + '</h2><div class="box"><input type="text" id="obName" maxlength="30" placeholder="' + esc(t('ob_name_ph')) + '" value="' + esc(S.profile.name) + '"></div>';
    } else if (step === 2) {
      h += '<h2>' + esc(t('ob_last')) + '</h2><div class="box"><input type="date" id="obLast" value="' + d.last + '" max="' + ds(todayN()) + '"></div>';
    } else if (step === 3) {
      h += '<h2>' + esc(t('ob_plen')) + '</h2><div class="stepper"><button data-s="plen" data-d="-1">−</button><span>' + d.plen + '</span><button data-s="plen" data-d="1">+</button></div><p>' + esc(t('days_short')) + '</p>';
    } else if (step === 4) {
      h += '<h2>' + esc(t('ob_clen')) + '</h2><p>' + esc(t('ob_clen_sub')) + '</p><div class="stepper"><button data-s="clen" data-d="-1">−</button><span>' + d.clen + '</span><button data-s="clen" data-d="1">+</button></div><p>' + esc(t('ob_notsure')) + '</p>';
    } else {
      h += '<div style="font-size:54px;margin-top:10px">🔔</div><h2>' + esc(t('ob_notif')) + '</h2><p>' + esc(t('ob_notif_sub')) + '</p>' +
           '<div class="nav"><button class="btn sec" data-n="skipN">' + esc(t('ob_skip')) + '</button><button class="btn pri" data-n="allowN">' + esc(t('ob_allow')) + '</button></div>';
    }
    if (step < 5) h += '<div class="nav">' + (step > 0 ? '<button class="btn sec" data-n="back">' + esc(t('back')) + '</button>' : '') + '<button class="btn pri" data-n="next">' + esc(t('next')) + '</button></div>';
    el.innerHTML = h;
  }
  function finish(allow) {
    S.profile.periodLen = d.plen; S.profile.cycleLen = d.clen; S.profile.onboarded = true;
    S.reminders.period = !!allow;
    var n = dn(d.last);
    if (!S.periodDays.length) for (var i = 0; i < d.plen; i++) if (n + i <= todayN()) addDay(n + i);
    // if period might still be ongoing, fill planned days too
    if (n + d.plen - 1 >= todayN()) for (var j = 0; j < d.plen; j++) addDay(n + j);
    invalidate(); save();
    el.classList.add('hidden'); render();
    if (allow) askNotif();
  }
  el.onclick = function (e) {
    var b = e.target.closest('[data-l],[data-n],[data-s]'); if (!b) return;
    if (b.hasAttribute('data-l')) { S.profile.lang = b.getAttribute('data-l'); applyStatic(); draw(); return; }
    if (b.hasAttribute('data-s')) {
      var k = b.getAttribute('data-s'), lim = k === 'plen' ? [1, 12] : [18, 60];
      d[k] = clamp(d[k] + +b.getAttribute('data-d'), lim[0], lim[1]); draw(); return;
    }
    var a = b.getAttribute('data-n');
    if (step === 1) { var nm = $('obName'); if (nm) S.profile.name = nm.value.trim().slice(0, 30); }
    if (step === 2) { var lv = $('obLast').value; if (lv && dn(lv) <= todayN()) d.last = lv; }
    if (a === 'next') step++; else if (a === 'back') step--;
    else if (a === 'allowN') return finish(true); else if (a === 'skipN') return finish(false);
    draw();
  };
  el.classList.remove('hidden'); draw();
}

/* ---------------- back button (called by Android) ---------------- */
window.appBack = function () {
  if (!$('dialogWrap').classList.contains('hidden')) { $('dialogWrap').classList.add('hidden'); return true; }
  if (!$('lock').classList.contains('hidden')) return false;
  if (!$('sheetWrap').classList.contains('hidden')) { closeSheet(); return true; }
  if (!$('onboard').classList.contains('hidden')) return false;
  if (tab !== 'today') { setTab('today'); return true; }
  return false;
};

/* ---------------- boot ---------------- */
var _render = render;
render = function () { render._day = todayN(); _render(); };
load();
applyStatic();
if (!S.profile.onboarded) onboarding(); else render();
showLock();
setTimeout(scheduleReminders, 800);
updStartup();
window._sakhi = { UPD: function () { return UPD; }, checkUpdate: checkUpdate, updStartup: updStartup, S: function () { return S; }, compute: compute, buildAlarms: buildAlarms, dayInfo: dayInfo, render: function () { render(); }, setTab: setTab, openDay: openDay, dn: dn, ds: ds };
})();
