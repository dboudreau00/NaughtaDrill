const BUILTIN = (() => {
  try {
    return JSON.parse(document.getElementById('builtin-scenarios').textContent)
      .map((p) => D.validateScenario(p))
      .filter((r) => r.ok)
      .map((r) => r.scenario);
  } catch (e) {
    return [];
  }
})();

function createExercise(sc, custom) {
  S = D.newSession({ scenario: sc, custom: !!custom, now: now() });
  persist(S);
  go('setup');
}

async function importScenario(file) {
  try {
    const r = D.validateScenario(JSON.parse(await readFile(file, 2 * 1024 * 1024)));
    if (!r.ok) { await errorList('That scenario file has problems', r.errors); return; }
    createExercise(r.scenario, true);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message, 'error');
  }
}

async function importExercise(file) {
  try {
    const r = D.sanitizeSession(JSON.parse(await readFile(file)));
    if (!r.ok) { await errorList('That exercise file has problems', r.errors); return; }
    if (loadIndex().some((x) => x.id === r.session.id)) {
      const ok = await confirmDialog('Replace the saved copy?', 'An exercise with the same id is already on this device. Importing replaces it.', 'Replace', 'danger');
      if (!ok) return;
    }
    persist(r.session);
    toast('Imported ' + (r.session.meta.name || 'exercise'));
    openSession(r.session.id);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message, 'error');
  }
}

function filePicker(label, accept, onfile, o) {
  const x = o || {};
  const el = h('input', { type: 'file', accept, class: 'sr', tabindex: '-1', 'aria-hidden': 'true' });
  el.addEventListener('change', () => {
    if (el.files && el.files[0]) onfile(el.files[0]);
    el.value = '';
  });
  return h('span', null, btn(label, { icon: x.icon || 'upload', kind: x.kind, onclick: () => el.click() }), el);
}

function scenarioCard(sc) {
  return h('article', { class: 'card sc' },
    h('div', { class: 'sc-top' }, chip(sc.kind === 'technical' ? 'Technical' : 'Tabletop', sc.kind), h('span', { class: 'muted' }, sc.duration + ' min, ' + sc.injects.length + ' injects')),
    h('h3', null, sc.title),
    h('p', { class: 'clamp' }, sc.summary),
    btn('Use this scenario', { kind: 'primary', onclick: () => createExercise(sc, false) }));
}

function homeView() {
  const idx = loadIndex();
  const live = idx.filter((x) => x.status === 'running' || x.status === 'paused');
  const root = h('div', { class: 'home stack' });

  if (live.length) {
    root.append(h('section', { class: 'card resume' }, h('h2', null, 'In progress'),
      live.map((x) => h('div', { class: 'rowline' },
        h('div', { class: 'grow' }, h('strong', null, x.name), h('span', { class: 'muted' }, '  ' + statusText(x.status))),
        btn('Resume', { kind: 'primary', icon: 'play', onclick: () => openSession(x.id) })))));
  }

  root.append(h('section', null,
    h('h2', { class: 'sect' }, 'New exercise'),
    h('div', { class: 'cards' },
      BUILTIN.map(scenarioCard),
      h('article', { class: 'card sc' },
        h('div', { class: 'sc-top' }, chip('Open format')),
        h('h3', null, 'Facilitator led'),
        h('p', { class: 'clamp' }, 'No scenario. Name the exercise, put your own prompts in front of the room as ad hoc injects, and log what the room decides.'),
        btn('Start blank', { onclick: () => createExercise(null, false) })),
      h('article', { class: 'card sc' },
        h('div', { class: 'sc-top' }, chip('Your own pack')),
        h('h3', null, 'Import a scenario file'),
        h('p', { class: 'clamp' }, 'A scenario pack is one JSON file. The format is in docs/SCENARIOS.md. The file is checked before it is used.'),
        filePicker('Choose a file', '.json,application/json', importScenario)))));

  const rows = idx.map((x) => h('tr', null,
    h('td', null, h('strong', null, x.name || 'Untitled exercise'), x.scenario ? h('div', { class: 'muted small' }, x.scenario) : null),
    h('td', null, x.date || ''),
    h('td', null, chip(statusText(x.status), 'state ' + x.status)),
    h('td', { class: 'muted small' }, x.updated ? new Date(x.updated).toLocaleString() : ''),
    h('td', { class: 'right nowrap' },
      btn('Open', { onclick: () => openSession(x.id) }),
      btn('', { icon: 'repeat', label: 'Run ' + (x.name || 'exercise') + ' again', title: 'Run again: copy the setup into a new exercise', kind: 'ghost', onclick: () => runAgain(x.id) }),
      btn('', { icon: 'download', label: 'Download ' + (x.name || 'exercise'), kind: 'ghost', onclick: () => exportSession(x.id) }),
      btn('', { icon: 'trash', label: 'Delete ' + (x.name || 'exercise'), kind: 'ghost', onclick: () => deleteSession(x) }))));

  root.append(h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', null, 'Exercises on this device'),
      h('div', { class: 'row-actions' }, filePicker('Import exercise', '.json,application/json', importExercise, { kind: 'ghost' }))),
    rows.length
      ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Exercise', 'Date', 'Status', 'Updated', ''].map((t) => h('th', null, t)))), h('tbody', null, rows)))
      : h('p', { class: 'muted' }, 'Nothing saved yet. Exercises are kept in this browser until you delete them.')));

  root.append(h('p', { class: 'foot muted small' }, 'NaughtaDrill ' + D.VERSION + '. Everything stays in this browser. The page makes no network requests.'));
  return root;
}

function exportSession(id) {
  const raw = LS.get('naughtadrill.s.' + id);
  if (!raw) { toast('That exercise is no longer on this device.', 'error'); return; }
  try {
    const s = JSON.parse(raw);
    download(D.slug(s.meta && s.meta.name) + '-' + ((s.meta && s.meta.date) || 'exercise') + '.session.json', 'application/json', JSON.stringify(s, null, 2) + '\n');
  } catch (e) {
    toast('Could not read the saved exercise.', 'error');
  }
}

function runAgain(id) {
  const raw = LS.get('naughtadrill.s.' + id);
  let r;
  try { r = raw ? D.sanitizeSession(JSON.parse(raw)) : { ok: false, errors: ['That exercise is no longer on this device'] }; } catch (e) { r = { ok: false, errors: ['The saved copy is not valid JSON'] }; }
  if (!r.ok) { errorList('Could not copy that exercise', r.errors); return; }
  S = D.cloneSetup(r.session, { now: now() });
  persist(S);
  toast('New exercise with the same setup. Check it, then start.');
  go('setup');
}

async function deleteSession(x) {
  const ok = await confirmDialog('Delete this exercise?', 'This removes ' + (x.name || 'the exercise') + ' from this device. It cannot be undone. Download a copy first if you need one.', 'Delete', 'danger');
  if (!ok) return;
  removeSession(x.id);
  if (S && S.id === x.id) S = null;
  rerender();
}
