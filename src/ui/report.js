function readiness() {
  const rated = S.objectives.filter((o) => o.rating).length;
  const all = S.objectives.length;
  return [
    ['End the exercise', S.clock.state === 'ended' || !!S.seal, 'run', '#btn-end'],
    ['Rate every objective' + (rated < all ? ' (' + rated + ' of ' + all + ')' : ''), rated === all, 'debrief', '#ratings'],
    ['Choose an overall result', !!S.result.outcome, 'debrief', '#result'],
    ['Record a finding or an action', S.findings.length + S.actions.length > 0, 'debrief', '#finding-text'],
    ['List the participants', S.participants.length > 0, 'setup', '#new-p-name'],
    ['Sign off as the facilitator', !!(S.signoff[0] && S.signoff[0].name.trim()), 'debrief', '#signoff']
  ];
}

function hashRow(label, value) {
  return h('div', { class: 'hashrow' }, h('span', { class: 'lbl' }, label),
    h('div', { class: 'hashval' }, h('code', null, value), btn('', { icon: 'copy', label: 'Copy ' + label, kind: 'ghost sm', onclick: () => copyText(value) })));
}

async function sealNow() {
  const missing = readiness().filter((r) => !r[1]).map((r) => r[0]);
  const names = h('input', { type: 'checkbox', id: 'seal-names' });
  const body = h('div', { class: 'stack' },
    h('p', null, 'Sealing records the log head and a hash of everything in this exercise, then makes it read-only. It cannot be undone.'),
    missing.length ? h('div', null, h('p', { class: 'strong' }, 'Still open:'), h('ul', null, missing.map((m) => h('li', null, m)))) : null,
    h('label', { class: 'check' }, names, h('span', null, 'Include participant names in the evidence record')));
  const r = await openDialog('Seal this exercise?', body, [{ label: 'Cancel', value: null }, { label: 'Seal exercise', kind: 'primary', value: () => ({ names: names.checked }) }]);
  if (!r) return;
  if (act(() => D.sealSession(S, { includeNames: r.names }, now()))) rerender();
}

function exportFiles() {
  const base = D.slug(S.meta.name) + '-' + S.meta.date;
  return [
    ['Bundle (.zip)', 'zip', true, () => download(base + '.zip', 'application/zip', D.buildBundle(S, now()))],
    ['Report (.html)', 'file', true, () => download(base + '-aar.html', 'text/html', D.renderReportHtml(S, { verify: true }))],
    ['Report (.md)', 'file', true, () => download(base + '-aar.md', 'text/markdown', D.renderReportMarkdown(S))],
    ['Actions (.csv)', 'file', true, () => download(base + '-actions.csv', 'text/csv', D.actionsCsv(S))],
    ['Register row (.csv)', 'file', true, () => download(base + '-register-row.csv', 'text/csv', D.registerRowCsv(S))],
    ['Evidence (.json)', 'file', !!S.seal, () => download(base + '-evidence.json', 'application/json', D.evidenceFile(S))],
    ['Exercise (.json)', 'file', true, () => download(base + '.session.json', 'application/json', JSON.stringify(S, null, 2) + '\n')]
  ];
}

function printReport() {
  const f = document.getElementById('report-frame');
  try {
    f.contentWindow.focus();
    f.contentWindow.print();
  } catch (e) {
    toast('This browser would not print the preview. Download the report and print it from there.', 'error');
  }
}

function sealCard() {
  if (S.seal) {
    return h('section', { class: 'card' }, h('h2', null, 'Sealed'),
      h('p', { class: 'muted' }, 'Sealed ' + D.fmtUtc(S.seal.at) + '. This exercise can no longer be changed.'),
      hashRow('Evidence record SHA-256', S.seal.recordHash),
      hashRow('Log head', D.chainHead(S)),
      h('p', { class: 'muted small' }, 'Copy these into a ticket or your GRC tool. A hash that only lives in this file shows nothing if both are rewritten.'));
  }
  const ended = S.clock.state === 'ended';
  return h('section', { class: 'card' }, h('h2', null, 'Seal'),
    checklist(readiness()),
    btn('Seal exercise', { kind: 'primary', icon: 'lock', disabled: !ended, onclick: sealNow }),
    h('p', { class: 'muted small' }, ended ? 'The report is a draft until you seal.' : 'End the exercise first.'));
}

function reportView() {
  const frame = h('iframe', { class: 'report-frame', id: 'report-frame', title: 'After-action report preview', sandbox: 'allow-same-origin allow-modals', srcdoc: D.renderReportHtml(S, { verify: true }) });
  const side = h('aside', { class: 'report-side stack' },
    sealCard(),
    h('section', { class: 'card' }, h('h2', null, 'Export'),
      h('div', { class: 'exports' },
        exportFiles().map(([label, ic, on, fn]) => btn(label, { icon: 'download', kind: ic === 'zip' && S.seal ? 'primary' : '', disabled: !on, onclick: fn })),
        btn('Print or save as PDF', { icon: 'print', onclick: printReport }))));
  return h('div', { class: 'report' }, h('div', { class: 'report-main' }, frame), side);
}

function checksCard(title, checks) {
  const ok = checks.every((c) => c.ok);
  return h('section', { class: 'card' },
    h('h2', { class: ok ? 'okh' : 'badh' }, icon(ok ? 'check' : 'x', 18), title),
    h('ul', { class: 'checks' }, checks.map((c) => h('li', { class: 'ck ' + (c.ok ? 'ok' : 'bad') },
      icon(c.ok ? 'check' : 'x', 16), h('div', null, h('strong', null, c.name), c.detail ? h('div', { class: 'muted small' }, c.detail) : null)))));
}

function recordedCheck(match) {
  const el = document.getElementById('expect-hash');
  const val = el ? el.value.trim() : '';
  return val ? [Object.assign({ name: 'Matches the hash you recorded' }, match(val))] : [];
}

async function verifyFile(file, out) {
  out.replaceChildren();
  try {
    const obj = JSON.parse(await readFile(file));
    if (obj && obj.schema === D.SESSION_SCHEMA) {
      const r = D.sanitizeSession(obj);
      if (!r.ok) { out.append(checksCard('Could not read the exercise', [{ name: 'File', ok: false, detail: r.errors.slice(0, 6).join('; ') }])); return; }
      const s = r.session;
      const checks = D.verifySession(s).checks.concat(recordedCheck((val) => D.matchesRecorded(s, val)));
      out.append(
        h('section', { class: 'card' }, h('h2', null, s.meta.name || 'Untitled exercise'),
          h('p', { class: 'muted' }, [D.typeLabel(s.meta.type), s.meta.date, s.seal ? 'sealed ' + D.fmtUtc(s.seal.at) : 'not sealed', s.scenario ? s.scenario.title : 'no scenario'].join(', ')),
          loadIndex().some((x) => x.id === s.id) ? null : btn('Add to my exercises', { icon: 'plus', onclick: () => { persist(s); toast('Added to this device'); } })),
        checksCard(checks.every((c) => c.ok) ? 'All checks passed' : 'Some checks failed', checks));
    } else if (D.isEvidence(obj)) {
      let again = '';
      try { again = D.sha256Hex(D.canonical(obj.record)); } catch (e) { again = ''; }
      const ok = again === obj.sha256;
      const extra = recordedCheck((val) => (val.toLowerCase() === again && ok ? { ok: true, detail: 'Matches the evidence record hash' } : { ok: false, detail: 'Does not match the evidence record hash' }));
      out.append(
        checksCard(ok ? 'The evidence record matches its hash' : 'The evidence record does not match its hash',
          [{ name: 'Record hash', ok, detail: ok ? again : 'file says ' + String(obj.sha256).slice(0, 16) + ', computed ' + again.slice(0, 16) }].concat(extra)),
        h('p', { class: 'muted' }, 'This checks the record only. Verify the exercise file as well to check the log chain and the content hash.'));
    } else {
      out.append(checksCard('Not a NaughtaDrill file', [{ name: 'File', ok: false, detail: 'Expected an exercise file or an evidence file.' }]));
    }
  } catch (e) {
    out.append(checksCard('Could not read the file', [{ name: 'File', ok: false, detail: e instanceof SyntaxError ? 'It is not valid JSON.' : e.message }]));
  }
}

function verifyView() {
  const out = h('div', { class: 'stack', id: 'verify-out' });
  const pick = (file) => verifyFile(file, out);
  const zone = h('section', { class: 'card drop' },
    h('h2', null, 'Verify a file'),
    h('p', { class: 'muted' }, 'Choose an exercise file or an evidence file. The check runs in this page and nothing is uploaded.'),
    h('div', { class: 'hashin' }, field('Hash recorded elsewhere (optional)', h('input', { id: 'expect-hash', type: 'text', maxlength: 64, placeholder: '64 character SHA-256 from your ticket or GRC tool', 'aria-label': 'Hash recorded elsewhere', spellcheck: 'false' }))),
    filePicker('Choose a file', '.json,application/json', pick, { kind: 'primary' }));
  zone.addEventListener('dragover', (e) => e.preventDefault());
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (f) pick(f);
  });
  return h('div', { class: 'verify stack' }, zone, out);
}
