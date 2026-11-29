# Contributing

Open an issue before a large change. Small fixes can go straight to a pull
request.

## Build and test

```
node build.mjs
node --test "test/*.test.mjs"
node test/e2e.mjs
```

`naughtadrill.html` is built from `src/` and `scenarios/` and is committed. Run
`node build.mjs` after any change to those and commit the result, or the build
test fails. The browser run needs `playwright-core` and a Chromium, with
`NAUGHTADRILL_PLAYWRIGHT` pointing at the package folder.

## Rules

- No dependencies, no network, no build tooling beyond Node.
- Source files are ASCII. Use a plain hyphen for ranges, and no em or en dashes
  in text that users read.
- Interface text goes through text nodes. Do not assign `innerHTML`.
- Anything that goes into the report is escaped. Anything that goes into a CSV
  cell goes through `csvCell`.
- A change to what is hashed changes the schema version. The schema names end
  in `/1` on purpose.
- Core logic stays free of the DOM so it can be tested in Node.
- Keep comments to what a reader needs to use the code.

## Scenario packs

Write your own text, use fictional names, keep legal content as questions, and
say in `disclaimer` that it is not legal advice. The format is in
[docs/SCENARIOS.md](docs/SCENARIOS.md), and the scenario tests check every pack
in `scenarios/`.
