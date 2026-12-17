# Touch Bar Living

I wanted to see what my Mac was doing without keeping Activity Monitor open. Then I added a cat that walks faster when the CPU gets busy.

Touch Bar Living puts CPU, memory pressure, battery, network traffic and free disk space beside a rotating strip of interactive pixel art. It runs on a MacBook Pro with a physical Touch Bar and [BetterTouchTool](https://folivora.ai/).

![Sixteen interactive scenes, from the steam train to the thunderstorm](scenes.png)

## Try it

- **Tap the artwork** to feed the fish, launch a rocket or interact with the current scene.
- **Double-tap** to shuffle. **Hold** to pin the scene past its ten-minute rotation.
- **Hold Next Scene → Living** for pet care, aquarium settings, tasks and discoveries.

![Pet care, aquarium, system cards and seasonal artwork](living.png)

## Build on macOS

This is a source release. You need BetterTouchTool, Apple Command Line Tools with Swift, Python 3.10+ and Node.js 22 or newer. Back up your BTT presets first. If you already have a BetterTouchTool Dashboard folder, keep it intact and review the paths before installing.

For a fresh installation, use the exact folder below. The preset builder writes the destination into the widget scripts.

```bash
git clone https://github.com/thekarantank/TouchBar-Living.git "$HOME/Documents/BetterTouchTool Dashboard" &&
cd "$HOME/Documents/BetterTouchTool Dashboard" &&
bash build.sh &&
open "Touch Bar System Monitor.bttpreset"
```

Confirm the import in BetterTouchTool and enable the preset and Touch Bar support. Keep the folder in place. The build generates the sprites, compiles the Swift sampler, and creates a local settings file. Open `preview.html` after building to see the artwork in a browser.

## What stays local

Edit `living-config.json` to change greetings, pet names, notification categories and rotation timing. Pet care, fish and discoveries persist in `Living Data/`. Both are excluded from Git. The preset contains the dashboard only. My personal World Clock page and global shortcuts are separate.

Task cards track commands you explicitly start with the wrapper. Browser downloads and Finder transfers are not monitored automatically. Network alerts reflect the local route. Bluetooth detail varies by device.

See the [user guide](GUIDE.md) for commands, settings and event limitations. To uninstall, disable or remove the **Touch Bar System Monitor** preset in BTT before moving the folder. Keep a copy of your local settings and Living Data if you want to restore progress.
