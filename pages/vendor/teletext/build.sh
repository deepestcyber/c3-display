#!/bin/sh
# Rebuilds teletext.js from TheMarco/teletext at the commit below.
# Needs git and Node.js (npx fetches esbuild on first use); nothing is
# installed into this repository.
set -eu

REPO=https://github.com/TheMarco/teletext.git
COMMIT=9fe14eb42511111b042326f0b2c42c37c0621ed0
ESBUILD=esbuild@0.25.0

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git -C "$work" init -q src-repo
git -C "$work/src-repo" fetch -q --depth 1 "$REPO" "$COMMIT"
git -C "$work/src-repo" checkout -q FETCH_HEAD

# Change 1: the CRT shaders compute in highp instead of
# mediump. With mediump, Mesa on AMD GPUs computes in 16 bit; the noise and
# jitter terms, which grow with the time since page load, then overflow after
# a few minutes and colour channels drop out (first green, then red, then
# blue) in a region that moves across the screen.
shader="$work/src-repo/src/crt/shaderOverlay.ts"
n=$(grep -c 'precision mediump float;' "$shader")
[ "$n" -gt 0 ] || { echo "no mediump precision found in $shader" >&2; exit 1; }
sed -i 's/precision mediump float;/precision highp float;/' "$shader"
echo "shaders: $n x mediump -> highp"

# Change 2: the German national glyphs (a o u with umlaut, upper and lower
# case, and sharp s) stand one pixel row too high upstream; glyphs.mjs puts
# them on the baseline of the other letters.
node "$here/glyphs.mjs" "$work/src-repo/src/glyph-system/font-national.ts"

cp "$here/entry.ts" "$work/src-repo/entry.ts"
{
  printf '/*! Built from %s at commit %s.\n' "$REPO" "$COMMIT"
  printf ' * Teletext System B (c) 2026 Marco van Hylckama Vlieg, CC BY 4.0\n'
  printf ' * https://creativecommons.org/licenses/by/4.0/\n'
  printf ' * Changed: CRT shaders use highp instead of mediump precision;\n'
  printf ' * German umlaut and sharp s glyphs moved onto the baseline.\n'
  printf ' * Rebuild with pages/vendor/teletext/build.sh. */\n'
} > "$work/banner.txt"

npx --yes "$ESBUILD" "$work/src-repo/entry.ts" \
  --bundle --format=iife --global-name=Teletext --target=es2020 \
  --banner:js="$(cat "$work/banner.txt")" \
  --outfile="$here/teletext.js"

# esbuild names each module in a comment with its path, which runs through the
# random build folder; keep only the path inside the repository, so that
# rebuilding the same commit gives the same file.
sed -i 's#^\(  // \).*/src-repo/#\1#' "$here/teletext.js"
