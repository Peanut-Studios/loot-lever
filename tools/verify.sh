#!/usr/bin/env bash
# Done means this passes: no script errors, the playtest passes, every sound checks out,
# the web build is made and the bot can play a whole game in a real browser.
# Usage: tools/verify.sh   (needs Node 20+ and Playwright's Chromium)
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== template leftovers (the sample game must not ship as this game)"
node tools/check_sample.mjs

echo "== syntax"
for f in game/js/*.js game/js/looks/*.js tests/*.mjs tools/*.mjs; do node --check "$f"; done

echo "== playtest (rules + bot runs)"
node tests/playtest.mjs

echo "== sound check (every sound is audible, starts at once and does not clip)"
node tools/audio_check.mjs | tail -4

echo "== web build"
rm -rf build/web
mkdir -p build/web
cp -r game/. build/web/
size=$(du -sk build/web | cut -f1)
echo "build/web: ${size} KB"
[ "$size" -lt 10240 ] || { echo "web build over 10 MB"; exit 1; }

echo "== browser smoke test (bot clicks through a whole run)"
node tests/smoke.mjs build/web

echo "VERIFY PASS"
