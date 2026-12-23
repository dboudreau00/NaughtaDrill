# Scenario packs

A scenario pack is one JSON file. Import it on the home page under Import a
scenario file. The file is checked before it is used, every problem is listed
with its path, keys that are not in this format are dropped, and text that
contains control characters or text-direction overrides is refused.

The easiest way to start is from a scenario that works: open Preview on the home
page, choose Download this scenario to edit, and change the `id`, the title and
the text.

## A minimal pack

```json
{
  "schema": "naughtadrill.scenario/1",
  "id": "lost-laptop",
  "version": "1.0.0",
  "title": "A laptop is lost at an airport",
  "kind": "tabletop",
  "summary": "An executive reports a lost laptop. The room decides what was on it and who must be told.",
  "duration": 45,
  "roles": [
    { "id": "ic", "name": "Incident commander" },
    { "id": "priv", "name": "Privacy officer" }
  ],
  "objectives": [
    { "id": "scope", "text": "Establish what was on the device.", "criterion": "A list of data categories exists within 20 minutes." }
  ],
  "injects": [
    {
      "id": "report",
      "at": 0,
      "title": "The call",
      "body": "At 06:10 an executive calls from the airport. Their laptop is gone.",
      "roles": ["ic"],
      "questions": ["Who do they call first?"],
      "expect": ["The device is locked or wiped remotely"]
    }
  ]
}
```

## Fields

| Field | Required | Rule |
|---|---|---|
| `schema` | yes | Exactly `naughtadrill.scenario/1` |
| `id` | yes | Lowercase letters, digits and hyphens, up to 64 characters |
| `version` | yes | Three numbers, such as `1.0.0` |
| `title` | yes | Up to 200 characters |
| `kind` | yes | `tabletop` or `technical`. It sets the default exercise type |
| `summary` | yes | Up to 1000 characters |
| `duration` | yes | Whole minutes, 5 to 1440 |
| `audience` | no | Up to 200 characters |
| `assumptions` | no | Up to 50 ground rules, 500 characters each |
| `roles` | no | Up to 30 of `{ id, name }`. `name` is up to 60 characters |
| `objectives` | no | Up to 30 of `{ id, text, criterion }`, 400 characters each. The criterion is what makes a result mean something, so write one for each |
| `injects` | yes | 1 to 200 injects |
| `disclaimer` | no | Up to 600 characters. Shown in Setup and the report |

Each inject:

| Field | Required | Rule |
|---|---|---|
| `id` | yes | Same rule as the pack id. Unique in the pack |
| `at` | yes | Suggested minute, 0 to 10080. An inject whose time has passed is marked due. It is never released automatically |
| `title` | yes | Up to 200 characters |
| `body` | yes | What the room is told, up to 4000 characters. Blank lines start a new paragraph |
| `clock` | no | The time inside the story, such as `Mon 07:50`. Up to 40 characters |
| `phase` | no | A group label, up to 60 characters |
| `from` | no | Who or what the inject comes from, up to 100 characters |
| `roles` | no | Up to 12 role ids, each declared in `roles`. Shown as the responders |
| `tags` | no | Up to 8 lowercase labels, such as `privacy` or `third-party` |
| `questions` | no | Up to 12 prompts for the facilitator, 500 characters each |
| `expect` | no | Up to 12 actions a good response takes, 500 characters each. The facilitator marks each done, partial or missed |
| `notes` | no | Facilitator only, up to 2000 characters |

The room view shows only the phase, clock, title, source and body. Questions,
notes and expected actions are never shown there.

## Writing a good pack

- Put the first decision early. The time to the first decision is one of the
  numbers the report gives.
- Write each expected action so that someone watching can say yes or no. "The
  commander is named" is observable. "The team communicates well" is not.
- Write the success criterion before you run the pack, and make it measurable.
- Keep legal prompts as questions. Say that they are discussion aids, and put
  the reminder to confirm the rules with counsel in `disclaimer`.
- Use fictional names for organizations and people.
- Write your own content. Do not paste in text you do not have the right to
  share.
