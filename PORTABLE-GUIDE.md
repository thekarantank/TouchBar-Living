# Portable preset guide

Double-click `TouchBar-Living.bttpreset`, approve BetterTouchTool’s import, then display the BTT Touch Bar. The preset uses built-in macOS Ruby, Perl and JavaScript for Automation on the tested Mac. Only the development build requires Python or Node.

## First run and preferences

The preset creates `~/Library/Application Support/TouchBar-Living/` with versioned resources, configuration, state, and a disposable cache. The CPU tile shows setup progress. The bundled artwork is verified before unpacking. If setup is interrupted or a file goes missing, choose **Living → About → Repair**. Repair preserves a copy of corrupt JSON before restoring a default. The state loader also attempts the previous valid copy.

**Living → Settings** opens `Configuration/living-config.json`. It controls scene timing, notification categories, pet names, the greeting, rare events, aquarium options, and frame rates. Birthday and personal greeting start empty. The seven clocks are configured in `Configuration/world-clocks.json`; each row holds a display label, timezone ID, and symbol. Set Shift options and application profiles in `Configuration/contextual-controls.json`. See the [context controls guide](CONTEXTUAL-CONTROLS.md).

## Opt-in task and preview commands

**Living → About → Data Folder** opens the folder containing the versioned task wrapper. It changes no shell startup settings.

```sh
TASKS="$HOME/Library/Application Support/TouchBar-Living/Resources/1.0.0/runtime/tasks"
"$TASKS" run zip -- /bin/sleep 6
"$TASKS" run git -- git status
"$TASKS" preview egg list
"$TASKS" preview egg ufo
"$TASKS" preview notice low
```

Measured percentages appear for supported stages when reported by the command. The wrapper displays other commands indeterminately and keeps no command arguments or transcripts. The sample and preview modes are isolated from discoveries.

## Compatibility and limits

Tested on an Apple Silicon MacBook Pro with a physical Touch Bar, macOS 15.8.3, and BetterTouchTool 6.1230. Intel and other macOS or BetterTouchTool versions need hardware checks. The bundled runtime keeps the same shared kernel readings. A network path is distinct from verified Internet reachability. Bluetooth details are best effort and do not block the other samples. Native browser or Finder transfers and Screenshot & Edit completion have no automatic integration. App-specific menu availability, physical Shift holds and sleep or wake need testing on the target device. The public preset assumes BetterTouchTool’s normal native Touch Bar has been enabled.

## Updates, migration and removal

Import a newer portable preset with the same identifier and choose to replace the existing copy when asked. Version resources are separate from preferences and progression. You can import the previous portable file to roll back.

For an earlier Documents-folder install, first back it up. Disable its dashboard and contextual presets before enabling the portable version. From **About**, tap **Import Old Data** twice to explicitly copy earlier settings, context preferences, progression, and the pin. This action saves any overwritten portable settings under `State/Before legacy import-…`. The old installation is never required by the portable runtime.

To remove, disable or delete **TouchBar Living** in BetterTouchTool. In Finder move **Resources** and **Cache** to Trash if you want to reclaim storage. Keep **Configuration** and **State** to use the same preferences and progression later. Permanent deletion of those folders is a separate manual action. Enable your old dashboard presets separately if you want to return to them.
