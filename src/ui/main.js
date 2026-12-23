const $app = document.getElementById('app');
let $header;
let $tabs;
let $main;
let beat = 0;
let lastDue = '';

function initTheme() {
  const saved = LS.get('naughtadrill.theme');
  theme = saved === 'light' || saved === 'dark' ? saved : (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = theme;
}

function toggleTheme() {
  theme = theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  LS.set('naughtadrill.theme', theme);
  renderHeader();
  if (roomWin && !roomWin.closed) roomWin.document.documentElement.dataset.theme = theme;
}

function defaultView(s) {
  if (s.seal) return 'report';
  return { idle: 'setup', running: 'run', paused: 'run', ended: 'debrief' }[s.clock.state] || 'setup';
}

function go(v) {
  view = v;
  render(true);
}

function toHome() {
  saveNow();
  useSession(null);
  view = 'home';
  render(true);
}

async function openSession(id) {
  const raw = LS.get('naughtadrill.s.' + id);
  if (!raw) { toast('That exercise is no longer on this device.', 'error'); return; }
  let r;
  try { r = D.sanitizeSession(JSON.parse(raw)); } catch (e) { r = { ok: false, errors: ['The saved copy is not valid JSON'] }; }
  if (!r.ok) { await errorList('That saved exercise has problems', r.errors); return; }
  useSession(r.session);
  if (S.clock.state === 'running') {
    const gap = now() - Date.parse(S.updatedAt);
    if (gap > 120000) {
      const count = await openDialog('This exercise was running',
        h('p', null, 'It was last open about ' + Math.max(1, Math.round(gap / 60000)) + ' minutes ago. Count that time as exercise time?'),
        [{ label: 'Pause at the last activity', value: false }, { label: 'Count it', value: true, kind: 'primary' }]);
      act(() => D.recoverRunning(S, count === true, now()));
      refreshRoom();
    }
  }
  view = defaultView(S);
  render(true);
}

function renderHeader() {
  const inSession = S && view !== 'home' && view !== 'verify';
  // the run bar shows the state and the clock already
  $header.classList.toggle('on-run', !!inSession && view === 'run');
  put($header,
    h('button', { type: 'button', class: 'brand', onclick: toHome, 'aria-label': 'NaughtaDrill, all exercises' }, h('span', { class: 'logo' }, icon('clock', 20)), h('span', null, 'NaughtaDrill')),
    inSession ? h('div', { class: 'ex' }, h('span', { class: 'ex-name' }, S.meta.name || 'Untitled exercise'), h('span', { class: 'chip state ' + statusOf(S) }, statusText(statusOf(S)))) : null,
    h('span', { class: 'spacer' }),
    inSession && S.clock.startedAt ? h('span', { class: 'clock mono', 'data-clock': '', 'aria-hidden': 'true' }, D.fmtElapsed(elapsed())) : null,
    btn('Verify', { icon: 'shield', kind: 'ghost', label: 'Verify', onclick: () => go('verify') }),
    btn('', { icon: theme === 'dark' ? 'sun' : 'moon', label: 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme', kind: 'ghost', onclick: toggleTheme }),
    btn('', { icon: 'help', label: 'Keyboard shortcuts', kind: 'ghost', onclick: showHelp }));
}

function tabKey(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const tabs = Array.from($tabs.querySelectorAll('[role=tab]:not([disabled])'));
  const i = tabs.indexOf(e.currentTarget);
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  if (next) { e.preventDefault(); next.click(); }
}

function renderTabs() {
  if (!S || view === 'home' || view === 'verify') { $tabs.hidden = true; $tabs.replaceChildren(); return; }
  $tabs.hidden = false;
  const started = S.clock.state !== 'idle';
  $tabs.replaceChildren(...[['setup', 'Setup', true], ['run', 'Run', started], ['debrief', 'Debrief', started], ['report', 'Report', started]].map(([id, label, on]) => h('button', {
    type: 'button', role: 'tab', class: 'tab' + (view === id ? ' on' : ''), 'aria-selected': view === id ? 'true' : 'false', tabindex: view === id ? '0' : '-1',
    disabled: !on, onclick: () => go(id), onkeydown: tabKey
  }, label)));
}

function render(top) {
  const y = window.scrollY;
  const active = document.activeElement;
  const fromTab = !!(active && active.getAttribute && active.getAttribute('role') === 'tab');
  document.title = (S && view !== 'home' && view !== 'verify' ? (S.meta.name || 'Untitled exercise') + ' - ' : '') + 'NaughtaDrill';
  renderHeader();
  renderTabs();
  let node;
  if (view === 'verify') node = verifyView();
  else if (!S || view === 'home') node = homeView();
  else node = { setup: setupView, run: runView, debrief: debriefView, report: reportView }[view]();
  $main.replaceChildren(node);
  fitLines();
  window.scrollTo(0, top ? 0 : y);
  lastDue = dueIds().join();
  if (top) {
    const tab = fromTab ? $tabs.querySelector('[aria-selected="true"]') : null;
    if (tab) tab.focus();
    else $main.focus({ preventScroll: true });
  }
}

function rerender(focusSel) {
  if (!focusSel) { keepFocus(() => render(false)); return; }
  render(false);
  const el = document.querySelector(focusSel);
  if (el) el.focus();
}

function fitLines() {
  for (const el of $main.querySelectorAll('textarea.line')) fit(el);
}

function showHelp() {
  const rows = [['N', 'Release the next inject'], ['Space', 'Pause or resume the clock'], ['D', 'Write a decision'], ['R', 'Room view'], ['B', 'Blank the room display'], ['Ctrl+Enter', 'Log the decision you are typing'], ['?', 'This list']];
  openDialog('Keyboard shortcuts', h('table', { class: 'tbl keys' }, h('tbody', null, rows.map(([k, t]) => h('tr', null, h('td', null, h('kbd', null, k)), h('td', null, t))))),
    [{ label: 'Close', value: true, kind: 'primary' }]);
}

function typing(t) {
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

function onKey(e) {
  if (e.key === 'Escape' && roomOn) { closeRoom(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (e.key === '?') { e.preventDefault(); showHelp(); return; }
  if (!S) return;
  if (k === 'r' && S.clock.state !== 'idle') { e.preventDefault(); if (roomOn) closeRoom(); else openRoom(); return; }
  if (k === 'b' && (roomOn || roomWindowOpen())) { toggleBlank(); return; }
  if (view !== 'run') return;
  if (k === 'n' && running()) { e.preventDefault(); releaseNext(); }
  else if (k === 'd') { e.preventDefault(); const ta = document.getElementById('composer-text'); if (ta && !ta.disabled) ta.focus(); }
  else if (e.key === ' ' && (e.target === document.body || e.target === $main) && !S.seal) {
    e.preventDefault();
    if (S.clock.state === 'running') pauseNow(); else if (S.clock.state === 'paused') resumeNow();
  }
}

function tick() {
  if (!S || !S.clock.startedAt) return;
  const n = now();
  const t = D.fmtElapsed(D.elapsedMs(S, n));
  const docs = [document];
  if (roomWin && !roomWin.closed) docs.push(roomWin.document);
  for (const d of docs) for (const el of d.querySelectorAll('[data-clock]')) if (el.textContent !== t) el.textContent = t;
  // the second screen was closed, or opened, since the bar was drawn
  if (view === 'run' && !!document.getElementById('btn-window') === roomWindowOpen()) refreshRun();
  if (S.clock.state !== 'running' || S.seal) return;
  const next = document.getElementById('next-up');
  if (next) fillNext(next);
  if (++beat % 60 === 0) { S.updatedAt = new Date(n).toISOString(); persist(S); }
  if (view === 'run') {
    const due = dueIds().join();
    const inLeft = document.activeElement && document.activeElement.closest && document.activeElement.closest('#run-left') && typing(document.activeElement);
    if (due !== lastDue && !inLeft) { lastDue = due; refreshRun(); }
  }
}

function init() {
  initTheme();
  $header = h('header', { class: 'top' });
  $tabs = h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Exercise sections' });
  $main = h('main', { id: 'main', tabindex: '-1' });
  $app.append($header, $tabs, $main, h('div', { id: 'toasts', 'aria-live': 'polite' }));
  window.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && roomOn) closeRoom(); });
  window.addEventListener('resize', fitLines);
  window.addEventListener('beforeunload', saveNow);
  const failed = (msg) => {
    try { saveNow(); } catch (err) { /* the message below still matters */ }
    toast('Something went wrong: ' + (msg || 'unknown error') + '. Your exercise was saved, but export a copy before you go on.', 'error');
  };
  window.addEventListener('error', (e) => failed(e.message));
  window.addEventListener('unhandledrejection', (e) => failed(e.reason && e.reason.message));
  window.addEventListener('storage', (e) => {
    if (S && e.key === 'naughtadrill.s.' + S.id && e.newValue !== null) {
      toast('This exercise was changed in another tab or window. Keep it open in one place, or one copy will overwrite the other.', 'error');
    }
  });
  setInterval(tick, 500);
  render(true);
}

init();
