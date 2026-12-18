# TouchBar Living 1.0.0 local review

## Distribution and inspection

The first user-facing release uses a single normal JSON preset with a compressed archive split across 30 BetterTouchTool actions. Setup runs while the dashboard is visible, reports progress, checks the archive hash before unpacking, and skips extraction when the installed version is present. Bundling the existing indexed PNGs preserved the artwork and avoided distributing a compiled Swift helper. BetterTouchTool’s resource-bundle format was investigated as a fallback. The plain preset meets the single-download goal.

The original build generated animation assets with Node.js, assembled presets with Python, and compiled a Swift sampler and native icon extraction helper. The installed configuration used Documents-folder paths and shared the machine’s existing application preferences, task manifests, animation assets, and saved state. The portable preset references its own Application Support folder and uses built-in macOS Ruby, Perl, and JavaScript for Automation. Python, Node and Swift remain development tools. Existing state and app overrides are outside the release. The archive audit found 30,762 PNG paths, including 25,823 distinct PNGs, and 16 text files. It found no embedded compiled executable or absolute home path. Author attribution is present in About as requested. The legacy migration looks for a relative Documents path after two explicit taps.

## Test coverage

| Check | Result |
| --- | --- |
| Import and first run | BetterTouchTool imported the separate validation preset, unpacked an empty test data root, and showed all six live readings. The downloadable file itself ran through the same setup logic in the isolated harness. |
| Isolation and offline | The downloadable preset initialized and ran with both original project folders and network access blocked, under a new temporary home with spaces. It read the active local network counters without Internet access. |
| Dashboard and clocks | Six live widgets and all seven clocks displayed on the physical Touch Bar. The clock code also passed the isolated tests. The four original clock action assignments were checked against the existing configuration. |
| Scenes and menus | All 16 generated scenes returned readable frames in the isolated test. Next, random, pin, visible-time rotation, and hidden-bar pause passed. Native captures verified the scene picker, Living Controls, Pet Care, Aquarium Care, and About. Menu timeouts passed in the harness. |
| Living state and cards | Pet care saved and survived a corrupt primary state file using the previous copy. Aquarium feeding saved and unlocked a level. The 31 preview identifiers were present. A simulated low-battery effect and an opt-in running task were captured in BetterTouchTool. Success and failure were verified in the task wrapper. |
| Contextual controls | Brave controls appeared in the native fixture through a preview trigger. Automated tests covered left and right Shift logic, hold delay, release, stale-action guards, contextual menus, confirmation, window controls, and returning to World Clock. |
| Restart | The test preset retained the pinned ECG scene across a BetterTouchTool quit and relaunch. All six live metrics were visible by the seven-second capture. |
| Migration and config recovery | A simulated legacy folder with sample data migrated only after the second tap. Progress and the pin transferred. Invalid configuration was preserved in a separate file and defaults were restored. The native validation copy was also replaced in place with its test pin intact. |
| Removal and other presets | Only the validation preset was disabled. Its generated resources and cache were moved aside while its configuration and state were retained. The original dashboard was returned to view. The original source checkout stayed intact with its existing staged changes. |
| Reproducibility | A fresh export from the development tree rebuilt a byte-identical preset. The staged release checksum and embedded payload checksum were verified. |

## Performance on the MacBook tested

| Measure | Existing setup | Portable validation |
| --- | --- | --- |
| Downloadable preset | Distributed as source plus generated data | 11,873,346 bytes (11.87 MB) |
| Artwork allocated on disk | 120.2 MiB | 104.2 MiB including the bundled runtime |
| Total portable data after setup | Not measured on the same basis | 111.5 MiB including generated icons, settings and test state |
| Cold setup | Source installation and Swift build elapsed time unavailable | 37 seconds in BetterTouchTool, 9.65 seconds in the isolated harness |
| Warm launch | No equivalent sample | All readings visible by seven seconds after BetterTouchTool relaunch. Existing files validated in 25 ms in the isolated harness. |
| BetterTouchTool CPU | 7.34% | 9.70% |
| BetterTouchTool resident memory | 80.43 MiB | 131.18 MiB |
| Additional project background processes | Samples used the separate Swift executable | Zero persistent project processes. A sampler and occasional short macOS helper calls run on demand. |

CPU and resident memory figures are the mean of twelve one-second samples with the ECG scene visible. The portable sample observed BetterTouchTool’s whole process with the original presets still registered and shortly after importing the test copy. It used more CPU and memory in this run. The samples do not isolate the preset’s marginal cost or measure energy. Artwork sizes use allocated disk blocks. The original figure sums the five installed artwork directories. The portable figure includes versioned runtime text and hard-linked artwork.

## Remaining validation

A second Mac or fresh macOS account is still needed to test full native import of the exact downloadable file without other BetterTouchTool presets present. The native validation variant used separate IDs and left global automation and gesture triggers out so it could run alongside the existing configuration.

Intel hardware, additional macOS and BetterTouchTool versions, physical Shift and Touch Bar swipe events, clock tap actions, docking and Bluetooth, sleep and wake, and real charging or battery threshold transitions remain unverified. Full fish-species progression and live timing of every seasonal effect were not exercised individually. A future portable release is needed for a full version-to-version upgrade and rollback test. Task completion was confirmed through the wrapper output. Native Finder transfers, browser downloads, and Screenshot & Edit completion still have no automatic integration.

## Local Git and release

Version 1.0.0 is tagged locally. The `development` branch contains the complete sanitized source, build tools, and tests. The local `main` branch contains the preset, README, and native preview. The release folder also contains the SHA-256 file, notes, and an animated preview built from the shipped artwork. No changes were pushed or published. There was no existing license. MIT is proposed pending approval.

## Backups and restoration

Both ZIPs were checked before testing. They remain in the **Backups** directory of the existing BetterTouchTool Dashboard installation.

- **BetterTouchTool_Backup_2026-12-17_214241.zip** holds the BetterTouchTool configuration and preferences.
- **TouchBar Living before portable refactor.zip** holds the installed dashboard, resources, local state, and a complete copy of the source checkout with its Git index.

To switch back after a future portable install, disable the portable preset and re-enable the previous dashboard and app-controls presets in BetterTouchTool. If dashboard files need restoration, extract the project backup to a separate folder, then restore the affected portion to its original location. If BetterTouchTool configuration itself needs restoration, quit the app and archive its current settings before restoring the app-specific files from the configuration ZIP. Restore the source checkout to a separate directory first if you need the original staged changes.
