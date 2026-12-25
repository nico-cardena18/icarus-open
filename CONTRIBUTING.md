# Contributing

You don't have to be a developer. Salespeople are the experts here.

## Good first contributions

| What | Where | Code? |
|---|---|---|
| Signals for your industry | copy a file in `examples/signals` | No |
| Stock phrases nobody says out loud | `STOCK` in `src/voice.mjs` | One line |
| Spanish stock phrases and grading rules | `src/voice.mjs`, `src/grade.mjs` | A little |
| Another public job board | `src/sources/boards.mjs` | Yes |
| Export approved messages to a CRM | new file in `src/` | Yes |

## How to send a change

1. Open an issue that says what you want to change and why. For a small fix, skip this.
2. Keep each pull request to one change. Add a test if you changed code.
3. Run `node --test`.

## Rules

- Use made-up people and companies in tests and examples. Never commit a real lead list or a real message.
- A new source must allow automated reading, link to where each fact came from, and carry a date.
- Nothing may send a message without a person approving the exact text.
- No dependencies unless there is no reasonable way around it.

Be kind in issues and reviews. By contributing you agree your work is under the MIT license.
