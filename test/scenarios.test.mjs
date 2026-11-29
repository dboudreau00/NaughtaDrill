import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const D = require('../src/core.js');
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scenarios');
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

test('four built-in scenarios ship', () => {
  assert.deepEqual(files, ['identity-provider-untrusted.json', 'ransomware-backup-tamper.json', 'regional-outage-failover.json', 'supplier-breach-personal-data.json']);
});

for (const f of files) {
  const raw = readFileSync(path.join(dir, f), 'utf8');
  const pack = JSON.parse(raw);

  test(f + ' validates', () => {
    const r = D.validateScenario(pack);
    assert.equal(r.ok, true, r.errors.join('\n'));
    assert.equal(f, pack.id + '.json');
  });

  test(f + ' is plain ASCII with no dash characters', () => {
    for (let i = 0; i < raw.length; i++) assert.ok(raw.charCodeAt(i) < 128, 'non-ASCII at ' + i + ': ' + raw.slice(Math.max(0, i - 20), i + 20));
  });

  test(f + ' uses the house spelling', () => {
    assert.equal(/programme|organisation|minimisation|\bcentre\b/i.test(raw), false);
  });

  test(f + ' is ordered and complete', () => {
    let last = -1;
    for (const inj of pack.injects) {
      assert.ok(inj.at >= last, inj.id + ' is out of order');
      last = inj.at;
      assert.ok(inj.questions.length >= 1, inj.id + ' has no questions');
      assert.ok(inj.expect.length >= 1, inj.id + ' has no expected actions');
      assert.ok(inj.body.length >= 60, inj.id + ' body is thin');
    }
    assert.ok(pack.objectives.length >= 3);
    assert.ok(pack.duration >= last, 'duration is shorter than the last inject');
    assert.ok(pack.assumptions.length >= 3);
    assert.ok(pack.disclaimer.length > 0);
  });

  test(f + ' makes a session that can run end to end', () => {
    const sc = D.validateScenario(pack).scenario;
    const t0 = Date.UTC(2026, 10, 29, 14, 0, 0);
    const s = D.newSession({ scenario: sc, id: 'sess-' + sc.id.slice(0, 8), now: t0 });
    D.startExercise(s, t0);
    sc.injects.forEach((inj, i) => {
      D.releaseInject(s, inj.id, t0 + (i + 1) * 60000);
      inj.expect.forEach((_, k) => D.markExpect(s, inj.id, k, 'done', t0 + (i + 1) * 60000 + k));
    });
    D.endExercise(s, t0 + 3600000);
    assert.equal(D.sealSession(s, {}, t0 + 3700000).sha256.length, 64);
    assert.equal(D.verifySession(s).ok, true);
  });
}

test('scenario ids are unique', () => {
  const ids = files.map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')).id);
  assert.equal(new Set(ids).size, ids.length);
});
