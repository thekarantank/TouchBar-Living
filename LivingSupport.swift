import AppKit
import CoreGraphics
import CoreWLAN
import Foundation
import IOBluetooth
import SystemConfiguration

func dashboardFolder() -> URL {
    // The helper lives alongside the preset, so test installs can use an isolated directory.
    URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
}

func livingPaths() -> (URL, URL, URL) {
    let folder = dashboardFolder().appendingPathComponent("Living Data", isDirectory: true)
    return (folder, folder.appendingPathComponent("Tasks"), folder.appendingPathComponent("Cards"))
}

func livingDirectory(_ directory: URL) throws {
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true,
                                           attributes: [.posixPermissions: 0o700])
}

func livingWrite(_ data: Data, to file: URL) throws {
    try livingDirectory(file.deletingLastPathComponent())
    try data.write(to: file, options: .atomic)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
}

func livingState(_ name: String, in folder: URL) -> Data? {
    guard let data = try? Data(contentsOf: folder.appendingPathComponent(name)),
          let state = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          state["version"] as? Int == 1 else { return nil }
    return data
}

func livingSave(_ payload: String) throws {
    let folder = livingPaths().0
    let state = folder.appendingPathComponent("state.json")
    if let previous = livingState("state.json", in: folder) {
        try livingWrite(previous, to: folder.appendingPathComponent("state.previous.json"))
    }
    try livingWrite(Data(payload.utf8), to: state)
}

func livingLoad() {
    let folder = livingPaths().0
    FileHandle.standardOutput.write(livingState("state.json", in: folder)
        ?? livingState("state.previous.json", in: folder) ?? Data("{}".utf8))
}

func removeOldFiles(_ directory: URL, after seconds: TimeInterval, cap: Int = 64) {
    let keys: Set<URLResourceKey> = [.contentModificationDateKey, .isRegularFileKey, .isSymbolicLinkKey]
    let now = Date()
    let files = (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: Array(keys))) ?? []
    let dated = files.compactMap { file -> (URL, Date)? in
        guard let values = try? file.resourceValues(forKeys: keys),
              values.isRegularFile == true, values.isSymbolicLink != true,
              let date = values.contentModificationDate else { return nil }
        return (file, date)
    }.sorted { $0.1 > $1.1 }
    for (i, item) in dated.enumerated() where i >= cap || now.timeIntervalSince(item.1) > seconds {
        try? FileManager.default.removeItem(at: item.0)
    }
}

func livingCard(_ payload: String) throws {
    guard let request = try JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any],
          let key = request["key"] as? String, key.range(of: "^[a-z0-9-]{1,48}$", options: .regularExpression) != nil,
          let title = request["title"] as? String else { return }
    let cards = livingPaths().2
    try livingDirectory(cards)
    let w = 826, h = 30
    guard let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h,
                                        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
          let context = NSGraphicsContext(bitmapImageRep: image) else { return }
    let tones: [String: NSColor] = [
        "blue": NSColor(srgbRed: 0.42, green: 0.87, blue: 1, alpha: 1),
        "green": NSColor(srgbRed: 0.44, green: 0.93, blue: 0.64, alpha: 1),
        "purple": NSColor(srgbRed: 0.78, green: 0.65, blue: 1, alpha: 1),
        "amber": NSColor(srgbRed: 1, green: 0.75, blue: 0.40, alpha: 1),
        "red": NSColor(srgbRed: 1, green: 0.43, blue: 0.44, alpha: 1)
    ]
    let accent = tones[request["tone"] as? String ?? "blue"] ?? tones["blue"]!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    NSColor.black.setFill()
    NSBezierPath(rect: NSRect(x: 0, y: 0, width: w, height: h)).fill()
    if let art = request["art"] as? String,
       art.range(of: "^(eggs|pets|icons)/[a-z0-9-]+/\\d+\\.png$", options: .regularExpression) != nil,
       let sprite = NSImage(contentsOf: dashboardFolder().appendingPathComponent("Living Frames/" + art)) {
        context.imageInterpolation = .none
        sprite.draw(in: NSRect(x: 0, y: 0, width: w, height: h))
        NSColor.black.withAlphaComponent(0.90).setFill()
        NSBezierPath(roundedRect: NSRect(x: 55, y: 1, width: 716, height: 28), xRadius: 8, yRadius: 8).fill()
    } else {
        accent.withAlphaComponent(0.14).setFill()
        NSBezierPath(roundedRect: NSRect(x: 2, y: 1, width: w - 4, height: h - 2), xRadius: 9, yRadius: 9).fill()
    }
    func draw(_ string: String, x: Int, width: Int, size: CGFloat, color: NSColor, align: NSTextAlignment) {
        let style = NSMutableParagraphStyle()
        style.alignment = align
        style.lineBreakMode = .byTruncatingTail
        NSString(string: string).draw(in: NSRect(x: x, y: 2, width: width, height: 23), withAttributes: [
            .font: NSFont.monospacedSystemFont(ofSize: size, weight: .semibold),
            .foregroundColor: color, .paragraphStyle: style
        ])
    }
    let hasArt = request["art"] as? String != nil
    draw(title, x: hasArt ? 74 : 17, width: hasArt ? 395 : 449, size: 19, color: accent, align: .left)
    draw(request["detail"] as? String ?? "", x: 475, width: hasArt ? 276 : 335, size: 17,
         color: NSColor(white: 0.94, alpha: 1), align: .right)
    if let progress = request["progress"] as? Double {
        accent.setFill()
        let left = hasArt ? 63 : 11
        let track = hasArt ? 700.0 : 804.0
        NSBezierPath(rect: NSRect(x: left, y: 1, width: Int(track * min(1, max(0, progress / 100))), height: 2)).fill()
    }
    NSGraphicsContext.restoreGraphicsState()
    if let png = image.representation(using: .png, properties: [:]) {
        let output = cards.appendingPathComponent(key + ".png")
        try livingWrite(png, to: output)
        removeOldFiles(cards, after: 600)
        print(output.path)
    }
}

final class BluetoothSnapshot: @unchecked Sendable {
    private let lock = NSLock()
    private var value: [[String: String]]?
    func set(_ rows: [[String: String]]?) {
        lock.lock()
        value = rows
        lock.unlock()
    }
    func get() -> [[String: String]]? {
        lock.lock()
        defer { lock.unlock() }
        return value
    }
}

func livingBluetooth() -> [[String: String]]? {
    let configPath = dashboardFolder().appendingPathComponent("living-config.json")
    if let bytes = try? Data(contentsOf: configPath),
       let config = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
       config["notifications"] as? Bool == false ||
           (config["categories"] as? [String: Bool])?["bluetooth"] == false { return nil }
    let result = BluetoothSnapshot()
    let done = DispatchSemaphore(value: 0)
    DispatchQueue.global(qos: .utility).async {
        defer { done.signal() }
        guard let paired = IOBluetoothDevice.pairedDevices() as? [IOBluetoothDevice] else { return }
        result.set(paired.filter { $0.isConnected() }.compactMap { device in
            guard let identifier = device.addressString, let name = device.name else { return nil }
            // Keep the address in memory solely to correlate successive snapshots.
            return ["id": identifier, "name": name]
        })
    }
    // A stalled or unavailable Bluetooth daemon must not block the existing metrics.
    guard done.wait(timeout: .now() + .milliseconds(175)) == .success else { return nil }
    return result.get()
}

func livingSnapshots(interface: String?, mounts: Bool, tasks: Bool, bluetooth: Bool) -> [String: Any] {
    var result: [String: Any] = [:]
    if mounts {
        var count: UInt32 = 0
        if CGGetOnlineDisplayList(0, nil, &count) == .success {
            var displays = [CGDirectDisplayID](repeating: 0, count: Int(count))
            if CGGetOnlineDisplayList(count, &displays, &count) == .success {
                result["monitors"] = displays.filter { CGDisplayIsBuiltin($0) == 0 }.count
            }
        }
        let keys: Set<URLResourceKey> = [.volumeIsInternalKey, .volumeIsLocalKey, .volumeIsRemovableKey,
                                         .volumeIsEjectableKey, .volumeNameKey, .volumeAvailableCapacityKey]
        result["volumes"] = (FileManager.default.mountedVolumeURLs(includingResourceValuesForKeys: Array(keys),
            options: [.skipHiddenVolumes]) ?? []).compactMap { url -> [String: Any]? in
            guard url.path.hasPrefix("/Volumes/"), let resources = try? url.resourceValues(forKeys: keys),
                  resources.volumeIsLocal == true else { return nil }
            let external = resources.volumeIsInternal == false || resources.volumeIsRemovable == true
                || resources.volumeIsEjectable == true
            guard external else { return nil }
            var volume: [String: Any] = ["path": url.path, "name": resources.volumeName ?? url.lastPathComponent]
            volume["free"] = resources.volumeAvailableCapacity
            return volume
        }
        if let name = interface, let interfaces = SCNetworkInterfaceCopyAll() as? [SCNetworkInterface],
           let port = interfaces.first(where: { SCNetworkInterfaceGetBSDName($0) as String? == name }) {
            let type = SCNetworkInterfaceGetInterfaceType(port)
            result["connection"] = type == kSCNetworkInterfaceTypeIEEE80211 ? "Wi-Fi"
                : type == kSCNetworkInterfaceTypeEthernet ? "Ethernet" : "Network"
            if type == kSCNetworkInterfaceTypeIEEE80211 {
                result["ssid"] = CWWiFiClient.shared().interface(withName: name)?.ssid()
            }
        }
    }
    if bluetooth { result["bluetooth"] = livingBluetooth() }

    let paths = livingPaths()
    if tasks {
        let files = (try? FileManager.default.contentsOfDirectory(at: paths.1, includingPropertiesForKeys: [.isRegularFileKey], options: [.skipsHiddenFiles])) ?? []
        result["tasks"] = files.filter { $0.pathExtension == "json" }.prefix(64).compactMap { file -> [String: Any]? in
            guard let v = try? file.resourceValues(forKeys: [.isRegularFileKey,.isSymbolicLinkKey]),
                  v.isRegularFile == true, v.isSymbolicLink != true,
                  let bytes = try? Data(contentsOf: file), bytes.count <= 4096 else { return nil }
            return (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any]
        }
    }
    let preview = paths.0.appendingPathComponent("preview.json")
    if let bytes = try? Data(contentsOf: preview), bytes.count <= 4096 {
        result["preview"] = try? JSONSerialization.jsonObject(with: bytes)
    }
    return result
}
