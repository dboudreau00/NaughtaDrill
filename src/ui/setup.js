function plansCard(dis) {
  const rows = h('div', { class: 'rows' });
  S.meta.plans.forEach((p, i) => rows.append(h('div', { class: 'rowline' },
    h('div', { class: 'grow' }, input(p, 'name', { placeholder: 'Plan name', max: 100, disabled: dis, label: 'Plan name' })),
    input(p, 'version', { placeholder: 'Version', max: 40, disabled: dis, label: 'Plan version', class: 'narrow' }),
    btn('', { icon: 'trash', label: 'Remove plan', kind: 'ghost', disabled: dis, onclick: () => removeRow(S.meta.plans, i, 'Removed the plan') }))));
  return h('section', { class: 'card', id: 'plans' }, h('h2', null, 'Plans exercised'),
    rows.childNodes.length ? rows : h('p', { class: 'muted' }, 'Name the plans, runbooks or procedures this exercise tests, with the version.'),
    btn('Add plan', { icon: 'plus', disabled: dis || S.meta.plans.length >= D.LIMITS.plans, onclick: () => { S.meta.plans.push({ name: '', version: '' }); touch(); rerender('#plans .rowline:last-of-type input'); } }));
}

function participantsCard(dis) {
  const add = () => {
    const n = document.getElementById('new-p-name');
    const r = document.getElementById('new-p-role');
    if (act(() => D.addParticipant(S, { name: n.value, role: r.value }))) rerender('#new-p-name');
  };
  const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  const paste = (e) => {
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!/[\t\n]/.test(text.trim())) return;
    const people = D.parsePeople(text);
    if (!people.length) return;
    e.preventDefault();
    let added = 0;
    act(() => { for (const p of people) { D.addParticipant(S, p); added++; } });
    rerender('#new-p-name');
    if (added) toast('Added ' + added + (added === 1 ? ' person' : ' people'));
  };
  const rows = S.participants.map((p) => h('div', { class: 'rowline' },
    h('div', { class: 'grow' }, input(p, 'name', { max: 100, disabled: dis, label: 'Participant name' })),
    input(p, 'role', { max: 60, disabled: dis, list: 'roles-list', label: 'Role', class: 'mid' }),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: p.present, disabled: dis, onchange: (e) => { p.present = e.target.checked; touch(); } }), h('span', null, 'Present')),
    btn('', { icon: 'trash', label: 'Remove ' + p.name, kind: 'ghost', disabled: dis, onclick: () => removeListed('participants', p.id, 'Removed ' + p.name) })));
  const nameEl = h('input', { id: 'new-p-name', type: 'text', maxlength: 100, placeholder: 'Name', 'aria-label': 'New participant name', disabled: dis, onkeydown: enter, onpaste: paste });
  const roleEl = h('input', { id: 'new-p-role', type: 'text', maxlength: 60, placeholder: 'Role', list: 'roles-list', 'aria-label': 'New participant role', disabled: dis, class: 'mid', onkeydown: enter });
  return h('section', { class: 'card', id: 'participants' }, h('h2', null, 'Participants'),
    h('datalist', { id: 'roles-list' }, roleNames().map((r) => h('option', { value: r }))),
    rows.length ? h('div', { class: 'rows' }, rows) : h('p', { class: 'muted' }, 'Nobody listed yet.'),
    h('div', { class: 'rowline add' }, h('div', { class: 'grow' }, nameEl), roleEl, btn('Add', { icon: 'plus', disabled: dis, onclick: add })),
    dis ? null : h('p', { class: 'hint' }, 'To add several at once, paste a list into Name: one person per line, name then role.'));
}

function objectivesCard(dis) {
  const fixed = S.clock.state !== 'idle';
  const off = dis || fixed;
  const rows = S.objectives.map((o, i) => h('div', { class: 'obj' },
    h('div', { class: 'grow' },
      field('Objective', line(o, 'text', { max: 400, disabled: off, label: 'Objective ' + (i + 1) })),
      field('Success criterion', line(o, 'criterion', { max: 400, disabled: off, label: 'Success criterion ' + (i + 1) }))),
    btn('', { icon: 'trash', label: 'Remove objective ' + (i + 1), kind: 'ghost', disabled: off, onclick: () => removeRow(S.objectives, i, 'Removed the objective', () => S.clock.state === 'idle') })));
  return h('section', { class: 'card', id: 'objectives' },
    h('div', { class: 'card-head' }, h('h2', null, 'Objectives and success criteria'),
      fixed ? h('span', { class: 'muted small lockline' }, icon('lock', 14), 'Locked since the start') : h('span', { class: 'muted small' }, 'Set before the start, locked at the start')),
    rows.length ? h('div', { class: 'rows' }, rows) : h('p', { class: 'muted' }, 'No objectives yet. A criterion written before the exercise is what makes the result mean something.'),
    btn('Add objective', {
      icon: 'plus', disabled: off || S.objectives.length >= 30,
      onclick: () => { S.objectives.push({ id: uniqueId(S.objectives, 'obj-'), text: '', criterion: '', rating: '', measured: '', comment: '' }); touch(); rerender('#objectives .obj:last-of-type textarea'); }
    }));
}

function scenarioCardSide() {
  if (!S.scenario) {
    return h('section', { class: 'card' }, h('h2', null, 'No scenario'), h('p', { class: 'muted' }, 'You are running from your own plan. Put prompts in front of the room with Add inject on the Run tab.'));
  }
  const sc = S.scenario.data;
  return h('section', { class: 'card' },
    h('h2', null, 'Scenario'),
    h('p', { class: 'strong' }, sc.title),
    h('div', { class: 'chips' }, chip(sc.kind === 'technical' ? 'Technical' : 'Tabletop', sc.kind), chip(sc.duration + ' min'), chip(sc.injects.length + ' injects'), S.scenario.custom ? chip('Custom pack') : null),
    h('p', null, btn('Read the injects', { icon: 'eye', onclick: () => previewScenario(sc, false) })),
    paras(sc.summary),
    sc.assumptions.length ? [h('div', { class: 'lbl' }, 'Ground rules'), h('ul', null, sc.assumptions.map((a) => h('li', null, a)))] : null,
    sc.roles.length ? [h('div', { class: 'lbl' }, 'Roles in the scenario'), h('div', { class: 'chips' }, sc.roles.map((r) => chip(r.name, 'role')))] : null,
    sc.disclaimer ? h('p', { class: 'muted small' }, sc.disclaimer) : null);
}

function setupChecks() {
  const m = S.meta;
  return [
    ['Name the exercise', !!m.name.trim(), 'setup', '#ex-name'],
    ['Name the facilitator', !!m.facilitator.trim(), 'setup', '#ex-facilitator'],
    ['List the plans being tested', m.plans.some((p) => p.name.trim()), 'setup', '#plans'],
    ['List the participants', S.participants.length > 0, 'setup', '#new-p-name'],
    ['Give every objective a success criterion', S.objectives.length > 0 && S.objectives.every((o) => o.text.trim() && o.criterion.trim()), 'setup', '#objectives']
  ];
}

function refreshSetupChecks() {
  const el = document.getElementById('setup-check');
  if (el) keepFocus(() => put(el, checklist(setupChecks())));
}

async function startNow() {
  if (!S.meta.name.trim()) { toast('Name the exercise first.', 'error'); jump('setup', '#ex-name'); return; }
  S.objectives = S.objectives.filter((o) => o.text.trim() || o.criterion.trim());
  if (S.objectives.some((o) => !o.text.trim() || !o.criterion.trim())) {
    toast('Each objective needs a statement and a success criterion.', 'error');
    rerender();
    return;
  }
  if (!S.participants.length) {
    const ok = await confirmDialog('No participants listed', 'Start without a participant list? You can add people later in Setup.', 'Start');
    if (!ok) return;
  }
  if (act(() => D.startExercise(S, now()))) go('run');
}

function setupView() {
  const dis = locked();
  const m = S.meta;
  const started = S.clock.state !== 'idle';
  const main = h('div', { class: 'stack' },
    h('section', { class: 'card' }, h('h2', null, 'Exercise'),
      h('div', { class: 'grid2' },
        field('Name', input(m, 'name', { id: 'ex-name', max: 200, disabled: dis, label: 'Exercise name', after: renderHeader })),
        field('Type', select(D.EXERCISE_TYPES.map((t) => [t.id, t.label]), m.type, (v) => { m.type = v; touch(); }, { disabled: dis })),
        field('Date', input(m, 'date', { type: 'date', max: 10, disabled: dis })),
        field('Location', input(m, 'location', { max: 100, disabled: dis })),
        field('Facilitator', input(m, 'facilitator', { id: 'ex-facilitator', max: 100, disabled: dis })),
        field('Scribe', input(m, 'scribe', { max: 100, disabled: dis })),
        field('Executive sponsor', input(m, 'sponsor', { max: 100, disabled: dis })))),
    h('section', { class: 'card' }, h('h2', null, 'Scope and limitations'),
      h('div', { class: 'grid2' },
        field('Scope', area(m, 'scope', { rows: 4, disabled: dis, label: 'Scope' }), 'What the exercise covers.'),
        field('Limitations', area(m, 'limitations', { rows: 4, disabled: dis, label: 'Limitations' }), 'What it does not test, and any simplifications.'))),
    plansCard(dis),
    h('section', { class: 'card' }, h('h2', null, 'Recovery targets'),
      h('div', { class: 'grid2' },
        field('Target recovery time (minutes)', input(m, 'rtoTarget', { max: 20, disabled: dis, inputmode: 'numeric', label: 'Target recovery time in minutes' })),
        field('Target recovery point (minutes)', input(m, 'rpoTarget', { max: 20, disabled: dis, inputmode: 'numeric', label: 'Target recovery point in minutes' })))),
    participantsCard(dis),
    objectivesCard(dis));

  const side = h('div', { class: 'stack side' },
    h('section', { class: 'card start' },
      started
        ? [h('h2', null, 'Started'), h('p', { class: 'muted' }, 'This exercise started ' + D.fmtUtc(S.clock.startedAt) + '.'), btn('Go to the exercise', { kind: 'primary', onclick: () => go(S.clock.state === 'ended' ? 'debrief' : 'run') })]
        : [h('h2', null, 'Ready?'), h('div', { id: 'setup-check' }, checklist(setupChecks())), btn('Start exercise', { kind: 'primary big', icon: 'play', disabled: dis, onclick: startNow }), h('p', { class: 'muted small' }, 'The clock starts and the objectives lock.')]),
    scenarioCardSide());
  main.addEventListener('input', refreshSetupChecks);
  return h('div', { class: 'setup' }, main, side);
}
