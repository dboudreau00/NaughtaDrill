# The record

This describes what NaughtaDrill stores, how the hashes are built, what verification
checks, and what it cannot show.

## Files

| File | Schema | Holds |
|---|---|---|
| `session.json` | `naughtadrill.session/1` | The whole exercise: details, the scenario that was used, participants, objectives, inject states, the log, findings, actions, the result, sign-off and the seal |
| `evidence.json` | `naughtadrill.evidence/1` | `{ "record": ..., "sha256": ... }`. The summary record that the seal hashes |

## Canonical form

Every hash is the SHA-256, in lowercase hex, of a canonical JSON string:
object keys sorted by UTF-16 code unit, no whitespace, strings as
`JSON.stringify` writes them, and `undefined` values left out. Numbers must be
finite.

```js
const canon = (v) =>
  v === null ? 'null'
  : Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : typeof v === 'object' ? '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
  : JSON.stringify(v);
```

## The log chain

Entries in `log` are numbered from 1. Each one holds `n`, `t` (UTC time),
`ms` (elapsed milliseconds, pauses excluded), `kind` (`clock`, `inject`,
`decision`, `note`, `expect` or `amend`), the text and tags, `prev` and `hash`.

- The first `prev` is `sha256("naughtadrill/1:" + exerciseId)`.
- `hash` is the hash of the canonical entry without the `hash` field. Because
  `prev` is part of the entry, each hash covers everything before it.
- A decision or note is never edited. A correction is a new `amend` entry whose
  `ref` is the number it corrects.
- The log head is the last `hash`.

To check one entry by hand:

```js
import { createHash } from 'node:crypto';
const { hash, ...rest } = entry;
createHash('sha256').update(canon(rest)).digest('hex') === hash;
```

## What starting does

When the exercise starts, the first `clock` entry records `objectivesHash`: the
hash of the canonical list of `{ id, text, criterion }` for every objective.
Objectives cannot be edited after that, and verification recomputes the hash
from the objectives in the file. Ratings and measured values are not part of
it, because they are written afterwards.

## What sealing does

Sealing needs an ended exercise. It builds the evidence record:

| Section | Content |
|---|---|
| `tool` | the name and version of the tool that sealed it |
| `exercise` | id, name, type, date, start, end, elapsed minutes, scope, limitations, location |
| `plans` | name and version of each plan exercised |
| `scenario` | id, version, title, the SHA-256 of the pack, and whether it was a custom pack |
| `participants` | count, number present, count by role, and names only if the box was ticked |
| `recovery` | target and measured recovery time and recovery point, in minutes |
| `objectives` | text, criterion, rating and measured value |
| `summary` | injects released, decisions, expected actions by result, gaps, strengths, actions |
| `result`, `signoff` | the overall result, observations, lessons, and the sign-off |
| `log` | the number of entries and the log head |
| `content` | the SHA-256 of the whole exercise, excluding the seal and the last-saved time |
| `sealedAt` | UTC time |

The record is hashed, and `session.json` stores the hash, the log head and the
names choice in `seal`. After that every edit is refused. The `content` hash is
what makes edits to findings, actions, observations and participants
detectable, since the record itself holds only counts of some of them.

## What verification checks

| Check | Passes when |
|---|---|
| Schema | The file is a `naughtadrill.session/1` file |
| Log chain | Entries are numbered, linked, unchanged and in time order |
| Scenario unchanged | The embedded pack still has the recorded hash |
| Objectives unchanged since start | The objectives still hash to the value logged at the start |
| Evidence record | Rebuilding the record from the file gives the recorded hash |
| Log head at seal | The log still ends where it ended when sealed |
| Matches the hash you recorded | The hash you supply equals the record hash or the log head (optional) |

The record names the version that sealed it, so a later version rebuilds it with
that version and not its own. Verify with the same release or a newer one: 2.0.1
and earlier only accept exercise files sealed by exactly their own version.

A draft that was never sealed fails the last two seal checks by design.

## What it cannot show

- **A rewritten file.** Anyone who can edit `session.json` can also recompute
  the chain, the content hash and the record hash. The checks catch edits that
  leave the old hashes in place. To catch a full rewrite, record the evidence
  hash or the log head somewhere you do not control the file, such as a ticket,
  an email to the sponsor or your GRC tool, and verify against it with
  `--expect=` or the Verify page.
- **A wrong clock.** Times come from the device. The chain keeps them in order
  but cannot show that the clock was right.
- **Whether the exercise was good.** The record shows what was written down.
- **Who typed what.** NaughtaDrill has no accounts. The `by` field is a role the
  facilitator chose.

## Registers

`register-row.csv` is one row with the fields a register of exercises usually
holds: type, plans and versions, scenario, date, elapsed time, participants,
targets and measured recovery, result, counts of gaps and open actions, and the
evidence hash. The header names are plain words, so the row can be pasted into a
spreadsheet or mapped in an import.
