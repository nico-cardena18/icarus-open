---
name: icarus
description: Find US companies that just raised money, match them to an ideal customer, and draft one-line sales openers. Use for prospecting, lead lists, ICP matching or cold outreach.
---
1. Ask who they sell to if you don't know. Write it to `icp.json` in the shape of `examples/icp.json`.
2. Run `node src/cli.mjs find --icp icp.json --days 14 --limit 25 --out leads.csv`. If it asks for ICARUS_CONTACT, ask the person for the email to use.
3. Show the best ten with the reason and the source link. A filing proves a raise was filed, not that the person still works there, so say to check before sending.
4. Rewrite each opener to one line: what you saw, then one question they can answer in five words. No compliments and no pitch.
5. Never send a message. The person sends it.
