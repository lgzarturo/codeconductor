# BC-039 Skill Semantic Audit

## ADDED Requirements

### Requirement: Per-skill audit register

The audit MUST account for all 97 distinct skill names in the reviewed
inventory. Each entry MUST identify the reviewed source, compatibility
assumptions, findings or disposition, and review status. The register MUST
distinguish static review from executed validation and identify open findings.

#### Scenario: Review a skill distributed to multiple runners

- **GIVEN** a skill has a shared source and runner-specific copies
- **WHEN** the audit records the skill
- **THEN** the register counts the skill once and records material differences
  between the shared source and runner-specific variants
- **AND** it identifies any checks that remain pending

### Requirement: Corrected examples and runner guidance

The audited guidance MUST correct the demonstrated Next.js and Astro example
errors and state the conditions that activate runner-specific skills. The
installation and contribution guides MUST describe current model, authentication,
skill discovery, subagent, and migration behavior.

#### Scenario: Apply a reviewed example or setup guide

- **GIVEN** a reader selects a framework example or configures a supported runner
- **WHEN** the reader consults the updated guidance
- **THEN** the guidance states the applicable version or runner assumptions
  and the relevant activation limits
