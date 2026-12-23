<p align="center">
  <img src="docs/logo.svg" width="96" alt="NaughtaDrill logo">
</p>

<h1 align="center">NaughtaDrill</h1>

<p align="center">
  <b>Run the exercise. Keep the record.</b><br>
  Tabletop and technical incident exercises from one offline HTML file: timed injects, a decision log,<br>
  an after-action report, and an evidence record you can seal and verify.
</p>

<p align="center">
  <a href="https://github.com/dboudreau00/NaughtaDrill/actions/workflows/ci.yml"><img src="https://github.com/dboudreau00/NaughtaDrill/actions/workflows/ci.yml/badge.svg" alt="ci"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/dboudreau00/NaughtaDrill" alt="license"></a>
  <img src="https://img.shields.io/badge/dependencies-none-22c55e" alt="no dependencies">
  <img src="https://img.shields.io/badge/network-none-22c55e" alt="no network">
</p>

<p align="center">
  <img src="docs/screenshots/03-run.png" width="900" alt="The NaughtaDrill run view: the injects on the left, the current inject with the facilitator prompts and expected actions in the middle, and the decision log on the right">
</p>

## Contents

- [Why](#why)
- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [A tour](#a-tour)
- [How an exercise runs](#how-an-exercise-runs)
- [Scenarios](#scenarios)
- [What you get out](#what-you-get-out)
- [The record](#the-record)
- [Verifying](#verifying)
- [Your own scenarios](#your-own-scenarios)
- [Privacy and security](#privacy-and-security)
- [Accessibility and browsers](#accessibility-and-browsers)
- [Keyboard](#keyboard)
- [Limits](#limits)
- [Questions](#questions)
- [Development](#development)
- [Contributing, security and licence](#contributing-security-and-licence)

## Why

Incident response, continuity and recovery plans have to be tested, and an
assessor wants to see that they were. What usually exists is a document from
the last tabletop: a scenario pasted from a template, notes typed afterwards
from memory, and a list of actions in an email thread. Nobody can say when the
first decision was made, which expected steps were missed, or whether the
success criteria were written before or after the room saw the result.

NaughtaDrill makes the exercise itself the record. You run it from one HTML
file, and what comes out is a timestamped log, a report, a list of actions, a
row for your register of exercises, and a hash that someone else can check.

The name comes from the line nobody wants to hear for real: this is not a drill.
Practice is how that day goes better.

## What it does

**Scenarios to run today.** Four packs ship inside the file: ransomware with
doubtful backups, an identity provider that cannot be trusted, a supplier breach
that exposes personal information, and a regional outage with failover. Each has
timed injects, questions for the facilitator, and the actions a good response
would take. Read a pack in full before you choose it, import your own, or run
with no scenario and add injects as you go.

**A setup that says what is missing.** A checklist names what is still open and
takes you there. Paste the participant list from a spreadsheet instead of typing
it. Nothing is saved until you change something, so looking around leaves no
clutter.

**A clock and a queue.** One bar holds the clock, the next inject and the time
left until it is due. Release injects by hand (`N`), skip them, or add your own on
the spot. A skipped inject can still be released later, and the log keeps both.
The clock pauses, and paused time is not counted.

**Expected actions, marked as they happen.** Each inject lists what the room
should do. Mark each one done, partial or missed while the discussion is still
going, and the report shows the result with the time.

**A log you can correct but not quietly rewrite.** Decisions and notes carry the
elapsed time, who said it and what kind of decision it was: declare, contain,
escalate, notify, communicate, recover or legal. A mistake is fixed by adding a
correction that points at the original. Every entry is chained to the one
before it by a SHA-256 hash.

**Success criteria that lock at the start.** Objectives and the criterion for
each are written in Setup and hashed when you press Start. The debrief rates
them against what was written before the room saw anything.

**A room display.** Room view puts only the current inject on a projector, in
large type, with an Exercise tag so a photo of the screen is never mistaken for
a real incident. Second screen opens the same display in its own window, and it
follows the exercise as you release injects. Blank either one with `B` while the
room talks. Facilitator notes and expected actions never appear there.

**A debrief that produces the paperwork.** A summary of the run, objective
ratings, measured recovery time and data loss against the targets, findings
with a root cause, actions with an owner and a due date, lessons, and sign-off.
Expected actions that were missed or only partly done are listed, and one click
turns each into a finding. Findings and actions can be edited, and a removal can
be undone.

**A seal and a verifier.** Sealing hashes everything in the exercise into one
evidence record and makes the exercise read-only. The Verify page, or
`node verify.mjs`, recomputes every hash from the file alone and can check it
against a hash you recorded somewhere else.

**Next year's run in one click.** Run again copies an exercise's setup (plans,
participants, objectives and criteria, targets) into a new exercise, with none
of the old results.

## Quick start

1. Get `naughtadrill.html` from the root of this repository. Each tagged
   release also attaches it with a `SHA256SUMS` file.
2. Open it in a browser. There is nothing to install and no server.
3. Pick a scenario (Preview shows all of it first), fill in Setup, and press
   Start.

Exercises are saved in the browser as you go. Download a copy from the home page
or the Report tab to keep it or move it to another machine.

## A tour

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-home.png" width="430" alt="Home"><br>Home: the scenarios, scenario import, and the exercises saved on this device</td>
    <td width="50%"><img src="docs/screenshots/02-setup.png" width="430" alt="Setup"><br>Setup: details, plans exercised, recovery targets, participants, and objectives with their success criteria</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/03-run.png" width="430" alt="Run"><br>Run: the injects, the current inject with facilitator prompts and expected actions, and the log</td>
    <td><img src="docs/screenshots/04-room.png" width="430" alt="Room view"><br>Room view: only what the room should see, for a projector or a second screen</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/05-debrief.png" width="430" alt="Debrief"><br>Debrief: summary, ratings, recovery results, findings, actions, result and sign-off</td>
    <td><img src="docs/screenshots/06-report.png" width="430" alt="Report"><br>Report: the after-action report, the seal and its hashes, and the exports</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/07-verify.png" width="430" alt="Verify, passed"><br>Verify: every check passes, including a hash recorded elsewhere</td>
    <td><img src="docs/screenshots/08-verify-failed.png" width="430" alt="Verify, failed"><br>Verify: a finding edited after sealing is caught</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/11-preview.png" width="430" alt="Scenario preview"><br>Preview: the whole scenario, to read before the day or download and edit</td>
    <td><img src="docs/screenshots/09-home-light.png" width="430" alt="Light theme"><br>Light theme, which follows the operating system until you choose</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/10-phone-home.png" width="200" alt="Home at phone width"><br>Phone width: every view works without sideways scrolling</td>
    <td align="center"><img src="docs/screenshots/12-phone-run.png" width="200" alt="Run at phone width"><br>Run on a phone: a released inject comes straight into view</td>
  </tr>
</table>

The screenshots come from a scripted run in headless Chromium with fictional
names and data (`NAUGHTADRILL_SHOTS=docs/screenshots node test/e2e.mjs`).

## How an exercise runs

```mermaid
flowchart LR
  A["Setup<br/>objectives and criteria"] -->|Start: criteria lock| B["Run<br/>injects, decisions,<br/>expected actions"]
  B -->|End| C["Debrief<br/>ratings, findings,<br/>actions, sign-off"]
  C -->|Seal| D["Report<br/>read-only record"]
  D --> E["Export<br/>and verify"]
```

1. **Setup.** Name the exercise and pick the type: walkthrough, tabletop,
   simulation, failover test, restore test, notification test or full
   interruption. Record the plans you are testing with their versions, the scope
   and limitations, recovery targets, the participants and their roles, and the
   objectives with a success criterion each. Read the injects opens the scenario
   for a last look.
2. **Run.** Start the clock and release injects. Mark expected actions, log
   decisions and notes, and put the current inject on the room screen.
3. **Debrief.** End the exercise, review the summary and the timeline, rate the
   objectives, enter the measured recovery time and data loss, and record
   findings, actions, lessons and sign-off. A checklist shows what is left
   before you seal.
4. **Report.** Preview the after-action report, seal the exercise, then export,
   print or save it as a PDF.

## Scenarios

| Scenario | Type | Length | Injects | What it tests |
|---|---|---|---|---|
| Ransomware with data theft and doubtful backups | Tabletop | 120 min | 10 | Declaring, which backup to trust, the privacy assessment, communications, the payment question, restore order |
| The identity provider cannot be trusted | Tabletop | 100 min | 10 | Out-of-band coordination, break-glass access, rotation order, customers, help desk impersonation |
| A supplier breach exposes customer personal information | Tabletop | 90 min | 8 | Supplier notice, scope, contract clocks, who notifies whom, vendor management |
| Regional outage and failover | Technical | 90 min | 9 | Failover criteria, replica lag, timed runbook steps, a missed dependency, measured recovery |

The packs carry prompts about Canadian privacy obligations, federal and Quebec,
as discussion aids. They are not legal advice, every name and event is
fictional, and each pack says to confirm the current rules with counsel before
the exercise.

## What you get out

| File | What it is |
|---|---|
| `after-action-report.html` | The report, print-ready, with every value you typed escaped |
| `after-action-report.md` | The same report as Markdown |
| `actions.csv` | One row per action, with the exercise name, date and id |
| `register-row.csv` | One row that describes the exercise: type, plans and versions, scenario, dates, elapsed time, participants, targets and measured recovery, result, and the evidence hash |
| `evidence.json` | The sealed evidence record and its SHA-256 |
| `session.json` | The whole exercise, to reopen, move or verify |

The Report tab downloads each file, or all of them as one `.zip`, and prints the
report or saves it as a PDF. Evidence exists only for a sealed exercise. CSV
cells that a spreadsheet would read as a formula are prefixed so they stay text.

## The record

Sealing writes an evidence record: the exercise details, the plans and their
versions, the scenario and its hash, participant counts by role (names only if
you tick the box), the objectives with their ratings, summary counts, the
result, the sign-off, the log head, and a hash of the full content of the
exercise. The record is hashed, and the exercise becomes read-only.

```mermaid
flowchart TD
  G["start of the chain<br/>sha256 of naughtadrill/1: and the exercise id"] --> L1["entry 1: start<br/>holds the objectives hash"]
  L1 --> L2["entry 2"] --> LN["entry n: the log head"]
  LN --> R["evidence record"]
  C["content hash<br/>everything in the exercise"] --> R
  R --> H["record SHA-256<br/>copy it to a ticket or your GRC tool"]
```

Verification recomputes, from the file alone:

- the log chain, so an edited, removed or reordered entry is found;
- the scenario hash;
- the objectives hash taken at the start, so a changed success criterion is found;
- the content hash and the record hash, so anything changed after the seal is found.

**What the seal does not do.** This is tamper evidence, not tamper proofing.
Someone who can rewrite the file can also rewrite every hash in it. The seal is
worth something when the evidence hash or the log head is kept somewhere else,
such as the ticket or the GRC tool the exercise is filed in, and checked against
it later. Timestamps come from the device clock. The details are in
[docs/EVIDENCE.md](docs/EVIDENCE.md).

## Verifying

In the page, open Verify, paste the hash you recorded elsewhere if you have one,
and choose `session.json` or `evidence.json`. Nothing is uploaded.

From a terminal, with Node 20 or later and `naughtadrill.html` next to the script:

```
node verify.mjs session.json
node verify.mjs --expect=<hash recorded elsewhere> session.json
node verify.mjs evidence.json
```

The script loads its logic from `naughtadrill.html`, so it checks with the same
code the page runs. It exits 0 when every check passes, 1 when one fails, and 2
on a usage error.

## Your own scenarios

A scenario pack is one JSON file with roles, objectives and a list of injects.
The quickest start is an existing one: open Preview on any scenario, choose
Download this scenario to edit, and change the text. Then pick the file on the
home page under Import a scenario file. The file is validated
first, every problem is listed with its path, unknown keys are dropped, and text
with control or direction characters is refused. The format, the limits and
some advice on writing a good pack are in [docs/SCENARIOS.md](docs/SCENARIOS.md).

## Privacy and security

- **No network.** The page carries a content security policy that blocks every
  request, and the build test fails if the file contains a URL or any call that
  could make one.
- **Your data stays in your browser.** Exercises live in the browser's local
  storage until you delete them. NaughtaDrill says so if the browser refuses to
  save, and warns you if the same exercise is changed in a second tab.
- **Names stay out of the evidence by default.** The evidence record carries
  counts by role unless you choose to include names when you seal.
- **Typed text is never treated as markup.** The interface writes text nodes, the
  report escapes every value, and the report preview runs in a frame that cannot
  run scripts.
- **Imported files are rebuilt, not trusted.** Exercise and scenario files are
  copied field by field with size and nesting limits, and keys such as
  `__proto__` are refused.

How to report a vulnerability is in [SECURITY.md](SECURITY.md).

## Accessibility and browsers

Every control has an accessible name, the tabs work with the arrow keys, focus
moves to the new view after navigation and keeps its place when a panel is
redrawn, and the interface follows the system's reduced motion setting. The
browser test measures every text in both themes against a contrast of 4.5 to 1,
and checks phone and tablet widths for sideways scrolling.

The automated tests run in Chromium. An exercise was also walked through from
setup to report in WebKit, the engine Safari uses. Firefox and Safari themselves
have not been tried, but the page uses nothing that their current versions lack.

## Keyboard

| Key | Action |
|---|---|
| `N` | Release the next inject |
| `Space` | Pause or resume the clock |
| `D` | Write a decision |
| `Ctrl+Enter` | Log the decision you are typing |
| `R` | Room view |
| `B` | Blank the room display, in Room view or on the second screen |
| `Esc` | Close the room view or a dialog |
| `?` | Show the list |

## Limits

- One facilitator at one screen. There is no live sharing between devices.
- Saved exercises live in one browser's storage. Some browsers give a local file
  separate storage or none, so download what matters.
- The clock and the timestamps are the device's.
- The expected actions and the success criteria are what the facilitator wrote
  down. NaughtaDrill records whether they were met. It does not judge.
- Not a legal record, and the prompts are not legal advice.

## Questions

**Does it need the internet?** No. Open the file from a laptop with the network
off and everything works.

**Where is my data?** In the browser's local storage on the machine you used,
and in any file you download. Nothing is sent anywhere.

**How do I move an exercise to another machine?** Download it (the arrow on the
home page, or Exercise (.json) on the Report tab), then Import exercise on the
other machine.

**Can I change an exercise after sealing it?** No. That is the point of the seal.
Run again starts a new exercise from the same setup.

**Can several people log at once?** Not yet. One person drives, usually the
scribe, and everyone else talks.

**Can I use it during a real incident?** It is built for exercises. Use your
incident tooling for the real thing.

## Development

```
node build.mjs            # builds naughtadrill.html from src/ and scenarios/
node build.mjs --check    # fails if naughtadrill.html is out of date
node --test "test/*.test.mjs"
node test/e2e.mjs         # headless Chromium drives the whole flow
node test/e2e.mjs main    # or one part: main, flows, use or themes
```

The four browser parts share nothing, so they can run at the same time.

There are no dependencies. The unit and build tests need Node 20 or later. The
browser run needs `playwright-core` and a Chromium it can launch; set
`NAUGHTADRILL_PLAYWRIGHT` to its folder if it is not installed where Node can
find it.

```
naughtadrill.html      the app, built and committed
verify.mjs             command-line verifier
build.mjs              inlines the sources into naughtadrill.html
src/core.js            logic with no DOM: hashing, lifecycle, evidence, reports, import checks
src/ui/                the interface, one file per view
src/style.css          styles
scenarios/             the four scenario packs
test/                  unit, scenario, build and browser tests
docs/                  design notes, the scenario format, the record format, screenshots
```

The design decisions are in [docs/DESIGN.md](docs/DESIGN.md).

## Contributing, security and licence

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Report
vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
NaughtaDrill is released under the MIT licence: see [LICENSE](LICENSE).
