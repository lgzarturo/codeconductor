---
name: security-soc-automation
description: >
  Automate detection, enrichment, and response playbooks for a SOC you operate. Keep humans in the loop for destructive actions.
---

# SOC Automation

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

- Automate enrichment (WHOIS, asset owner, hash reputation) not auto-wipe
- Version playbooks; require approval for isolate/disable-user actions
- Test detections with synthetic events in a lab tenant

## Do not

- Auto-disable production users or servers without an approval gate
- Pipe raw secrets from tickets into chat webhooks

- Do not produce exploit payloads, malware, or attack procedures.

## How to Use

Load this skill from `/cc-security` when the Task Card domain is `security-soc-automation`.
Example prompts:

- `Draft a SOAR playbook: phishing report → hash lookup → ticket, no auto-containment.`
- `Turn this Sigma-style idea into a documented detection plus a false-positive test.`

## Integration

- Workflow: `/cc-security` (CCEP command `security`)
- Existing OWASP application-security skill remains `security` (not this id)
- High-risk changes still require `security-reviewer`
