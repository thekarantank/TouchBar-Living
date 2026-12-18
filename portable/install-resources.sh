#!/bin/bash
# The preset passes release metadata and platform-independent artwork. No downloads.
set -eu
umask 077
command=$1
version=$2
artifact=$3
leaf=$4
stage=${5:-}
case "$leaf" in "TouchBar-Living"|"TouchBar-Living Validation") ;; *) exit 2 ;; esac
case "$version" in ""|*[!0-9.]*) exit 2 ;; esac
case "$artifact" in ""|*[!a-f0-9]*) exit 2 ;; esac
root="$HOME/Library/Application Support/$leaf"
resources="$root/Resources"
release="$resources/$version"
marker="$root/.touchbar-living"
check_owner() {
    [[ ! -L "$1" && -d "$1" && -O "$1" ]]
}
ready() {
    check_owner "$release" &&
    [[ -s "$release/.payload-sha256" && "$(/bin/cat "$release/.payload-sha256")" = "$artifact" ]] &&
    [[ -x "$release/runtime/sampler" && -x "$release/runtime/tasks" &&
       -s "$release/runtime/system.rb" && -s "$release/runtime/card.js" &&
       -s "$release/contextual-controls.js" && -s "$release/manifest.sha256" &&
       -s "$release/Wide Scene Frames/train/0-0.png" ]] &&
    [[ -s "$root/Configuration/living-config.json" && -s "$root/Configuration/contextual-controls.json" ]]
}
validate_root() {
    if [[ ! -e "$root" ]]; then
        /bin/mkdir -p "$root"
        /usr/bin/printf '%s\n' 'TouchBar Living application data' > "$marker"
    fi
    check_owner "$root" && [[ -f "$marker" && ! -L "$marker" ]] || {
        /usr/bin/printf '%s\n' 'The data folder exists without a TouchBar Living marker.' >&2
        exit 3
    }
    for directory in "$resources" "$root/Configuration" "$root/State" "$root/State/Tasks" "$root/Cache" "$root/Cache/Cards"; do
        [[ -d "$directory" ]] || /bin/mkdir "$directory"
        check_owner "$directory" || exit 3
    done
}
initialize_config() {
    local image=$1 file default
    for file in living-config.json contextual-controls.json; do
        [[ -e "$root/Configuration/$file" ]] && continue
        if [[ "$file" == "living-config.json" ]]; then default=living-defaults.json; else default=contextual-overrides.json; fi
        /bin/cp -n "$image/$default" "$root/Configuration/$file"
    done
    if [[ ! -e "$root/Configuration/world-clocks.json" ]]; then
        /bin/cp -n "$image/clock-defaults.json" "$root/Configuration/world-clocks.json"
    fi
    if [[ ! -e "$root/State/state.json" && ! -e "$root/State/state.previous.json" ]]; then
        /bin/cp -n "$image/initial-state.json" "$root/State/state.json"
    fi
}
repair_bad_config() {
    local image=$1 settings default
    for settings in living-config.json contextual-controls.json; do
        [[ -f "$root/Configuration/$settings" && ! -L "$root/Configuration/$settings" ]] || continue
        if /usr/bin/ruby -rjson -e 'exit(JSON.parse(File.read(ARGV[0])).is_a?(Hash) ? 0 : 1)' "$root/Configuration/$settings" 2>/dev/null; then
            continue
        fi
        local recovered
        recovered=$(/usr/bin/mktemp "$root/Configuration/.preserved-$settings.XXXXXX")
        /bin/cp "$root/Configuration/$settings" "$recovered"
        if [[ "$settings" == "living-config.json" ]]; then default=living-defaults.json; else default=contextual-overrides.json; fi
        /bin/cp "$image/$default" "$root/Configuration/$settings"
    done
}
validate_stage() {
    case "$stage" in "$resources"/.stage-"$version".*) ;; *) exit 3 ;; esac
    check_owner "$stage" || exit 3
    [[ "$stage" == "$resources/$(/usr/bin/basename "$stage")" ]] || exit 3
}
validate_root
case "$command" in
    prepare|repair)
        # The imported preset never touches the previous Documents-folder installation.
        # Recover a half-installed version when the checked release directory is already present.
        if [[ -f "$release/.payload-sha256" && ! -L "$release" &&
            "$(/bin/cat "$release/.payload-sha256")" = "$artifact" ]]; then
            initialize_config "$release"
        fi
        if ready && [[ "$command" == prepare ]]; then
            /usr/bin/printf 'ready\n%s\n%s\n' "$root" "$release"
            exit 0
        fi
        if ready && [[ "$command" == repair ]] && (cd "$release" && /usr/bin/shasum -a 256 -c manifest.sha256 >/dev/null 2>&1); then
            repair_bad_config "$release"
            /usr/bin/printf 'ready\n%s\n%s\n' "$root" "$release"
            exit 0
        fi
        stage=$(/usr/bin/mktemp -d "$resources/.stage-$version.XXXXXXXX")
        /usr/bin/printf 'stage\n%s\n%s\n' "$root" "$stage"
        ;;
    commit)
        validate_stage
        /bin/cat "$stage"/part-* | /usr/bin/base64 -D > "$stage/payload.tar.gz"
        got=$(/usr/bin/shasum -a 256 "$stage/payload.tar.gz")
        [[ "${got%% *}" == "$artifact" ]] || {
            /usr/bin/printf '%s\n' 'Artwork checksum mismatch. Retry setup from About.' >&2
            exit 4
        }
        /bin/mkdir "$stage/image"
        /usr/bin/tar -xzf "$stage/payload.tar.gz" -C "$stage/image"
        [[ -x "$stage/image/runtime/sampler" && -x "$stage/image/runtime/tasks" &&
           -s "$stage/image/manifest.sha256" &&
           -s "$stage/image/Wide Scene Frames/train/0-0.png" ]] || exit 5
        /usr/bin/printf '%s\n' "$artifact" > "$stage/image/.payload-sha256"
        lock="$resources/.commit-$version"
        if ! /bin/mkdir "$lock" 2>/dev/null; then
            touched=$(/usr/bin/stat -f %m "$lock" 2>/dev/null || /usr/bin/printf 0)
            if ! check_owner "$lock" || [[ $(/bin/date +%s) -lt $((touched+120)) ]]; then exit 6; fi
            /bin/rmdir "$lock"
            /bin/mkdir "$lock"
        fi
        trap '/bin/rmdir "$lock" 2>/dev/null || true' EXIT
        if [[ -e "$release" ]]; then
            check_owner "$release" || exit 3
            /bin/mv "$release" "$stage/previous"
        fi
        if ! /bin/mv "$stage/image" "$release"; then
            [[ ! -e "$stage/previous" ]] || /bin/mv "$stage/previous" "$release"
            exit 6
        fi
        initialize_config "$release"
        repair_bad_config "$release"
        /usr/bin/printf '%s\n' "$artifact" > "$release/.initialized-sha256"
        /usr/bin/osascript -l JavaScript "$release/runtime/icons.js" "$release/contextual-controls.default.json" "$root/Cache/App Icons" >/dev/null 2>&1 || true
        # Clean only this mktemp directory, whose name and ownership we validated above.
        /bin/rm -rf -- "$stage"
        # An interrupted install leaves only a generated staging directory. Keep recent ones for diagnosis.
        while IFS= read -r -d '' old; do
            [[ ! -L "$old" && -O "$old" ]] && /bin/rm -rf -- "$old"
        done < <(/usr/bin/find "$resources" -mindepth 1 -maxdepth 1 -type d -name ".stage-$version.*" -mtime +1 -print0)
        /usr/bin/printf 'ready\n%s\n%s\n' "$root" "$release"
        ;;
    import-legacy)
        if [[ "$leaf" != "TouchBar-Living" ]]; then exit 2; fi
        /usr/bin/ruby -rjson -rfileutils -rtempfile -e '
            root=ARGV.fetch(0); legacy=File.join(ENV.fetch("HOME"),"Documents","BetterTouchTool Dashboard");
            copies=[["living-config.json","Configuration/living-config.json"],
                    ["contextual-controls.json","Configuration/contextual-controls.json"],
                    ["Living Data/state.json","State/state.json"]];
            backup=Dir.mktmpdir("Before legacy import-",File.join(root,"State"));
            count=0;
            copies.each do |orig,dest|
              from=File.join(legacy,orig); to=File.join(root,dest);
              next unless File.file?(from) && File.size(from)<1048576 && !File.symlink?(from) && !File.symlink?(to);
              raw=File.read(from);
              begin data=JSON.parse(raw); rescue JSON::ParserError; next; end;
              next unless data.is_a?(Hash); next if dest.end_with?("/state.json") && data["version"]!=1;
              FileUtils.cp(to,File.join(backup,File.basename(to))) if File.file?(to);
              Tempfile.create(".migration-",File.dirname(to)) {|temp| temp.write(raw); temp.flush; temp.fsync; File.rename(temp.path,to)}
              count+=1;
            end;
            Dir.rmdir(backup) if Dir.empty?(backup);
            puts count
        ' "$root"
        ;;
    *) exit 2 ;;
esac
