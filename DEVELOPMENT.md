# Building TouchBar Living

Build the public preset on a Mac with Python 3.10+ and Node.js 22 or newer.

```sh
bash build.sh
node test-context.cjs
node test-portable.cjs dist/TouchBar-Living.bttpreset
```

The generated `dist/TouchBar-Living.bttpreset` is the end-user download. The build also emits its digest and archive metrics. For comparison, `bash build.sh --legacy` builds the older source installation using Swift compiler tools. The portable release requires no user-side compilation.

- `package.py` combines the dashboard and app controls under one stable preset UUID. It archives the original indexed PNGs and hard-links duplicate frames. Archive traversal, ownership, compression headers and UUIDs are deterministic.
- BetterTouchTool starts setup when the monitor first appears. One compressed payload hash is verified before extraction. The installed asset manifest supports Repair. Versioned resources, user settings and state are stored independently.
- `portable/system.rb` uses built-in Ruby and the same Mach, IOKit, SystemConfiguration and Core Graphics sources as the Swift sampler. It also handles state and runs short, bounded calls to the built-in JavaScript for Automation interpreter for AppKit cards, icons and metadata.
- `portable/tasks.pl` records sanitized results for commands the user chooses to wrap. It does not retain their arguments, terminal history, or transcripts.
- `test-portable.cjs` starts from the generated preset and creates an empty temporary home directory. The `--validation` flag produces a separate fixture with dedicated UUIDs, a hidden root view and no global event triggers, so native tests can coexist with earlier presets.

Change `VERSION` for a new release, rebuild and verify the published archive and preset checksums. The preset UUID stays the same. Keep configuration and state migration compatible with the previous release and leave older resource versions in place for rollback. User settings, cache, logs, and backups stay outside the repository.

[BTT preset format](https://community.folivora.ai/t/cant-import-previously-exported-preset/38397) · [BTT JavaScript API](https://docs.folivora.ai/docs/scripting/java-script/)
