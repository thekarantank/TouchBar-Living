#!/usr/bin/ruby
# Uses only the Ruby and public frameworks provided by the tested macOS releases.
require "json"
require "fiddle"
require "fiddle/import"
require "fileutils"
require "tempfile"
require "open3"
require "timeout"

module Darwin
  extend Fiddle::Importer
  dlload Fiddle.dlopen(nil),
         "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation",
         "/System/Library/Frameworks/SystemConfiguration.framework/SystemConfiguration",
         "/System/Library/Frameworks/IOKit.framework/IOKit",
         "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"
  extern "unsigned int mach_host_self()"
  extern "int host_statistics(unsigned int, int, void *, void *)"
  extern "int host_statistics64(unsigned int, int, void *, void *)"
  extern "int getpagesize()"
  extern "int sysctlbyname(char *, void *, void *, void *, unsigned long)"
  extern "unsigned int if_nametoindex(char *)"
  extern "int sysctl(void *, unsigned int, void *, void *, void *, unsigned long)"
  extern "void * CFStringCreateWithCString(void *, char *, unsigned int)"
  extern "int CFStringGetCString(void *, void *, long, unsigned int)"
  extern "void * CFDictionaryGetValue(void *, void *)"
  extern "long CFArrayGetCount(void *)"
  extern "void * CFArrayGetValueAtIndex(void *, long)"
  extern "unsigned long CFGetTypeID(void *)"
  extern "unsigned long CFBooleanGetTypeID()"
  extern "unsigned long CFNumberGetTypeID()"
  extern "unsigned long CFStringGetTypeID()"
  extern "int CFBooleanGetValue(void *)"
  extern "int CFNumberGetValue(void *, int, void *)"
  extern "void CFRelease(void *)"
  extern "void * SCDynamicStoreCopyValue(void *, void *)"
  extern "void * SCNetworkInterfaceCopyAll()"
  extern "void * SCNetworkInterfaceGetBSDName(void *)"
  extern "void * SCNetworkInterfaceGetInterfaceType(void *)"
  extern "void * IOPSCopyPowerSourcesInfo()"
  extern "void * IOPSCopyPowerSourcesList(void *)"
  extern "void * IOPSGetPowerSourceDescription(void *, void *)"
  extern "int CGGetOnlineDisplayList(unsigned int, void *, void *)"
  extern "int CGDisplayIsBuiltin(unsigned int)"
end

module Mac
  module_function
  UTF8 = 0x08000100
  def present?(pointer)
    pointer && !pointer.null?
  end

  def with_cfstring(value)
    key = Darwin.CFStringCreateWithCString(nil, value, UTF8)
    yield key
  ensure
    Darwin.CFRelease(key) if present?(key)
  end

  def property(dictionary, name)
    return nil unless present?(dictionary)
    with_cfstring(name) do |key|
      value = Darwin.CFDictionaryGetValue(dictionary, key)
      return nil unless present?(value)
      case Darwin.CFGetTypeID(value)
      when Darwin.CFStringGetTypeID
        cfstring(value)
      when Darwin.CFBooleanGetTypeID
        Darwin.CFBooleanGetValue(value) != 0
      when Darwin.CFNumberGetTypeID
        space = [0.0].pack("D")
        Darwin.CFNumberGetValue(value, 13, space) == 0 ? nil : space.unpack1("D")
      end
    end
  end

  def cfstring(value)
    return nil unless present?(value)
    output = "\0" * 1024
    Darwin.CFStringGetCString(value, output, output.bytesize, UTF8) != 0 ?
      output.split("\0", 2).first.force_encoding(Encoding::UTF_8).scrub : nil
  end

  def array(pointer)
    return [] unless present?(pointer)
    (0...[Darwin.CFArrayGetCount(pointer), 512].min).map { |i| Darwin.CFArrayGetValueAtIndex(pointer, i) }
  end

  def cpu
    data = "\0" * 16
    return nil unless Darwin.host_statistics(Darwin.mach_host_self, 3, data, [4].pack("L")) == 0
    data.unpack("L4")
  end

  def memory
    # vm_statistics64 and Mach ABI offsets shared by current 64-bit macOS targets.
    data = "\0" * 152
    return nil unless Darwin.host_statistics64(Darwin.mach_host_self, 4, data, [38].pack("L")) == 0
    wires, purgeable, compressed, internal = [12, 88, 128, 140].map { |offset| data.byteslice(offset, 4).unpack1("L") }
    pressure = [0].pack("l")
    ok = Darwin.sysctlbyname("kern.memorystatus_vm_pressure_level", pressure, [4].pack("Q"), nil, 0)
    total = [0].pack("Q")
    Darwin.sysctlbyname("hw.memsize", total, [8].pack("Q"), nil, 0)
    bytes = total.unpack1("Q")
    return nil if bytes.zero?
    used = ([0, internal - purgeable].max + wires + compressed) * Darwin.getpagesize
    {used: [bytes, used].min, total: bytes, pressure: ok.zero? ? pressure.unpack1("l") : nil}
  end

  def battery
    snapshot = Darwin.IOPSCopyPowerSourcesInfo
    return nil unless present?(snapshot)
    list = Darwin.IOPSCopyPowerSourcesList(snapshot)
    array(list).each do |entry|
      item = Darwin.IOPSGetPowerSourceDescription(snapshot, entry)
      next unless property(item, "Type") == "InternalBattery"
      current = property(item, "Current Capacity")
      maximum = property(item, "Max Capacity")
      next unless current && maximum && maximum > 0
      return {percent: [[(100 * current / maximum).round, 0].max, 100].min,
              charging: property(item, "Is Charging") == true,
              pluggedIn: property(item, "Power Source State") == "AC Power"}
    end
    nil
  ensure
    Darwin.CFRelease(list) if present?(list)
    Darwin.CFRelease(snapshot) if present?(snapshot)
  end

  def primary
    %w[IPv4 IPv6].each do |family|
      with_cfstring("State:/Network/Global/" + family) do |key|
        route = Darwin.SCDynamicStoreCopyValue(nil, key)
        begin
          name = property(route, "PrimaryInterface")
          return name if name && !name.empty?
        ensure
          Darwin.CFRelease(route) if present?(route)
        end
      end
    end
    nil
  end

  def network(name)
    return nil unless name
    index = Darwin.if_nametoindex(name)
    return nil if index == 0
    mib = [4,17,0,0,6,index].pack("l6")
    size = [0].pack("Q")
    return nil unless Darwin.sysctl(mib, 6, nil, size, nil, 0) == 0
    length = size.unpack1("Q")
    return nil unless (1..4194304).cover?(length)
    buffer = "\0" * length
    return nil unless Darwin.sysctl(mib, 6, buffer, size, nil, 0) == 0
    offset = 0
    actual = size.unpack1("Q")
    while offset + 4 <= actual
      count = buffer.byteslice(offset, 2).unpack1("S")
      return nil if count < 4 || offset + count > actual
      if count >= 160 && buffer.getbyte(offset + 3) == 18
        # if_msghdr2.ifm_data has offset 32. if_data64 supplies the same two kernel counters as the Swift sampler.
        received, sent = buffer.byteslice(offset + 96, 16).unpack("Q2")
        return {interface:name, received:received.to_s, sent:sent.to_s}
      end
      offset += count
    end
    nil
  end

  def connection(name)
    return nil unless name
    interfaces = Darwin.SCNetworkInterfaceCopyAll
    port = array(interfaces).find { |item| cfstring(Darwin.SCNetworkInterfaceGetBSDName(item)) == name }
    return nil unless port
    type = cfstring(Darwin.SCNetworkInterfaceGetInterfaceType(port))
    {"IEEE80211" => "Wi-Fi", "Ethernet" => "Ethernet"}.fetch(type, "Network")
  ensure
    Darwin.CFRelease(interfaces) if present?(interfaces)
  end

  def monitors
    ids = "\0" * 256
    count = [0].pack("L")
    return nil unless Darwin.CGGetOnlineDisplayList(64, ids, count) == 0
    ids.unpack("L*").first([count.unpack1("L"),64].min).count { |id| Darwin.CGDisplayIsBuiltin(id).zero? }
  end
end

ROOT = File.expand_path(ENV.fetch("TBL_HOME_DIR"))
HERE = File.expand_path(__dir__)
STATE = File.join(ROOT, "State")
CACHE = File.join(ROOT, "Cache")
CONF = File.join(ROOT, "Configuration")

def read_json(path)
  JSON.parse(File.read(path, 1_048_576))
rescue SystemCallError, JSON::ParserError
  nil
end

def atomic_json(path, object)
  Tempfile.create(".dashboard-", File.dirname(path)) do |file|
    file.chmod(0o600)
    file.write(JSON.generate(object))
    file.flush
    file.fsync
    File.rename(file.path, path)
  end
end

def native_data(name, *args, seconds: 1.2)
  output = nil
  Open3.popen3("/usr/bin/osascript", "-l", "JavaScript", File.join(HERE,name), *args) do |input, stdout, stderr, thread|
    input.close
    begin
      Timeout.timeout(seconds) { output = stdout.read(1048576); thread.value }
    rescue Timeout::Error
      Process.kill("KILL", thread.pid) rescue Errno::ESRCH
      thread.join
    ensure
      stderr.close
    end
  end
  output && output.strip
rescue SystemCallError
  nil
end

def tasks
  Dir.glob(File.join(STATE, "Tasks", "*.json")).first(64).map do |path|
    next unless File.basename(path).match?(/\A[a-f0-9]{32}\.json\z/) && !File.symlink?(path)
    next unless (File.size(path) rescue 0) <= 4096
    read_json(path)
  end.compact
end

def get_sample(modes)
  result = {uptime: Process.clock_gettime(Process::CLOCK_MONOTONIC)}
  route = nil
  if modes.include?("fast")
    result[:cpu] = Mac.cpu
    route = Mac.primary
    result[:network] = Mac.network(route)
  end
  result[:memory] = Mac.memory if modes.include?("memory")
  result[:battery] = Mac.battery if modes.include?("slow") || modes.include?("context")
  if modes.include?("slow") || modes.include?("mounts")
    more = native_data("metadata.js", *modes, *Array(route))
    metadata = JSON.parse(more || "{}") rescue {}
    result[:storage] = metadata["storage"] if modes.include?("slow")
  end
  if modes.include?("context")
    context = {route:route || "", battery:result[:battery], mountSample:false}
    if modes.include?("mounts")
      context[:mountSample] = metadata.key?("volumes")
      context[:volumes] = metadata["volumes"] if metadata.key?("volumes")
      context[:monitors] = Mac.monitors
      context[:connection] = Mac.connection(route)
      context[:ssid] = metadata["ssid"] if metadata["ssid"]
      config = read_json(File.join(CONF, "living-config.json")) || {}
      if modes.include?("bluetooth") && config["notifications"] != false && config.dig("categories","bluetooth") != false
        devices = native_data("bluetooth.js", seconds:0.6)
        context[:bluetooth] = JSON.parse(devices) if devices && devices.start_with?("[")
      end
    end
    if modes.include?("tasks")
      context[:tasks] = tasks
      context[:preview] = read_json(File.join(STATE,"preview.json"))
    end
    result[:living] = context.compact
  end
  result.compact
end

case ARGV.first
when "load"
  found = %w[state.json state.previous.json].map { |name| read_json(File.join(STATE,name)) }
                                      .find { |data| data.is_a?(Hash) && data["version"] == 1 }
  puts JSON.generate(found || {})
when "save"
  data = JSON.parse(ARGV.fetch(1))
  abort "Unknown dashboard state version" unless data.is_a?(Hash) && data["version"] == 1
  path = File.join(STATE,"state.json")
  old = read_json(path)
  atomic_json(File.join(STATE,"state.previous.json"), old) if old.is_a?(Hash) && old["version"] == 1
  atomic_json(path, data)
  puts "ok"
when "card"
  result = native_data("card.js", ARGV.fetch(1), File.join(CACHE,"Cards"), File.dirname(HERE), seconds:1.8)
  if result
    cards = File.join(CACHE, "Cards")
    files = Dir.glob(File.join(cards, "*.png")).filter do |file|
      File.basename(file).match?(/\A[a-z0-9-]{1,48}\.png\z/) && File.file?(file) && !File.symlink?(file)
    end
    files.sort_by { |file| -(File.mtime(file).to_i rescue 0) }.each_with_index do |file,index|
      next if file == result
      File.unlink(file) if index >= 64 || (File.mtime(file).to_i rescue Time.now.to_i) < Time.now.to_i - 600
    rescue Errno::ENOENT
      next
    end
    puts result
  end
else
  puts JSON.generate(get_sample(ARGV))
end
