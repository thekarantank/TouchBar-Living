const prefix = "LocalTouchBarMonitor.";
const colors = {
    neutral: "159, 167, 178, 255",
    green: "91, 222, 133, 255",
    orange: "255, 177, 86, 255",
    red: "255, 108, 113, 255",
    cyan: "92, 217, 249, 255",
    purple: "207, 158, 255, 255",
};
const placeholders = {
    cpu: "CPU —", memory: "RAM —", battery: "—%", download: "—", upload: "—", storage: "— GB",
};

function style(text, tone = "neutral", symbol) {
    const result = {text, font_color: colors[tone]};
    if (symbol) result.sf_symbol_name = symbol;
    return JSON.stringify(result);
}

function lowIsBad(percent, good, warning) {
    return percent > good ? "green" : percent >= warning ? "orange" : "red";
}

function cpuUsage(sample, previous) {
    if (!sample.cpu || !previous.cpu) return null;
    const ticks = sample.cpu.map((value, index) => (value - previous.cpu[index]) >>> 0);
    const total = ticks.reduce((sum, count) => sum + count, 0);
    return total > 0 ? 100 * (total - ticks[2]) / total : null;
}

function cpuReading(percent) {
    if (percent === null) return style(placeholders.cpu);
    return style("CPU " + Math.round(percent) + "%", percent < 50 ? "green" : percent <= 80 ? "orange" : "red");
}

function networkReading(sample, previous, direction, elapsed) {
    if (!sample.network || !previous.network || sample.network.interface !== previous.network.interface) {
        return style(placeholders[direction]);
    }
    const key = direction === "download" ? "received" : "sent";
    const delta = BigInt(sample.network[key]) - BigInt(previous.network[key]);
    if (delta < 0n) return style(placeholders[direction]);
    const rate = Number(delta) / elapsed;
    const megabytesPerSecond = rate / 1000000;
    const text = rate >= 999500
        ? megabytesPerSecond.toFixed(megabytesPerSecond >= 99.95 ? 0 : 1) + " MB/s"
        : Math.round(rate / 1000) + " KB/s";
    return style(text, direction === "download" ? "cyan" : "purple");
}

function memoryReading(memory) {
    if (!memory) return style(placeholders.memory);
    const color = ({1: "green", 2: "orange", 4: "red"})[memory.pressure] || "neutral";
    return style((memory.used / 1073741824).toFixed(1) + "/" + Math.round(memory.total / 1073741824) + " GB", color);
}

function batteryReading(battery) {
    if (!battery) return style(placeholders.battery);
    const percent = battery.percent;
    const fill = percent >= 85 ? 100 : percent >= 60 ? 75 : percent >= 35 ? 50 : percent >= 10 ? 25 : 0;
    return style(percent + "%", lowIsBad(percent, 40, 20),
        battery.pluggedIn || battery.charging ? "battery.100percent.bolt" : "battery." + fill + "percent");
}

function storageReading(storage) {
    if (!storage) return style(placeholders.storage);
    return style(Math.round(storage.free / 1000000000) + " GB", lowIsBad(100 * storage.free / storage.total, 20, 10));
}

let usingContext = false;

async function isVisible() {
    const group = await get_active_touch_bar_group();
    usingContext = group === contextGroup;
    return (!group || group === contextGroup) && Number(await get_number_variable({variable_name: "BTTTouchBarVisible"})) === 1;
}

async function publish(key, reading) {
    await set_string_variable({variable_name: prefix + key, to: reading});
    if (key !== "cpu" && !usingContext) refresh_widget({uuid: widgetIDs[key]});
}

async function getReading(key) {
    return await get_string_variable({variable_name: prefix + key}) || style(placeholders[key]);
}

async function poll() {
    if (!await isVisible()) return style(placeholders.cpu);
    const now = Date.now();
    const lastPoll = Number(await get_number_variable({variable_name: prefix + "lastPoll"}));
    await set_number_variable({variable_name: prefix + "lastPoll", to: now});
    const newSession = !(lastPoll > 0);
    const resumed = lastPoll > 0 && (now - lastPoll > 4000 || now < lastPoll);
    let state = {};
    if (!newSession && !resumed) {
        try { state = JSON.parse(await get_string_variable({variable_name: prefix + "samples"}) || "{}"); } catch (_) {}
    }
    const modes = [];
    if (!state.fastAt || now - state.fastAt >= 1950) modes.push("fast");
    if (!state.memoryAt || now - state.memoryAt >= 4950) modes.push("memory");
    if (!state.slowAt || now - state.slowAt >= 59950) modes.push("slow");
    if (modes.includes("fast")) {
        modes.push("context","tasks");
        if (!state.contextAt || now - state.contextAt >= 5950) modes.push("mounts","bluetooth");
    }
    if (modes.length === 0) return getReading("cpu");

    let sample = {};
    try {
        const raw = await runShellScript({script: "exec " + binary + " " + modes.join(" ")});
        sample = JSON.parse(raw);
    } catch (_) {}
    if (!await isVisible()) return style(placeholders.cpu);

    if (modes.includes("fast")) {
        const previous = state.previous || {};
        const elapsed = sample.uptime - previous.uptime;
        const comparable = elapsed >= 0.5 && elapsed <= 4.5;
        const utilization = comparable ? cpuUsage(sample, previous) : null;
        await publish("cpu", cpuReading(utilization));
        await set_number_variable({variable_name: prefix + "catAlert", to: utilization >= 50 ? 1 : 0});
        for (const direction of ["download", "upload"]) {
            await publish(direction, comparable ? networkReading(sample, previous, direction, elapsed) : style(placeholders[direction]));
        }
        state.previous = {cpu: sample.cpu, network: sample.network, uptime: sample.uptime};
        state.fastAt = now;
    }
    if (modes.includes("memory")) {
        await publish("memory", memoryReading(sample.memory));
        state.memoryAt = now;
    }
    if (sample.living) {
        const reading = {...sample.living,at:now};
        await set_string_variable({variable_name: prefix+"livingContext", to: JSON.stringify(reading)});
        if (usingContext) {
            const variable_name = prefix+"contextHeldSamples";
            let samples=[];
            try { samples=JSON.parse(await get_string_variable({variable_name}) || "[]"); } catch (_) {}
            samples.push(reading);
            await set_string_variable({variable_name,to:JSON.stringify(samples.slice(-60))});
        }
        if (modes.includes("mounts")) state.contextAt=now;
    }
    if (sample.living || modes.includes("slow")) {
        await publish("battery", batteryReading(sample.battery));
        const onPower = sample.battery && (sample.battery.pluggedIn || sample.battery.charging);
        await set_number_variable({variable_name: prefix + "catPowered", to: onPower ? 1 : 0});
    }
    if (modes.includes("slow")) {
        await publish("storage", storageReading(sample.storage));
        state.slowAt = now;
    }
    await set_string_variable({variable_name: prefix + "samples", to: JSON.stringify(state)});
    return getReading("cpu");
}
