#!/bin/sh
# Build the arm in Blender, then compress it for the game (meshopt, quantised).
set -e
cd "$(dirname "$0")/.."
python3 tools/arm_build.py "$@" | grep -E "^slots|wrote"
npx gltfpack -i raw/arm_raw.glb -o src/assets/arm.glb -cc -kn -km -vp 14
ls -la src/assets/arm.glb
