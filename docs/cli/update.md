# `cc update`

Upgrade the CLI and reconcile managed harness files globally or per project,
falling back to a backed-up full reinstall if incremental update fails.

```bash
cc-codeconductor update --check
cc-codeconductor update --dry-run
cc-codeconductor update
cc-codeconductor update --global
cc-codeconductor update --target claude
cc-codeconductor update --reinstall
cc-codeconductor update --no-cli-update
```

See [updating](../getting-started/updating.md) for safety and fallback behavior.
