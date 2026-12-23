# Changelog

## Unreleased

Easier to prepare, run and close an exercise, and sealed exercises verify across
versions. The scenario, session and evidence formats are unchanged.

Before the exercise

- Preview shows a whole scenario before you use it, and downloads it as a
  starting point for your own. Setup has the same view under Read the injects.
- Opening a scenario saves nothing until you change something.
- Setup has a checklist that leads to what is still open.
- Paste a list of participants, name then role, to add them all at once.
- Objectives and criteria wrap instead of hiding their end.
- Saved exercises come first on the home page once there are any.

During the exercise

- One bar holds the clock, Release next, the next inject and the time left until
  it is due. More of the current inject fits on a laptop screen.
- A skipped inject can be released after all. The log keeps both entries.
- The second screen can be blanked, from the bar or with `B`.
- On a phone, a released inject comes into view and the inject list stays short.

After the exercise

- Expected actions that were missed or partly done are listed in the debrief, and
  one click turns each into a finding.
- Findings and actions can be edited. Removing one, or a plan, a participant or an
  objective, can be undone.
- The debrief has the timeline, a checklist and a button that signs with the
  names from Setup.

Fixes

- An exercise sealed by an earlier version verifies again. Every release up to
  2.0.1 reported exercise files sealed by any other version as changed. This
  version accepts files from all of them, and later versions will accept its own.
  An exercise sealed here still needs this version or a newer one to verify it.
- Text typed but not yet logged or added is kept when you change tabs, and no
  longer shows up in the next exercise you open.
- Run again starts at the first inject, not at the one last looked at.
- The second screen no longer keeps showing an exercise that was closed.
- Keyboard focus stays where it was after marking an action or releasing an inject.
- Start is no longer stuck disabled after an empty name is filled in.
- A new exercise is dated by the local day, not the day in UTC.
- Messages no longer cover the export buttons.
- Key hints, log numbers and skipped injects meet the 4.5 to 1 contrast the README
  promises.

## 2.0.1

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
