const D = window.NaughtaDrill;
const NS = 'http://www.w3.org/2000/svg';
const now = () => Date.now();
let S = null;
let view = 'home';
let theme = 'dark';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === undefined || kid === null || kid === false) continue;
    el.append(kid);
  }
  return el;
}

function put(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
}

const ICONS = {
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z',
  stop: 'M6 6h12v12H6z',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  download: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14',
  upload: 'M12 16V5M7.5 9L12 4.5 16.5 9M5 20h14',
  shield: 'M12 3l8 3v6c0 5-3.4 7.8-8 9-4.6-1.2-8-4-8-9V6z',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z',
  screen: 'M3 5h18v11H3zM8 20h8M12 16v4',
  skip: 'M5 5l9 7-9 7zM18 5v14',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
  help: 'M9.5 9a2.5 2.5 0 115 0c0 1.8-2.5 2-2.5 4M12 17v.5M12 3a9 9 0 100 18 9 9 0 000-18z',
  circle: 'M12 6a6 6 0 100 12 6 6 0 000-12z',
  copy: 'M8 8h11v12H8zM5 16V4h11',
  clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4.5l3 2',
  print: 'M7 9V4h10v5M7 17H5v-6h14v6h-2M7 14h10v6H7z',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4'
};
const FILLED = new Set(['play', 'pause', 'stop', 'skip']);

function icon(name, size) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size || 16));
  svg.setAttribute('height', String(size || 16));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'i' + (FILLED.has(name) ? ' fill' : ''));
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name] || '');
  svg.append(p);
  return svg;
}

function btn(label, o) {
  const x = o || {};
  return h('button', {
    type: 'button', class: 'btn' + (x.kind ? ' ' + x.kind : ''), id: x.id, title: x.title, disabled: x.disabled, onclick: x.onclick,
    'aria-label': x.label, 'aria-pressed': x.pressed
  }, x.icon ? icon(x.icon) : null, label ? h('span', null, label) : null, x.kbd ? h('kbd', { 'aria-hidden': 'true' }, x.kbd) : null);
}

const chip = (text, kind) => h('span', { class: 'chip' + (kind ? ' ' + kind : '') }, text);

function paras(t) {
  return String(t || '').split(/\n{2,}/).filter((x) => x.trim()).map((p) => h('p', null, p.split('\n').flatMap((line, i) => (i ? [h('br'), line] : [line]))));
}

const LS = (() => {
  const mem = new Map();
  let durable = true;
  return {
    get(k) {
      // a value kept here after a failed save is newer than anything left in localStorage
      if (mem.has(k)) return mem.get(k);
      try { return localStorage.getItem(k); } catch (e) { durable = false; return null; }
    },
    set(k, v) {
      try { localStorage.setItem(k, v); mem.delete(k); return true; } catch (e) { mem.set(k, v); durable = false; return false; }
    },
    del(k) {
      try { localStorage.removeItem(k); } catch (e) { durable = false; }
      mem.delete(k);
    },
    get durable() { return durable; }
  };
})();

function loadIndex() {
  try {
    const v = JSON.parse(LS.get('naughtadrill.index') || '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string') : [];
  } catch (e) { return []; }
}

function statusOf(s) {
  if (s.seal) return 'sealed';
  return { idle: 'setup', running: 'running', paused: 'paused', ended: 'debrief' }[s.clock.state] || 'setup';
}
const STATUS_TEXT = { setup: 'Setup', running: 'Running', paused: 'Paused', debrief: 'Debrief', sealed: 'Sealed' };
const statusText = (k) => STATUS_TEXT[k] || k;

let warnedStorage = false;
function persist(s) {
  const a = LS.set('naughtadrill.s.' + s.id, JSON.stringify(s));
  const idx = loadIndex().filter((x) => x.id !== s.id);
  idx.unshift({ id: s.id, name: s.meta.name, date: s.meta.date, status: statusOf(s), updated: s.updatedAt, scenario: s.scenario ? s.scenario.title : '' });
  idx.sort((x, y) => String(y.updated).localeCompare(String(x.updated)));
  const b = LS.set('naughtadrill.index', JSON.stringify(idx));
  if (!(a && b) && !warnedStorage) {
    warnedStorage = true;
    toast('This browser is not keeping autosave data. Export the exercise before you close the tab.', 'error');
  }
}

function removeSession(id) {
  LS.del('naughtadrill.s.' + id);
  LS.set('naughtadrill.index', JSON.stringify(loadIndex().filter((x) => x.id !== id)));
}

let saveTimer = 0;
function touch() {
  if (!S || S.seal) return;
  S.updatedAt = new Date().toISOString();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persist(S), 250);
}
function saveNow() {
  clearTimeout(saveTimer);
  if (S) persist(S);
}

function act(fn) {
  try {
    const r = fn();
    saveNow();
    return r === undefined ? true : r;
  } catch (e) {
    toast(e && e.message ? e.message : String(e), 'error');
    return false;
  }
}

function toast(msg, kind) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const t = h('div', { class: 'toast ' + (kind || ''), role: kind === 'error' ? 'alert' : 'status' }, msg);
  box.append(t);
  setTimeout(() => t.remove(), kind === 'error' ? 7000 : 3200);
}

function openDialog(title, content, buttons) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dlg', 'aria-label': title });
    let done = false;
    const close = (v) => {
      if (done) return;
      done = true;
      dlg.close();
      dlg.remove();
      resolve(v);
    };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    dlg.append(
      h('h2', null, title),
      h('div', { class: 'dlg-body' }, content),
      h('div', { class: 'dlg-actions' }, buttons.map((b) => btn(b.label, { kind: b.kind, onclick: () => close(typeof b.value === 'function' ? b.value() : b.value) })))
    );
    document.body.append(dlg);
    dlg.showModal();
    const first = dlg.querySelector('[data-autofocus]') || dlg.querySelector('.dlg-actions .btn.primary') || dlg.querySelector('.dlg-actions .btn');
    if (first) first.focus();
  });
}

const confirmDialog = (title, text, label, kind) =>
  openDialog(title, h('p', null, text), [{ label: 'Cancel', value: false }, { label: label || 'Confirm', value: true, kind: kind || 'primary' }]).then((v) => v === true);

function errorList(title, errors) {
  return openDialog(title, h('ul', { class: 'errs' }, errors.slice(0, 12).map((e) => h('li', null, e)), errors.length > 12 ? h('li', null, '...and ' + (errors.length - 12) + ' more') : null),
    [{ label: 'Close', value: true, kind: 'primary' }]);
}

function download(name, mime, data) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Downloaded ' + name);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const ta = h('textarea', { 'aria-hidden': 'true', class: 'sr' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (err) { /* nothing else to try */ }
    ta.remove();
  }
  toast('Copied');
}

async function readFile(file, max) {
  if (file.size > (max || 8 * 1024 * 1024)) throw new Error('That file is too large');
  return file.text();
}

const locked = () => !!(S && S.seal);
const elapsed = () => (S ? D.elapsedMs(S, now()) : 0);

function field(label, control, hint, cls) {
  return h('label', { class: 'field' + (cls ? ' ' + cls : '') }, h('span', { class: 'lbl' }, label), control, hint ? h('span', { class: 'hint' }, hint) : null);
}

function input(obj, key, o) {
  const x = o || {};
  const el = h('input', {
    type: x.type || 'text', maxlength: x.max || 200, placeholder: x.placeholder, disabled: x.disabled, list: x.list, 'aria-label': x.label, class: x.class, inputmode: x.inputmode
  });
  el.value = obj[key] == null ? '' : obj[key];
  el.addEventListener('input', () => {
    obj[key] = D.cleanText(el.value, x.max || 200);
    touch();
    if (x.after) x.after();
  });
  return el;
}

function area(obj, key, o) {
  const x = o || {};
  const el = h('textarea', { rows: x.rows || 3, maxlength: x.max || 4000, placeholder: x.placeholder, disabled: x.disabled, 'aria-label': x.label });
  el.value = obj[key] == null ? '' : obj[key];
  el.addEventListener('input', () => {
    obj[key] = D.cleanText(el.value, x.max || 4000);
    touch();
  });
  return el;
}

function select(options, value, onchange, o) {
  const x = o || {};
  const el = h('select', { disabled: x.disabled, 'aria-label': x.label, class: x.class }, options.map((p) => h('option', { value: p[0] }, p[1])));
  el.value = value;
  el.addEventListener('change', () => onchange(el.value));
  return el;
}

function roleName(id) {
  if (S && S.scenario) {
    const r = S.scenario.data.roles.find((x) => x.id === id);
    if (r) return r.name;
  }
  return id;
}

const DEFAULT_ROLES = ['Incident commander', 'Security lead', 'IT operations', 'Legal counsel', 'Privacy officer', 'Communications', 'Executive sponsor'];

function roleNames() {
  const base = S && S.scenario && S.scenario.data.roles.length ? S.scenario.data.roles.map((r) => r.name) : DEFAULT_ROLES;
  const seen = new Set(base);
  for (const p of S ? S.participants : []) if (p.role && !seen.has(p.role)) { seen.add(p.role); base.push(p.role); }
  return base;
}

function injectTitle(id) {
  const hit = S ? D.injectList(S).find((x) => x.id === id) : null;
  return hit ? hit.title : id;
}

function uniqueId(list, base) {
  let n = list.length + 1;
  while (list.some((x) => x.id === base + n)) n++;
  return base + n;
}
