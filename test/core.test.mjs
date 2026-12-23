import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { readZip } from './zip-read.mjs';

const require = createRequire(import.meta.url);
const D = require('../src/core.js');

const t0 = Date.UTC(2026, 10, 29, 14, 0, 0);
const min = (n) => n * 60000;

const SC = {
  schema: 'naughtadrill.scenario/1',
  id: 'test',
  version: '1.0.0',
  title: 'Test scenario',
  kind: 'tabletop',
  summary: 'A test.',
  duration: 30,
  assumptions: ['One'],
  roles: [{ id: 'ic', name: 'Incident commander' }],
  objectives: [{ id: 'o1', text: 'Decide', criterion: 'Within 10 minutes' }],
  injects: [
    { id: 'i1', at: 0, clock: 'Mon 09:00', phase: 'Start', title: 'First', from: 'Desk', body: 'Something happened.', roles: ['ic'], tags: ['privacy'], questions: ['What now?'], expect: ['Declare an incident', 'Page the lead'], notes: 'n' },
    { id: 'i2', at: 10, title: 'Second', body: 'More.' }
  ]
};

function scenario() {
  const v = D.validateScenario(JSON.parse(JSON.stringify(SC)));
  assert.equal(v.ok, true, v.errors.join('\n'));
  return v.scenario;
}

function session() {
  const s = D.newSession({ scenario: scenario(), id: 'sess-0001', now: t0 });
  s.meta.name = 'Quarterly exercise';
  D.addParticipant(s, { name: 'Ada', role: 'Incident commander' });
  D.addParticipant(s, { name: 'Bo', role: 'Legal', present: false });
  return s;
}

function run() {
  const s = session();
  D.startExercise(s, t0);
  D.releaseInject(s, 'i1', t0 + min(1));
  D.logEntry(s, 'decision', { text: 'Declare the incident', tags: ['declare', 'escalate'], by: 'Incident commander', inject: 'i1' }, t0 + min(2));
  D.markExpect(s, 'i1', 0, 'done', t0 + min(3));
  D.logEntry(s, 'note', { text: 'Legal not on the call' }, t0 + min(4));
  D.endExercise(s, t0 + min(10));
  return s;
}

test('sha256 matches node:crypto across block boundaries and unicode', () => {
  const inputs = ['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(63), 'a'.repeat(64), 'a'.repeat(65), 'a'.repeat(119), 'a'.repeat(120), 'x'.repeat(10000), 'caf' + String.fromCharCode(0xe9) + ' ' + String.fromCharCode(0x4e2d, 0x6587) + ' ' + String.fromCharCode(0xd83d, 0xde00)];
  for (const i of inputs) assert.equal(D.sha256Hex(i), createHash('sha256').update(i, 'utf8').digest('hex'));
  assert.equal(D.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('canonical sorts keys, drops undefined and refuses non-finite numbers', () => {
  assert.equal(D.canonical({ b: 1, a: [true, null, 'x'], c: undefined }), '{"a":[true,null,"x"],"b":1}');
  assert.throws(() => D.canonical({ a: NaN }));
  assert.throws(() => D.canonical({ a: () => 1 }));
});

test('scenario validation accepts a good pack and reports every problem in a bad one', () => {
  const ok = D.validateScenario(SC);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.scenario.injects[1].roles, []);

  const bad = JSON.parse(JSON.stringify(SC));
  bad.id = 'Bad Id';
  bad.version = '1';
  bad.kind = 'game';
  bad.duration = 2;
  bad.injects[0].roles = ['nobody'];
  bad.injects[1].id = 'i1';
  bad.injects[1].at = -5;
  bad.injects[0].body = 'x'.repeat(5000);
  bad.injects[0].title = 'ok' + String.fromCharCode(0x202e) + 'evil';
  const r = D.validateScenario(bad);
  assert.equal(r.ok, false);
  const joined = r.errors.join('\n');
  for (const needle of ['id:', 'version:', 'kind:', 'duration:', 'injects[0].roles[0]', 'injects[1].id', 'injects[1].at', 'injects[0].body', 'injects[0].title']) assert.ok(joined.includes(needle), needle + ' missing from\n' + joined);
});

test('scenario validation drops unknown keys and cannot be polluted', () => {
  const evil = JSON.parse('{"__proto__":{"polluted":1},"schema":"naughtadrill.scenario/1","extra":"x"}');
  const r = D.validateScenario(evil);
  assert.equal(r.ok, false);
  assert.equal({}.polluted, undefined);
  const withExtra = JSON.parse(JSON.stringify(SC));
  withExtra.surprise = 'x';
  withExtra.injects[0].surprise = 'y';
  const v = D.validateScenario(withExtra);
  assert.equal(v.ok, true);
  assert.equal('surprise' in v.scenario, false);
  assert.equal('surprise' in v.scenario.injects[0], false);
});

test('clock excludes paused time and every entry carries the elapsed time', () => {
  const s = session();
  assert.throws(() => D.releaseInject(s, 'i1', t0), /Start the exercise/);
  D.startExercise(s, t0);
  D.releaseInject(s, 'i1', t0 + min(1));
  D.pauseExercise(s, t0 + min(3));
  assert.throws(() => D.releaseInject(s, 'i2', t0 + min(4)), /Resume/);
  D.resumeExercise(s, t0 + min(8));
  D.markExpect(s, 'i1', 0, 'done', t0 + min(9));
  assert.equal(D.elapsedMs(s, t0 + min(10)), min(5));
  assert.deepEqual(s.log.map((e) => e.ms), [0, min(1), min(3), min(3), min(4)]);
  D.endExercise(s, t0 + min(20));
  assert.equal(s.clock.accumulatedMs, min(15));
  assert.equal(D.elapsedMs(s, t0 + min(60)), min(15));
});

test('run again copies the setup and nothing from the run', () => {
  const s = run();
  s.meta.plans.push({ name: 'Incident response plan', version: '3.2' });
  s.meta.rtoTarget = '60';
  s.objectives[0].rating = 'met';
  D.addFinding(s, { text: 'Gap' });
  D.sealSession(s, {}, t0 + min(11));
  const n = D.cloneSetup(s, { id: 'sess-0002', now: t0 + min(60 * 24 * 365) });
  assert.equal(n.id, 'sess-0002');
  assert.equal(n.meta.name, s.meta.name);
  assert.equal(n.meta.date, '2027-11-29');
  assert.deepEqual(n.meta.plans, s.meta.plans);
  assert.notEqual(n.meta.plans, s.meta.plans);
  assert.equal(n.meta.rtoTarget, '60');
  assert.equal(n.meta.rtoMeasured, '');
  assert.equal(n.participants.length, 2);
  assert.ok(n.participants.every((p) => p.present));
  assert.equal(n.objectives[0].rating, '');
  assert.equal(n.objectives[0].criterion, s.objectives[0].criterion);
  assert.deepEqual([n.log.length, n.findings.length, n.actions.length, n.seal, n.clock.state], [0, 0, 0, null, 'idle']);
  assert.equal(n.scenario.hash, s.scenario.hash);
  assert.equal(n.injects.i1.status, 'pending');
  const r = D.sanitizeSession(JSON.parse(JSON.stringify(n)));
  assert.equal(r.ok, true, r.errors.join());
});

test('a reopened running exercise can drop the time nobody was there for', () => {
  const s = session();
  D.startExercise(s, t0);
  s.updatedAt = new Date(t0 + min(5)).toISOString();
  D.recoverRunning(s, false, t0 + min(45));
  assert.equal(s.clock.state, 'paused');
  assert.equal(s.clock.accumulatedMs, min(5));
  assert.equal(D.elapsedMs(s, t0 + min(90)), min(5));
  assert.equal(D.verifyChain(s).ok, true);
  D.resumeExercise(s, t0 + min(50));

  const keep = session();
  D.startExercise(keep, t0);
  keep.updatedAt = new Date(t0 + min(5)).toISOString();
  D.recoverRunning(keep, true, t0 + min(45));
  assert.equal(keep.clock.state, 'running');
  assert.equal(D.elapsedMs(keep, t0 + min(45)), min(45));
  assert.equal(D.recoverRunning(session(), false, t0), null);
});

test('inject state, skip, ad hoc and assessment rules', () => {
  const s = session();
  D.startExercise(s, t0);
  assert.throws(() => D.markExpect(s, 'i1', 0, 'done', t0), /Release the inject/);
  D.releaseInject(s, 'i1', t0);
  assert.throws(() => D.releaseInject(s, 'i1', t0), /already released/);
  D.skipInject(s, 'i2', t0);
  assert.equal(s.injects.i2.status, 'skipped');
  const a = D.addAdhocInject(s, { title: 'Customer calls', body: 'They ask', expect: ['Call back', ''] }, t0 + min(2));
  assert.equal(a.id, 'adhoc-1');
  assert.equal(a.state.expect.length, 1);
  D.markExpect(s, 'adhoc-1', 0, 'missed', t0 + min(3));
  assert.throws(() => D.markExpect(s, 'i1', 0, 'great', t0), /Unknown status/);
  assert.throws(() => D.markExpect(s, 'i1', 9, 'done', t0), /No such expected/);
  const sm = D.summarize(s, t0 + min(5));
  assert.equal(sm.injectsReleased, 2);
  assert.equal(sm.injectsSkipped, 1);
  assert.equal(sm.expectations.missed, 1);
  assert.equal(sm.expectations.pending, 2);
});

test('decisions need text, notes can be amended and amendments are logged, not edited in place', () => {
  const s = session();
  D.startExercise(s, t0);
  assert.throws(() => D.logEntry(s, 'decision', { text: '   ' }, t0), /Write something/);
  const d = D.logEntry(s, 'decision', { text: 'Isolate the file server', tags: ['contain'] }, t0 + min(1));
  const am = D.amendEntry(s, d.n, 'Isolate the backup server instead', t0 + min(2));
  assert.equal(am.ref, d.n);
  assert.equal(s.log[d.n - 1].text, 'Isolate the file server');
  assert.throws(() => D.amendEntry(s, 1, 'x', t0), /Only decisions and notes/);
  assert.throws(() => D.logEntry(s, 'inject', { text: 'x' }, t0), /Unknown entry/);
  assert.equal(D.verifyChain(s).ok, true);
});

test('the hash chain detects edits, deletions and reordering', () => {
  const base = run();
  assert.equal(D.verifyChain(base).ok, true);

  const edited = JSON.parse(JSON.stringify(base));
  edited.log[2].text = 'Something else';
  assert.match(D.verifyChain(edited).issues.join(), /entry 3 was changed/);

  const removed = JSON.parse(JSON.stringify(base));
  removed.log.splice(2, 1);
  assert.equal(D.verifyChain(removed).ok, false);

  const swapped = JSON.parse(JSON.stringify(base));
  [swapped.log[2], swapped.log[3]] = [swapped.log[3], swapped.log[2]];
  assert.equal(D.verifyChain(swapped).ok, false);

  const moved = JSON.parse(JSON.stringify(base));
  moved.id = 'another-session';
  assert.equal(D.verifyChain(moved).ok, false);
});

test('objectives and success criteria are locked at the start', () => {
  const s = run();
  s.objectives[0].rating = 'met';
  s.objectives[0].measured = '7 minutes';
  assert.equal(D.verifySession(s).checks.find((c) => c.name.startsWith('Objectives')).ok, true);
  s.objectives[0].criterion = 'Within 30 minutes';
  assert.equal(D.verifySession(s).checks.find((c) => c.name.startsWith('Objectives')).ok, false);
});

test('sealing needs an ended exercise, freezes everything and is verifiable', () => {
  const s = session();
  D.startExercise(s, t0);
  assert.throws(() => D.sealSession(s, {}, t0), /End the exercise/);
  D.endExercise(s, t0 + min(5));
  s.objectives[0].rating = 'met';
  s.result.outcome = 'met';
  D.addFinding(s, { kind: 'gap', category: 'plan', text: 'No deputy named', rootCause: 'Plan is old' });
  D.addAction(s, { text: 'Name a deputy', owner: 'Ada', due: '2026-12-15', priority: 'high' });
  const { record, sha256 } = D.sealSession(s, {}, t0 + min(6));
  assert.equal(sha256, createHash('sha256').update(D.canonical(record)).digest('hex'));
  assert.equal(D.verifySession(s).ok, true);
  assert.throws(() => D.logEntry(s, 'note', { text: 'late' }, t0 + min(7)), /sealed/);
  assert.throws(() => D.addAction(s, { text: 'late' }), /sealed/);
  assert.throws(() => D.sealSession(s, {}, t0), /sealed/);

  const tampered = JSON.parse(JSON.stringify(s));
  tampered.findings[0].text = 'No gaps at all';
  const v = D.verifySession(tampered);
  assert.equal(v.ok, false);
  assert.equal(v.checks.find((c) => c.name === 'Evidence record').ok, false);

  const added = JSON.parse(JSON.stringify(s));
  added.actions.push({ id: 'a2', text: 'Sneaked in', owner: '', due: '', priority: 'low', finding: '', status: 'open' });
  assert.equal(D.verifySession(added).ok, false);
});

test('files sealed by every earlier release still verify, and edits to them are still found', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.startsWith('sealed-'));
  assert.equal(files.length, 4);
  for (const f of files) {
    const load = () => D.sanitizeSession(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).session;
    const s = load();
    assert.equal(D.verifySession(s).ok, true, f);
    assert.equal(JSON.parse(D.evidenceFile(s)).sha256, s.seal.recordHash, f);
    for (const change of [(x) => { x.findings[0].text = 'No gaps'; }, (x) => { x.tool = 'naughtadrill 9.9.9'; }, (x) => { x.result.outcome = 'met'; }]) {
      const bad = load();
      change(bad);
      assert.equal(D.verifySession(bad).ok, false, f);
    }
  }
});

test('an exercise sealed by another version than the one that made it keeps the sealing version', () => {
  const s = run();
  s.tool = 'naughtadrill 2.0.1';
  const { record } = D.sealSession(s, {}, t0 + min(11));
  assert.equal(record.tool.version, D.VERSION);
  assert.equal(s.tool, 'naughtadrill ' + D.VERSION);
  // what a later release sees: the version comes from the file, not from the code that checks it
  s.tool = 'naughtadrill 99.0.0';
  const later = D.buildEvidence(s, { sealedAt: s.seal.at, version: '99.0.0' });
  s.seal.recordHash = D.sha256Hex(D.canonical(later));
  assert.equal(D.verifySession(s).ok, true);
});

test('a hash recorded elsewhere is compared with the record hash and the log head', () => {
  const s = run();
  D.sealSession(s, {}, t0 + min(11));
  assert.equal(D.matchesRecorded(s, s.seal.recordHash.toUpperCase() + ' ').ok, true);
  assert.equal(D.matchesRecorded(s, D.chainHead(s)).ok, true);
  assert.equal(D.matchesRecorded(s, 'a'.repeat(64)).ok, false);
  assert.equal(D.matchesRecorded(s, 'abc').ok, false);
  assert.equal(D.matchesRecorded(s, '').ok, false);
});

test('the evidence record leaves names out unless asked', () => {
  const s = run();
  const plain = D.buildEvidence(s, { sealedAt: 'x' });
  assert.equal('names' in plain.participants, false);
  assert.equal(plain.participants.count, 2);
  assert.equal(plain.participants.present, 1);
  assert.equal(plain.participants.byRole['Incident commander'], 1);
  assert.equal(JSON.stringify(plain).includes('Ada'), false);
  const named = D.buildEvidence(s, { includeNames: true, sealedAt: 'x' });
  assert.deepEqual(named.participants.names, ['Ada']);
});

test('summary reports first decision times by type', () => {
  const sm = D.summarize(run());
  assert.equal(sm.decisions, 1);
  assert.equal(sm.firstByTag.declare, min(2));
  assert.equal(sm.firstByTag.escalate, min(2));
  assert.equal(sm.firstDecisionMs, min(2));
  assert.equal(sm.expectations.done, 1);
  assert.equal(sm.expectations.pending, 1);
});

test('csv cells neutralise spreadsheet formulas and quote correctly', () => {
  for (const f of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx', '\rx']) assert.ok(D.csvCell(f).startsWith("'") || D.csvCell(f).startsWith('"\''), f);
  assert.equal(D.csvCell('plain'), 'plain');
  assert.equal(D.csvCell('a,b'), '"a,b"');
  assert.equal(D.csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(D.csvCell('two\nlines'), '"two\nlines"');
  assert.equal(D.csvCell(null), '');
  const s = run();
  D.addAction(s, { text: '=HYPERLINK("http://x")', owner: '+1', priority: 'high', due: '2026-12-01' });
  const out = D.actionsCsv(s);
  assert.ok(out.includes("'=HYPERLINK"));
  assert.ok(out.includes("'+1"));
  assert.ok(out.startsWith('id,action,owner,due,priority,status,finding,exercise,exercise_date,exercise_id\r\n'));
});

test('the register row has one data row and the evidence hash after sealing', () => {
  const s = run();
  let rows = D.registerRowCsv(s).trim().split('\r\n');
  assert.equal(rows.length, 2);
  assert.ok(rows[1].endsWith(','));
  D.sealSession(s, {}, t0 + min(11));
  rows = D.registerRowCsv(s).trim().split('\r\n');
  assert.ok(rows[1].endsWith(s.seal.recordHash));
});

test('reports escape everything the user typed', () => {
  const s = run();
  const hostile = '<script>alert(1)</script>"><img src=x onerror=alert(2)>';
  s.meta.name = hostile;
  s.meta.scope = hostile;
  s.participants[0].name = hostile;
  s.result.lessons = hostile;
  D.addFinding(s, { text: hostile, rootCause: hostile });
  D.addAction(s, { text: hostile, owner: hostile });
  s.log[3].text = hostile;
  const html = D.renderReportHtml(s, { verify: true });
  assert.equal(html.includes('<script>alert'), false);
  assert.equal(html.includes('<img src=x'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('Integrity checks failed'));
  const md = D.renderReportMarkdown(s);
  assert.equal(/(^|[^\\])</.test(md), false);
  assert.ok(md.includes('\\<script\\>'));
});

test('a draft report says so and a sealed one carries the hashes', () => {
  const s = run();
  assert.ok(D.renderReportHtml(s).includes('Draft, not sealed'));
  D.sealSession(s, {}, t0 + min(11));
  const html = D.renderReportHtml(s, { verify: true });
  assert.ok(html.includes(s.seal.recordHash));
  assert.ok(html.includes(D.chainHead(s)));
  assert.ok(html.includes('All integrity checks passed'));
});

test('the zip writer produces a readable archive with correct checksums', () => {
  const a = new Uint8Array([1, 2, 3, 4, 5]);
  const files = readZip(D.zip([{ name: 'dir/a.bin', data: a }, { name: ('caf' + String.fromCharCode(0xe9) + '.txt'), data: D.utf8('hello') }], t0));
  assert.deepEqual(Array.from(files['dir/a.bin']), [1, 2, 3, 4, 5]);
  assert.equal(new TextDecoder().decode(files[('caf' + String.fromCharCode(0xe9) + '.txt')]), 'hello');
  assert.equal(D.crc32(D.utf8('123456789')), 0xcbf43926);
});

test('the bundle holds the report, csv files, evidence and the session', () => {
  const s = run();
  D.sealSession(s, {}, t0 + min(11));
  const files = readZip(D.buildBundle(s, t0 + min(12)));
  const names = Object.keys(files).map((n) => n.split('/')[1]).sort();
  assert.deepEqual(names, ['VERIFY.txt', 'actions.csv', 'after-action-report.html', 'after-action-report.md', 'evidence.json', 'register-row.csv', 'session.json']);
  const sessionName = Object.keys(files).find((n) => n.endsWith('session.json'));
  assert.equal(Object.keys(files)[0].startsWith('quarterly-exercise-2026-11-29/'), true);
  const back = D.sanitizeSession(JSON.parse(new TextDecoder().decode(files[sessionName])));
  assert.equal(back.ok, true, back.errors.join());
  assert.equal(D.verifySession(back.session).ok, true);
  const draft = readZip(D.buildBundle(run(), t0));
  assert.equal(Object.keys(draft).some((n) => n.endsWith('evidence.json')), false);
});

test('a session survives export and import unchanged and still verifies', () => {
  const s = session();
  D.startExercise(s, t0);
  D.releaseInject(s, 'i1', t0 + min(1));
  D.addAdhocInject(s, { title: 'Press call', body: 'b', expect: ['Hold statement'] }, t0 + min(2));
  D.markExpect(s, 'adhoc-1', 0, 'partial', t0 + min(3));
  D.logEntry(s, 'decision', { text: 'Hold', tags: ['communicate'], by: 'Legal', inject: 'adhoc-1' }, t0 + min(4));
  D.endExercise(s, t0 + min(9));
  D.addFinding(s, { kind: 'strength', category: 'people', text: 'Calm' });
  D.addAction(s, { text: 'Train', owner: 'Ada', due: '2026-12-31', priority: 'low' });
  s.meta.plans.push({ name: 'Incident response plan', version: '3.1' });
  D.sealSession(s, { includeNames: true }, t0 + min(10));
  const back = D.sanitizeSession(JSON.parse(JSON.stringify(s)));
  assert.equal(back.ok, true, back.errors.join());
  assert.deepEqual(back.session, s);
  assert.equal(D.verifySession(back.session).ok, true);
});

test('import refuses prototype keys, wrong schemas, bad types and oversize text', () => {
  const s = run();
  const clone = () => JSON.parse(JSON.stringify(s));
  assert.equal(D.sanitizeSession(null).ok, false);
  assert.equal(D.sanitizeSession({ schema: 'other/1' }).ok, false);
  const p = JSON.parse('{"schema":"naughtadrill.session/1","meta":{"__proto__":{"x":1}}}');
  assert.equal(D.sanitizeSession(p).ok, false);
  assert.equal({}.x, undefined);
  const c = clone();
  c.log[0].constructor = 'x';
  assert.equal(D.sanitizeSession(c).ok, false);
  const t = clone();
  t.meta.name = 42;
  assert.equal(D.sanitizeSession(t).ok, false);
  const big = clone();
  big.meta.scope = 'x'.repeat(5000);
  assert.equal(D.sanitizeSession(big).ok, false);
  const deep = { schema: 'naughtadrill.session/1' };
  let cur = deep;
  for (let i = 0; i < 40; i++) { cur.n = {}; cur = cur.n; }
  assert.equal(D.sanitizeSession(deep).ok, false);
  const kind = clone();
  kind.log[1].kind = 'hack';
  assert.equal(D.sanitizeSession(kind).ok, false);
});

test('ids that the session importer refuses as keys are refused in a scenario', () => {
  for (const bad of ['constructor', 'prototype']) {
    const sc = JSON.parse(JSON.stringify(SC));
    sc.injects[0].id = bad;
    const v = D.validateScenario(sc);
    assert.equal(v.ok, false, bad);
    assert.match(v.errors.join('\n'), /injects\[0\]\.id: cannot be/);
  }
});

test('ad hoc inject ids never take a scenario inject id', () => {
  const sc = JSON.parse(JSON.stringify(SC));
  sc.injects[1].id = 'adhoc-1';
  const s = D.newSession({ scenario: D.validateScenario(sc).scenario, id: 'sess-0002', now: t0 });
  s.meta.name = 'Ids';
  D.startExercise(s, t0);
  D.releaseInject(s, 'adhoc-1', t0 + min(1));
  const a = D.addAdhocInject(s, { title: 'Phone call' }, t0 + min(2));
  assert.equal(a.id, 'adhoc-2');
  assert.equal(D.addAdhocInject(s, { title: 'Email' }, t0 + min(3)).id, 'adhoc-3');
  assert.equal(new Set(D.injectList(s).map((x) => x.id)).size, D.injectList(s).length);
});

test('removing a finding unlinks the actions that pointed at it', () => {
  const s = run();
  const f = D.addFinding(s, { text: 'No out of band channel' });
  const keep = D.addFinding(s, { text: 'Backups untested' });
  const a = D.addAction(s, { text: 'Set up a channel', finding: f.id });
  const b = D.addAction(s, { text: 'Test a restore', finding: keep.id });
  D.removeItem(s, 'findings', keep.id);
  assert.equal(b.finding, '');
  assert.equal(a.finding, f.id);
  const next = D.addFinding(s, { text: 'Unrelated' });
  assert.equal(next.id, keep.id);
  assert.equal(s.actions.filter((x) => x.finding === next.id).length, 0);
});

test('a skipped inject can still be released, and the log keeps both', () => {
  const s = session();
  D.startExercise(s, t0);
  D.skipInject(s, 'i1', t0 + min(1));
  D.releaseInject(s, 'i1', t0 + min(2));
  assert.equal(s.injects.i1.status, 'released');
  assert.equal(s.injects.i1.ms, min(2));
  assert.deepEqual(s.log.slice(1).map((e) => e.status), ['skipped', 'released']);
  assert.throws(() => D.releaseInject(s, 'i1', t0 + min(3)), /already released/);
  assert.throws(() => D.skipInject(s, 'i1', t0 + min(3)), /already released/);
  assert.equal(D.verifyChain(s).ok, true);
  assert.equal(D.sanitizeSession(JSON.parse(JSON.stringify(s))).ok, true);
});

test('findings and actions can be edited in place and keep their id and links', () => {
  const s = run();
  const f = D.addFinding(s, { text: 'No out of band chanel' });
  const a = D.addAction(s, { text: 'Set up a channel', finding: f.id, priority: 'high' });
  D.updateFinding(s, f.id, { text: '  No out of band channel ', kind: 'gap', category: 'communication', rootCause: 'Never asked' });
  assert.deepEqual(s.findings[0], { id: f.id, kind: 'gap', category: 'communication', text: 'No out of band channel', rootCause: 'Never asked', inject: '' });
  D.updateAction(s, a.id, { text: 'Set up and test a channel', owner: 'Ada', due: 'soon', priority: 'high', finding: f.id });
  assert.deepEqual(s.actions[0], { id: a.id, text: 'Set up and test a channel', owner: 'Ada', due: '', priority: 'high', finding: f.id, status: 'open' });
  const before = JSON.stringify(s);
  assert.throws(() => D.updateFinding(s, f.id, { text: ' ' }), /Describe the finding/);
  assert.throws(() => D.updateAction(s, a.id, { text: '' }), /Describe the action/);
  assert.throws(() => D.updateFinding(s, 'f99', { text: 'x' }), /No such finding/);
  assert.throws(() => D.updateAction(s, 'a99', { text: 'x' }), /No such action/);
  assert.equal(JSON.stringify(s), before);
  D.sealSession(s, {}, t0 + min(11));
  assert.throws(() => D.updateFinding(s, f.id, { text: 'x' }), /sealed/);
  assert.throws(() => D.updateAction(s, a.id, { text: 'x' }), /sealed/);
});

test('a removed item can be put back where it was, with its links', () => {
  const s = run();
  const f1 = D.addFinding(s, { text: 'One' });
  const f2 = D.addFinding(s, { text: 'Two' });
  const a = D.addAction(s, { text: 'Fix one', finding: f1.id });
  const b = D.addAction(s, { text: 'Fix one again', finding: f1.id });
  const before = JSON.stringify(s);
  D.restoreItem(s, D.removeItem(s, 'findings', f1.id));
  assert.equal(JSON.stringify(s), before);

  const gone = D.removeItem(s, 'findings', f2.id);
  const taken = D.addFinding(s, { text: 'Three' });
  assert.equal(taken.id, f2.id);
  const back = D.restoreItem(s, gone);
  assert.notEqual(back.id, taken.id);
  assert.equal(new Set(s.findings.map((x) => x.id)).size, 3);

  const one = D.removeItem(s, 'findings', f1.id);
  a.finding = taken.id;
  D.restoreItem(s, one);
  assert.deepEqual([a.finding, b.finding], [taken.id, f1.id]);

  assert.equal(D.removeItem(s, 'findings', 'f99'), null);
  assert.throws(() => D.removeItem(s, 'log', 'x'), /Unknown list/);
  const last = D.removeItem(s, 'actions', b.id);
  D.sealSession(s, {}, t0 + min(11));
  assert.throws(() => D.restoreItem(s, last), /sealed/);
});

test('a pasted list of people is read from a spreadsheet or from commas', () => {
  assert.deepEqual(D.parsePeople('Name\tRole\r\nAda Park\tIncident commander\tAda@example.org\r\n\r\nBo Lind\t\r\n'), [{ name: 'Ada Park', role: 'Incident commander' }, { name: 'Bo Lind', role: '' }]);
  assert.deepEqual(D.parsePeople('Ada Park, Legal, privacy\nBo Lind; Communications\n  Cy  '), [{ name: 'Ada Park', role: 'Legal, privacy' }, { name: 'Bo Lind', role: 'Communications' }, { name: 'Cy', role: '' }]);
  assert.deepEqual(D.parsePeople(''), []);
});

test('a new exercise takes the date it is given and ignores one that is not a date', () => {
  const at = Date.UTC(2026, 11, 24, 1, 30);
  assert.equal(D.newSession({ now: at, date: '2026-12-23' }).meta.date, '2026-12-23');
  assert.equal(D.newSession({ now: at, date: 'today' }).meta.date, '2026-12-24');
  assert.equal(D.cloneSetup(session(), { now: at, date: '2026-12-23' }).meta.date, '2026-12-23');
});

test('a full log refuses an operation without changing anything', () => {
  const s = session();
  D.startExercise(s, t0);
  while (s.log.length < D.LIMITS.log) D.logEntry(s, 'note', { text: 'n' }, t0 + min(1));
  const before = JSON.stringify(s);
  const tries = [
    () => D.releaseInject(s, 'i1', t0 + min(2)),
    () => D.skipInject(s, 'i2', t0 + min(2)),
    () => D.addAdhocInject(s, { title: 'Late' }, t0 + min(2)),
    () => D.pauseExercise(s, t0 + min(2)),
    () => D.endExercise(s, t0 + min(2))
  ];
  for (const f of tries) {
    assert.throws(f, /The log is full/);
    assert.equal(JSON.stringify(s), before);
  }
});

test('import refuses a date that is not a date and the bundle never puts one in a path', () => {
  const s = run();
  const raw = JSON.parse(JSON.stringify(s));
  raw.meta.date = '/../../x';
  const r = D.sanitizeSession(raw);
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /date/);
  raw.meta.date = '';
  assert.equal(D.sanitizeSession(raw).ok, true);
  s.meta.date = '../x';
  const names = Object.keys(readZip(D.buildBundle(s, t0 + min(12))));
  assert.ok(names.every((n) => n.startsWith('quarterly-exercise/') && !n.includes('..')), names.join());
});

test('only an evidence record counts as an evidence file', () => {
  const s = run();
  D.sealSession(s, {}, t0 + min(11));
  assert.equal(D.isEvidence(JSON.parse(D.evidenceFile(s))), true);
  const fake = { record: {}, sha256: D.sha256Hex(D.canonical({})) };
  assert.equal(D.isEvidence(fake), false);
  assert.equal(D.isEvidence({ record: { schema: D.EVIDENCE_SCHEMA }, sha256: 'x' }), false);
  assert.equal(D.isEvidence(null), false);
});

test('slug and formatting helpers', () => {
  assert.equal(D.slug('Q4 Ransomware / Tabletop!'), 'q4-ransomware-tabletop');
  assert.equal(D.slug(String.fromCharCode(0x4e2d, 0x6587)), 'exercise');
  assert.equal(D.fmtElapsed(3723000), '1:02:03');
  assert.equal(D.fmtElapsed(-5), '0:00:00');
  assert.equal(D.fmtUtc('2026-11-29T14:05:09.000Z'), '2026-11-29 14:05 UTC');
});
