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
  useSession(D.newSession({ scenario: sc, custom: !!custom, now: now(), date: today() }));
  fresh = true;
  go('setup');
}

// the whole pack, for the facilitator to read before the day
function scenarioGuide(sc) {
  const label = (t) => h('div', { class: 'lbl' }, t);
  const bullets = (xs) => h('ul', null, xs.map((x) => h('li', null, x)));
  return h('div', { class: 'guide' },
    h('div', { class: 'chips' }, chip(sc.kind === 'technical' ? 'Technical' : 'Tabletop', sc.kind), chip(sc.duration + ' min'), chip(sc.injects.length + ' injects'),
      sc.roles.map((r) => chip(r.name, 'role'))),
    paras(sc.summary),
    sc.assumptions.length ? [label('Ground rules'), bullets(sc.assumptions)] : null,
    sc.objectives.length ? [label('Objectives'), h('ul', null, sc.objectives.map((o) => h('li', null, o.text, h('div', { class: 'muted small' }, o.criterion))))] : null,
    sc.injects.map((n) => h('article', { class: 'guide-i' },
      h('div', { class: 'guide-h' }, h('span', { class: 'mono muted' }, 'T+' + n.at + 'm'), h('h3', null, n.title), h('span', { class: 'muted small' }, [n.clock, n.phase].filter(Boolean).join(' / '))),
      n.from ? h('p', { class: 'muted small' }, 'From ' + n.from) : null,
      paras(n.body),
      n.questions.length ? [label('Ask the room'), bullets(n.questions)] : null,
      n.expect.length ? [label('Expected actions'), bullets(n.expect)] : null,
      n.notes ? [label('Notes'), h('p', null, n.notes)] : null)),
    sc.disclaimer ? h('p', { class: 'muted small' }, sc.disclaimer) : null,
    h('p', null, btn('Download this scenario to edit', { icon: 'download', onclick: () => download(sc.id + '.scenario.json', 'application/json', JSON.stringify(sc, null, 2) + '\n') })));
}

async function previewScenario(sc, canUse) {
  const use = await openDialog(sc.title, scenarioGuide(sc), [{ label: 'Close', value: false }].concat(canUse ? [{ label: 'Use this scenario', kind: 'primary', value: true }] : []), { wide: true });
  if (use === true) createExercise(sc, false);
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
    h('div', { class: 'rowline' },
      btn('Use this scenario', { kind: 'primary', onclick: () => createExercise(sc, false) }),
      btn('Preview', { kind: 'ghost', label: 'Preview ' + sc.title, onclick: () => previewScenario(sc, true) })));
}

const SAVED_SHOWN = 6;
let savedAll = false;

const SIGN_FONT = {
  T: ['###', '.#.', '.#.', '.#.', '.#.'], H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'],
  S: ['###', '#..', '###', '..#', '###'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'], O: ['###', '#.#', '#.#', '#.#', '###'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'], D: ['##.', '#.#', '#.#', '#.#', '##.'], R: ['##.', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###']
};

function signCells() {
  const cols = 44, rows = 15, lit = new Map();
  const write = (text, top, notTo) => {
    const widthOf = (ch) => (SIGN_FONT[ch] ? SIGN_FONT[ch][0].length : 2);
    let x = Math.floor((cols - text.split('').reduce((w, ch, i) => w + widthOf(ch) + (i ? 1 : 0), 0)) / 2);
    text.split('').forEach((ch, idx) => {
      const g = SIGN_FONT[ch];
      if (!g) { x += 3; return; }
      g.forEach((row, dy) => row.split('').forEach((p, dx) => { if (p === '#') lit.set((x + dx) + ',' + (top + dy), idx < (notTo || 0)); }));
      x += g[0].length + 1;
    });
  };
  write('THIS IS', 2);
  write('NOT A DRILL', 8, 3);
  return { cols, rows, lit };
}

function signView() {
  const { cols, rows, lit } = signCells();
  const cell = 9;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + cols * cell + ' ' + rows * cell);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'This is not a drill');
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = x + ',' + y;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', String(x * cell + 1));
      r.setAttribute('y', String(y * cell + 1));
      r.setAttribute('width', String(cell - 2));
      r.setAttribute('height', String(cell - 2));
      if (lit.has(k)) r.setAttribute('class', lit.get(k) ? 'n' : 'l');
      svg.append(r);
    }
  }
  const state = h('span', { class: 'live' }, 'Live');
  const fig = h('figure', { class: 'sign' },
    h('div', { class: 'sign-box' }, svg),
    h('figcaption', null, h('span', null, 'Practice is how that day goes better.'), state));
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const t = setInterval(() => {
      if (!fig.isConnected) { clearInterval(t); return; }
      const drill = fig.classList.toggle('drill');
      svg.setAttribute('aria-label', drill ? 'This is a drill' : 'This is not a drill');
      state.textContent = drill ? 'Exercise' : 'Live';
    }, 3200);
  }
  return fig;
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

  root.append(h('section', { class: 'hero' },
    h('div', null,
      h('h1', null, 'Run the exercise.', h('span', null, 'Keep the record.')),
      h('p', null, 'Tabletop and technical incident exercises from one offline file: timed injects, a hash-chained decision log, an after-action report, and an evidence record you can seal and verify.')),
    signView()));

  const create = h('section', null,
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
        h('p', { class: 'clamp' }, 'A scenario pack is one JSON file. To write your own, preview a scenario above, download it and edit it. The file is checked before it is used.'),
        filePicker('Choose a file', '.json,application/json', importScenario))));

  const rows = idx.slice(0, savedAll ? idx.length : SAVED_SHOWN).map((x) => h('tr', null,
    h('td', null, h('strong', null, x.name || 'Untitled exercise'), x.scenario ? h('div', { class: 'muted small' }, x.scenario) : null),
    h('td', null, x.date || ''),
    h('td', null, chip(statusText(x.status), 'state ' + x.status)),
    h('td', { class: 'muted small' }, x.updated ? new Date(x.updated).toLocaleString() : ''),
    h('td', { class: 'right nowrap' },
      btn('Open', { onclick: () => openSession(x.id) }),
      btn('', { icon: 'repeat', label: 'Run ' + (x.name || 'exercise') + ' again', title: 'Run again: copy the setup into a new exercise', kind: 'ghost', onclick: () => runAgain(x.id) }),
      btn('', { icon: 'download', label: 'Download ' + (x.name || 'exercise'), kind: 'ghost', onclick: () => exportSession(x.id) }),
      btn('', { icon: 'trash', label: 'Delete ' + (x.name || 'exercise'), kind: 'ghost', onclick: () => deleteSession(x) }))));

  const saved = h('section', { class: 'card', id: 'saved' },
    h('div', { class: 'card-head' }, h('h2', null, 'Exercises on this device'),
      h('div', { class: 'row-actions' }, filePicker('Import exercise', '.json,application/json', importExercise, { kind: 'ghost' }))),
    rows.length
      ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Exercise', 'Date', 'Status', 'Updated', ''].map((t) => h('th', null, t)))), h('tbody', null, rows)))
      : h('p', { class: 'muted' }, 'Nothing saved yet. Exercises are kept in this browser until you delete them.'),
    idx.length > rows.length ? btn('Show all ' + idx.length + ' exercises', { kind: 'ghost', onclick: () => { savedAll = true; rerender(); } }) : null);
  root.append(...(idx.length ? [saved, create] : [create, saved]));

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
  useSession(D.cloneSetup(r.session, { now: now(), date: today() }));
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
