# ICARUS

Find companies worth calling, see why, and get one short line to open with.

- **Find:** reads SEC filings for US companies that just raised money. Free public records.
- **Match:** scores each company against your ideal customer and shows the reason for every point. If a fact is missing, it says so.
- **Open:** writes one line: what you saw, then one easy question.

It never sends anything. A person reads the line and makes the call.

## Try it

You need Node 20 or newer. There is nothing else to install.

```bash
git clone <this repo> && cd icarus-open
node src/cli.mjs score --icp examples/icp.json --in examples/companies.csv

export ICARUS_CONTACT="you@company.com"   # the SEC asks callers to say who they are
node src/cli.mjs find --icp examples/icp.json --days 14 --limit 10
```

Edit `examples/icp.json` to describe who you sell to.

## Use it with Claude

Copy `skill/icarus` into your skills folder, then ask: "Use ICARUS to find ten founders who just raised."

## What it won't do

- Send messages, log in to LinkedIn, or scrape it.
- Guess an email address, a company size or a title.
- Send your lead list anywhere. It stays on your computer.

## Help wanted

Good first projects: a new public signal, a CRM export, a Spanish version of the openers. See [CONTRIBUTING.md](CONTRIBUTING.md).

MIT license. Built by Nico Cardena.
