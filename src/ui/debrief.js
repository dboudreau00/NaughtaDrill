const EMPTY_FINDING = { kind: 'gap', category: 'process', text: '', rootCause: '', inject: '' };
const EMPTY_ACTION = { text: '', owner: '', due: '', priority: 'medium', finding: '' };
const findingDraft = Object.assign({}, EMPTY_FINDING);
const actionDraft = Object.assign({}, EMPTY_ACTION);
// a copy of the finding or action being edited, so a half typed new one is still there afterwards
let findingEdit = null;
let actionEdit = null;
let timelineOpen = false;

function resetDebrief() {
  Object.assign(findingDraft, EMPTY_FINDING);
  Object.assign(actionDraft, EMPTY_ACTION);
  findingEdit = null;
  actionEdit = null;
  timelineOpen = false;
}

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
  refreshReady();
  const el = document.getElementById('suggest');
  if (!el) return;
  const s = suggestOutcome();
  put(el, s && s !== S.result.outcome && !locked()
    ? h('span', { class: 'muted small' }, 'Suggested from the ratings: ' + D.ratingLabel(s) + '. ', btn('Use it', { kind: 'ghost sm', onclick: () => { S.result.outcome = s; touch(); rerender(); } }))
    : null);
}

function objectivesRatings(dis) {
  return h('section', { class: 'card', id: 'ratings' }, h('h2', null, 'Objectives'),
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

// expected actions that were missed or only partly done, and are not in a finding yet
function openMisses() {
  const out = [];
  for (const inj of D.injectList(S)) {
    if (inj.state.status !== 'released') continue;
    for (const x of inj.state.expect) {
      if ((x.status === 'missed' || x.status === 'partial') && !S.findings.some((f) => f.inject === inj.id && f.text.includes(x.text))) out.push({ inj, x });
    }
  }
  return out;
}

function missesList(dis) {
  const rows = dis ? [] : openMisses();
  if (!rows.length) return null;
  return h('div', { class: 'misses' }, h('h3', null, 'Missed or partial in the run'),
    h('ul', { class: 'explist' }, rows.map(({ inj, x }) => h('li', null,
      chip(D.expectLabel(x.status), 'x-' + x.status),
      h('span', { class: 'ex-t' }, x.text, h('div', { class: 'muted small' }, inj.title)),
      btn('Add as a gap', { kind: 'sm', icon: 'plus', label: 'Add as a gap: ' + x.text, onclick: () => {
        if (act(() => D.addFinding(S, { kind: 'gap', category: 'process', inject: inj.id, text: (x.status === 'missed' ? 'Missed: ' : 'Only partly done: ') + x.text }))) rerender();
      } })))));
}

function findingsCard(dis) {
  const d = findingEdit || findingDraft;
  const injects = [['', 'No inject']].concat(D.injectList(S).map((x) => [x.id, x.title]));
  const add = () => {
    if (findingEdit) {
      if (act(() => D.updateFinding(S, findingEdit.id, findingEdit))) { findingEdit = null; rerender('#findings'); }
    } else if (act(() => D.addFinding(S, d))) { d.text = ''; d.rootCause = ''; rerender('#finding-text'); }
  };
  const list = S.findings.length
    ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Id', 'Kind', 'Category', 'Finding', ''].map((t) => h('th', null, t)))),
      h('tbody', null, S.findings.map((f) => h('tr', null,
        h('td', null, f.id),
        h('td', null, chip(f.kind === 'gap' ? 'Gap' : 'Strength', f.kind === 'gap' ? 'gap' : 'strength')),
        h('td', null, D.categoryLabel(f.category)),
        h('td', null, f.text, f.rootCause ? h('div', { class: 'muted small' }, 'Root cause: ' + f.rootCause) : null, f.inject ? h('div', { class: 'muted small' }, 'Inject: ' + injectTitle(f.inject)) : null),
        h('td', { class: 'right nowrap' },
          btn('', { icon: 'edit', label: 'Edit finding ' + f.id, kind: 'ghost', disabled: dis, onclick: () => { findingEdit = Object.assign({}, f); rerender('#finding-text'); } }),
          btn('', { icon: 'trash', label: 'Remove finding ' + f.id, kind: 'ghost', disabled: dis, onclick: () => { if (findingEdit && findingEdit.id === f.id) findingEdit = null; removeListed('findings', f.id, 'Removed finding ' + f.id); } })))))))
    : h('p', { class: 'muted' }, 'No findings yet.');
  return h('section', { class: 'card', id: 'findings', tabindex: '-1' }, h('h2', null, 'Findings'), missesList(dis), list,
    dis ? null : h('div', { class: 'addform' },
      findingEdit ? h('h3', null, 'Edit finding ' + findingEdit.id) : null,
      h('div', { class: 'grid3' },
        field('Kind', select([['gap', 'Gap'], ['strength', 'Strength']], d.kind, (v) => { d.kind = v; }, { disabled: dis })),
        field('Category', select(D.CATEGORIES.map((c) => [c.id, c.label]), d.category, (v) => { d.category = v; }, { disabled: dis })),
        field('Inject', select(injects, d.inject, (v) => { d.inject = v; }, { disabled: dis }))),
      field('Finding', (() => { const el = area(d, 'text', { rows: 2, max: 4000, disabled: dis }); el.id = 'finding-text'; return el; })()),
      field('Root cause', input(d, 'rootCause', { max: 400, disabled: dis, label: 'Root cause' })),
      h('div', { class: 'rowline end' },
        findingEdit ? btn('Cancel', { kind: 'ghost', onclick: () => { findingEdit = null; rerender('#findings'); } }) : null,
        btn(findingEdit ? 'Save finding' : 'Add finding', { icon: findingEdit ? 'check' : 'plus', kind: 'primary', onclick: add }))));
}

function actionsCard(dis) {
  const d = actionEdit || actionDraft;
  // the finding it pointed at can have been removed since
  if (d.finding && !S.findings.some((f) => f.id === d.finding)) d.finding = '';
  const findings = [['', 'No finding']].concat(S.findings.map((f) => [f.id, f.id + ': ' + f.text.slice(0, 50)]));
  const add = () => {
    if (actionEdit) {
      if (act(() => D.updateAction(S, actionEdit.id, actionEdit))) { actionEdit = null; rerender('#actions'); }
    } else if (act(() => D.addAction(S, d))) { d.text = ''; d.owner = ''; d.due = ''; rerender('#action-text'); }
  };
  const list = S.actions.length
    ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Id', 'Action', 'Owner', 'Due', 'Priority', ''].map((t) => h('th', null, t)))),
      h('tbody', null, S.actions.map((a) => h('tr', null,
        h('td', null, a.id), h('td', null, a.text, a.finding ? h('div', { class: 'muted small' }, 'For finding ' + a.finding) : null),
        h('td', null, a.owner), h('td', { class: 'nowrap' }, a.due), h('td', null, chip(D.priorityLabel(a.priority), 'prio ' + a.priority)),
        h('td', { class: 'right nowrap' },
          btn('', { icon: 'edit', label: 'Edit action ' + a.id, kind: 'ghost', disabled: dis, onclick: () => { actionEdit = Object.assign({}, a); rerender('#action-text'); } }),
          btn('', { icon: 'trash', label: 'Remove action ' + a.id, kind: 'ghost', disabled: dis, onclick: () => { if (actionEdit && actionEdit.id === a.id) actionEdit = null; removeListed('actions', a.id, 'Removed action ' + a.id); } })))))))
    : h('p', { class: 'muted' }, 'No actions yet.');
  return h('section', { class: 'card', id: 'actions', tabindex: '-1' }, h('h2', null, 'Actions'), list,
    dis ? null : h('div', { class: 'addform' },
      actionEdit ? h('h3', null, 'Edit action ' + actionEdit.id) : null,
      field('Action', (() => { const el = area(d, 'text', { rows: 2, max: 4000, disabled: dis }); el.id = 'action-text'; return el; })()),
      h('div', { class: 'grid4' },
        field('Owner', input(d, 'owner', { max: 100, disabled: dis, label: 'Action owner' })),
        field('Due', input(d, 'due', { type: 'date', max: 10, disabled: dis, label: 'Due date' })),
        field('Priority', select([['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], d.priority, (v) => { d.priority = v; }, { disabled: dis })),
        field('Finding', select(findings, d.finding, (v) => { d.finding = v; }, { disabled: dis }))),
      h('div', { class: 'rowline end' },
        actionEdit ? btn('Cancel', { kind: 'ghost', onclick: () => { actionEdit = null; rerender('#actions'); } }) : null,
        btn(actionEdit ? 'Save action' : 'Add action', { icon: actionEdit ? 'check' : 'plus', kind: 'primary', onclick: add }))));
}

function resultCard(dis) {
  const card = h('section', { class: 'card', id: 'result' }, h('h2', null, 'Result'),
    h('div', { class: 'rowline gap' },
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
  const known = { Facilitator: S.meta.facilitator, 'Executive sponsor': S.meta.sponsor };
  return h('section', { class: 'card', id: 'signoff' }, h('h2', null, 'Sign-off'),
    h('div', { class: 'rows' }, S.signoff.map((x) => {
      const who = (known[x.role] || '').trim();
      const quick = who && !dis ? h('div', { hidden: !!x.name.trim() }, btn('Sign as ' + who + ', today', { kind: 'sm', icon: 'check', onclick: () => { x.name = who; x.date = today(); touch(); rerender(); } })) : null;
      return h('div', { class: 'grid2 tight' },
        field(x.role, input(x, 'name', { max: 100, disabled: dis, label: x.role + ' name', after: () => { if (quick) quick.hidden = !!x.name.trim(); refreshReady(); } })),
        field('Date', input(x, 'date', { type: 'date', max: 10, disabled: dis, label: x.role + ' date' })),
        quick);
    })));
}

function timelineCard() {
  return h('details', { class: 'card', id: 'debrief-log', open: timelineOpen, ontoggle: (e) => { timelineOpen = e.currentTarget.open; } },
    h('summary', null, 'Timeline', h('span', { class: 'muted small' }, S.log.length + ' entries')),
    h('ol', { class: 'log' }, S.log.map((en) => logItem(en, true))));
}

function refreshReady() {
  const el = document.getElementById('debrief-check');
  if (el) keepFocus(() => put(el, checklist(readiness())));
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
  const live = S.clock.state !== 'ended' && !S.seal;
  return h('div', { class: 'setup' },
    h('div', { class: 'debrief stack' },
      summaryCard(), timelineCard(),
      objectivesRatings(dis), recoveryCard(dis), findingsCard(dis), actionsCard(dis), resultCard(dis), signoffCard(dis)),
    h('div', { class: 'stack side' },
      h('section', { class: 'card' }, h('h2', null, S.seal ? 'Sealed' : 'Before you seal'),
        h('div', { id: 'debrief-check' }, checklist(readiness())),
        live ? btn('Back to the exercise', { kind: 'primary', onclick: () => go('run') }) : btn('Continue to the report', { kind: 'primary', onclick: () => go('report') }))));
}
