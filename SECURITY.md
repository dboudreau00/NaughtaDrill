# Security

## Reporting

Use GitHub private vulnerability reporting on this repository (Security tab,
Report a vulnerability). Please do not open a public issue for a vulnerability.

## In scope

- Anything that lets the contents of an exercise, scenario or imported file run
  as code in the page or in a report.
- Anything that sends data off the device.
- A way to change a sealed exercise so that verification still passes while the
  old hashes are left in place.
- CSV output that a spreadsheet would read as a formula.
- A flaw in `verify.mjs` that makes it accept a file it should reject.

## Out of scope

- A person who can edit the file recomputing every hash in it. NaughtaDrill is tamper
  evident, not tamper proof, and [docs/EVIDENCE.md](docs/EVIDENCE.md) says how
  to close that gap by recording the hash elsewhere.
- A wrong device clock.
- Browsers that give local files no storage.

## Design

The page has a content security policy that blocks every network request, uses
no `innerHTML`, shows the report in a sandboxed frame without scripts, and
rebuilds every imported file field by field. The design notes are in
[docs/DESIGN.md](docs/DESIGN.md).

`verify.mjs` runs the core from the `naughtadrill.html` next to it, so it is only
as trustworthy as that file. Use the two files from the same release and check
them against its `SHA256SUMS`.
