# Which open project should you use?

Checked December 25, 2026, from each project's own README and license. If something here is out of date, open an issue.

| You want | Look at | License |
|---|---|---|
| A tool that finds, writes, sends and handles replies, with your approval | [Sellbird](https://github.com/ethanplusai/sellbird) | AGPL-3.0 |
| To describe your product and have AI find people and email them | [OpenOutreach](https://github.com/eracle/OpenOutreach) | Apache-2.0 |
| Cold email sending and warm-up on your own server | [Warmbly](https://github.com/warmbly/warmbly) | Apache-2.0 |
| A deep report on one company inside Claude Code | [AI Sales Team](https://github.com/zubair-trabzada/ai-sales-team-claude) | MIT |
| A large set of cold email playbooks as skills | [Cold Outbound Skills](https://github.com/growthenginenowoslawski/coldoutboundskills) | MIT |
| **To write your own messages and find out what earns replies** | **ICARUS** | MIT |

## What ICARUS does that is unusual

- It measures how you already write and tells you when a draft drifts from that.
- It grades a message with fixed rules you can read in `src/grade.mjs`.
- It won't call one approach better until the numbers support it.

## What ICARUS doesn't do

- It doesn't send, warm up mailboxes or read your inbox. You log replies yourself.
- It has no dashboard. It is a command line tool and a skill.
- It is new. It has not been proven on a large number of real campaigns.
