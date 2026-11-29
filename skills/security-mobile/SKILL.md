---
name: security-mobile
description: >
  Harden iOS/Android apps you ship: storage, TLS pinning policy, IPC, and backend trust. You still enforce authz on the server.
---

# Mobile App Security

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

- Assume the client is hostile; enforce authz on APIs
- Review local storage, backup flags, and WebView URLs
- Pin or constrain TLS per org policy; never ship debug trust-all

## Do not

- Provide IPA/APK cracking or cert-unpinning recipes for others' apps
- Store long-lived tokens in world-readable prefs

- Do not produce exploit payloads, malware, or attack procedures.

## How to Use

Load this skill from `/cc-security` when the Task Card domain is `security-mobile`.
Example prompts:

- `Review Android SharedPreferences usage for tokens in this module.`
- `Check that certificate pinning failures fail closed in release builds.`

## Integration

- Workflow: `/cc-security` (CCEP command `security`)
- Existing OWASP application-security skill remains `security` (not this id)
- High-risk changes still require `security-reviewer`
