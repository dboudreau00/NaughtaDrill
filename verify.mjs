#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url));

function loadCore() {
  const html = readFileSync(path.join(here, 'naughtadrill.html'), 'utf8');
  for (const m of html.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)) {
    if (!m[1].includes('root.NaughtaDrill = api')) continue;
    const box = { TextEncoder, self: {} };
    vm.runInNewContext(m[1], box);
    return box.self.NaughtaDrill;
  }
  throw new Error('naughtadrill.html does not contain the NaughtaDrill core');
}

const args = process.argv.slice(2);
const expectArg = args.find((a) => a.startsWith('--expect='));
const files = args.filter((a) => !a.startsWith('--'));
if (!files.length) {
  console.error('Usage: node verify.mjs [--expect=<sha256 recorded elsewhere>] <exercise.json | evidence.json> ...');
  process.exit(2);
}

const D = loadCore();
const expect = expectArg ? expectArg.slice('--expect='.length) : '';
let failed = 0;
const line = (ok, text) => console.log('  ' + (ok ? 'ok    ' : 'FAIL  ') + text);

for (const f of files) {
  console.log(f);
  let obj;
  try { obj = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { line(false, 'not valid JSON'); failed++; continue; }
  let good = true;
  if (obj && obj.schema === D.SESSION_SCHEMA) {
    const r = D.sanitizeSession(obj);
    if (!r.ok) { r.errors.slice(0, 8).forEach((e) => line(false, e)); failed++; continue; }
    const v = D.verifySession(r.session);
    for (const c of v.checks) line(c.ok, c.name + (c.detail ? ': ' + c.detail : ''));
    good = v.ok;
    if (expect) { const m = D.matchesRecorded(r.session, expect); line(m.ok, 'Matches the hash you recorded: ' + m.detail); good = good && m.ok; }
  } else if (obj && obj.record && typeof obj.sha256 === 'string') {
    let again = '';
    try { again = D.sha256Hex(D.canonical(obj.record)); } catch (e) { again = ''; }
    const ok = again === obj.sha256;
    line(ok, 'Evidence record hash' + (ok ? ': ' + again : ''));
    good = ok;
    if (expect) { const m = expect.trim().toLowerCase() === again && ok; line(m, 'Matches the hash you recorded'); good = good && m; }
  } else {
    line(false, 'not a NaughtaDrill file');
    good = false;
  }
  if (!good) failed++;
}
process.exit(failed ? 1 : 0);
