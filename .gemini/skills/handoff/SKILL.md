---
name: handoff
description:
  Compact the session into gitignored `.codeconductor/sessions/handoff.md`
  (redact secrets). The only cross-session contract between phases.
---

# Handoff

Request: $ARGUMENTS (optional focus, e.g. a task id or the next command)

## Compact

Write **only** `.codeconductor/sessions/handoff.md` (gitignored). Do not edit
source or tests. Do not repeat the original request or the transcript.

Before writing, redact secrets, tokens, API keys, passwords, connection
strings, `.env` contents, and log lines embedding those values. Summarize
errors instead of pasting dumps. If unresolved credential material remains,
stop and wait for a human.

Include (short: paths + hashes, never full artifacts):

- Goal and Task Card status (no secret fields)
- Files touched (path + short hash each)
- Test pass/fail (counts, not log dumps)
- Open questions and risks
- The next command to run

If a Delivery Ledger exists, run
`npx cc-codeconductor odd handoff --id <ledger-id> --output json` and use its
`handoff` envelope as the source for these fields. Secret redaction still
applies.

## Completion

Report the handoff path. Another session must be able to continue from that
file alone.
