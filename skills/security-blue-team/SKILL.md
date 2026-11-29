---
name: security-blue-team
description: >
  Improve detections, hardening, and response for the estate you defend. Detection-as-code and control design, not offense.
---

# Blue Team Defense

## Authorization

A request to review local code or supplied artifacts authorizes that read-only
review within the stated scope. Do not require a separate authorization letter
or time window for it. For active testing, remote access, or operational changes,
confirm the named systems, environment, and allowed actions from the existing
request or engagement; ask only when that scope is missing or ambiguous.
Respect any stated expiry and do not extend authorization to third-party systems.

This skill is **defensive and owner-authorized**. It does not authorize
offensive cyber operations.

## Do

- Tune detections for true positives; document exceptions
- Pair every new control with a test or canary
- Share hunt hypotheses with IR, not with the public internet

## Do not

- Disable EDR or logging to 'reduce noise' without a ticket
- Copy attacker malware into production 'for training'

- Do not produce exploit payloads, malware, or attack procedures.

## How to Use

Load this skill from `/cc-security` when the Task Card domain is `security-blue-team`.
Example prompts:

- `We missed a token-replay. Propose a detection plus a unit test for the API gateway.`
- `Harden CI: pin actions, require reviews on workflows that deploy.`

## Integration

- Workflow: `/cc-security` (CCEP command `security`)
- Existing OWASP application-security skill remains `security` (not this id)
- High-risk changes still require `security-reviewer`
