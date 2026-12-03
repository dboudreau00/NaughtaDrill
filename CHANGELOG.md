# Changelog

## Unreleased

Fixes.

- After a save fails (for example when storage is full), the page keeps reading
  the newer copy it holds instead of the older one left in storage.
- Scenario ids `constructor` and `prototype` are refused, so an exercise run
  from a scenario can always be reopened.
- Ad hoc injects never take the id of a scenario inject.
- Removing a finding unlinks the actions that pointed at it, so a new finding
  that reuses its id is not linked to them.
- When the log is full, an operation is refused before it changes anything.
- Placeholder text inside a bundled scenario no longer breaks the build.
- An imported exercise date must be a date, and the bundle folder name only
  ever holds a plain date.
- The Verify page and `verify.mjs` accept an evidence file only when it has the
  evidence record's shape, not just a matching hash.

## 2.0.0

Pixel theme.

- New visual theme from the Pixel Experience design: near-black panels, dot-grid
  background, amber accent, monospace uppercase labels, square status marks.
- Home opens with a headline and a dot-matrix sign that reads THIS IS NOT A
  DRILL and flips to THIS IS A DRILL every few seconds (still, with reduced motion).
- Run bar shows inject progress as a row of blocks.
- No change to the scenario, session or evidence formats.

## 0.1.0

First version.

- One offline HTML file that runs tabletop and technical exercises, with no
  dependencies and a content security policy that blocks every network request.
- Four scenario packs: ransomware with doubtful backups, an untrusted identity
  provider, a supplier breach with personal information, and a regional outage
  with failover. Import your own pack, or run without one.
- A clock that excludes paused time, a queue of timed injects, ad hoc injects,
  expected actions marked as they happen, and a decision and note log with
  corrections. The timeline shows the latest 150 entries until you ask for all.
- Room view with an Exercise tag, and a second window for a second screen.
- Debrief with a summary of the run, objective ratings, measured recovery time
  and data loss, findings, actions, lessons and sign-off.
- A hash-chained log, objectives that lock at the start, and a seal that hashes
  the whole exercise into an evidence record.
- Exports: after-action report in HTML and Markdown, actions CSV, a one-row
  register CSV, evidence JSON, the full exercise JSON, a ZIP of them, and print
  or save as PDF.
- A Verify page and `verify.mjs` that recompute every hash from the file, with
  an optional hash recorded elsewhere.
- Run again, which copies an exercise's setup into a new exercise.
- Autosave, resume of an exercise that was running when the page closed, a
  warning when the same exercise changes in another tab, light and dark themes,
  keyboard shortcuts, and layouts that work at phone and tablet widths.
