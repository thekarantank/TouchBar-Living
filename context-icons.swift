import AppKit
import Foundation

let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let defaults = directory.appendingPathComponent("contextual-controls.default.json")
let config = try JSONSerialization.jsonObject(with: Data(contentsOf: defaults)) as? [String: Any]
let profiles = config?["profiles"] as? [String: Any] ?? [:]
let output = directory.appendingPathComponent("Context Icons", isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true,
                                        attributes: [.posixPermissions: 0o700])
let roots = ["/Applications", "/System/Applications", "/System/Applications/Utilities",
             "/System/Library/CoreServices", NSHomeDirectory() + "/Applications"]
var localApps: [String:URL] = [:]
for root in roots {
    let folder = URL(fileURLWithPath: root, isDirectory: true)
    let apps = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    for app in apps where app.pathExtension == "app" {
        if let bundle = Bundle(url: app)?.bundleIdentifier { localApps[bundle] = app }
    }
}
var index: [String:String] = [:]
for id in profiles.keys.sorted() where id != "global" {
    guard id.range(of: "^[A-Za-z0-9.-]+$", options: .regularExpression) != nil,
          let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) ?? localApps[id] else { continue }
    let applicationIcon = NSWorkspace.shared.icon(forFile: app.path)
    var rect = CGRect(x: 0, y: 0, width: 48, height: 48)
    guard let image = applicationIcon.cgImage(forProposedRect: &rect, context: nil, hints: nil),
          let data = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else { continue }
    let name = id + ".png"
    try data.write(to: output.appendingPathComponent(name), options: .atomic)
    index[id] = name
}
try JSONSerialization.data(withJSONObject: index, options: [.sortedKeys])
    .write(to: output.appendingPathComponent("index.json"), options: .atomic)
