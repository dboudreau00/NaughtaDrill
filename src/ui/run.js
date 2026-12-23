let focusId = '';
let adhocOpen = false;
const adhocDraft = { title: '', from: '', body: '', expect: '' };
const composerTags = new Set();
let composerNoLink = false;
let logFilter = 'all';
let logAll = false;
let composerBy = '';
let composerDraft = '';
let amending = 0;
let amendDraft = '';
let roomOn = false;
let roomWin = null;
let roomShow = '';
let roomBlank = false;
let lastId = '';

// what is half typed or selected belongs to one exercise and never shows up in the next one
function resetUi() {
  focusId = '';
  adhocOpen = false;
  Object.assign(adhocDraft, { title: '', from: '', body: '', expect: '' });
  composerTags.clear();
  composerNoLink = false;
  composerBy = '';
  composerDraft = '';
  logFilter = 'all';
  logAll = false;
  amending = 0;
  amendDraft = '';
  roomShow = '';
  roomBlank = false;
  resetDebrief();
}

function useSession(s) {
  document.querySelectorAll('.toast.offer').forEach((t) => t.remove());
  S = s;
  fresh = false;
  if (s && s.id !== lastId) {
    resetUi();
    lastId = s.id;
  }
  refreshRoom();
}

const roomWindowOpen = () => !!(roomWin && !roomWin.closed);
const liveEdit = () => S.clock.state !== 'idle' && !S.seal;
const running = () => S.clock.state === 'running' && !S.seal;

function currentFocusId() {
  const list = D.injectList(S);
  if (focusId && list.some((x) => x.id === focusId)) return focusId;
  const released = list.filter((x) => x.state.status === 'released').sort((a, b) => String(b.state.releasedAt).localeCompare(String(a.state.releasedAt)));
  if (released.length) return released[0].id;
  const pending = list.find((x) => x.state.status === 'pending');
  return pending ? pending.id : '';
}

function dueIds() {
  if (!S || S.clock.state !== 'running') return [];
  const e = elapsed();
  return D.injectList(S).filter((x) => !x.adhoc && x.state.status === 'pending' && x.at * 60000 <= e).map((x) => x.id);
}

function releaseOne(id) {
  if (act(() => D.releaseInject(S, id, now()))) {
    focusId = id;
    roomShow = id;
    roomBlank = false;
    refreshRun();
    refreshRoom();
    showFocused(true);
  }
}

// keeps the chosen inject in sight: its row in the list, and its text when the columns are stacked on a small screen
function showFocused(jumpToText) {
  const c = document.getElementById('run-center');
  const row = document.querySelector('#run-left .inj.focus');
  const list = document.querySelector('#run-left .injects');
  if (!c) return;
  c.scrollTop = 0;
  if (row && list) {
    const box = list.scrollHeight > list.clientHeight + 1 ? list : document.getElementById('run-left');
    const r = row.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (box.scrollHeight > box.clientHeight + 1) {
      // the heading of the column stays put above the rows
      const top = b.top + (box === list ? 0 : box.querySelector('.col-head').offsetHeight) + 8;
      if (r.top < top) box.scrollTop -= top - r.top;
      else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 8;
    }
  }
  if (jumpToText && window.innerWidth <= 860) window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 60);
}

function toggleBlank() {
  roomBlank = !roomBlank;
  refreshRoom();
  refreshRun();
}

function releaseNext() {
  const next = D.injectList(S).find((x) => x.state.status === 'pending');
  if (next) releaseOne(next.id);
  else toast('Every inject has been released or skipped.');
}

function skipOne(id) { if (act(() => D.skipInject(S, id, now()))) refreshRun(); }
function pauseNow() { if (act(() => D.pauseExercise(S, now()))) { refreshRun(); refreshRoom(); } }
function resumeNow() { if (act(() => D.resumeExercise(S, now()))) { refreshRun(); refreshRoom(); } }

async function endNow() {
  const ok = await confirmDialog('End the exercise?', 'The clock stops. You can still add findings and actions in the debrief.', 'End exercise', 'danger');
  if (ok && act(() => D.endExercise(S, now()))) { refreshRoom(); go('debrief'); }
}

function pxBar() {
  const list = D.injectList(S).filter((i) => !i.adhoc);
  const done = list.filter((i) => i.state.status === 'released' || i.state.status === 'skipped').length;
  const live = S.clock.state === 'running' || S.clock.state === 'paused';
  const cells = list.map((i, n) => h('i', { class: n < done ? 'on' : n === done && live ? 'due' : '' }));
  return h('div', { class: 'pxbar' }, h('div', { class: 'pxbar-cells', 'aria-hidden': 'true' }, cells),
    h('span', { class: 'pxbar-n mono' }, done + ' of ' + list.length + ' injects'));
}

function nextUp() {
  const n = D.injectList(S).find((x) => !x.adhoc && x.state.status === 'pending');
  if (!n) return null;
  const left = n.at * 60000 - elapsed();
  const late = Math.floor(-left / 60000);
  return { title: n.title, due: left <= 0, when: left > 0 ? 'Next in ' + D.fmtElapsed(left + 999) : late < 1 ? 'Due now' : 'Due ' + late + ' min ago' };
}

function fillNext(el) {
  const n = nextUp();
  const key = n ? n.when + n.title : '';
  if (el.dataset.key === key && el.childNodes.length) return;
  el.dataset.key = key;
  el.className = 'nextup' + (n && n.due ? ' due' : '');
  put(el, n ? [h('span', { class: 'nextup-w mono' }, n.when), h('span', { class: 'nextup-t', title: n.title }, n.title)] : null);
}

function runBar() {
  const st = S.clock.state;
  const live = (st === 'running' || st === 'paused') && !S.seal;
  const next = h('div', { id: 'next-up' });
  if (live && S.scenario) fillNext(next);
  return h('div', { class: 'runbar', id: 'runbar' },
    h('span', { class: 'chip state ' + statusOf(S) }, statusText(statusOf(S))),
    h('span', { class: 'big-clock mono', 'data-clock': '' }, D.fmtElapsed(elapsed())),
    live && S.scenario ? btn('Release next', { kind: 'primary', icon: 'play', disabled: !running() || !D.injectList(S).some((x) => x.state.status === 'pending'), onclick: releaseNext, title: 'Release the next inject (N)', kbd: 'N' }) : null,
    !S.seal && st === 'running' ? btn('Pause', { icon: 'pause', onclick: pauseNow, title: 'Pause (Space)', kbd: 'Space' }) : null,
    !S.seal && st === 'paused' ? btn('Resume', { kind: 'primary', icon: 'play', onclick: resumeNow, title: 'Resume (Space)', kbd: 'Space' }) : null,
    S.scenario ? pxBar() : null,
    next,
    btn('Room view', { icon: 'screen', onclick: openRoom, title: 'Full screen display for the room (R)', kbd: 'R' }),
    roomWindowOpen()
      ? btn(roomBlank ? 'Unblank screen' : 'Blank screen', { icon: roomBlank ? 'eye' : 'x', onclick: toggleBlank, title: 'Hide or show the inject on the second screen (B)', kbd: 'B' })
      : btn('Second screen', { id: 'btn-window', icon: 'window', kind: 'ghost', onclick: openRoomWindow, title: 'Open the display in its own window' }),
    live ? btn('End exercise', { id: 'btn-end', kind: 'danger', icon: 'stop', onclick: endNow }) : btn('Debrief', { kind: 'primary', onclick: () => go('debrief') }));
}

function statusIcon(st, due) {
  if (st === 'released') return icon('check', 16);
  if (st === 'skipped') return icon('x', 16);
  return icon(due ? 'clock' : 'circle', 16);
}

function injectItem(inj, due, focus) {
  const st = inj.state.status;
  return h('li', null, h('button', {
    type: 'button', class: 'inj ' + st + (due ? ' due' : '') + (inj.id === focus ? ' focus' : ''), 'aria-current': inj.id === focus ? 'true' : null,
    onclick: () => { focusId = inj.id; refreshRun(); showFocused(true); }
  },
  h('span', { class: 'inj-state' }, statusIcon(st, due)),
  h('span', { class: 'inj-main' }, h('span', { class: 'inj-title' }, inj.title), h('span', { class: 'inj-sub' }, [inj.clock, inj.phase].filter(Boolean).join(' / '))),
  h('span', { class: 'inj-when mono' }, st === 'released' ? D.fmtElapsed(inj.state.ms) : st === 'skipped' ? 'skipped' : inj.adhoc ? '' : 'T+' + inj.at + 'm')));
}

function adhocForm() {
  const f = adhocDraft;
  return h('div', { class: 'adhoc' },
    field('Title', input(f, 'title', { max: 200, label: 'Inject title' })),
    field('From', input(f, 'from', { max: 100, label: 'Inject from' })),
    field('What the room is told', area(f, 'body', { rows: 3, max: 4000 })),
    field('Expected actions', area(f, 'expect', { rows: 3, max: 2000, placeholder: 'One per line' })),
    h('div', { class: 'rowline end' },
      btn('Cancel', { kind: 'ghost', onclick: () => { adhocOpen = false; refreshRun(); } }),
      btn('Release now', { kind: 'primary', icon: 'play', disabled: !running(), onclick: releaseAdhoc })));
}

function releaseAdhoc() {
  const f = adhocDraft;
  const inj = act(() => D.addAdhocInject(S, { title: f.title, from: f.from, body: f.body, expect: f.expect.split('\n') }, now()));
  if (inj && inj.id) {
    Object.assign(adhocDraft, { title: '', from: '', body: '', expect: '' });
    adhocOpen = false;
    focusId = inj.id;
    roomShow = inj.id;
    roomBlank = false;
    refreshRun();
    refreshRoom();
    showFocused(true);
  }
}

function fillLeft(el) {
  const list = D.injectList(S);
  const due = new Set(dueIds());
  const focus = currentFocusId();
  put(el,
    h('div', { class: 'col-head' }, h('h2', null, 'Injects'),
      btn('Add inject', { kind: S.scenario ? 'sm' : adhocOpen ? '' : 'primary', icon: 'plus', disabled: !running(), title: 'Put your own prompt in front of the room', onclick: () => { adhocOpen = !adhocOpen; refreshRun(); if (adhocOpen) document.querySelector('.adhoc input').focus(); } })),
    adhocOpen ? adhocForm() : null,
    list.length ? h('ol', { class: 'injects' }, list.map((x) => injectItem(x, due.has(x.id), focus))) : adhocOpen ? null : h('p', { class: 'muted pad' }, 'No injects. Use Add inject to put a prompt in front of the room.'));
}

function seg(inj, i, x, enabled) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Result for ' + x.text },
    [['done', 'Done'], ['partial', 'Partial'], ['missed', 'Missed']].map(([v, l]) => h('button', {
      type: 'button', class: 'seg-b ' + v, 'aria-pressed': x.status === v ? 'true' : 'false', disabled: !enabled,
      onclick: () => { if (act(() => D.markExpect(S, inj.id, i, x.status === v ? 'pending' : v, now()))) refreshRun(); }
    }, l)));
}

function stateChip(inj) {
  const st = inj.state.status;
  if (st === 'released') return chip('Released ' + D.fmtElapsed(inj.state.ms), 'released');
  if (st === 'skipped') return chip('Skipped', 'state setup');
  return chip('Not released', 'state setup');
}

function fillCenter(el) {
  const inj = D.injectList(S).find((x) => x.id === currentFocusId());
  if (!inj) {
    put(el, h('div', { class: 'card empty' }, h('h2', null, 'No inject yet'),
      h('p', { class: 'muted' }, 'This exercise has no scenario. Use Add inject to put a prompt in front of the room, and log what the room decides.')));
    return;
  }
  const st = inj.state.status;
  const onScreen = roomWindowOpen() && !roomBlank && (roomCurrent() || {}).id === inj.id;
  const nodes = [h('article', { class: 'card spot' },
    h('div', { class: 'card-head' },
      h('div', { class: 'chips' }, inj.phase ? chip(inj.phase) : null, inj.clock ? chip(inj.clock) : null, stateChip(inj)),
      st !== 'released' ? null : onScreen ? chip('On the second screen', 'released')
        : btn('Show on room screen', { kind: 'sm', icon: 'screen', onclick: () => { roomShow = inj.id; roomBlank = false; refreshRoom(); if (!roomOn && !roomWindowOpen()) openRoom(); else refreshRun(); } })),
    h('h2', { class: 'inj-h' }, inj.title),
    inj.from ? h('p', { class: 'muted' }, 'From ' + inj.from) : null,
    h('div', { class: 'body' }, paras(inj.body)),
    inj.roles.length ? h('div', { class: 'chips' }, h('span', { class: 'lbl' }, 'Responders'), inj.roles.map((r) => chip(roleName(r), 'role'))) : null,
    st === 'released' ? null : h('div', { class: 'rowline' },
      btn(st === 'skipped' ? 'Release after all' : 'Release', { kind: 'primary', icon: 'play', disabled: !running(), onclick: () => releaseOne(inj.id) }),
      st === 'pending' ? btn('Skip', { icon: 'skip', disabled: !liveEdit(), onclick: () => skipOne(inj.id) }) : null))];

  if (inj.questions.length || inj.notes || inj.tags.length) {
    nodes.push(h('article', { class: 'card fac' },
      h('div', { class: 'lbl' }, 'Facilitator only'),
      inj.questions.length ? [h('h3', null, 'Ask the room'), h('ul', null, inj.questions.map((q) => h('li', null, q)))] : null,
      inj.notes ? [h('h3', null, 'Notes'), h('p', null, inj.notes)] : null,
      inj.tags.length ? h('div', { class: 'chips' }, inj.tags.map((t) => chip(t, 'tag'))) : null));
  }
  if (inj.expect.length) {
    const enabled = st === 'released' && liveEdit();
    nodes.push(h('article', { class: 'card exp' },
      h('div', { class: 'card-head' }, h('h2', null, 'Expected actions'), h('span', { class: 'muted small' }, enabled ? 'Mark what you see' : st === 'pending' ? 'Release the inject to assess it' : '')),
      h('ul', { class: 'explist' }, inj.state.expect.map((x, i) => h('li', null,
        h('span', { class: 'ex-t' }, x.text),
        x.status !== 'pending' ? h('span', { class: 'muted small mono' }, D.fmtElapsed(x.ms)) : null,
        seg(inj, i, x, enabled))))));
  }
  put(el, nodes);
}

function linkedInject() {
  if (composerNoLink) return '';
  const inj = D.injectList(S).find((x) => x.id === currentFocusId());
  return inj && inj.state.status === 'released' ? inj.id : '';
}

function fillComposerMeta(root) {
  const link = root.querySelector('#composer-link');
  const id = linkedInject();
  put(link, id
    ? h('button', { type: 'button', class: 'chip link', title: 'Unlink from this inject', onclick: () => { composerNoLink = true; refreshRun(); } }, 'Re: ' + injectTitle(id), icon('x', 12))
    : composerNoLink && currentFocusId()
      ? h('button', { type: 'button', class: 'chip link off', onclick: () => { composerNoLink = false; refreshRun(); } }, 'Link to current inject')
      : null);
  const on = liveEdit();
  for (const el of root.querySelectorAll('textarea, select, .tagb, #btn-note, #btn-decision')) el.disabled = !on;
}

function submitLog(kind) {
  const ta = document.getElementById('composer-text');
  const by = document.getElementById('composer-by').value;
  if (act(() => D.logEntry(S, kind, { text: ta.value, by, tags: Array.from(composerTags), inject: linkedInject() }, now()))) {
    ta.value = '';
    composerDraft = '';
    composerTags.clear();
    document.querySelectorAll('#composer .tagb').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    refreshRun();
    ta.focus();
  }
}

function composerView() {
  const ta = h('textarea', { id: 'composer-text', rows: 3, maxlength: 2000, placeholder: 'What was decided or noted? Ctrl+Enter logs a decision.', 'aria-label': 'Log entry' });
  ta.value = composerDraft;
  ta.addEventListener('input', () => { composerDraft = ta.value; });
  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submitLog('decision'); }
  });
  const by = h('select', { id: 'composer-by', 'aria-label': 'Said by' }, h('option', { value: '' }, 'Said by'), roleNames().map((r) => h('option', { value: r }, r)));
  by.value = composerBy;
  if (by.value !== composerBy) by.value = '';
  by.addEventListener('change', () => { composerBy = by.value; });
  const tags = h('div', { class: 'tagrow', role: 'group', 'aria-label': 'Decision type' }, D.DECISION_TAGS.map((t) => h('button', {
    type: 'button', class: 'tagb', 'aria-pressed': composerTags.has(t.id) ? 'true' : 'false',
    onclick: (e) => {
      if (composerTags.has(t.id)) composerTags.delete(t.id); else composerTags.add(t.id);
      e.currentTarget.setAttribute('aria-pressed', composerTags.has(t.id) ? 'true' : 'false');
    }
  }, t.label)));
  return h('div', { class: 'card composer', id: 'composer' },
    h('div', { class: 'card-head' }, h('h2', null, 'Log'), h('div', { id: 'composer-link' })),
    ta, h('div', { class: 'rowline' }, by), tags,
    h('div', { class: 'rowline end' },
      btn('Log note', { id: 'btn-note', onclick: () => submitLog('note') }),
      btn('Log decision', { id: 'btn-decision', kind: 'primary', onclick: () => submitLog('decision'), title: 'Ctrl+Enter' })));
}

const KIND_LABEL = { clock: 'Clock', inject: 'Inject', decision: 'Decision', note: 'Note', expect: 'Assessment', amend: 'Correction' };

function logText(en) {
  if (en.kind === 'amend') return 'Corrects #' + en.ref + ': ' + en.text;
  if (en.kind === 'expect') return D.expectLabel(en.status) + ': ' + en.text;
  if (en.kind === 'inject') return (en.status === 'skipped' ? 'Skipped: ' : '') + en.text + (en.clock ? ' (' + en.clock + ')' : '');
  return en.text || '';
}

function amendForm(en) {
  const ta = h('textarea', { rows: 2, maxlength: 2000, 'aria-label': 'Correction' });
  ta.value = amendDraft;
  ta.addEventListener('input', () => { amendDraft = ta.value; });
  return h('div', { class: 'amend' }, ta, h('div', { class: 'rowline end' },
    btn('Cancel', { kind: 'ghost sm', onclick: () => { amending = 0; refreshRun(); } }),
    btn('Save correction', { kind: 'primary sm', onclick: () => { if (act(() => D.amendEntry(S, en.n, amendDraft, now()))) { amending = 0; amendDraft = ''; refreshRun(); } } })));
}

function logItem(en, readOnly) {
  const amendedBy = S.log.find((x) => x.kind === 'amend' && x.ref === en.n);
  const canAmend = !readOnly && (en.kind === 'decision' || en.kind === 'note') && liveEdit();
  return h('li', { class: 'log-i ' + en.kind },
    h('span', { class: 'log-t mono' }, D.fmtElapsed(en.ms), h('span', { class: 'log-n' }, '#' + en.n)),
    h('div', { class: 'log-b' },
      h('div', { class: 'log-h' },
        h('span', { class: 'kind' }, KIND_LABEL[en.kind] || en.kind),
        en.by ? h('span', { class: 'muted' }, en.by) : null,
        (en.tags || []).map((t) => chip(D.tagLabel(t), 'tag')),
        en.inject && en.kind !== 'inject' ? h('span', { class: 'muted small' }, 're ' + injectTitle(en.inject)) : null),
      h('p', { class: 'log-x' }, logText(en)),
      amendedBy ? h('p', { class: 'muted small' }, 'Corrected in #' + amendedBy.n) : null,
      canAmend ? (amending === en.n ? amendForm(en) : btn('Add correction', { kind: 'ghost sm', onclick: () => { amending = en.n; amendDraft = ''; refreshRun(); const ta = document.querySelector('.amend textarea'); if (ta) ta.focus(); } })) : null));
}

function fillLog(el) {
  const match = (en) => logFilter === 'all' || (logFilter === 'decisions' && (en.kind === 'decision' || en.kind === 'amend')) || (logFilter === 'notes' && en.kind === 'note');
  const entries = S.log.filter(match).reverse();
  const shown = logAll ? entries : entries.slice(0, 150);
  const filters = [['all', 'All'], ['decisions', 'Decisions'], ['notes', 'Notes']].map(([v, l]) => h('button', {
    type: 'button', class: 'chip filt' + (logFilter === v ? ' on' : ''), 'aria-pressed': logFilter === v ? 'true' : 'false', onclick: () => { logFilter = v; refreshRun(); }
  }, l));
  put(el,
    h('div', { class: 'col-head' }, h('h2', null, 'Timeline'), h('div', { class: 'chips' }, filters)),
    entries.length ? h('ol', { class: 'log' }, shown.map((en) => logItem(en))) : h('p', { class: 'muted pad' }, 'Nothing logged yet.'),
    entries.length > shown.length ? btn('Show all ' + entries.length + ' entries', { kind: 'ghost', onclick: () => { logAll = true; refreshRun(); } }) : null);
}

function refreshRun() {
  if (view === 'run' && S) keepFocus(redrawRun);
}

function redrawRun() {
  // what is drawn now is up to date, so the next tick has no reason to replace the buttons under a click
  lastDue = dueIds().join();
  const bar = document.getElementById('runbar');
  if (bar) bar.replaceWith(runBar());
  const l = document.getElementById('run-left');
  if (l) fillLeft(l);
  const c = document.getElementById('run-center');
  if (c) fillCenter(c);
  const g = document.getElementById('run-log');
  if (g) fillLog(g);
  const k = document.getElementById('composer');
  if (k) fillComposerMeta(k);
}

function runView() {
  if (S.clock.state === 'idle') {
    return h('div', { class: 'card empty' }, h('h2', null, 'Not started'), h('p', { class: 'muted' }, 'Start the exercise on the Setup tab.'), btn('Go to Setup', { onclick: () => go('setup') }));
  }
  const left = h('section', { class: 'col', id: 'run-left', 'aria-label': 'Injects' });
  const center = h('section', { class: 'col', id: 'run-center', 'aria-label': 'Current inject' });
  const log = h('div', { id: 'run-log' });
  const composer = composerView();
  const right = h('section', { class: 'col', id: 'run-right', 'aria-label': 'Log' }, composer, log);
  fillLeft(left);
  fillCenter(center);
  fillLog(log);
  fillComposerMeta(composer);
  return h('div', { class: 'runwrap' }, runBar(), h('div', { class: 'run' }, left, center, right));
}

function roomCurrent() {
  const list = D.injectList(S).filter((x) => x.state.status === 'released');
  return list.find((x) => x.id === roomShow) || list.slice().sort((a, b) => String(b.state.releasedAt).localeCompare(String(a.state.releasedAt)))[0] || null;
}

function renderRoom(root) {
  if (!S) {
    put(root, h('div', { class: 'room-main idle' }, h('h1', null, 'No exercise open')));
    return;
  }
  const list = D.injectList(S).filter((x) => x.state.status === 'released');
  const cur = roomBlank ? null : roomCurrent();
  const st = S.clock.state;
  const stateText = S.seal ? 'Sealed' : st === 'running' ? 'Running' : st === 'paused' ? 'Paused' : st === 'ended' ? 'Ended' : 'Not started';
  put(root,
    h('header', { class: 'room-top' },
      h('span', { class: 'room-name' }, h('span', { class: 'room-ex' }, 'Exercise'), S.meta.name),
      h('span', { class: 'room-clock mono', 'data-clock': '' }, D.fmtElapsed(elapsed())),
      h('span', { class: 'room-state' }, stateText)),
    cur
      ? h('div', { class: 'room-main' },
        h('div', { class: 'room-meta' }, [cur.clock, cur.phase].filter(Boolean).join('   ')),
        h('h1', null, cur.title),
        cur.from ? h('p', { class: 'room-from' }, 'From ' + cur.from) : null,
        h('div', { class: 'room-body' }, paras(cur.body)))
      : h('div', { class: 'room-main idle' }, h('h1', null, roomBlank ? 'Discussion' : st === 'idle' ? 'Waiting to start' : 'Nothing on screen yet')),
    list.length > 1 ? h('footer', { class: 'room-foot' }, list.filter((x) => x !== cur).slice(-4).map((x) => h('span', { class: 'room-prev' }, x.title))) : null);
}

function refreshRoom() {
  const body = document.getElementById('room-body');
  if (roomOn && body && S) renderRoom(body);
  if (roomWindowOpen()) {
    const r = roomWin.document.getElementById('room-root');
    if (r) renderRoom(r);
  }
}

function openRoom() {
  if (roomOn || !S) return;
  roomOn = true;
  roomBlank = false;
  const body = h('div', { id: 'room-body', class: 'room-inner' });
  const root = h('div', { class: 'room', id: 'room-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Room display' },
    body, btn('Close', { id: 'room-close', kind: 'room-close', icon: 'x', onclick: closeRoom }));
  document.body.append(root);
  renderRoom(body);
  document.getElementById('room-close').focus();
  if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
}

function closeRoom() {
  roomOn = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  const r = document.getElementById('room-overlay');
  if (r) r.remove();
}

function openRoomWindow() {
  if (!S) return;
  const w = window.open('', 'naughtadrill-room', 'popup,width=1280,height=720');
  if (!w) { toast('The browser blocked the second window. Use Room view instead.', 'error'); return; }
  roomBlank = false;
  const css = document.getElementById('app-css').textContent;
  w.document.open();
  w.document.write('<!doctype html><html lang="en" data-theme="' + theme + '"><head><meta charset="utf-8"><title>NaughtaDrill room display</title><style>' + css + '</style></head><body class="room-win"><div id="room-root" class="room"></div></body></html>');
  w.document.close();
  roomWin = w;
  renderRoom(w.document.getElementById('room-root'));
  refreshRun();
}
