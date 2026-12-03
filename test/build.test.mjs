import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, cpSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../build.mjs';

const require = createRequire(import.meta.url);
const D = require('../src/core.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'naughtadrill.html'), 'utf8').replace(/\r\n/g, '\n');

test('naughtadrill.html is the current build of the sources', () => {
  assert.equal(html, build());
});

test('placeholder text inside a scenario is left alone by the build', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'naughtadrill-build-'));
  cpSync(path.join(root, 'src'), path.join(dir, 'src'), { recursive: true });
  cpSync(path.join(root, 'scenarios'), path.join(dir, 'scenarios'), { recursive: true });
  const name = readdirSync(path.join(dir, 'scenarios')).find((f) => f.endsWith('.json'));
  const sc = JSON.parse(readFileSync(path.join(dir, 'scenarios', name), 'utf8'));
  sc.summary = 'Mentions {{CORE}} and {{APP}} in its text.';
  writeFileSync(path.join(dir, 'scenarios', name), JSON.stringify(sc));
  const out = build(dir);
  const core = readFileSync(path.join(root, 'src', 'core.js'), 'utf8').replace(/\r\n/g, '\n').trim();
  assert.equal(out.split(core).length, 2);
  assert.ok(out.includes('Mentions {{CORE}} and {{APP}} in its text.'));
  assert.equal(/\{\{(CSS|SCENARIOS)\}\}/.test(out), false);
});

test('the version is the same everywhere', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, D.VERSION);
  assert.match(readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), new RegExp('^## ' + D.VERSION.replace(/\./g, '\\.'), 'm'));
});

test('the page makes no network requests and runs no dynamic code', () => {
  const urls = (html.match(/https?:\/\/[^\s"'<>)]+/g) || []).filter((u) => u !== 'http://www.w3.org/2000/svg');
  assert.deepEqual(urls, []);
  for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /\beval\s*\(/, /new Function/, /importScripts/, /<script[^>]+src=/, /<link[^>]+href="https?:/, /\.innerHTML\s*=/, /insertAdjacentHTML/]) {
    assert.equal(bad.test(html), false, String(bad));
  }
  assert.match(html, /Content-Security-Policy[^>]+default-src 'none'/);
  assert.match(html, /connect-src|default-src 'none'/);
});

test('shipped text has no em or en dashes and no British spelling of program', () => {
  const dashes = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');
  const files = ['README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', 'docs/DESIGN.md', 'docs/SCENARIOS.md', 'docs/EVIDENCE.md']
    .concat(readdirSync(path.join(root, 'src', 'ui')).map((f) => 'src/ui/' + f.replace(/^/, '')));
  for (const f of files) {
    const text = readFileSync(path.join(root, f), 'utf8');
    const code = f.startsWith('src/') ? text.replace(/\/\/.*$/gm, '') : text;
    assert.equal(dashes.test(code), false, f + ' has a dash character');
    assert.equal(/programme/i.test(code), false, f + ' uses the British spelling');
  }
});

test('source files are ASCII', () => {
  const tests = readdirSync(path.join(root, 'test')).filter((x) => x.endsWith('.mjs')).map((x) => 'test/' + x);
  const ui = readdirSync(path.join(root, 'src', 'ui')).map((x) => 'src/ui/' + x);
  for (const f of ['src/core.js', 'src/style.css', 'src/template.html', 'build.mjs', 'verify.mjs', ...ui, ...tests]) {
    const text = readFileSync(path.join(root, f), 'utf8');
    for (let i = 0; i < text.length; i++) assert.ok(text.charCodeAt(i) < 128, f + ' has a non-ASCII character near ' + JSON.stringify(text.slice(i, i + 12)));
  }
});

function sealedSession() {
  const t0 = Date.UTC(2026, 10, 29, 14, 0, 0);
  const sc = D.validateScenario(JSON.parse(readFileSync(path.join(root, 'scenarios', 'regional-outage-failover.json'), 'utf8'))).scenario;
  const s = D.newSession({ scenario: sc, id: 'cli-test-0001', now: t0 });
  D.addParticipant(s, { name: 'Ada', role: 'Incident commander' });
  D.startExercise(s, t0);
  D.releaseInject(s, sc.injects[0].id, t0 + 60000);
  D.logEntry(s, 'decision', { text: 'Declare', tags: ['declare'] }, t0 + 120000);
  D.endExercise(s, t0 + 600000);
  D.sealSession(s, {}, t0 + 660000);
  return s;
}

function cli(...args) {
  return spawnSync(process.execPath, [path.join(root, 'verify.mjs'), ...args], { encoding: 'utf8' });
}

test('verify.mjs accepts a sealed exercise, checks a recorded hash and rejects edits', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'naughtadrill-verify-'));
  const s = sealedSession();
  const good = path.join(dir, 'good.json');
  writeFileSync(good, JSON.stringify(s));
  const ok = cli(good);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /ok +Evidence record/);

  assert.equal(cli('--expect=' + s.seal.recordHash, good).status, 0);
  assert.equal(cli('--expect=' + 'b'.repeat(64), good).status, 1);

  const edited = JSON.parse(JSON.stringify(s));
  edited.log[2].text = 'Do nothing';
  const bad = path.join(dir, 'bad.json');
  writeFileSync(bad, JSON.stringify(edited));
  const r = cli(bad);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL +Log chain/);

  const ev = path.join(dir, 'evidence.json');
  writeFileSync(ev, D.evidenceFile(s));
  assert.equal(cli(ev).status, 0);
  const evBad = JSON.parse(D.evidenceFile(s));
  evBad.record.result.outcome = 'met';
  const evBadPath = path.join(dir, 'evidence-bad.json');
  writeFileSync(evBadPath, JSON.stringify(evBad));
  assert.equal(cli(evBadPath).status, 1);
  const fake = path.join(dir, 'fake-evidence.json');
  writeFileSync(fake, JSON.stringify({ record: {}, sha256: D.sha256Hex(D.canonical({})) }));
  const f = cli(fake);
  assert.equal(f.status, 1);
  assert.match(f.stdout, /not a NaughtaDrill file/);

  assert.equal(cli().status, 2);
  const junk = path.join(dir, 'junk.json');
  writeFileSync(junk, 'not json');
  assert.equal(cli(junk).status, 1);
});
