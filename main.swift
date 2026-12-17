import Darwin
import Foundation
import IOKit.ps
import SystemConfiguration

func cpuTicks() -> [UInt32]? {
    var info = host_cpu_load_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: info) / MemoryLayout<integer_t>.size)
    let status = withUnsafeMutablePointer(to: &info) { pointer in
        pointer.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, $0, &count)
        }
    }
    guard status == KERN_SUCCESS else { return nil }
    let (user, system, idle, nice) = info.cpu_ticks
    return [user, system, idle, nice]
}

func memory() -> [String: Any]? {
    var info = vm_statistics64()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: info) / MemoryLayout<integer_t>.size)
    let status = withUnsafeMutablePointer(to: &info) { pointer in
        pointer.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            host_statistics64(mach_host_self(), HOST_VM_INFO64, $0, &count)
        }
    }
    guard status == KERN_SUCCESS else { return nil }
    let usedPages = max(0, Int64(info.internal_page_count) - Int64(info.purgeable_count))
        + Int64(info.wire_count) + Int64(info.compressor_page_count)
    var pressure: Int32 = 0
    var size = MemoryLayout.size(ofValue: pressure)
    sysctlbyname("kern.memorystatus_vm_pressure_level", &pressure, &size, nil, 0)
    return [
        "used": min(UInt64(usedPages) * UInt64(getpagesize()), ProcessInfo.processInfo.physicalMemory),
        "total": ProcessInfo.processInfo.physicalMemory,
        "pressure": pressure
    ]
}

func battery() -> [String: Any]? {
    guard let snapshot = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(),
          let sources = IOPSCopyPowerSourcesList(snapshot)?.takeRetainedValue() as? [AnyObject]
    else { return nil }
    for source in sources {
        guard let info = IOPSGetPowerSourceDescription(snapshot, source)?.takeUnretainedValue()
                as? [String: Any],
              info[kIOPSTypeKey] as? String == kIOPSInternalBatteryType,
              let current = info[kIOPSCurrentCapacityKey] as? Double,
              let maximum = info[kIOPSMaxCapacityKey] as? Double, maximum > 0
        else { continue }
        return [
            "percent": min(100, max(0, Int((100 * current / maximum).rounded()))),
            "charging": info[kIOPSIsChargingKey] as? Bool ?? false,
            "pluggedIn": info[kIOPSPowerSourceStateKey] as? String == kIOPSACPowerValue
        ]
    }
    return nil
}

func storage() -> [String: Any]? {
    let system = URL(fileURLWithPath: "/") 
    guard let values = try? system.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey,
                                                             .volumeTotalCapacityKey]),
          let free = values.volumeAvailableCapacityForImportantUsage,
          let total = values.volumeTotalCapacity, total > 0 else { return nil }
    return ["free": min(max(0, free), Int64(total)), "total": total]
}

func network() -> [String: Any]? {
    let routes = ["State:/Network/Global/IPv4", "State:/Network/Global/IPv6"]
    let interfaces = routes.compactMap { route in
        (SCDynamicStoreCopyValue(nil, route as CFString) as? [String: Any])?["PrimaryInterface"] as? String
    }
    guard let interface = interfaces.first else { return nil }
    let index = if_nametoindex(interface)
    guard index > 0 else { return nil }

    // NET_RT_IFLIST2 returns lifetime 64-bit counters for the selected interface.
    var mib: [Int32] = [CTL_NET, PF_ROUTE, 0, 0, NET_RT_IFLIST2, Int32(index)]
    var length = 0
    guard sysctl(&mib, u_int(mib.count), nil, &length, nil, 0) == 0, length > 0 else { return nil }
    var data = [UInt8](repeating: 0, count: length)
    let result = data.withUnsafeMutableBytes { sysctl(&mib, u_int(mib.count), $0.baseAddress, &length, nil, 0) }
    guard result == 0 else { return nil }
    return data.withUnsafeBytes { raw in
        var offset = 0
        while offset + 4 <= length {
            let size = Int(raw.loadUnaligned(fromByteOffset: offset, as: UInt16.self))
            guard size >= 4, offset + size <= length else { return nil }
            if raw[offset + 3] == UInt8(RTM_IFINFO2), size >= MemoryLayout<if_msghdr2>.size {
                let header = raw.loadUnaligned(fromByteOffset: offset, as: if_msghdr2.self)
                return [
                    "interface": interface,
                    "received": String(header.ifm_data.ifi_ibytes),
                    "sent": String(header.ifm_data.ifi_obytes)
                ]
            }
            offset += size
        }
        return nil
    }
}

let arguments = Array(CommandLine.arguments.dropFirst())
if let operation = arguments.first {
    do {
        if operation == "card", arguments.count == 2 { try livingCard(arguments[1]); exit(0) }
        if operation == "save", arguments.count == 2 { try livingSave(arguments[1]); print("ok"); exit(0) }
        if operation == "load" { livingLoad(); exit(0) }
    } catch {
        FileHandle.standardError.write(Data("Living dashboard: \(error)\n".utf8))
        exit(1)
    }
}
let requested = Set(arguments)
var snapshot: [String: Any] = ["uptime": ProcessInfo.processInfo.systemUptime]
if requested.contains("fast") {
    snapshot["cpu"] = cpuTicks()
    snapshot["network"] = network()
}
if requested.contains("memory") { snapshot["memory"] = memory() }
if requested.contains("slow") || requested.contains("context") { snapshot["battery"] = battery() }
if requested.contains("slow") { snapshot["storage"] = storage() }
if requested.contains("context") {
    let primary = (snapshot["network"] as? [String: Any])?["interface"] as? String
    var context = livingSnapshots(interface: primary, mounts: requested.contains("mounts"),
                                  tasks: requested.contains("tasks"), bluetooth: requested.contains("bluetooth"))
    context["battery"] = snapshot["battery"]
    context["route"] = primary ?? ""
    context["mountSample"] = requested.contains("mounts")
    snapshot["living"] = context
}
if let data = try? JSONSerialization.data(withJSONObject: snapshot, options: [.sortedKeys]) {
    FileHandle.standardOutput.write(data)
    print("")
}
