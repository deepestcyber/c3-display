# Vendored: Teletext System B

The renderer and CRT shader from [TheMarco/teletext](https://github.com/TheMarco/teletext),
bundled into `teletext.js`, which defines the global `Teletext`. Used by
`pages/teletext/` (through `ttx.js`). Licence: CC BY 4.0, see `LICENSE.md`.

| File | What |
|---|---|
| `teletext.js` | the bundle, the only file pages load |
| `entry.ts` | which modules of the source go into the bundle |
| `build.sh` | rebuilds `teletext.js` from the pinned commit |
| `glyphs.mjs` | the corrected German glyphs, applied by `build.sh` |

Two changes to the source, applied by `build.sh`:

- The CRT shaders use `highp` instead of `mediump`. With `mediump`, Mesa on AMD
  GPUs computes in 16 bit; the shader's noise and jitter grow with the time since
  page load and overflow after a few minutes, and colour channels drop out in a
  region moving across the screen.
- The German national glyphs ä ö ü Ä Ö Ü ß stand one pixel row too high
  upstream. `glyphs.mjs` replaces them with glyphs on the baseline of the other
  letters; the capitals are squeezed to six rows under the dots.

## Rebuilding

Needs git and Node.js (any recent version; `npx` fetches esbuild into the npm
cache, nothing is installed into this repository):

```sh
pages/vendor/teletext/build.sh
```

To update to a newer upstream version, change `COMMIT` in `build.sh` and the
commit in `LICENSE.md`, rebuild, and check `pages/teletext/` (through `ttx.js`).

## What the bundle exports

- `processPage(rows)`: 24 rows of 40 bytes (teletext level 1, control codes
  0x00-0x1F) to a cell grid.
- `renderToBuffer(grid, flashPhase, reveal, cache)`: the grid to 480×240 RGBA
  pixels (`BUFFER_WIDTH`, `BUFFER_HEIGHT`).
- `GlyphCache`: glyphs; `setNationalSubset('german')` for umlauts.
- `createTimingState()`, `advanceTiming(state, ms)`: flash phase.
- `createCRTOverlay(canvas)`: puts a WebGL canvas with the CRT effect over the
  given canvas and keeps drawing it; `null` without WebGL.
- `importTti(text)`, `compileRow(row)`: reads `.tti` files into pages, rows to
  40 bytes.
- `buildFullColorRowTokens(rgba, width, height, cellRow, cells, startCol, bg, contiguous)`:
  one row of mosaic cells (2×3 pixels each) from an RGBA image, with the colour
  changes it needs, as tokens (`control`, `mosaic`, `fill`).
