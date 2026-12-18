ObjC.import("Foundation");
ObjC.import("IOBluetooth");
function run() {
    const paired = $.IOBluetoothDevice.pairedDevices;
    const count = Number(paired.count);
    if (!Number.isFinite(count)) return "";
    const entries = [];
    for (let index=0; index<count; index++) {
        const device = paired.objectAtIndex(index);
        if (!device.isConnected) continue;
        const id = ObjC.unwrap(device.addressString), name = ObjC.unwrap(device.name);
        if (typeof id === "string" && typeof name === "string") entries.push({id,name});
    }
    return JSON.stringify(entries);
}
