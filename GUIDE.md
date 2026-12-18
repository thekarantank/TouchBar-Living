# Touch Bar Living

Hold **Next Scene**, then tap **Living** for Pet Care, Aquarium, Tasks, Discoveries, and Settings. The picker closes after 15 seconds, and the Living menus close after 20 seconds. Long-press the artwork to toggle the pin. Double-tap it to choose a different scene. A regular tap reacts to the active scene, dismisses a notification, opens a mounted drive in Finder, or cycles active tasks, depending on what's visible.

## Daily use

- **Pets**. Tap Pixel Cat or Pixel Dog for its existing reaction and a little experience. In **Pet Care**, select **Cat** or **Dog**, then choose **Feed**, **Pet**, **Play**, **Treat**, **Ball**, **Sleep**, **Wake**, **Stats**, **Style**, or **Name**. Care and milestones are local. **Style** cycles earned accessories and the alternate coat. More accessories become available every two levels. **Name** opens the settings file. Inactivity doesn't reduce progress.
- **Aquarium**. Tap the Aquarium to feed at the center. Once enabled, progression adds another group of three species after every five qualifying feedings, up to 12 species. The **Fish List** or **Collection** control shows the newest group. **Species** cycles through unlocked groups. **Theme**, **Decor**, **Bubbles**, and **Names** adjust the tank. Fish names are indexed 0 through 11 in the order in `living-catalog.json`. The tank shares the monitor's bandwidth data.
- **Discoveries**. **Living → Discoveries** shows the number of rare events seen and a compact list. There are 15 rare events and 16 time or seasonal effects. Time is counted while the normal dashboard can be used. Tasks and notifications have priority. Seasonal dates use Toronto by default. The stored Diwali date of October 29, 2027 comes from the [Indian Institute of Remote Sensing holiday calendar](https://www.iirs.gov.in/holidaycalender). Add later verified dates to the settings file.
- **Tasks**. Wrap the command you want to track. **Next Task** or a tap cycles jobs. **Task View** hides or shows ongoing progress. Results remain eligible while ongoing progress is hidden.

## What can trigger a card

| Source | Behavior |
| --- | --- |
| Battery and charger | Reads macOS power-source state, charging status, and percentage. The full and low-battery cards are based on sampled crossings. Charge wattage is unavailable from the integration. |
| Bluetooth | Uses connected devices exposed by the paired-device API. Displays names when supplied by macOS. The source may omit some Bluetooth LE devices and battery levels. |
| Storage | Detects visible local volumes mounted under `/Volumes`. Mount cards show available space if reported and open the drive in Finder on tap. Removal cards report the volume disappearing. |
| Network | Debounces the primary route for several seconds so a handoff is less likely to look like a disconnect. Shows Wi-Fi or Ethernet and an SSID only if already exposed. A missing route is labeled as a path outage. |
| Lock, unlock and displays | Uses BTT's lock/unlock events and Core Graphics' external-display count. The greeting uses the configured name and local time. |
| Tasks and downloads | Observes only a command started with the wrapper. Download completion is available via the `download` wrapper. A file name, size, and Finder destination would require a supported per-download integration. |
| Screenshot | Includes a camera card for isolated previews. The current BTT Screenshot & Edit action and its triggers are preserved. The action's supported interface doesn't supply a confirmed completion signal to this dashboard. |

External-drive removal cannot be reliably classified as a successful eject or an unplug from a volume snapshot. Network path checks don't prove that the wider Internet is reachable. Native browser downloads and Finder transfers lack an active integration. No permissions were changed. Physical touches, swipes, press-and-hold gestures, finger position, and real sleep/wake or docking transitions need hardware verification. The aquarium uses center feeding because the configured BTT widget exposes a tap without coordinates. Pet behavior uses existing public aggregate system readings, and weather, individual fish lifetimes, and full autonomous pet movement are outside the implementation.

## Configure

Open **Living → Settings** or edit `~/Documents/BetterTouchTool Dashboard/living-config.json`. The dashboard checks for new values about every five seconds while System Monitor is visible. An invalid edit leaves the last valid configuration active.

| Setting | Effect |
| --- | --- |
| `notifications`, `categories` | Disable all cards or just power, battery, Bluetooth, storage, network, screenshot, download, unlock, or display cards. |
| `durations` | Set card timing in seconds. |
| `pet`, `petProgression`, `crossScenePets` | Toggle pet features, experience, and occasional appearances in other scenes. |
| `petNames` | Set `cat` and `dog` display names. |
| `seasonal`, `rareEvents`, `rarity` | Toggle occasional effects and adjust active-time cooldown and five rarity weights. |
| `birthday`, `diwaliDates` | Enter a month and day as `MM-DD` for the birthday. Fill verified Diwali dates as `YYYY-MM-DD`. |
| `timezone`, `greetingName` | Choose the local-hours rules and unlock greeting. |
| `aquarium`, `aquariumProgression`, `networkBubbles`, `fishNames` | Enable the expanded Aquarium, progression, network cues, and individual fish labels. |
| `tasks`, `integrations` | Disable task cards or a specific wrapper category. |
| `batterySaver`, `sceneFPS`, `overlayFPS` | Tune the effective animation frame rate. The native BTT widget otherwise ticks about every 220 ms. |
| `preferredScene`, `sceneRotationMinutes` | Select a starting scene by its ID in `scenes.json`, and set the rotation interval. A saved pin takes precedence. |

## Opt-in task commands

Run from your project directory. A wrapped process keeps its usual exit status. The installed helper records the task category, status, timestamps and supported progress counters. It keeps no command arguments, credentials, transfer destinations, or terminal logs.

```bash
BTT="$HOME/Documents/BetterTouchTool Dashboard/btt-living.py"
"$BTT" run git -- git clone --progress <repository>
"$BTT" run brew -- brew upgrade <formula>
"$BTT" run docker -- docker pull <image>
"$BTT" run ollama -- ollama pull <model>
"$BTT" run pip -- python3 -m pip install <package>
"$BTT" run npm -- npm install <package>
"$BTT" run zip -- unzip <archive>
"$BTT" run video -- ffmpeg -i <input> <output>
"$BTT" run heic -- sips -s format jpeg <input> --out <output>
"$BTT" run compile -- swift build
```

Also supported are `download`, `finder` and `convert` for commands you select. Git, Docker and Ollama display a percentage for identifiable stages or layers when the command reports one. Download accepts an explicit percentage line from a wrapped tool. Other operations use an indeterminate activity card. The dashboard never sends cancellation signals to jobs.

## Preview and test

Open `preview.html` for local playback of the installed sprites. Open `living.png` for a contact sheet using the same artwork and rendered card styles.

```bash
BTT="$HOME/Documents/BetterTouchTool Dashboard/btt-living.py"
"$BTT" preview egg list
"$BTT" preview egg ufo
"$BTT" preview notice list
"$BTT" preview notice low
"$BTT" sample git
"$BTT" run zip -- /bin/sleep 6
```

Keep System Monitor visible when running a Touch Bar preview. It displays briefly and leaves the discovery log untouched. The sample Git progress is generated for testing. The sleep example exercises a real wrapper at indeterminate progress without changing files.

## Local state and restoration

`Living Data/state.json` contains versioned pet, aquarium and discovery state. The helper uses atomic writes and falls back to `state.previous.json` when the primary file is unreadable. The first state files are created when data changes. Recent rendered cards and task records are kept in private local folders. There is no installed daemon or shell startup change. The existing metric polling schedule launches the sampler, which collects the extra context within the same invocation. Art is pre-rendered, with short-lived text images generated for status cards.


## Contextual App Controls

See [Contextual App Controls](CONTEXTUAL-CONTROLS.md) for the Shift overlay, custom profiles, and rollback.
