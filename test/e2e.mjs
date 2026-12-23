import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { readZip } from './zip-read.mjs';

const require = createRequire(import.meta.url);
const D = require('../src/core.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const pwPath = process.env.NAUGHTADRILL_PLAYWRIGHT || 'playwright-core';
const { chromium } = require(pwPath);
const shots = process.env.NAUGHTADRILL_SHOTS || '';
// the parts share nothing, so each can run in its own process at the same time: node test/e2e.mjs main
const PARTS = ['main', 'flows', 'use', 'themes'];
const only = process.argv[2] || '';
if (only && !PARTS.includes(only)) {
  console.error('Unknown part. Use one of: ' + PARTS.join(', '));
  process.exit(2);
}
const part = (name) => !only || only === name;
const out = path.join(process.env.NAUGHTADRILL_OUT || path.join(root, '.e2e-out'), only || 'all');
fs.mkdirSync(out, { recursive: true });
if (shots) fs.mkdirSync(shots, { recursive: true });
const url = pathToFileURL(path.join(root, 'naughtadrill.html')).href;

const problems = [];
let page;
let count = 0;

async function step(name, fn) {
  count++;
  const from = Date.now();
  try {
    await fn();
    const ms = Date.now() - from;
    console.log('  ok    ' + name + (ms > 1000 ? ' (' + (ms / 1000).toFixed(1) + ' s)' : ''));
  } catch (e) {
    console.log('  FAIL  ' + name + '\n        ' + String(e && e.message).split('\n').slice(0, 8).join('\n        '));
    if (page) await page.screenshot({ path: path.join(out, 'fail-' + count + '.png') }).catch(() => {});
    problems.push(name);
    throw e;
  }
}

async function shot(name, opts) {
  if (!shots) return;
  await page.evaluate(() => {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    if (document.activeElement && document.activeElement.matches('input, textarea, select')) document.activeElement.blur();
  });
  if (opts && opts.fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot(Object.assign({ path: path.join(shots, name + '.png') }, opts || {}));
}

async function clean(label) {
  const text = await page.evaluate(() => document.body.innerText);
  const hit = text.match(/.{0,30}\b(null|undefined|NaN)\b.{0,30}|\[object/);
  assert.equal(hit, null, label + ' shows stray text: ' + (hit && hit[0]));
}

// text that falls short of 4.5 to 1 against what is behind it, disabled controls aside
const lowContrast = () => page.evaluate(() => {
  const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = (css) => {
    g.clearRect(0, 0, 1, 1);
    g.fillStyle = css;
    g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = (c) => c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bad = [];
  for (const el of document.querySelectorAll('#app *, dialog *')) {
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !el.getClientRects().length || el.matches(':disabled, :disabled *, option, .sr')) continue;
    const chain = [];
    for (let e = el; e; e = e.parentElement) chain.unshift(getComputedStyle(e));
    let back = rgba(getComputedStyle(document.body).backgroundColor).slice(0, 3);
    let opacity = 1;
    for (const st of chain) { back = over(rgba(st.backgroundColor), back); opacity *= Number(st.opacity); }
    const ink = rgba(getComputedStyle(el).color);
    ink[3] *= opacity;
    const pair = [lum(over(ink, back)), lum(back)].sort((a, b) => b - a);
    const ratio = (pair[0] + 0.05) / (pair[1] + 0.05);
    if (ratio < 4.5) bad.push(el.className + ' "' + el.textContent.trim().slice(0, 30) + '" ' + ratio.toFixed(2));
  }
  return bad;
});

function watch(p, label) {
  p.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    // Playwright's fake clock injects an init script into the sandboxed report frame, and only in the run that installs it
    if (label === 'A' && /Blocked script execution in 'about:srcdoc'/.test(m.text())) return;
    problems.push(label + ' console ' + m.type() + ': ' + m.text());
  });
  p.on('pageerror', (e) => problems.push(label + ' page error: ' + e.message));
  p.on('request', (r) => {
    if (!/^(file|data|blob|about):/.test(r.url())) problems.push(label + ' network request: ' + r.url());
  });
}

const browser = await chromium.launch({ headless: true });
const viewport = shots ? { width: 1440, height: 900 } : { width: 1360, height: 860 };
const ctxOpts = { viewport, deviceScaleFactor: shots ? 2 : 1, acceptDownloads: true, timezoneId: 'UTC', locale: 'en-CA', colorScheme: 'dark' };

const names = { ic: 'Avery Chen', sec: 'Rowan Dubois', legal: 'Maya Tessier', priv: 'Noor Haddad', comms: 'Theo Lindqvist' };
let sessionFile = '';
let evidenceFile = '';

const dialog = () => page.locator('dialog[open]');
const startIt = async () => {
  await page.getByRole('button', { name: 'Start exercise' }).click();
  await page.locator('#run-left').or(dialog()).first().waitFor();
  if (await dialog().count()) await dialog().getByRole('button', { name: 'Start', exact: true }).click();
  await page.locator('#run-left').waitFor();
};
const endIt = async () => {
  await page.getByRole('button', { name: 'End exercise' }).click();
  await dialog().getByRole('button', { name: 'End exercise' }).click();
  await page.locator('#findings').waitFor();
};

if (part('main')) {
  console.log('Main flow');
  const context = await browser.newContext(ctxOpts);
  page = await context.newPage();
  watch(page, 'A');
  await page.clock.install({ time: new Date('2026-11-29T14:00:00Z') });

  await step('home lists the scenarios and loads without errors', async () => {
    await page.goto(url);
    await page.getByRole('heading', { name: 'New exercise' }).waitFor();
    assert.equal(await page.title(), 'NaughtaDrill');
    assert.equal(await page.locator('article.sc').count(), 6);
    assert.equal(await page.locator('meta[http-equiv="Content-Security-Policy"]').count(), 1);
    await clean('home');
  });

  await step('a scenario opens in setup with its objectives', async () => {
    await page.locator('article.sc', { hasText: 'Ransomware with data theft' }).getByRole('button', { name: 'Use this scenario' }).click();
    await page.getByLabel('Exercise name').waitFor();
    assert.equal(await page.locator('#objectives .obj').count(), 5);
    assert.equal(await page.getByRole('button', { name: 'Start exercise' }).isEnabled(), true);
  });

  await step('setup fields, plans and participants can be filled in', async () => {
    await page.getByLabel('Exercise name').fill('Q4 ransomware tabletop');
    await page.getByLabel('Facilitator', { exact: true }).fill('Jordan Ellis');
    await page.getByLabel('Scribe', { exact: true }).fill('Sam Okafor');
    await page.getByLabel('Executive sponsor', { exact: true }).fill('Priya Raman');
    await page.getByLabel('Location', { exact: true }).fill('Boardroom 2');
    await page.getByLabel('Scope', { exact: true }).fill('Executive and technical response to a ransomware event on the file servers, from first alert to restore order.');
    await page.getByLabel('Limitations', { exact: true }).fill('No systems were touched. Contact lists were read, not called.');
    for (const [n, v] of [['Incident response plan', '3.2'], ['Backup and recovery procedure', '2.0']]) {
      await page.locator('#plans').getByRole('button', { name: 'Add plan' }).click();
      await page.locator('#plans .rowline').last().getByLabel('Plan name').fill(n);
      await page.locator('#plans .rowline').last().getByLabel('Plan version').fill(v);
    }
    const people = [[names.ic, 'Incident commander'], [names.sec, 'Security lead'], [names.legal, 'Legal counsel'], [names.priv, 'Privacy officer'], [names.comms, 'Communications']];
    for (const [n, r] of people) {
      await page.locator('#new-p-name').fill(n);
      await page.locator('#new-p-role').fill(r);
      await page.locator('#new-p-role').press('Enter');
    }
    assert.equal(await page.locator('#participants .rowline:not(.add)').count(), 5);
    await clean('setup');
    await shot('02-setup', { fullPage: true });
  });

  await step('starting locks the objectives and opens the run view', async () => {
    await page.getByRole('button', { name: 'Start exercise' }).click();
    await page.locator('#run-left').waitFor();
    assert.equal(await page.getByRole('tab', { name: 'Run' }).getAttribute('aria-selected'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
    await page.getByRole('tab', { name: 'Setup' }).click();
    assert.equal(await page.locator('#objectives textarea').first().isDisabled(), true);
    await page.getByRole('tab', { name: 'Run' }).click();
  });

  await step('the first inject can be released and assessed', async () => {
    await page.getByRole('button', { name: 'Release next' }).click();
    await page.locator('#run-center h2.inj-h', { hasText: 'Shared drives will not open' }).waitFor();
    assert.equal(await page.locator('#run-left .inj.released').count(), 1);
    await page.locator('#run-center .explist li').first().getByRole('button', { name: 'Done', exact: true }).click();
    assert.equal(await page.locator('#run-center .explist li').first().getByRole('button', { name: 'Done', exact: true }).getAttribute('aria-pressed'), 'true');
    await clean('run');
    await page.clock.fastForward('02:00');
  });

  await step('a decision is logged with Ctrl+Enter, tags and a speaker', async () => {
    await page.locator('#composer-by').selectOption('Incident commander');
    await page.locator('#composer .tagb', { hasText: 'Declare' }).click();
    await page.locator('#composer .tagb', { hasText: 'Escalate' }).click();
    await page.locator('#composer-text').fill('Declare an incident. Avery Chen is commander. Page the security lead and keep the service desk off the machines.');
    await page.locator('#composer-text').press('Control+Enter');
    const first = page.locator('#run-log .log-i.decision').first();
    await first.waitFor();
    assert.match(await first.innerText(), /Declare an incident/);
    assert.match(await first.innerText(), /Declare/);
    assert.equal(await page.locator('#composer-text').inputValue(), '');
  });

  await step('n releases the next inject, space pauses and resumes', async () => {
    await page.clock.fastForward('06:00');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('n');
    await page.locator('#run-left .inj.released').nth(1).waitFor();
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Resume' }).waitFor();
    assert.match(await page.locator('#runbar').innerText(), /paused/i);
    assert.equal(await page.getByRole('button', { name: 'Release next' }).isDisabled(), true);
    await page.clock.fastForward('01:00');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Pause' }).waitFor();
  });

  await step('an ad hoc inject can be released with expected actions', async () => {
    await page.getByRole('button', { name: 'Add inject' }).click();
    await page.getByLabel('Inject title').fill('The CEO calls the commander');
    await page.getByLabel('Inject from').fill('Executive sponsor');
    await page.locator('.adhoc textarea').first().fill('The CEO wants to know if payroll will run on Thursday.');
    await page.locator('.adhoc textarea').nth(1).fill('Give a straight answer\nSet the next update time');
    await page.getByRole('button', { name: 'Release now' }).click();
    await page.locator('#run-center h2.inj-h', { hasText: 'The CEO calls the commander' }).waitFor();
    assert.equal(await page.locator('#run-center .explist li').count(), 2);
  });

  await step('a decision can be corrected without rewriting the original', async () => {
    await page.locator('#composer-text').fill('Payroll will run on Thursday from the offline copy if verification passes.');
    await page.locator('#btn-note').click();
    const dec = page.locator('#run-log .log-i.decision').first();
    await dec.getByRole('button', { name: 'Add correction' }).click();
    await page.getByLabel('Correction').fill('Avery Chen is commander, Rowan Dubois leads containment.');
    await page.getByRole('button', { name: 'Save correction' }).click();
    await page.locator('#run-log .log-i.amend').waitFor();
    assert.match(await page.locator('#run-log .log-i.decision').first().innerText(), /Corrected in #/);
    assert.match(await page.locator('#run-log .log-i.decision').first().innerText(), /Declare an incident/);
  });

  await step('injects that pass their suggested time are marked due', async () => {
    await page.clock.fastForward('20:00');
    await page.locator('#run-left .inj.due').first().waitFor({ timeout: 4000 });
  });

  await step('the room view shows the inject, blanks and closes', async () => {
    await page.getByRole('button', { name: 'Room view' }).click();
    const h1 = page.locator('#room-overlay .room-main h1');
    await h1.waitFor();
    assert.equal(await h1.innerText(), 'The CEO calls the commander');
    assert.equal(await page.locator('#room-overlay').innerText().then((t) => /Facilitator only|Ask the room|Expected actions/.test(t)), false);
    assert.match(await page.locator('#room-overlay .room-top').innerText(), /exercise/i);
    await shot('04-room');
    await page.keyboard.press('b');
    assert.equal(await h1.innerText(), 'Discussion');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#room-overlay').count(), 0);
  });

  await step('a second window follows the exercise', async () => {
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Second screen' }).click()]);
    await popup.locator('.room-main h1').waitFor();
    assert.equal(await popup.locator('.room-main h1').innerText(), 'The CEO calls the commander');
    await page.getByRole('button', { name: 'Release next' }).click();
    await popup.locator('.room-main h1', { hasText: 'Ransom note and a deadline' }).waitFor();
    await popup.close();
  });

  await step('the rest of the injects are released and assessed', async () => {
    for (let i = 0; i < 6; i++) {
      await page.clock.fastForward('03:30');
      if (await page.getByRole('button', { name: 'Release next' }).isDisabled()) break;
      await page.getByRole('button', { name: 'Release next' }).click();
      const li = page.locator('#run-center .explist li');
      const n = await li.count();
      for (let k = 0; k < n; k++) {
        const pick = (i + k) % 5 === 0 ? 'Missed' : (i + k) % 3 === 0 ? 'Partial' : 'Done';
        await li.nth(k).getByRole('button', { name: pick, exact: true }).click();
      }
    }
    await page.locator('#composer-by').selectOption('Legal counsel');
    await page.locator('#composer .tagb', { hasText: 'Legal' }).click();
    await page.locator('#composer-text').fill('Counsel will assess notification and own the record. The decision is to wait for the forensic scope before notifying, review at 16:00.');
    await page.locator('#btn-decision').click();
    await page.locator('#run-left .inj', { hasText: 'Shared drives' }).click();
    await clean('run, later');
    await shot('03-run');
    assert.ok((await page.locator('#run-left .inj.released').count()) >= 5);
  });

  await step('the exercise ends after a confirmation and opens the debrief', async () => {
    await page.getByRole('button', { name: 'End exercise' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'End exercise' }).click();
    await page.getByRole('heading', { name: 'Findings' }).waitFor();
    assert.equal(await page.getByRole('tab', { name: 'Debrief' }).getAttribute('aria-selected'), 'true');
  });

  await step('the debrief takes ratings, findings, actions, a result and a sign-off', async () => {
    const ratings = ['Met', 'Partly', 'Not met', 'Met', 'Partly'];
    for (let i = 0; i < 5; i++) await page.locator('.obj-rate').nth(i).getByRole('button', { name: ratings[i], exact: true }).click();
    await page.locator('.obj-rate').nth(0).locator('input').first().fill('Declared at 0:08, commander named at 0:09');
    await page.locator('.obj-rate').nth(1).locator('input').first().fill('Nobody could name the last restore test');
    await page.locator('#suggest').getByText('Suggested from the ratings').waitFor();

    await page.locator('#finding-text').fill('The backup repository was mounted read-write from the production network and nobody knew the date of the last restore test.');
    await page.locator('#findings select').nth(1).selectOption('process');
    await page.getByLabel('Root cause').fill('Backups were treated as a job status, not a tested capability.');
    await page.locator('#findings').getByRole('button', { name: 'Add finding' }).click();
    await page.locator('#finding-text').fill('The commander was named within nine minutes and the service desk was kept off affected machines.');
    await page.locator('#findings select').first().selectOption('strength');
    await page.locator('#findings select').nth(1).selectOption('people');
    await page.locator('#findings').getByRole('button', { name: 'Add finding' }).click();
    assert.equal(await page.locator('#findings tbody tr').count(), 2);

    await page.locator('#action-text').fill('Make the repository immutable and take it off the production network. Record the date of each restore test.');
    await page.getByLabel('Action owner').fill('Rowan Dubois');
    await page.getByLabel('Due date').fill('2026-12-18');
    await page.locator('#actions select').first().selectOption('high');
    await page.locator('#actions').getByRole('button', { name: 'Add action' }).click();
    await page.locator('#action-text').fill('Add the privacy assessment owner and the register to the incident response plan.');
    await page.getByLabel('Action owner').fill('Noor Haddad');
    await page.getByLabel('Due date').fill('2027-01-15');
    await page.locator('#actions select').first().selectOption('medium');
    await page.locator('#actions').getByRole('button', { name: 'Add action' }).click();
    assert.equal(await page.locator('#actions tbody tr').count(), 2);

    await page.getByRole('group', { name: 'Overall result' }).getByRole('button', { name: 'Partly' }).click();
    await page.getByLabel('Observations').fill('The room reached the right decisions in the right order once the backup question was raised. It took until the fourth inject to ask which copy was safe.');
    await page.getByLabel('Lessons learned').fill('Test a restore and write down the date. Give the privacy officer a seat in the first hour.');
    await page.getByLabel('Facilitator name').fill('Jordan Ellis');
    assert.equal(await page.getByRole('button', { name: 'Sign as Jordan Ellis, today' }).isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Sign as Priya Raman, today' }).isVisible(), true);
    await page.getByLabel('Facilitator date').fill('2026-11-29');
    const summary = await page.locator('#summary').innerText();
    assert.match(summary, /injects released\s+10 of 11/i);
    assert.match(summary, /first decision\s+at 0:02:00/i);
    await clean('debrief');
    await shot('05-debrief', { fullPage: true });
  });

  await step('the report previews, seals with a confirmation and shows the hashes', async () => {
    await page.getByRole('button', { name: 'Continue to the report' }).click();
    const frame = page.locator('iframe.report-frame');
    await frame.waitFor();
    assert.equal(await frame.getAttribute('sandbox'), 'allow-same-origin allow-modals');
    const doc = await frame.getAttribute('srcdoc');
    assert.ok(doc.includes('Q4 ransomware tabletop') && doc.includes('Draft, not sealed'));
    assert.equal(await page.getByRole('button', { name: 'Evidence (.json)' }).isDisabled(), true);
    await page.getByRole('button', { name: 'Seal exercise' }).first().click();
    await page.locator('dialog[open] #seal-names').check();
    await page.locator('dialog[open]').getByRole('button', { name: 'Seal exercise' }).click();
    await page.getByRole('heading', { name: 'Sealed' }).waitFor();
    assert.equal(await page.locator('.hashrow code').count(), 2);
    assert.equal(await page.getByRole('button', { name: 'Evidence (.json)' }).isEnabled(), true);
    const sealedDoc = await page.locator('iframe.report-frame').getAttribute('srcdoc');
    assert.ok(sealedDoc.includes('All integrity checks passed'));
    await clean('report');
    await page.evaluate(() => { document.getElementById('report-frame').contentWindow.print = () => { window.__printed = true; }; });
    await page.getByRole('button', { name: 'Print or save as PDF' }).click();
    assert.equal(await page.evaluate(() => window.__printed), true);
    assert.equal(await page.evaluate(() => document.getElementById('report-frame').sandbox.contains('allow-scripts')), false);
    await shot('06-report');
  });

  await step('the bundle downloads with every file and verifies', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Bundle (.zip)' }).click()]);
    const zipPath = path.join(out, 'bundle.zip');
    await dl.saveAs(zipPath);
    const files = readZip(new Uint8Array(fs.readFileSync(zipPath)));
    const keys = Object.keys(files).map((k) => k.split('/').pop()).sort();
    assert.deepEqual(keys, ['VERIFY.txt', 'actions.csv', 'after-action-report.html', 'after-action-report.md', 'evidence.json', 'register-row.csv', 'session.json']);
    const session = JSON.parse(new TextDecoder().decode(files[Object.keys(files).find((k) => k.endsWith('session.json'))]));
    const r = D.sanitizeSession(session);
    assert.equal(r.ok, true, r.errors.join());
    assert.equal(D.verifySession(r.session).ok, true);
    const ev = JSON.parse(new TextDecoder().decode(files[Object.keys(files).find((k) => k.endsWith('evidence.json'))]));
    assert.equal(D.sha256Hex(D.canonical(ev.record)), ev.sha256);
    assert.equal(ev.record.participants.names.length, 5);
    assert.equal(ev.record.summary.gaps, 1);
    const csv = new TextDecoder().decode(files[Object.keys(files).find((k) => k.endsWith('actions.csv'))]);
    assert.ok(csv.startsWith('id,action,owner,due,priority'));
    assert.equal(csv.trim().split('\r\n').length, 3);
    sessionFile = path.join(out, 'session.json');
    fs.writeFileSync(sessionFile, JSON.stringify(session, null, 2));
    evidenceFile = path.join(out, 'evidence.json');
    fs.writeFileSync(evidenceFile, JSON.stringify(ev, null, 2));
  });

  await step('verify accepts the sealed exercise and the evidence file', async () => {
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    const recorded = JSON.parse(fs.readFileSync(sessionFile, 'utf8')).seal.recordHash;
    await page.getByLabel('Hash recorded elsewhere').fill(recorded);
    await page.locator('.drop input[type=file]').setInputFiles(sessionFile);
    await page.getByRole('heading', { name: 'All checks passed' }).waitFor();
    assert.equal(await page.locator('.ck.ok').count() >= 7, true);
    assert.match(await page.locator('.checks').innerText(), /Matches the hash you recorded/);
    await page.getByLabel('Hash recorded elsewhere').fill('f'.repeat(64));
    await page.locator('.drop input[type=file]').setInputFiles(sessionFile);
    await page.getByRole('heading', { name: 'Some checks failed' }).waitFor();
    await page.getByLabel('Hash recorded elsewhere').fill(recorded);
    await page.locator('.drop input[type=file]').setInputFiles(sessionFile);
    await page.getByRole('heading', { name: 'All checks passed' }).waitFor();
    await clean('verify');
    await shot('07-verify');
    await page.locator('.drop input[type=file]').setInputFiles(evidenceFile);
    await page.getByRole('heading', { name: 'The evidence record matches its hash' }).waitFor();
  });

  await step('verify rejects an edited exercise and an edited evidence record', async () => {
    const s = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
    s.findings[0].text = 'There were no gaps.';
    const bad = path.join(out, 'session-edited.json');
    fs.writeFileSync(bad, JSON.stringify(s));
    await page.locator('.drop input[type=file]').setInputFiles(bad);
    await page.getByRole('heading', { name: 'Some checks failed' }).waitFor();
    assert.match(await page.locator('.ck.bad').first().innerText(), /Evidence record/);
    await shot('08-verify-failed');

    const s2 = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
    s2.log[3].text = 'Nobody decided anything.';
    const bad2 = path.join(out, 'session-log-edited.json');
    fs.writeFileSync(bad2, JSON.stringify(s2));
    await page.locator('.drop input[type=file]').setInputFiles(bad2);
    await page.getByRole('heading', { name: 'Some checks failed' }).waitFor();
    assert.match(await page.locator('.ck.bad').first().innerText(), /Log chain/);

    const ev = JSON.parse(fs.readFileSync(evidenceFile, 'utf8'));
    ev.record.result.outcome = 'met';
    const bad3 = path.join(out, 'evidence-edited.json');
    fs.writeFileSync(bad3, JSON.stringify(ev));
    await page.locator('.drop input[type=file]').setInputFiles(bad3);
    await page.getByRole('heading', { name: 'The evidence record does not match its hash' }).waitFor();
  });

  await step('the exercise survives a reload and opens sealed', async () => {
    await page.reload();
    await page.getByRole('heading', { name: 'Exercises on this device' }).waitFor();
    assert.equal(await page.locator('table.tbl tbody tr').count(), 1);
    assert.match(await page.locator('table.tbl tbody tr').innerText(), /sealed/i);
    await shot('01-home');
    await page.locator('table.tbl tbody tr').getByRole('button', { name: 'Open', exact: true }).click();
    await page.getByRole('heading', { name: 'Sealed' }).waitFor();
    await page.getByRole('tab', { name: 'Debrief' }).click();
    assert.equal(await page.locator('#findings textarea').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Edit finding f1' }).isDisabled(), true);
    assert.equal(await page.getByLabel('Observations').isDisabled(), true);
  });

  await step('the light theme works and is remembered', async () => {
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    await page.getByRole('heading', { name: 'Exercises on this device' }).waitFor();
    await shot('09-home-light');
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  });

  await context.close();
}

if (part('flows')) {
  console.log('Independent flows');
  const context = await browser.newContext(Object.assign({}, ctxOpts, { viewport: { width: 1360, height: 860 } }));
  page = await context.newPage();
  watch(page, 'B');
  await page.goto(url);

  await step('hostile text is shown as text and never runs', async () => {
    const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';
    await page.getByRole('button', { name: 'Start blank' }).click();
    await page.getByLabel('Exercise name').fill(evil);
    await page.getByLabel('Scope', { exact: true }).fill(evil);
    await page.locator('#new-p-name').fill(evil);
    await page.locator('#new-p-role').fill(evil);
    await page.locator('#new-p-role').press('Enter');
    await page.getByRole('button', { name: 'Start exercise' }).click();
    await page.locator('#run-center').waitFor();
    await page.getByRole('button', { name: 'Add inject' }).click();
    await page.getByLabel('Inject title').fill(evil);
    await page.locator('.adhoc textarea').first().fill(evil);
    await page.locator('.adhoc textarea').nth(1).fill(evil);
    await page.getByRole('button', { name: 'Release now' }).click();
    await page.locator('#composer-text').fill(evil);
    await page.locator('#btn-decision').click();
    await page.getByRole('button', { name: 'Room view' }).click();
    await page.locator('#room-overlay .room-main h1').waitFor();
    assert.ok((await page.locator('#room-overlay .room-main h1').innerText()).includes('<img src=x'));
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'End exercise' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'End exercise' }).click();
    await page.getByRole('tab', { name: 'Report' }).click();
    await page.locator('iframe.report-frame').waitFor();
    const doc = await page.locator('iframe.report-frame').getAttribute('srcdoc');
    assert.equal(doc.includes('<img src=x'), false);
    assert.equal(doc.includes('<script>window'), false);
    assert.ok(doc.includes('&lt;img src=x'));
    assert.equal(await page.evaluate(() => window.__pwned), undefined);
    assert.equal(await page.locator('#main img, #main script').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Bundle (.zip)' }).isEnabled(), true);
    await page.getByRole('button', { name: 'Seal exercise' }).first().click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Seal exercise' }).click();
    await page.getByRole('heading', { name: 'Sealed' }).waitFor();
    const csvDl = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Register row (.csv)' }).click()]);
    const csvPath = path.join(out, 'hostile.csv');
    await csvDl[0].saveAs(csvPath);
    assert.ok(fs.readFileSync(csvPath, 'utf8').includes('<img src=x'));
  });

  await step('scenario import accepts a valid pack and refuses a bad one', async () => {
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    const base = JSON.parse(fs.readFileSync(path.join(root, 'scenarios', 'regional-outage-failover.json'), 'utf8'));
    const ok = Object.assign({}, base, { id: 'custom-pack', title: 'Custom drill pack' });
    fs.writeFileSync(path.join(out, 'custom-ok.json'), JSON.stringify(ok));
    fs.writeFileSync(path.join(out, 'custom-bad.json'), '{"__proto__":{"x":1},"schema":"naughtadrill.scenario/1","id":"Bad Id","injects":[]}');
    fs.writeFileSync(path.join(out, 'custom-notjson.json'), 'not json');
    const picker = page.locator('article.sc', { hasText: 'Import a scenario file' }).locator('input[type=file]');
    await picker.setInputFiles(path.join(out, 'custom-bad.json'));
    await page.locator('dialog[open]').getByText('That scenario file has problems').waitFor();
    await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).click();
    await picker.setInputFiles(path.join(out, 'custom-notjson.json'));
    await page.locator('.toast.error').waitFor();
    await picker.setInputFiles(path.join(out, 'custom-ok.json'));
    await page.getByLabel('Exercise name').waitFor();
    assert.equal(await page.getByLabel('Exercise name').inputValue(), 'Custom drill pack');
    assert.ok(await page.getByText('Custom pack').count() >= 1);
    await page.getByLabel('Target recovery time in minutes').fill('45');
    await page.getByLabel('Target recovery point in minutes').fill('5');
  });

  await step('a technical exercise records measured recovery against targets', async () => {
    await page.getByRole('button', { name: 'Start exercise' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Start', exact: true }).click();
    await page.locator('#run-left').waitFor();
    await page.getByRole('button', { name: 'Release next' }).click();
    await page.getByRole('button', { name: 'End exercise' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'End exercise' }).click();
    await page.getByLabel('Measured recovery time').fill('52');
    await page.getByLabel('Measured recovery point').fill('1.6');
    await page.getByRole('tab', { name: 'Report' }).click();
    const doc = await page.locator('iframe.report-frame').getAttribute('srcdoc');
    assert.ok(doc.includes('RTO target 45 min') && doc.includes('RTO measured 52 min'));
  });

  await step('an exercise can be exported, deleted and imported back', async () => {
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    const rows = page.locator('table.tbl tbody tr');
    const before = await rows.count();
    const row = rows.filter({ hasText: 'Custom drill pack' });
    const [dl] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: /^Download/ }).click()]);
    const file = path.join(out, 'custom.session.json');
    await dl.saveAs(file);
    await row.getByRole('button', { name: /^Delete/ }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Delete' }).click();
    await page.waitForFunction((n) => document.querySelectorAll('table.tbl tbody tr').length === n, before - 1);
    await page.locator('#main section.card', { hasText: 'Exercises on this device' }).locator('input[type=file]').setInputFiles(file);
    await page.getByRole('tab', { name: 'Debrief' }).waitFor();
    assert.equal(await page.getByLabel('Measured recovery time').inputValue(), '52');
  });

  await step('a reopened running exercise offers to drop the closed time', async () => {
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    await page.getByRole('button', { name: 'Start blank' }).click();
    await page.getByLabel('Exercise name').fill('Resume check');
    await page.getByRole('button', { name: 'Start exercise' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Start', exact: true }).click();
    await page.locator('#runbar').waitFor();
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('naughtadrill.s.') && JSON.parse(localStorage.getItem(k)).meta.name === 'Resume check');
      const s = JSON.parse(localStorage.getItem(key));
      const t = Date.now();
      s.clock.runStartedAt = t - 16 * 60000;
      s.updatedAt = new Date(t - 15 * 60000).toISOString();
      localStorage.setItem(key, JSON.stringify(s));
    });
    await page.reload();
    await page.locator('.resume').getByRole('button', { name: 'Resume' }).click();
    await page.locator('dialog[open]').getByText('This exercise was running').waitFor();
    await page.locator('dialog[open]').getByRole('button', { name: 'Pause at the last activity' }).click();
    await page.getByRole('button', { name: 'Resume' }).waitFor();
    const t = await page.locator('.big-clock').innerText();
    assert.match(t, /^0:01:\d\d$/, t);
    assert.match(await page.locator('#runbar').innerText(), /paused/i);
  });

  await step('every control has an accessible name in every view', async () => {
    const check = () => page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll('button, input, select, textarea, iframe')) {
        if (el.type === 'file' || el.closest('[hidden]')) continue;
        const name = el.getAttribute('aria-label') || (el.labels && el.labels.length ? 'label' : '') || el.textContent.trim() || el.getAttribute('title') || el.getAttribute('placeholder');
        if (!name) bad.push(el.outerHTML.slice(0, 120));
      }
      return bad;
    });
    for (const tab of ['Setup', 'Run', 'Debrief', 'Report']) {
      await page.getByRole('tab', { name: tab }).click();
      assert.deepEqual(await check(), [], tab);
    }
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    assert.deepEqual(await check(), [], 'Verify');
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    assert.deepEqual(await check(), [], 'Home');
  });

  await step('run again copies the setup into a new exercise', async () => {
    const rows = page.locator('table.tbl tbody tr');
    const before = await rows.count();
    await rows.filter({ hasText: 'Custom drill pack' }).getByRole('button', { name: 'Run Custom drill pack again' }).click();
    await page.getByLabel('Exercise name').waitFor();
    assert.equal(await page.getByLabel('Exercise name').inputValue(), 'Custom drill pack');
    assert.equal(await page.getByLabel('Target recovery time in minutes').inputValue(), '45');
    assert.equal(await page.getByRole('tab', { name: 'Run' }).isDisabled(), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    assert.equal(await rows.count(), before + 1);
  });

  const longId = 'long-log-0001';
  await step('a long timeline shows the latest 150 entries until asked for all', async () => {
    const sc = D.validateScenario(JSON.parse(fs.readFileSync(path.join(root, 'scenarios', 'regional-outage-failover.json'), 'utf8'))).scenario;
    const t = Date.now() - 3600000;
    const s = D.newSession({ scenario: sc, id: longId, now: t });
    s.meta.name = 'Long log';
    D.startExercise(s, t);
    for (let i = 0; i < 200; i++) D.logEntry(s, 'note', { text: 'Note ' + (i + 1) }, t + 1000 * (i + 1));
    D.endExercise(s, t + 300000);
    const file = path.join(out, 'long.session.json');
    fs.writeFileSync(file, JSON.stringify(s));
    await page.locator('#main section.card', { hasText: 'Exercises on this device' }).locator('input[type=file]').setInputFiles(file);
    await page.getByRole('tab', { name: 'Run' }).click();
    assert.equal(await page.locator('#run-log .log-i').count(), 150);
    await page.getByRole('button', { name: 'Show all 202 entries' }).click();
    assert.equal(await page.locator('#run-log .log-i').count(), 202);
  });

  await step('the same exercise changed in another tab raises a warning', async () => {
    await page.evaluate((id) => window.dispatchEvent(new StorageEvent('storage', { key: 'naughtadrill.s.' + id, newValue: '{}' })), longId);
    await page.locator('.toast.error', { hasText: 'another tab' }).waitFor();
  });

  await step('phone and tablet widths have no sideways scrolling', async () => {
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    for (const size of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) {
      await page.setViewportSize(size);
      for (const tab of ['Setup', 'Run', 'Debrief', 'Report']) {
        await page.getByRole('tab', { name: tab }).click();
        assert.ok((await wide()) <= 0, tab + ' scrolls sideways at ' + size.width + 'px by ' + (await wide()));
      }
      await page.getByRole('button', { name: 'Verify', exact: true }).click();
      assert.ok((await wide()) <= 0, 'Verify at ' + size.width);
      await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
      assert.ok((await wide()) <= 0, 'Home at ' + size.width);
      if (size.width === 390) await shot('10-phone-home');
      await page.locator('table.tbl tbody tr', { hasText: 'Long log' }).getByRole('button', { name: 'Open', exact: true }).click();
      await page.getByRole('tab', { name: 'Setup' }).waitFor();
    }
    await page.setViewportSize({ width: 1360, height: 860 });
  });

  await step('the shortcuts dialog opens with ? and closes with Escape', async () => {
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('?');
    await page.locator('dialog[open]').getByText('Keyboard shortcuts').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog[open]').count(), 0);
  });

  await step('a save that fails keeps the newer copy in this tab', async () => {
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    await page.getByRole('button', { name: 'Start blank' }).click();
    await page.getByLabel('Exercise name').fill('Storage check');
    await page.getByLabel('Scope', { exact: true }).fill('Saved while storage worked');
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Storage is full', 'QuotaExceededError'); }; });
    const row = page.locator('table.tbl tbody tr', { hasText: 'Storage check' });
    await row.getByRole('button', { name: 'Open', exact: true }).click();
    await page.getByLabel('Scope', { exact: true }).fill('Changed after storage filled up');
    await page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
    await page.locator('.toast.error', { hasText: 'not keeping autosave data' }).waitFor();
    await row.getByRole('button', { name: 'Open', exact: true }).click();
    assert.equal(await page.getByLabel('Scope', { exact: true }).inputValue(), 'Changed after storage filled up');
  });

  await context.close();
}

if (part('use')) {
  console.log('Everyday use');
  const context = await browser.newContext(Object.assign({}, ctxOpts, { viewport: { width: 1366, height: 700 } }));
  page = await context.newPage();
  watch(page, 'C');
  await page.goto(url);
  const home = () => page.getByRole('button', { name: 'NaughtaDrill, all exercises' }).click();
  const rows = page.locator('#saved tbody tr');
  const card = (title) => page.locator('article.sc', { hasText: title });
  const active = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || document.activeElement.tagName);

  await step('a scenario can be read in full, downloaded, edited and imported', async () => {
    await page.getByRole('button', { name: 'Preview Ransomware' }).click();
    assert.equal(await dialog().locator('.guide-i').count(), 10);
    assert.match(await dialog().innerText(), /Ask the room/i);
    await clean('preview');
    await shot('11-preview');
    const [dl] = await Promise.all([page.waitForEvent('download'), dialog().getByRole('button', { name: 'Download this scenario to edit' }).click()]);
    const file = path.join(out, 'edit-me.json');
    await dl.saveAs(file);
    const sc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(D.validateScenario(sc).ok, true);
    await dialog().getByRole('button', { name: 'Close' }).click();
    sc.title = 'Our own ransomware pack';
    fs.writeFileSync(file, JSON.stringify(sc));
    await card('Import a scenario file').locator('input[type=file]').setInputFiles(file);
    assert.equal(await page.getByLabel('Exercise name').inputValue(), 'Our own ransomware pack');
    await home();
  });

  await step('looking at a scenario saves nothing until something is edited', async () => {
    assert.equal(await rows.count(), 0);
    await page.getByRole('button', { name: 'Preview Ransomware' }).click();
    await dialog().getByRole('button', { name: 'Use this scenario' }).click();
    await page.getByLabel('Exercise name').waitFor();
    await home();
    assert.equal(await rows.count(), 0);
    await card('Ransomware').getByRole('button', { name: 'Use this scenario' }).click();
    await page.getByLabel('Location', { exact: true }).fill('Room 4');
    await home();
    assert.equal(await rows.count(), 1);
    await rows.first().getByRole('button', { name: 'Open', exact: true }).click();
  });

  await step('the setup checklist leads to what is open and follows the edits', async () => {
    const check = page.locator('#setup-check');
    await check.getByRole('button', { name: 'Name the facilitator' }).click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ex-facilitator');
    await page.keyboard.type('Jordan Ellis');
    assert.equal(await check.getByRole('button', { name: 'Name the facilitator' }).count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ex-facilitator');
    await page.getByLabel('Exercise name').fill('');
    await page.getByRole('button', { name: 'Start exercise' }).click();
    await page.locator('.toast.error', { hasText: 'Name the exercise first' }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ex-name');
    await page.keyboard.type('Everyday use');
  });

  await step('a pasted list adds every participant, and a removal can be undone', async () => {
    await page.locator('#new-p-name').focus();
    await page.evaluate(() => {
      const d = new DataTransfer();
      d.setData('text/plain', 'Name\tRole\nAvery Chen\tIncident commander\nRowan Dubois\tSecurity lead\nMaya Tessier\tLegal counsel');
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    });
    const people = page.locator('#participants').getByLabel('Participant name', { exact: true });
    const list = () => people.evaluateAll((els) => els.map((e) => e.value));
    assert.deepEqual(await list(), ['Avery Chen', 'Rowan Dubois', 'Maya Tessier']);
    await page.getByRole('button', { name: 'Remove Rowan Dubois' }).click();
    assert.deepEqual(await list(), ['Avery Chen', 'Maya Tessier']);
    await people.first().fill('Avery Chen-Roy');
    await page.locator('.toast', { hasText: 'Removed Rowan Dubois' }).getByRole('button', { name: 'Undo' }).click();
    assert.deepEqual(await list(), ['Avery Chen-Roy', 'Rowan Dubois', 'Maya Tessier']);
  });

  await step('long objectives wrap in full and stay on one line of text', async () => {
    const last = page.getByLabel('Success criterion 5');
    await last.fill('A criterion that goes on '.repeat(12) + '\nand has a line break');
    assert.equal((await last.inputValue()).includes('\n'), false);
    assert.deepEqual(await page.locator('textarea.line').evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).length), 0);
  });

  await step('an objective cannot come back after the start has locked them', async () => {
    await page.getByRole('button', { name: 'Remove objective 5' }).click();
    await startIt();
    await page.locator('.toast', { hasText: 'Removed the objective' }).getByRole('button', { name: 'Undo' }).click();
    await page.locator('.toast.error', { hasText: 'locked since the start' }).waitFor();
    await page.getByRole('tab', { name: 'Setup' }).click();
    assert.equal(await page.locator('#objectives .obj').count(), 4);
    await page.getByRole('tab', { name: 'Run' }).click();
  });

  await step('the run bar names the next inject, and a laptop screen shows the first expected action', async () => {
    assert.match(await page.locator('#next-up').innerText(), /Due now\s+Shared drives will not open/);
    await page.getByRole('button', { name: 'Release next' }).click();
    assert.match(await page.locator('#next-up').innerText(), /Next in 0:0\d:\d\d\s+Endpoint alert/);
    const box = await page.locator('.explist .seg').first().boundingBox();
    assert.ok(box.y + box.height <= 700, 'the first expected action ends at ' + (box.y + box.height));
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), 0);
  });

  await step('the keyboard keeps its place, and Space still pauses after a mouse click', async () => {
    await page.locator('.explist li').nth(1).getByRole('button', { name: 'Partial' }).focus();
    await page.keyboard.press('Enter');
    assert.equal(await active(), 'Partial');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true');
    await page.locator('.explist li').first().getByRole('button', { name: 'Missed' }).click();
    const released = await page.locator('.inj.released').count();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Resume' }).waitFor();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Pause' }).waitFor();
    assert.equal(await page.locator('.inj.released').count(), released);
  });

  await step('a half typed decision is still there after a look at another tab', async () => {
    await page.locator('#composer-text').fill('Declare, and ');
    await page.getByRole('tab', { name: 'Setup' }).click();
    await page.getByRole('tab', { name: 'Run' }).click();
    assert.equal(await page.locator('#composer-text').inputValue(), 'Declare, and ');
    await page.locator('#composer-text').press('Control+Enter');
    await page.getByRole('tab', { name: 'Setup' }).click();
    await page.getByRole('tab', { name: 'Run' }).click();
    assert.equal(await page.locator('#composer-text').inputValue(), '');
  });

  await step('a skipped inject can be released after all', async () => {
    await page.locator('.inj').last().click();
    await page.locator('.inj', { hasText: 'Endpoint alert' }).click();
    const head = await page.locator('#run-left .col-head').boundingBox();
    const row = await page.locator('.inj.focus').boundingBox();
    assert.ok(row.y >= head.y + head.height, 'the chosen inject is under the heading');
    await page.locator('.spot').getByRole('button', { name: 'Skip' }).click();
    await page.locator('.inj', { hasText: 'Endpoint alert' }).click();
    await page.locator('.spot').getByRole('button', { name: 'Release after all' }).click();
    await page.locator('.inj.released', { hasText: 'Endpoint alert' }).waitFor();
    assert.match(await page.locator('#run-log').innerText(), /Skipped: Endpoint alert/);
  });

  await step('the second screen can be blanked, and shows nothing once the exercise is closed', async () => {
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Second screen' }).click()]);
    const h1 = popup.locator('.room-main h1');
    await h1.filter({ hasText: 'Endpoint alert' }).waitFor();
    await page.locator('.spot').getByText('On the second screen').waitFor();
    await page.bringToFront();
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('b');
    await h1.filter({ hasText: 'Discussion' }).waitFor();
    await page.getByRole('button', { name: 'Unblank screen' }).click();
    await h1.filter({ hasText: 'Endpoint alert' }).waitFor();
    await home();
    await h1.filter({ hasText: 'No exercise open' }).waitFor();
    assert.equal((await popup.locator('body').innerText()).includes('Everyday use'), false);
    await page.locator('.resume').getByRole('button', { name: 'Resume' }).click();
    await h1.filter({ hasText: 'Endpoint alert' }).waitFor();
    await popup.close();
    await page.getByRole('button', { name: 'Second screen' }).waitFor({ timeout: 5000 });
    const [quick] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Second screen' }).click()]);
    await quick.close();
    await page.getByRole('button', { name: 'Second screen' }).waitFor({ timeout: 5000 });
  });

  await step('missed actions become findings that can be edited, removed and restored', async () => {
    await page.getByRole('tab', { name: 'Debrief' }).click();
    await page.locator('#debrief-check').getByRole('button', { name: 'End the exercise' }).click();
    assert.equal(await active(), 'End exercise');
    await endIt();
    const misses = page.locator('.misses li');
    assert.equal(await misses.count(), 2);
    await page.locator('#finding-text').fill('Half a finding');
    await misses.first().getByRole('button', { name: /^Add as a gap/ }).click();
    assert.equal(await misses.count(), 1);
    assert.match(await page.locator('#findings tbody').innerText(), /Missed: /);
    await page.locator('#action-text').fill('Fix it');
    await page.locator('#actions').getByLabel('Finding').selectOption('f1');
    await page.locator('#actions').getByRole('button', { name: 'Add action' }).click();

    await page.getByRole('button', { name: 'Edit finding f1' }).click();
    await page.locator('#finding-text').fill('The service desk was never told');
    await page.getByRole('button', { name: 'Save finding' }).click();
    assert.match(await page.locator('#findings tbody').innerText(), /The service desk was never told/);
    assert.equal(await page.locator('#finding-text').inputValue(), 'Half a finding');
    await page.getByRole('button', { name: 'Edit action a1' }).click();
    await page.getByLabel('Action owner').fill('Rowan Dubois');
    await page.getByRole('button', { name: 'Save action' }).click();
    assert.match(await page.locator('#actions tbody').innerText(), /For finding f1\s+Rowan Dubois/);

    await page.getByRole('button', { name: 'Remove finding f1' }).click();
    assert.equal(await page.locator('#findings tbody tr').count(), 0);
    assert.doesNotMatch(await page.locator('#actions tbody').innerText(), /For finding/);
    await page.locator('.toast', { hasText: 'Removed finding f1' }).getByRole('button', { name: 'Undo' }).click();
    assert.equal(await page.locator('#findings tbody tr').count(), 1);
    assert.match(await page.locator('#actions tbody').innerText(), /For finding f1/);
  });

  await step('the debrief checklist counts down to a sign-off', async () => {
    const check = page.locator('#debrief-check');
    for (let i = 0; i < 4; i++) {
      assert.match(await check.innerText(), new RegExp('Rate every objective \\(' + i + ' of 4\\)'));
      await page.locator('.obj-rate').nth(i).getByRole('button', { name: 'Met', exact: true }).click();
    }
    await page.locator('#suggest').getByRole('button', { name: 'Use it' }).click();
    await page.getByRole('button', { name: 'Sign as Jordan Ellis, today' }).click();
    assert.equal(await page.getByLabel('Facilitator name').inputValue(), 'Jordan Ellis');
    assert.equal(await check.getByRole('button').count(), 0);
    await page.locator('#debrief-log summary').click();
    assert.ok(await page.locator('#debrief-log .log-i').count() > 8);
    await clean('debrief');
    await page.getByRole('button', { name: 'Continue to the report' }).click();
    await page.getByRole('button', { name: 'Seal exercise' }).click();
    assert.equal(await dialog().getByText('Still open:').count(), 0);
    await dialog().getByRole('button', { name: 'Seal exercise' }).click();
    assert.ok((await page.locator('iframe.report-frame').getAttribute('srcdoc')).includes('All integrity checks passed'));
  });

  await step('single file exports download', async () => {
    const labels = ['Report (.html)', 'Report (.md)', 'Actions (.csv)', 'Register row (.csv)', 'Evidence (.json)', 'Exercise (.json)'];
    const got = [];
    const all = new Promise((done) => page.on('download', (dl) => { if (got.push(dl.suggestedFilename()) === labels.length) done(); }));
    for (const label of labels) await page.getByRole('button', { name: label }).click();
    let timer;
    await Promise.race([all, new Promise((_, no) => { timer = setTimeout(() => no(new Error('only these arrived: ' + got.join(', '))), 20000); })]);
    clearTimeout(timer);
    const apart = await page.evaluate(() => {
      const a = document.getElementById('toasts').getBoundingClientRect();
      const b = document.querySelector('.exports').getBoundingClientRect();
      return a.width > 0 && (a.right <= b.left || a.bottom <= b.top);
    });
    assert.equal(apart, true, 'the download message covers the export buttons');
    assert.deepEqual(got.map((x) => x.replace(/\d{4}-\d{2}-\d{2}/, 'DATE')).sort(), ['-aar.html', '-aar.md', '-actions.csv', '-evidence.json', '-register-row.csv', '.session.json'].map((x) => 'everyday-use-DATE' + x));
  });

  await step('nothing half typed in one exercise shows up in another', async () => {
    await home();
    await page.getByRole('button', { name: 'Run Everyday use again' }).click();
    await startIt();
    assert.equal(await page.locator('.inj-h').innerText(), 'Shared drives will not open');
    await page.locator('#composer-text').fill('Private to this exercise');
    await endIt();
    assert.equal(await page.locator('#finding-text').inputValue(), '');
    await page.locator('#finding-text').fill('Private to this exercise');
    await home();
    await card('Regional outage').getByRole('button', { name: 'Use this scenario' }).click();
    await startIt();
    assert.equal(await page.locator('#composer-text').inputValue(), '');
    await endIt();
    assert.equal(await page.locator('#finding-text').inputValue(), '');
  });

  await step('on a phone a released inject comes into view', async () => {
    await home();
    await page.setViewportSize({ width: 390, height: 844 });
    await card('A supplier breach').getByRole('button', { name: 'Use this scenario' }).click();
    await startIt();
    await page.getByRole('button', { name: 'Release next' }).click();
    const box = await page.locator('.inj-h').boundingBox();
    assert.ok(box.y > 40 && box.y < 300, 'the title is at ' + box.y);
    await shot('12-phone-run');
  });

  await context.close();

  await step('a new exercise is dated by the local day, not the day in UTC', async () => {
    const far = await browser.newContext(Object.assign({}, ctxOpts, { timezoneId: 'Pacific/Auckland' }));
    page = await far.newPage();
    watch(page, 'D');
    await page.clock.setFixedTime(new Date('2026-11-29T20:30:00Z'));
    await page.goto(url);
    await page.getByRole('button', { name: 'Start blank' }).click();
    assert.equal(await page.getByLabel('Date', { exact: true }).inputValue(), '2026-11-30');
    await far.close();
  });
}

if (part('themes')) {
  console.log('Themes');
  for (const theme of ['dark', 'light']) {
    await step('every text in the ' + theme + ' theme has a contrast of at least 4.5 to 1', async () => {
      const ctx = await browser.newContext(Object.assign({}, ctxOpts, { colorScheme: theme, reducedMotion: 'reduce' }));
      page = await ctx.newPage();
      watch(page, 'E');
      await page.goto(url);
      const look = async (where) => assert.deepEqual(await lowContrast(), [], where);
      await look('home');
      await page.getByRole('button', { name: 'Preview Ransomware' }).click();
      await look('preview');
      await dialog().getByRole('button', { name: 'Use this scenario' }).click();
      await look('setup');
      await startIt();
      await look('run, due');
      await page.getByRole('button', { name: 'Release next' }).click();
      for (const [i, mark] of ['Missed', 'Partial', 'Done'].entries()) await page.locator('.explist li').nth(i % 2).getByRole('button', { name: mark }).click();
      await page.locator('#composer .tagb').first().click();
      await page.locator('#composer-text').fill('Declare');
      await look('run, a tag chosen');
      await page.locator('#btn-decision').click();
      await page.locator('.inj').nth(1).click();
      await page.locator('.spot').getByRole('button', { name: 'Skip' }).click();
      await look('run');
      await endIt();
      await page.locator('#debrief-log summary').click();
      for (const [i, mark] of ['Met', 'Partly', 'Not met'].entries()) await page.locator('.obj-rate').nth(i).getByRole('button', { name: mark, exact: true }).click();
      await look('debrief');
      await page.getByRole('tab', { name: 'Report' }).click();
      await look('report');
      await page.getByRole('button', { name: 'Verify', exact: true }).click();
      await look('verify');
      await ctx.close();
    });
  }
}

await browser.close();

const unique = Array.from(new Set(problems));
if (unique.length) {
  console.log('\nProblems:\n  ' + unique.join('\n  '));
  process.exit(1);
}
console.log('\nAll ' + count + ' steps passed with no console errors, page errors or network requests.');
