# TouchBar Living

Live system readings, interactive pixel art, virtual pets, and app controls for the MacBook Touch Bar.

[**Download the latest release**](https://github.com/thekarantank/TouchBar-Living/releases/latest) · [Development source](https://github.com/thekarantank/TouchBar-Living/tree/development)

![TouchBar Living dashboard, World Clock, pixel-art gallery and application controls](Preview.png)

[Watch three of the scenes in motion](https://github.com/thekarantank/TouchBar-Living/releases/latest/download/Scene-Demo.gif).

## Install

1. Install [BetterTouchTool](https://folivora.ai/downloads/) and finish its normal permissions setup.
2. Download **TouchBar-Living.bttpreset** from the release page and double-click it. Confirm the import and enable **TouchBar Living** if needed.
3. If the dashboard is hidden, tap BetterTouchTool’s Control Strip icon. On the first launch, System Monitor shows progress as the bundled artwork unpacks. This took 37 seconds on the tested Mac.

Tested on an Apple Silicon MacBook Pro with a physical Touch Bar, macOS 15.8.3 and BetterTouchTool 6.1230. Compatible Intel MacBooks with a physical Touch Bar and the same macOS components are expected to work, pending hardware testing. The preset uses Ruby, Perl and JavaScript for Automation included in the tested macOS installation. There are no separate end-user build tools.

If you used the earlier source install, disable **Touch Bar System Monitor** and **Touch Bar Context Controls** before activating the portable preset. If your original World Clock and Touch Bar swipes were installed separately in **Default**, disable only those duplicates. **Living → About → Import Old Data** can copy your old settings, pin and progression after a second confirmation tap.

## Controls

| Input | Action |
| --- | --- |
| Clock icon | Open World Clock. Tap **Back** to return. |
| Tap the artwork | Interact with a scene, feed fish, dismiss a card or cycle tasks. |
| Double-tap the artwork | Pick a random scene. |
| Hold the artwork | Pin or unpin the current scene. |
| Tap **Next Scene** | Advance in the rotation. |
| Hold **Next Scene** | Open the picker and **Living** menus. |
| Hold Shift | Open controls for the active app. **More** shows extra controls. **Windows** opens tiling. |
| Two- or three-finger swipe | Adjust volume or brightness, respectively. |

Six widgets show CPU, memory, battery, download, upload, and storage. World Clock includes seven time zones. Sixteen scenes rotate every ten visible minutes, from Train and Aquarium to Data Packets and Thunderstorm. Care for Pixel Cat and Pixel Dog, unlock the aquarium’s 12 species, and discover rare or seasonal effects.

## Configure and troubleshoot

Open **Living → Settings** for preferences or **Living → About → Data Folder** for clock zones, app controls and saved state. The setup uses sensible defaults. If it’s interrupted, choose **About → Repair**. If the Touch Bar is blank, check that BetterTouchTool’s native Touch Bar and the preset are enabled.

The preset reports the Mac’s network path. Native browser downloads, Finder transfers and Screenshot & Edit completion have no live event integration. Opt-in tasks use the [local task wrapper](https://github.com/thekarantank/TouchBar-Living/blob/development/PORTABLE-GUIDE.md). Available application controls vary with app menus. Physical Shift holds, Intel compatibility and app-specific shortcuts need additional hardware checks.

## Update and uninstall

**Living → About → Check for Updates** opens GitHub Releases. Import a newer preset and replace the previous portable copy when prompted. Preferences and progression are kept separately.

Disable or delete **TouchBar Living** in BetterTouchTool to stop using it. In Finder, move **Resources** and **Cache** out of `~/Library/Application Support/TouchBar-Living/` to reclaim space. Keep **Configuration** and **State** to use your progress again. See the [portable guide](https://github.com/thekarantank/TouchBar-Living/blob/development/PORTABLE-GUIDE.md) for migration and rollback.

## Privacy and credits

Setup uses the downloaded file and operates offline. The preset ships no compiled third-party executable and keeps settings and progression on the Mac. It stores no keystrokes, messages, document contents, or terminal history.

Created by **Karan Tank** for [BetterTouchTool](https://folivora.ai/).
