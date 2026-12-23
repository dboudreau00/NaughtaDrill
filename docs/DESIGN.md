# Design notes

## Goal

Make the exercise itself the evidence. A facilitator runs a tabletop or a
technical exercise from one file with no setup, and what they get at the end is
a record an assessor can check: what was tested, against which plan version,
what the room decided and when, which expected steps were missed, and whether
the success criteria were set before the room saw the result.

## Non-goals

- Multi-user live sessions, accounts or a server. One facilitator, one screen.
- Judging the response. NaughtaDrill records what the facilitator marks.
- Legal advice. The prompts are discussion aids.
- Attack simulation or any contact with real systems.

## Shape

One built file, `naughtadrill.html`, with no dependencies and no network. The sources
are plain files that `build.mjs` inlines:

- `src/core.js`: pure logic with no DOM. SHA-256, canonical JSON, scenario
  validation, the exercise lifecycle, the hash chain, evidence, reports, CSV,
  the ZIP writer and import sanitizing. It runs in the browser and in Node, so
  the same code is tested and shipped, and `verify.mjs` loads it from
  `naughtadrill.html`.
- `src/ui/*.js`: the interface in one scope, a few hundred lines per view,
  built with a small element helper. No framework, no `innerHTML`.
- `src/style.css`, `src/template.html`, `scenarios/*.json`.

`naughtadrill.html` is committed. A test fails when it is not the current build.

## Decisions

- **Hash chain plus a content hash.** The chain makes the log append-only in
  effect. The content hash at the seal covers everything the record only counts,
  such as finding text and participants. Together they detect edits made after
  the fact. They do not stop a full rewrite, and the docs say so.
- **Criteria lock at the start.** The objectives are hashed into the first log
  entry. This is cheap, and it answers the assessor's first question about
  whether the criteria were written afterwards.
- **Names stay out of the evidence record by default.** Counts by role are
  enough for most registers, and a record that travels should not carry names
  unless the facilitator chose that.
- **Corrections are new entries.** Editing a decision in place would defeat the
  chain, and a visible correction is better evidence than a silent fix.
- **A skip can be taken back.** Releasing a skipped inject adds an entry after the
  skip. Neither replaces the other, so the log still says what happened.
- **Drafts belong to one exercise.** Half typed text survives a change of tab, and
  is dropped when another exercise opens. One organization's words must never
  appear in another's record.
- **Paused time is excluded.** The facilitator pauses for breaks, and elapsed
  time per decision is only useful if breaks are out of it. A page that was
  closed while running asks whether to count the gap.
- **Local storage, with export.** A new exercise is saved from its first change.
  Autosave protects against a closed tab. The
  exercise file is the real copy. When storage fails, NaughtaDrill says so.
- **Content security policy in the file.** `default-src 'none'` with inline
  script and style only. The build test also fails on any URL, network call,
  `eval` or `innerHTML` assignment.
- **User text is never parsed as markup.** Interface text uses text nodes. The
  report escapes every value. The report preview runs in a sandboxed frame with
  no scripts. CSV cells that start with `=`, `+`, `-`, `@`, tab or carriage
  return are prefixed.
- **Printing without scripts.** The report preview frame is sandboxed with
  `allow-same-origin allow-modals` and never `allow-scripts`, so the page can
  call `print()` on it while nothing inside it can run.
- **One exercise, one place.** A second tab that changes the open exercise
  raises a warning instead of a silent overwrite. Live sharing is out of scope.
- **Run again copies setup only.** Plans, participants, objectives and targets
  carry over; ratings, logs, findings and the seal never do.
- **Imports are rebuilt, not trusted.** An exercise or scenario file is copied
  field by field into fresh objects, with size limits, a nesting limit and a
  refusal of `__proto__`, `constructor` and `prototype` keys.

## Checks

- `test/core.test.mjs`: hashes against Node's `crypto`, canonical JSON,
  validation, the clock and pause rules, the chain, locking, sealing, tampering,
  CSV, escaping, the ZIP reader, round trips and hostile imports.
- `test/scenarios.test.mjs`: every pack validates, is ASCII, uses the house
  spelling, is ordered, and can be run to a verified seal.
- `test/build.test.mjs`: the build is current, no network references, text
  rules, and `verify.mjs` against good, edited and wrong-hash files.
- `test/e2e.mjs`: headless Chromium in four independent parts. `main` drives the
  full flow, `flows` checks hostile input, imports, clock recovery and accessible
  names, `use` checks preparing, running and closing an exercise, and `themes`
  measures text contrast. Every part fails if the page made a request or logged an
  error.
