# Contextual App Controls

Hold either Shift key for about 250 ms to open the current app’s controls. Tap multiple buttons while Shift stays down. Release Shift to return to the previous Touch Bar view. Use **More** to page through the profile and **Windows** for tiling. The first panel uses the installed application icon when macOS supplies one.

System Monitor remains the default. The extension installs as a separate **Touch Bar Context Controls** preset so that it can be disabled independently. The group is hidden in normal use. It requires BetterTouchTool and the regular Touch Bar Living preset. It uses BetterTouchTool’s passive key sequences and existing accessibility access. No socket server, keyboard remapper, launch agent, or permission change is part of the installation.

## Profiles

| Profile | Availability |
| --- | --- |
| Brave, Chrome, Safari | Browser shortcuts and URL copy. Safari’s Inspector appears when its Develop menu supplies it. |
| Finder | File actions depend on Finder’s menus and selection. **Terminal Here** appears when the corresponding Finder service is available. |
| VS Code | Uses default macOS shortcuts. The Markdown control checks the active window’s filename extension in memory and never reads document contents. |
| Terminal and iTerm2 | Native terminal shortcuts. Apple Terminal offers its supported split direction. iTerm2 adds both directions when installed. |
| VMware Fusion | Uses enabled VMware host menu items. The Ctrl–Alt–Delete menu action requires a second confirmation tap. |
| Obsidian | Uses enabled menus, preserving custom hotkeys. Assign a local shortcut or named trigger for plugin commands your version exposes only in the command palette. |
| ChatGPT and Codex | Separate bundle entries. The currently installed combined desktop app registers as `com.openai.codex` and uses shared commands. The legacy `com.openai.chat` profile is separate. Chat search can use a custom shortcut when you configure one. |
| WhatsApp | Uses available chat and attachment menus. The emoji picker uses the macOS shortcut. |
| Teams and Zoom | Version-dependent meeting controls. Mic and camera state is shown where the app exposes distinct enabled menu commands. The Share button appears only for a picker menu. Leaving requires a second tap while the same meeting app is frontmost. |
| Outlook and Mail | Compose, reply, forward, archive, inbox and available message actions. |
| Excel and Word | Desktop shortcuts and available document menus. Word’s PDF control appears when there is a specific Export as PDF menu. |
| Preview | Its menus determine available zoom and page controls. |
| Music, Spotify and VLC | Uses each app’s native menu, with playback state where Play and Pause are exposed separately. Seek, rate, shuffle, repeat and mute depend on the player’s menus. |
| System Settings | Opens settings panes. |
| Global fallback | Mission Control, Desktop, Clipboard Manager, Screenshot & Edit, Lock, dark mode, Focus, timed Prevent Sleep, AirDrop, Downloads, Terminal, and Activity Monitor. |

iTerm2, Teams, Zoom, Outlook, Excel, Word, Spotify and VLC were not found on the test Mac. Their profiles are templates. A control behind an unavailable, disabled or differently localized menu is omitted. Basic keyboard bindings can differ on customized or localized installations. When no profile controls are exposed, the global actions fill the panel.

The window panel uses BetterTouchTool’s window actions. **70/30** assigns the front window the left 70% of the work area, and **30/70** assigns it the right 70%. The remaining space is available for another window. Monitor-specific controls appear when the dashboard samples an external display. Your existing tiling shortcuts and gestures stay in their original presets.

## Customize

Edit `contextual-controls.json` alongside the preset. The dashboard reads the local settings again after a short cache interval. `contextual-controls.default.json` contains the complete public defaults. Values in the local file override the defaults.

- Set `enabled` to `false` to turn off hold activation. You can also disable the separate contextual preset in BetterTouchTool.
- Choose `modifier` from `shift`, `command`, `option`, `control`, and `fn`. Choose a physical `side` of `left`, `right`, or `both`. Fn has a single configured key code.
- `delayMs` sets the initial hold interval. Keep `suppressWhileTyping` enabled to cancel pending activation when the pressed-key sample contains other keys or modifiers.
- Set `exclusions` to bundle IDs and `fallback` to the ID of a profile or `null`. Change `windowManagement` or replace the `windowButtons` array to customize the secondary pane.
- A row contains a display label, an SF Symbol, an action, and optional metadata. Order the rows to place favorite controls first. Set the optional fourth field to `{"hidden": true}` to omit a control. A profile’s edited `buttons` array replaces its default array.
- Use `{"key":"cmd+shift+p"}` for a shortcut, `{"named":"Existing BTT trigger"}` for an existing named trigger, and `{"menu":["File;Example…"]}` for an enabled menu action. Named triggers execute their existing behavior and must already handle held modifiers appropriately.

This example adds a profile without changing the engine.

```json
{
  "profiles": {
    "com.example.Editor": {
      "name": "Editor",
      "icon": "doc.text",
      "accent": "132, 197, 255, 255",
      "buttons": [
        ["Find", "magnifyingglass", {"key": "cmd+f"}],
        ["Outline", "list.bullet", {"named": "Editor · Show Outline"}]
      ]
    }
  }
}
```

Use a bundle identifier, rather than an application’s display name, as the profile key. The standard build generates icons for locally installed, named profiles. Other apps use an SF Symbol. Remove or disable the contextual preset before moving the dashboard folder because the scripts refer to the build destination.

## Validation and limits

The real BetterTouchTool display rendered Brave, Finder, Terminal, VS Code, the installed ChatGPT/Codex bundle, and Windows. A temporary contextual preview opened over World Clock and restored all seven clock widgets after closing. System Monitor then resumed with all six metrics. After a normal BetterTouchTool quit and relaunch, the Terminal preview still opened and returned to System Monitor. The before/after spot sample medians were 8.75% and 7.15% CPU and 192.9 and 197.0 MiB resident memory. The eight-sample windows had different app activity and do not establish a CPU or battery improvement.

Isolated tests covered both modifier sides, aborting a brief hold or competing shortcut, app switching and stale button rejection, explicit shortcut flags, multiple taps, two-tap confirmation, monitor filtering, World Clock restoration and disabling the feature. The native keyboard triggers imported with key sequence records. Regular keys are sampled briefly during the hold delay, so an exceptionally short key press between samples can escape the cancellation check. No pressed-key state is written to a file.

The computer-control interface could not hold an isolated hardware Shift key. Live validation still requires holding each Shift key, tapping **New Tab** in a disposable Brave window, repeating it with Shift held, then releasing Shift. Check that a new blank tab appears instead of a previously closed tab. Test with the external keyboard if used. Physical swipes while the panel is open, app switching during a physical hold, hardware reconnects, live meeting action states, and app-specific bindings remain device or app checks.

The mini-panels retain a clock for the overlay and temporarily buffer the regular sampler output while open. The scene timer stays paused, and the dashboard can replay relevant recent notices and completions on return. Very long sessions may age out older events. No app document contents, browser history, terminal history, chat contents, or clipboard contents are read for context.

## Disable and restore

For immediate rollback, edit `contextual-controls.json` and set `enabled` to `false`, or disable **Touch Bar Context Controls** in BetterTouchTool’s presets menu. To remove integration changes too, import the earlier System Monitor preset from the accompanying dashboard backup. The separate contextual preset can be removed without removing World Clock, gestures or the dashboard.

On the test Mac, the verified files are in the dashboard’s **Backups** folder. `Touch Bar dashboard before contextual controls.zip` contains the pre-change scripts, artwork, state, and dashboard preset. `BetterTouchTool_Backup_2026-12-17_170259.zip` is the full app backup, which can be imported through **BetterTouchTool → Help → Import FULL BetterTouchTool Backup From Zip File**. Full restore replaces the BTT configuration and restores its clipboard history from that backup.

## References

- [BetterTouchTool passive key sequences](https://docs.folivora.ai/docs/keyboard-shortcuts/key-sequences/)
- [BetterTouchTool action API](https://docs.folivora.ai/docs/actions/action-definitions/)
- [Brave keyboard shortcuts](https://support.brave.app/hc/en-us/articles/360032272171-What-keyboard-shortcuts-can-I-use-in-Brave)
- [Apple Terminal keyboard shortcuts](https://support.apple.com/guide/terminal/keyboard-shortcuts-trmlshtcts/mac)
- [VS Code keyboard shortcuts](https://code.visualstudio.com/docs/configure/keybindings)
- [Obsidian hotkeys](https://obsidian.md/help/hotkeys)
- [ChatGPT and Codex desktop commands](https://learn.chatgpt.com/docs/reference/commands)
- [Teams keyboard shortcuts](https://support.microsoft.com/en-us/accessibility/teams/keyboard-shortcuts-for-microsoft-teams)
- [Zoom keyboard shortcuts](https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0067050)
