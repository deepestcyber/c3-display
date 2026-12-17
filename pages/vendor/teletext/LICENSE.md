# Teletext System B

`teletext.js` is a bundle of parts of
[Teletext System B](https://github.com/TheMarco/teletext) by Marco van Hylckama
Vlieg, built from commit `9fe14eb42511111b042326f0b2c42c37c0621ed0`.

Copyright (c) 2026 Marco van Hylckama Vlieg, licensed under the
[Creative Commons Attribution 4.0 International licence](https://creativecommons.org/licenses/by/4.0/)
(CC BY 4.0).

Changes: the CRT shaders in `src/crt/shaderOverlay.ts` use
`precision highp float` instead of `precision mediump float`, and the glyphs
of ä ö ü Ä Ö Ü ß in `src/glyph-system/font-national.ts` are replaced by the
ones in `glyphs.mjs`. Otherwise the source is unchanged and only bundled into
one file with esbuild; `entry.ts` lists the modules included and `build.sh`
rebuilds the bundle and applies the changes.
