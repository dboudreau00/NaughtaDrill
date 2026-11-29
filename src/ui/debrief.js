const findingDraft = { kind: 'gap', category: 'process', text: '', rootCause: '', inject: '' };
const actionDraft = { text: '', owner: '', due: '', priority: 'medium', finding: '' };

function ratingSeg(get, set, dis, label, after) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label },
    [['met', 'Met'], ['partial', 'Partly'], ['not_met', 'Not met']].map(([v, l]) => h('button', {
      type: 'button', class: 'seg-b r-' + v, 'data-v': v, 'aria-pressed': get() === v ? 'true' : 'false', disabled: dis,
      onclick: (e) => {
        set(get() === v ? '' : v);
        touch();
        for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', b.dataset.v === get() ? 'true' : 'false');
        if (after) after();
      }
    }, l)));
}

function suggestOutcome() {
  const r = S.objectives.map((o) => o.rating).filter(Boolean);
  if (!S.objectives.length || r.length < S.objectives.length) return '';
  if (r.every((x) => x === 'met')) return 'met';
  if (r.every((x) => x === 'not_met')) return 'not_met';
  return 'partial';
}

function refreshSuggest() {
  const el = document.getElementById('suggest');
  if (!el) return;
  const s = suggestOutcome();
  put(el, s && s !== S.result.outcome && !locked()
    ? h('span', { class: 'muted small' }, 'Suggested from the ratings: ' + D.ratingLabel(s) + '. ', btn('Use it', { kind: 'ghost sm', onclick: () => { S.result.outcome = s; touch(); rerender(); } }))
    : null);
}

function objectivesRatings(dis) {
  return h('section', { class: 'card' }, h('h2', null, 'Objectives'),
    S.objectives.length
      ? S.objectives.map((o) => h('div', { class: 'obj-rate' },
        h('div', { class: 'grow' }, h('strong', null, o.text), h('p', { class: 'muted small' }, 'Success criterion: ' + o.criterion)),
        ratingSeg(() => o.rating, (v) => { o.rating = v; }, dis, 'Rating for ' + o.text, refreshSuggest),
        h('div', { class: 'grid2 tight' },
          input(o, 'measured', { max: 200, placeholder: 'Measured or observed', disabled: dis, label: 'Measured for ' + o.text }),
          input(o, 'comment', { max: 400, placeholder: 'Comment', disabled: dis, label: 'Comment for ' + o.text }))))
      : h('p', { class: 'muted' }, 'No objectives were set for this exercise.'));
}

function recoveryCard(dis) {
  const m = S.meta;
  return h('section', { class: 'card' }, h('h2', null, 'Recovery results'),
    h('div', { class: 'grid2' },
      field('Recovery time measured (minutes)', input(m, 'rtoMeasured', { max: 20, disabled: dis, inputmode: 'numeric', label: 'Measured recovery time' }), m.rtoTarget ? 'Target ' + m.rtoTarget + ' minutes' : 'No target set in Setup'),
      field('Data loss window measured (minutes)', input(m, 'rpoMeasured', { max: 20, disabled: dis, inputmode: 'numeric', label: 'Measured recovery point' }), m.rpoTarget ? 'Target ' + m.rpoTarget + ' minutes' : 'No target set in Setup')));
}

function findingsCard(dis) {
  const d = findingDraft;
  const injects = [['', 'No inject']].concat(D.injectList(S).map((x) => [x.id, x.title]));
  const add = () => { if (act(() => D.addFinding(S, d))) { d.text = ''; d.rootCause = ''; rerender('#finding-text'); } };
  const list = S.findings.length
    ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Id', 'Kind', 'Category', 'Finding', ''].map((t) => h('th', null, t)))),
      h('tbody', null, S.findings.map((f) => h('tr', null,
        h('td', null, f.id),
        h('td', null, chip(f.kind === 'gap' ? 'Gap' : 'Strength', f.kind === 'gap' ? 'gap' : 'strength')),
        h('td', null, D.categoryLabel(f.category)),
        h('td', null, f.text, f.rootCause ? h('div', { class: 'muted small' }, 'Root cause: ' + f.rootCause) : null, f.inject ? h('div', { class: 'muted small' }, 'Inject: ' + injectTitle(f.inject)) : null),
        h('td', { class: 'right' }, btn('', { icon: 'trash', label: 'Remove finding ' + f.id, kind: 'ghost', disabled: dis, onclick: () => { D.removeItem(S, 'findings', f.id); touch(); rerender(); } })))))))
    : h('p', { class: 'muted' }, 'No findings yet.');
  return h('section', { class: 'card', id: 'findings' }, h('h2', null, 'Findings'), list,
    h('div', { class: 'addform' },
      h('div', { class: 'grid3' },
        field('Kind', select([['gap', 'Gap'], ['strength', 'Strength']], d.kind, (v) => { d.kind = v; }, { disabled: dis })),
        field('Category', select(D.CATEGORIES.map((c) => [c.id, c.label]), d.category, (v) => { d.category = v; }, { disabled: dis })),
        field('Inject', select(injects, d.inject, (v) => { d.inject = v; }, { disabled: dis }))),
      field('Finding', (() => { const el = area(d, 'text', { rows: 2, max: 4000, disabled: dis }); el.id = 'finding-text'; return el; })()),
      field('Root cause', input(d, 'rootCause', { max: 400, disabled: dis, label: 'Root cause' })),
      h('div', { class: 'rowline end' }, btn('Add finding', { icon: 'plus', kind: 'primary', disabled: dis, onclick: add }))));
}

function actionsCard(dis) {
  const d = actionDraft;
  const findings = [['', 'No finding']].concat(S.findings.map((f) => [f.id, f.id + ': ' + f.text.slice(0, 50)]));
  const add = () => { if (act(() => D.addAction(S, d))) { d.text = ''; d.owner = ''; d.due = ''; rerender('#action-text'); } };
  const list = S.actions.length
    ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Id', 'Action', 'Owner', 'Due', 'Priority', ''].map((t) => h('th', null, t)))),
      h('tbody', null, S.actions.map((a) => h('tr', null,
        h('td', null, a.id), h('td', null, a.text, a.finding ? h('div', { class: 'muted small' }, 'For finding ' + a.finding) : null),
        h('td', null, a.owner), h('td', { class: 'nowrap' }, a.due), h('td', null, chip(D.priorityLabel(a.priority), 'prio ' + a.priority)),
        h('td', { class: 'right' }, btn('', { icon: 'trash', label: 'Remove action ' + a.id, kind: 'ghost', disabled: dis, onclick: () => { D.removeItem(S, 'actions', a.id); touch(); rerender(); } })))))))
    : h('p', { class: 'muted' }, 'No actions yet.');
  return h('section', { class: 'card', id: 'actions' }, h('h2', null, 'Actions'), list,
    h('div', { class: 'addform' },
      field('Action', (() => { const el = area(d, 'text', { rows: 2, max: 4000, disabled: dis }); el.id = 'action-text'; return el; })()),
      h('div', { class: 'grid4' },
        field('Owner', input(d, 'owner', { max: 100, disabled: dis, label: 'Action owner' })),
        field('Due', input(d, 'due', { type: 'date', max: 10, disabled: dis, label: 'Due date' })),
        field('Priority', select([['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], d.priority, (v) => { d.priority = v; }, { disabled: dis })),
        field('Finding', select(findings, d.finding, (v) => { d.finding = v; }, { disabled: dis }))),
      h('div', { class: 'rowline end' }, btn('Add action', { icon: 'plus', kind: 'primary', disabled: dis, onclick: add }))));
}

function resultCard(dis) {
  const card = h('section', { class: 'card' }, h('h2', null, 'Result'),
    h('div', { class: 'rowline' },
      h('span', { class: 'lbl' }, 'Overall'),
      ratingSeg(() => S.result.outcome, (v) => { S.result.outcome = v; }, dis, 'Overall result', refreshSuggest),
      h('span', { id: 'suggest' })),
    h('div', { class: 'grid2' },
      field('Observations', area(S.result, 'observations', { rows: 5, max: 20000, disabled: dis, label: 'Observations' })),
      field('Lessons learned', area(S.result, 'lessons', { rows: 5, max: 20000, disabled: dis, label: 'Lessons learned' }))));
  queueMicrotask(refreshSuggest);
  return card;
}

function signoffCard(dis) {
  return h('section', { class: 'card' }, h('h2', null, 'Sign-off'),
    S.signoff.map((x) => h('div', { class: 'grid2 tight' },
      field(x.role, input(x, 'name', { max: 100, disabled: dis, label: x.role + ' name' })),
      field('Date', input(x, 'date', { type: 'date', max: 10, disabled: dis, label: x.role + ' date' })))));
}

function summaryCard() {
  const sm = D.summarize(S, now());
  const e = sm.expectations;
  const tiles = [
    ['Elapsed', D.fmtElapsed(sm.elapsedMs)],
    ['Injects released', sm.injectsReleased + ' of ' + sm.injectsTotal],
    ['Decisions', String(sm.decisions)],
    ['First decision', sm.firstDecisionMs == null ? 'None yet' : 'at ' + D.fmtElapsed(sm.firstDecisionMs)],
    ['Expected actions', e.done + ' done, ' + e.partial + ' partial, ' + e.missed + ' missed'],
    ['Not assessed', String(e.pending)]
  ];
  return h('section', { class: 'card', id: 'summary' }, h('h2', null, 'Summary'),
    h('dl', { class: 'stats' }, tiles.map(([k, v]) => h('div', { class: 'stat' }, h('dt', null, k), h('dd', null, v)))));
}

function debriefView() {
  const dis = locked();
  return h('div', { class: 'debrief stack' },
    summaryCard(),
    objectivesRatings(dis), recoveryCard(dis), findingsCard(dis), actionsCard(dis), resultCard(dis), signoffCard(dis),
    h('div', { class: 'rowline end' }, btn('Continue to the report', { kind: 'primary', onclick: () => go('report') })));
}
