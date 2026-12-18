ObjC.import("Foundation");

function value(url, key) {
    const result = Ref();
    return url.getResourceValueForKeyError(result, key, null) ? ObjC.unwrap(result[0]) : undefined;
}
function volumes() {
    const result = [];
    const urls = $.NSFileManager.defaultManager.mountedVolumeURLsIncludingResourceValuesForKeysOptions([], 2);
    const length = Number(urls.count) || 0;
    for (let i = 0; i < length; i++) {
        const url = urls.objectAtIndex(i), path = ObjC.unwrap(url.path);
        if (typeof path !== "string" || !path.startsWith("/Volumes/")) continue;
        const bool = key => value(url, key);
        if (Number(bool($.NSURLVolumeIsLocalKey)) !== 1) continue;
        const external = Number(bool($.NSURLVolumeIsInternalKey)) === 0
            || Number(bool($.NSURLVolumeIsRemovableKey)) === 1
            || Number(bool($.NSURLVolumeIsEjectableKey)) === 1;
        if (!external) continue;
        const free = Number(value(url, $.NSURLVolumeAvailableCapacityKey));
        result.push({path,name:value(url, $.NSURLVolumeNameKey) || ObjC.unwrap(url.lastPathComponent),
            free:Number.isFinite(free) ? free : undefined});
    }
    return result;
}
function storage() {
    const url = $.NSURL.fileURLWithPath("/");
    const free = Number(value(url, $.NSURLVolumeAvailableCapacityForImportantUsageKey));
    const total = Number(value(url, $.NSURLVolumeTotalCapacityKey));
    if (Number.isFinite(free) && total > 0) return {free:Math.min(Math.max(free,0),total),total};
}
function run(args) {
    const data = {};
    if (args.includes("slow")) data.storage = storage();
    if (args.includes("mounts")) {
        data.volumes = volumes();
        const route = args.find(arg => /^(en|bridge)\d+$/.test(arg));
        if (route) {
            try {
                ObjC.import("CoreWLAN");
                const ssid = ObjC.unwrap($.CWWiFiClient.sharedWiFiClient.interfaceWithName(route).ssid);
                if (typeof ssid === "string" && ssid) data.ssid = ssid;
            } catch (_) {}
        }
    }
    return JSON.stringify(data);
}
