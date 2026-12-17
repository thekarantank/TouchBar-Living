async function localTouchBarMonitor_deluxe() {
    const ids = %SCENE_IDS%;
    const sceneDuration = %SCENE_DURATION%;
    const doubleTapWindow = 420;
    const variable = name => ({variable_name: "LocalTouchBarMonitor." + name});
    const root = %DASHBOARD%;
    const state = globalThis.localTouchBarDeluxe ??= {
        selected: 0, age: 0, clock: 0, lastTick: null, pendingTap: null,
        reactionAt: -Infinity, suppressUntil: 0, busy: false, drawing: "",
        history: [0], announced: -1, pin: null, telemetryAt: -Infinity,
        cpu: 0, down: 0, up: 0, idle: 0, powered: false, phase: 1,
        cat: {x: 15, direction: 1, restUntil: 0},
    };

    %LIVING%

    function select(index) {
        state.selected = index;
        state.age = 0;
        state.reactionAt = -Infinity;
        state.pendingTap = null;
        state.telemetryAt = -Infinity;
        state.history = [...state.history.filter(item => item !== index), index].slice(-8);
    }

    function randomScene() {
        const options = ids.map((_, index) => index).filter(index => !state.history.includes(index));
        return options[Math.floor(Math.random() * options.length)];
    }

    async function take(name) {
        const key = variable(name);
        const value = Number(await get_number_variable(key)) || 0;
        if (value) await set_number_variable({...key, to: 0});
        return value;
    }

    function activityLevel(reading) {
        try {
            const match = JSON.parse(reading).text.match(/^(\d+(?:\.\d+)?) (KB|MB)\/s$/);
            if (!match) return 0;
            const kilobytes = Number(match[1]) * (match[2] === "MB" ? 1000 : 1);
            return kilobytes >= 350 ? 2 : kilobytes >= 10 ? 1 : 0;
        } catch (_) {
            return 0;
        }
    }

    function cpuLevel(reading) {
        try {
            const match = JSON.parse(reading).text.match(/^CPU (\d+)%$/);
            return match ? Number(match[1]) : 0;
        } catch (_) {
            return 0;
        }
    }

    function torontoPhase(now) {
        const hour = Number(new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23",
        }).format(new Date(now)));
        return hour < 5 || hour >= 20 ? 3 : hour < 8 ? 0 : hour < 17 ? 1 : 2;
    }

    async function updateTelemetry(scene, now) {
        if (state.telemetryClock - state.telemetryAt < 1150) return;
        state.telemetryAt = state.telemetryClock;
        state.powered = Number(await get_number_variable(variable("catPowered"))) === 1;
        if (["matrix", "ecg", "storm", "cat", "dog"].includes(scene)) {
            state.cpu = cpuLevel(await get_string_variable(variable("cpu")));
        }
        if (["packets","comets","aquarium"].includes(scene)) {
            state.down = activityLevel(await get_string_variable(variable("download")));
            state.up = activityLevel(await get_string_variable(variable("upload")));
        }
        if (scene === "dog" || scene === "cat") {
            state.idle = Number(await get_number_variable({variable_name: "BTTIdleTime"})) || 0;
        }
        if (scene === "mountain") state.phase = torontoPhase(now);
    }

    function catImage(elapsed, reacting) {
        const cat = state.cat;
        const left = 6;
        const right = 84;
        const alert = state.cpu >= 50;
        let pose = "walk";
        if (reacting) {
            pose = "heart";
        } else if (runtime.config.pet && runtime.saved?.pets?.cat.sleeping) {
            pose = "nap";
        } else if (state.clock < cat.restUntil) {
            pose = alert ? "look" : "nap";
        } else if (elapsed > 0) {
            const next = cat.x + cat.direction * elapsed / 1000 * (alert ? 26 : 17);
            cat.x = Math.max(left, Math.min(right, next));
            if (next <= left || next >= right) {
                cat.direction *= -1;
                cat.restUntil = state.clock + (alert ? 550 : 1100);
                pose = alert ? "look" : "nap";
            }
        }
        const x = pose === "nap" || pose === "look"
            ? (cat.x < (left + right)/2 ? left : right)
            : Math.round((cat.x - left) / 3) * 3 + left;
        const face = pose === "walk" ? (cat.direction > 0 ? "-right" : "-left") : "";
        return "Pixel Cat/Wide Walk Frames/" + pose + "-" + x + face + (state.powered ? "-power" : "") + ".png";
    }

    function framePath(scene, elapsed) {
        const old = "Wide Scene Frames/";
        const art = "Deluxe Scene Frames/";
        const reactionAge = state.clock - state.reactionAt;
        const shortHit = reactionAge < 1800;
        const rocket = Math.floor(reactionAge / 220);
        const rate=1000/clamp(runtime.config.sceneFPS,1,5,4.5);
        const lowPower=runtime.config.batterySaver && !state.powered && state.selected>=6;
        const frameTime = lowPower ? Math.max(310,rate) : rate;
        const seq = Math.floor(state.age / frameTime);
        const frame = seq % 64;
        const hit = Math.floor(reactionAge / 220);
        const intensity = state.cpu >= 70 ? 2 : state.cpu >= 35 ? 1 : 0;
        let suffix = "";

        switch (scene) {
        case "train":
            return old + scene + "/" + (seq % 128) + "-" + Number(shortHit) + ".png";
        case "aquarium":
            return livingScene(scene,Date.now()) || old + scene + "/" + frame + "-" + Number(shortHit) + ".png";
        case "night":
            return old + scene + "/" + frame + "-" + Number(shortHit) + ".png";
        case "space":
            return old + "space/" + (rocket < 9 ? "rocket-" + rocket : frame) + ".png";
        case "comets": {
            const down = Math.min(2, state.down + Number(shortHit));
            const up = Math.min(2, state.up + Number(shortHit));
            return old + "comets/" + frame + "-" + down + "-" + up + ".png";
        }
        case "cat":
            return catImage(elapsed, shortHit);
        case "matrix":
        case "ecg":
        case "storm":
            suffix = hit < 16 ? hit + "-hit" : frame + "-" + intensity;
            break;
        case "cyber":
        case "solar":
        case "equalizer":
            suffix = hit < 16 ? hit + "-hit" : String(frame);
            break;
        case "dino":
            suffix = hit < 16 ? hit + (seq % 128 >= 64 ? "-night" : "-day") : String(seq % 128);
            break;
        case "packets":
            suffix = hit < 16 ? hit + "-hit" : frame + "-" + state.down + "-" + state.up;
            break;
        case "mountain":
            suffix = hit < 16 ? hit + "-" + state.phase + "-hit" : frame + "-" + state.phase;
            break;
        case "dog": {
            const play = Math.floor(state.age / 11000) % 4 === 2;
            const mood = play ? "play" : state.powered ? "run" : "walk";
            suffix = hit < 16 ? hit + "-hit" : (state.idle >= 120 || (runtime.config.pet && runtime.saved?.pets?.dog.sleeping)) ? (seq % 32) + "-sleep" : frame + "-" + mood;
            break;
        }
        }
        return art + scene + "/" + suffix + ".png";
    }

    if (state.busy) return state.drawing;
    state.busy = true;
    try {
        const group = await get_active_touch_bar_group();
        if (group || Number(await get_number_variable({variable_name: "BTTTouchBarVisible"})) !== 1) {
            state.lastTick = null;
            state.pendingTap = null;
            return state.drawing;
        }
        const now = Date.now();
        const gap = now - (state.lastTick ?? now);
        const validGap = gap >= 0 && gap <= 1000;
        if (!validGap) state.pendingTap = null;
        const elapsed = validGap ? gap : 0;
        state.lastTick = now;
        const settings=config(now);
        if (state.pin === null) {
            const saved = Number(await get_number_variable(variable("pinnedScene"))) || 0;
            state.pin = Number.isInteger(saved) && saved > 0 && saved <= ids.length;
            if (state.pin) select(saved - 1);
            else if (ids.includes(settings.preferredScene)) select(ids.indexOf(settings.preferredScene));
        }

        let singleTap = false;
        const command = await take("sceneCommand");
        const tap = await take("sceneTap");
        const pin = command === -1;
        if (command === 99 || (command >= 1 && command <= ids.length)) {
            runtime.current = null;
            select(command === 99 ? randomScene() : command - 1);
            state.suppressUntil = now;
        } else if (pin) {
            state.pin = !state.pin;
            state.pendingTap = null;
            state.reactionAt = -Infinity;
            state.suppressUntil = now + 600;
            const hud = {BTTActionHUDTitle: state.pin ? "Scene pinned" : "Scene unpinned",
                         BTTActionHUDDuration: 1.2, BTTActionHUDPosition: 2};
            trigger_action({json: JSON.stringify({
                BTTPredefinedActionType: 254, BTTHUDActionConfiguration: JSON.stringify(hud),
            }), wait_for_reply: false});
            if (!state.pin) state.age = 0;
        } else if (command === -2) {
            runtime.current = null;
            select((state.selected + 1) % ids.length);
        } else if (command === 98) {
            state.pendingTap = null;
        } else if (now >= state.suppressUntil) {
            if (tap === 2) {
                runtime.current = null;
                select(randomScene());
            } else if (tap === 1) {
                state.pendingTap = now;
            } else if (state.pendingTap !== null && now - state.pendingTap >= doubleTapWindow) {
                singleTap = true;
                if (!runtime.current && (!runtime.taskRows.length || runtime.minimized)) state.reactionAt = state.clock;
                state.pendingTap = null;
            }
        }

        const livingCommand=await take("livingCommand");
        const scene = ids[state.selected];
        state.telemetryClock = (state.telemetryClock || 0) + elapsed;
        await updateTelemetry(scene, now);
        const overlay = await livingDisplay(now,elapsed,scene,singleTap,state.pendingTap!==null,livingCommand);
        const sceneElapsed = overlay || runtime.screenLocked || state.layer ? 0 : elapsed;
        if(!overlay && !runtime.screenLocked) {
            state.clock += sceneElapsed;
            state.age += sceneElapsed;
            const rotation = clamp(settings.sceneRotationMinutes,0.01,1440,sceneDuration/60000)*60000;
            if (!state.pin && state.age>=rotation && state.pendingTap===null) select((state.selected+1)%ids.length);
        }
        state.layer = Boolean(overlay) || runtime.screenLocked;
        if (state.announced !== state.selected || pin) {
            state.announced = state.selected;
            await set_number_variable({...variable("sceneActive"), to: state.selected + 1});
            if (state.pin || pin) {
                await set_persistent_number_variable({...variable("pinnedScene"), to: state.pin ? state.selected + 1 : 0});
            }
        }
        const currentScene=ids[state.selected];
        let frame = overlay ? null : framePath(currentScene,sceneElapsed);
        const accessory=runtime.config.pet ? runtime.saved?.pets[currentScene]?.accessory : 0;
        if (frame && accessory>0) {
            frame="Living Frames/pet-styles/"+(state.pin?"pinned":"plain")+"/"+currentScene+"/"+accessory+"/"+frame.split("/").pop();
        }
        const path = overlay || root + (state.pin && !frame.startsWith("Living Frames/") ? "/Pinned Scene Frames/" : "/") + frame;
        state.drawing = JSON.stringify({text: "", icon_path: path});
        return state.drawing;
    } finally {
        state.busy = false;
    }
}
