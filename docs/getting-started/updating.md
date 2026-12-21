# Updating safely

`cc-codeconductor update` checks npm for a newer CLI version, upgrades or
re-executes with the latest version (unless `--no-cli-update` is passed), and
then reconciles managed harness files. By default it updates the current
project; pass `--global` to update the global installation (`~`).

```bash
cc-codeconductor update --check
cc-codeconductor update --dry-run
cc-codeconductor update
cc-codeconductor update --global
cc-codeconductor update --target claude
cc-codeconductor update --reinstall
cc-codeconductor update --no-cli-update
```

## Target selection

When `--target` is omitted, `update` only touches targets where CodeConductor
is actually installed (recorded in `.codeconductor/install-state.json` or
identified by CodeConductor markers/sentinels). Unrelated tool directories are
left untouched.

## Conflict protection and automatic reinstall fallback

- Managed YAML presets (`council.yml`, `policy.yml`) that changed locally are
  recorded via SHA-256 baselines in `.codeconductor/install-state.json` and
  are never overwritten without `--force` when a trustworthy baseline exists.
- Incremental updates back up planned files and roll them back if application
  or post-update verification fails.
- Check, dry run, and update list local shared skills under
  `.agents/skills/cc-*/SKILL.md` that differ from the bundled version and lack
  an installation baseline. Update and reinstall preserve those skills unless
  you pass `--force`.
- If incremental reconciliation cannot proceed or fails (installed version
  cannot be determined, installed version is too old — older major version,
  below `1.3.0`, or more than 3 minor versions behind — missing or corrupt
  config, corrupt `install-state.json`, malformed managed markers, invalid JSON
  in a managed settings file, copy/merge error, or failed post-update check),
  `update` automatically falls back to a transactional full reinstall with the
  new version and preserves a backup under `.codeconductor/backups/`.
- Pass `--reinstall` to trigger a backed-up full reinstall directly.
