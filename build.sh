#!/bin/bash
set -eu
cd "$(dirname "$0")"
umask 077
node -e 'if (!require("node:zlib").crc32) throw Error("Use Node 22 or later")'
for name in pixel_cat_frames scene_frames deluxe_frames pin_frames living-frames pet-styles; do
  node "$name.cjs"
done
swiftc -module-cache-path "$PWD/.swift-cache" -O LivingSupport.swift main.swift -o sample-living
python3 build.py
chmod u+x btt-living.py
if [[ ! -e living-config.json ]]; then
  cp living-defaults.json living-config.json
fi
