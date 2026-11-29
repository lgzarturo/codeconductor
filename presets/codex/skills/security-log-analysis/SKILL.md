---
name: security-log-analysis
description: >
  Query and interpret security logs you are authorized to read. Build detections and investigations without leaking PII.
---

# Security Log Analysis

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

- Minimize PII in saved queries and screenshots
- Time-box queries; record the query and the index in the ticket
- Correlate identity, source IP, and resource — not just a single field

## Do not

- Export full production logs to a laptop or public gist
- Query other customers' tenants in a multi-tenant SaaS

- Do not produce exploit payloads, malware, or attack procedures.

## How to Use

Load this skill from `/cc-security` when the Task Card domain is `security-log-analysis`.
Example prompts:

- `Find failed logins then a success from a new country for our IdP (last 24h).`
- `Explain this CloudTrail burst: is it deploy automation or a key leak?`

## Integration

- Workflow: `/cc-security` (CCEP command `security`)
- Existing OWASP application-security skill remains `security` (not this id)
- High-risk changes still require `security-reviewer`
