# Sending without getting blocked

ICARUS doesn't send. This is how to set up the mailboxes you send from.

## Keep it small

- Two or three separate domains, so your main one is never at risk. Two mailboxes on each.
- Every mailbox belongs to a real person who reads the replies.
- Start at 5 a day for each mailbox. Take about five weeks to reach 25. Run `node bin/icarus.mjs ramp 6`.
- Six mailboxes at 25 a day is 150 messages a day. That is more than one person can write well.

Dozens of free accounts made by a script is the wrong way to get volume. Providers look for that pattern, and they can close all of them at once.

## Set up each domain

1. SPF, DKIM and DMARC. Start DMARC at `p=none` and read the reports.
2. A simple web page that says who you are.
3. Google Postmaster Tools, to see spam reports.
4. Your real name, company and postal address in the message, and an easy way to say stop.

## Warm up with real mail

Write to people who know you and will answer. Don't buy "warm-up" traffic. It is fake engagement, and it breaks some providers' rules.

## Stop when

- Spam reports reach 0.1%. Slow down. Google says never to reach 0.3%.
- More than 2% bounce. Clean the list first.
- Someone says stop. Run `node bin/icarus.mjs stop their@email.com`.

Rules differ by country. In the US, read the FTC's CAN-SPAM guide. This isn't legal advice.

Sources: [Google's sender rules](https://support.google.com/a/answer/81126), [Google's sender FAQ](https://support.google.com/a/answer/14229414), [Microsoft's sending limits](https://techcommunity.microsoft.com/blog/exchange/introducing-exchange-online-tenant-outbound-email-limits/4372797).
