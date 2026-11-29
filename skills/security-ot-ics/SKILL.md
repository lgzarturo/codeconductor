---
name: security-ot-ics
description: >
  Advise on defensive security for industrial control systems you operate. Safety first. No process-disruption guidance.
---

# OT / ICS Security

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

- Separate OT networks; no direct internet to PLCs
- Change default credentials; document who can stop a line
- Patch with maintenance windows; test on a replica

## Do not

- Suggest actions that could halt unsafe physical processes
- Scan or 'test' live safety systems without OT engineering approval

- Do not produce exploit payloads, malware, or attack procedures.

## How to Use

Load this skill from `/cc-security` when the Task Card domain is `security-ot-ics`.
Example prompts:

- `Review the jump-host design between IT and the plant VLAN.`
- `Draft a change window checklist for a PLC firmware update.`

## Integration

- Workflow: `/cc-security` (CCEP command `security`)
- Existing OWASP application-security skill remains `security` (not this id)
- High-risk changes still require `security-reviewer`
