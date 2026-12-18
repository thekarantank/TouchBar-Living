#!/bin/bash
set -eu
cd "$(dirname "$0")"
umask 077
node -e 'if (!require("node:zlib").crc32) throw Error("Use Node 22 or later")'
for name in pixel_cat_frames scene_frames deluxe_frames pin_frames living-frames pet-styles; do
  node "$name.cjs"
done
if [[ "${1:-}" == "--legacy" ]]; then
  swiftc -module-cache-path "$PWD/.swift-cache" -O LivingSupport.swift main.swift -o sample-living
  swift -module-cache-path "$PWD/.swift-cache" context-icons.swift "$PWD"
  python3 build.py --destination "$PWD"
  chmod u+x btt-living.py
  [[ -e living-config.json ]] || cp living-defaults.json living-config.json
  [[ -e contextual-controls.json ]] || printf '{ "enabled": true }\n' > contextual-controls.json
else
  python3 package.py --output dist/TouchBar-Living.bttpreset
fi
