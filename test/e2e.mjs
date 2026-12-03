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
const out = process.env.NAUGHTADRILL_OUT || path.join(root, '.e2e-out');
fs.mkdirSync(out, { recursive: true });
if (shots) fs.mkdirSync(shots, { recursive: true });
const url = pathToFileURL(path.join(root, 'naughtadrill.html')).href;

const problems = [];
let page;
let count = 0;

async function step(name, fn) {
  count++;
  try {
    await fn();
    console.log('  ok    ' + name);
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

console.log('Main flow');
{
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
    assert.equal(await page.locator('#objectives input').first().isDisabled(), true);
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
    await dec.getByRole('button', { name: 'Correct' }).click();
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

  await step('single file exports download', async () => {
    for (const label of ['Report (.html)', 'Report (.md)', 'Actions (.csv)', 'Register row (.csv)', 'Evidence (.json)', 'Exercise (.json)']) {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label }).click()]);
      assert.ok(dl.suggestedFilename().startsWith('q4-ransomware-tabletop-2026-11-29'), dl.suggestedFilename());
    }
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
    assert.equal(await page.locator('#findings textarea').isDisabled(), true);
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

console.log('Independent flows');
{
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

await browser.close();

const unique = Array.from(new Set(problems));
if (unique.length) {
  console.log('\nProblems:\n  ' + unique.join('\n  '));
  process.exit(1);
}
console.log('\nAll ' + count + ' steps passed with no console errors, page errors or network requests.');
