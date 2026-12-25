# ICARUS

Outbound for salespeople who write their own messages.

Most sales AI writes in one voice and sends for you. ICARUS does the opposite. It learns how **you** write, finds companies with a real reason to talk, and tells you honestly what is getting replies. You send every message yourself.

- **Your voice.** Paste messages you really sent. It measures how you write and flags any draft that doesn't sound like you.
- **Your industry.** You decide what counts as a signal, in a small file of words. An IT salesperson and a dental salesperson need different ones.
- **Proof.** Every reason comes with the company's own words and a link.
- **Honest learning.** It shows reply rates with the likely range, and it won't name a winner until there's enough data. What earns replies slowly counts for more.
- **Safe sending.** You approve the exact text. People who say stop are never contacted again.

No account, no server, no AI key and nothing to install. Your data stays in a folder on your computer.

## See it work in one command

You need Node 20 or newer. There is nothing else to install.

```bash
git clone https://github.com/nico-cardena18/icarus-open && cd icarus-open
node bin/icarus.mjs demo
```

`demo` runs the whole loop on made-up companies. Nothing is sent and nothing leaves your computer.

## Grade a message you already sent

```
$ node bin/icarus.mjs grade "Hi Ana, who handles documentation at Harbor?"

45/100  Not yet. Start with the first one below.
fix  It asks without saying why you want to know. Give the reason in one line.
```

The grade is a set of fixed rules, with no AI. It judges the message. It can't predict replies.

## Set it up for your job

```bash
node bin/icarus.mjs init --industry security   # or software-sales, finance-tools, recruiting, warehouse
```

Then fill in `my-outbound`:

1. `samples.txt`: messages you really sent, with `---` between them. Ten is plenty.
2. `profile.json`: what you sell and who buys it.
3. `signals.json`: the words that mean "call them now".
4. `companies.json`: companies to watch, with their Ashby, Greenhouse or Lever job board.

Run `node bin/icarus.mjs signals` to read the real boards, and `node bin/icarus.mjs today` each morning to see what needs you.

## The loop

```
signals  →  prompt  →  check  →  add  →  approve  →  you send  →  sent  →  reply  →  learn
```

`learn` changes how much each signal counts, up to double or half. A few lucky replies barely move it.

## Find companies that just raised

```bash
export ICARUS_CONTACT="you@company.com"   # the SEC asks callers to say who they are
node bin/icarus.mjs find --icp examples/icp.json --days 14 --limit 10
```

## Use it with Claude or another agent

In Claude Code:

```
/plugin marketplace add nico-cardena18/icarus-open
/plugin install icarus@icarus-open
```

Or copy `skills/icarus` into your skills folder. Then ask: "Use ICARUS to find ten companies worth calling and draft in my voice."

## What it won't do

- Send messages, log in to LinkedIn, or scrape it.
- Guess an email address, a company size or a title.
- Create mailboxes, or send fake "warm-up" email. See [docs/SENDING.md](docs/SENDING.md) for how to start a mailbox properly.

## Should you use something else?

Maybe. [docs/COMPARE.md](docs/COMPARE.md) says when another open project is the better pick.

## Help wanted

The easiest way to help is a `signals.json` for the industry you sell in. No code needed. More ideas are in [CONTRIBUTING.md](CONTRIBUTING.md).

MIT license. Built by Nico Cardena.
