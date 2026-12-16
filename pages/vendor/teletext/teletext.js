/*! Built from https://github.com/TheMarco/teletext.git at commit 9fe14eb42511111b042326f0b2c42c37c0621ed0.
 * Teletext System B (c) 2026 Marco van Hylckama Vlieg, CC BY 4.0
 * https://creativecommons.org/licenses/by/4.0/
 * Changed: CRT shaders use highp instead of mediump precision.
 * Rebuild with pages/vendor/teletext/build.sh. */
"use strict";
var Teletext = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    BUFFER_HEIGHT: () => BUFFER_HEIGHT,
    BUFFER_WIDTH: () => BUFFER_WIDTH,
    GlyphCache: () => GlyphCache,
    advanceTiming: () => advanceTiming,
    buildFullColorRowTokens: () => buildFullColorRowTokens,
    compileRow: () => compileRow,
    createCRTOverlay: () => createCRTOverlay,
    createTimingState: () => createTimingState,
    importTti: () => importTti,
    processPage: () => processPage,
    renderToBuffer: () => renderToBuffer
  });

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/state-machine/control-codes.ts
  var ALPHA_BLACK = 0;
  var ALPHA_WHITE = 7;
  var FLASH = 8;
  var STEADY = 9;
  var END_BOX = 10;
  var START_BOX = 11;
  var NORMAL_HEIGHT = 12;
  var DOUBLE_HEIGHT = 13;
  var MOSAIC_BLACK = 16;
  var MOSAIC_WHITE = 23;
  var CONCEAL = 24;
  var CONTIGUOUS_MOSAIC = 25;
  var SEPARATED_MOSAIC = 26;
  var ESC = 27;
  var BLACK_BACKGROUND = 28;
  var NEW_BACKGROUND = 29;
  var HOLD_MOSAIC = 30;
  var RELEASE_MOSAIC = 31;
  function isControlCode(byte) {
    return byte >= 0 && byte <= 31;
  }
  function isAlphaColor(byte) {
    return byte >= ALPHA_BLACK && byte <= ALPHA_WHITE;
  }
  function isMosaicColor(byte) {
    return byte >= MOSAIC_BLACK && byte <= MOSAIC_WHITE;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/state-machine/state-machine.ts
  var ROWS = 24;
  var COLS = 40;
  function createDefaultRowState() {
    return {
      fgColor: 7 /* WHITE */,
      bgColor: 0 /* BLACK */,
      charsetMode: 0 /* TEXT */,
      mosaicType: 0 /* CONTIGUOUS */,
      holdGraphics: false,
      heldMosaic: null,
      heldMosaicType: 0 /* CONTIGUOUS */,
      doubleHeight: false,
      flash: false,
      conceal: false,
      escSwitch: false
    };
  }
  function applySetAfterControlCode(state, code) {
    if (isAlphaColor(code)) {
      state.fgColor = code - ALPHA_BLACK;
      state.charsetMode = 0 /* TEXT */;
      state.conceal = false;
    } else if (isMosaicColor(code)) {
      state.fgColor = code - MOSAIC_BLACK;
      state.charsetMode = 1 /* GRAPHICS */;
      state.conceal = false;
    } else {
      switch (code) {
        case FLASH:
          state.flash = true;
          break;
        case STEADY:
          state.flash = false;
          break;
        case END_BOX:
        case START_BOX:
          break;
        case NORMAL_HEIGHT:
          state.doubleHeight = false;
          break;
        case DOUBLE_HEIGHT:
          state.doubleHeight = true;
          break;
        case CONCEAL:
          state.conceal = true;
          break;
        case CONTIGUOUS_MOSAIC:
          state.mosaicType = 0 /* CONTIGUOUS */;
          break;
        case SEPARATED_MOSAIC:
          state.mosaicType = 1 /* SEPARATED */;
          break;
        case ESC:
          state.escSwitch = !state.escSwitch;
          break;
        case BLACK_BACKGROUND:
          state.bgColor = 0 /* BLACK */;
          break;
        case NEW_BACKGROUND:
          state.bgColor = state.fgColor;
          break;
        case HOLD_MOSAIC:
          state.holdGraphics = true;
          break;
        case RELEASE_MOSAIC:
          state.holdGraphics = false;
          break;
      }
    }
  }
  function controlCodeDisplayChar(state) {
    if (state.holdGraphics && state.heldMosaic !== null) {
      return { char: state.heldMosaic, mode: 1 /* GRAPHICS */, mosType: state.heldMosaicType };
    }
    return { char: 32, mode: state.charsetMode, mosType: state.mosaicType };
  }
  function emitCell(state, char, charsetMode, mosaicType) {
    return {
      char,
      fgColor: state.fgColor,
      bgColor: state.bgColor,
      charsetMode,
      mosaicType,
      doubleHeight: state.doubleHeight,
      doubleHeightBottom: false,
      // set in post-processing
      flash: state.flash,
      conceal: state.conceal
    };
  }
  function processRow(rowData) {
    const state = createDefaultRowState();
    const cells = new Array(COLS);
    for (let col = 0; col < COLS; col++) {
      const byte = rowData[col] & 127;
      if (isControlCode(byte)) {
        if (byte === HOLD_MOSAIC) {
          state.holdGraphics = true;
          const display = controlCodeDisplayChar(state);
          cells[col] = emitCell(state, display.char, display.mode, display.mosType);
        } else if (byte === RELEASE_MOSAIC) {
          const display = controlCodeDisplayChar(state);
          cells[col] = emitCell(state, display.char, display.mode, display.mosType);
          state.holdGraphics = false;
        } else {
          const display = controlCodeDisplayChar(state);
          cells[col] = emitCell(state, display.char, display.mode, display.mosType);
          applySetAfterControlCode(state, byte);
        }
      } else {
        if (state.charsetMode === 1 /* GRAPHICS */ && byte >= 32 && byte < 128) {
          if (byte >= 32 && byte <= 63 || byte >= 96 && byte <= 127) {
            state.heldMosaic = byte;
            state.heldMosaicType = state.mosaicType;
            cells[col] = emitCell(state, byte, 1 /* GRAPHICS */, state.mosaicType);
          } else {
            cells[col] = emitCell(state, byte, 0 /* TEXT */, state.mosaicType);
          }
        } else {
          cells[col] = emitCell(state, byte, state.charsetMode, state.mosaicType);
        }
      }
    }
    return cells;
  }
  function processPage(pageData) {
    const grid = new Array(ROWS);
    for (let row = 0; row < ROWS; row++) {
      grid[row] = processRow(pageData[row]);
    }
    for (let row = 0; row < ROWS - 1; row++) {
      const hasDoubleHeight = grid[row].some((cell) => cell.doubleHeight);
      if (hasDoubleHeight) {
        for (let col = 0; col < COLS; col++) {
          if (grid[row][col].doubleHeight) {
            grid[row + 1][col] = {
              ...grid[row][col],
              doubleHeight: true,
              doubleHeightBottom: true
            };
          }
        }
        row++;
      }
    }
    return grid;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/glyph-system/font-g0.ts
  var FONT_DATA = [
    // 0x20 SPACE
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    // 0x21 !
    [0, 8, 8, 8, 8, 8, 0, 8, 0, 0],
    // 0x22 "
    [0, 20, 20, 20, 0, 0, 0, 0, 0, 0],
    // 0x23 #
    [0, 20, 20, 62, 20, 62, 20, 20, 0, 0],
    // 0x24 $
    [0, 8, 30, 40, 28, 10, 60, 8, 0, 0],
    // 0x25 %
    [0, 50, 52, 8, 8, 16, 22, 38, 0, 0],
    // 0x26 &
    [0, 24, 36, 40, 16, 42, 36, 26, 0, 0],
    // 0x27 '
    [0, 8, 8, 16, 0, 0, 0, 0, 0, 0],
    // 0x28 (
    [0, 4, 8, 16, 16, 16, 8, 4, 0, 0],
    // 0x29 )
    [0, 16, 8, 4, 4, 4, 8, 16, 0, 0],
    // 0x2A *
    [0, 0, 8, 42, 28, 42, 8, 0, 0, 0],
    // 0x2B +
    [0, 0, 8, 8, 62, 8, 8, 0, 0, 0],
    // 0x2C ,
    [0, 0, 0, 0, 0, 0, 8, 8, 16, 0],
    // 0x2D -
    [0, 0, 0, 0, 62, 0, 0, 0, 0, 0],
    // 0x2E .
    [0, 0, 0, 0, 0, 0, 0, 8, 0, 0],
    // 0x2F /
    [0, 2, 4, 4, 8, 16, 16, 32, 0, 0],
    // 0x30 0
    [0, 28, 34, 38, 42, 50, 34, 28, 0, 0],
    // 0x31 1
    [0, 8, 24, 8, 8, 8, 8, 28, 0, 0],
    // 0x32 2
    [0, 28, 34, 2, 4, 8, 16, 62, 0, 0],
    // 0x33 3
    [0, 28, 34, 2, 12, 2, 34, 28, 0, 0],
    // 0x34 4
    [0, 4, 12, 20, 36, 62, 4, 4, 0, 0],
    // 0x35 5
    [0, 62, 32, 60, 2, 2, 34, 28, 0, 0],
    // 0x36 6
    [0, 28, 32, 32, 60, 34, 34, 28, 0, 0],
    // 0x37 7
    [0, 62, 2, 4, 8, 16, 16, 16, 0, 0],
    // 0x38 8
    [0, 28, 34, 34, 28, 34, 34, 28, 0, 0],
    // 0x39 9
    [0, 28, 34, 34, 30, 2, 2, 28, 0, 0],
    // 0x3A :
    [0, 0, 0, 8, 0, 0, 8, 0, 0, 0],
    // 0x3B ;
    [0, 0, 0, 8, 0, 0, 8, 8, 16, 0],
    // 0x3C <
    [0, 2, 4, 8, 16, 8, 4, 2, 0, 0],
    // 0x3D =
    [0, 0, 0, 62, 0, 62, 0, 0, 0, 0],
    // 0x3E >
    [0, 32, 16, 8, 4, 8, 16, 32, 0, 0],
    // 0x3F ?
    [0, 28, 34, 2, 4, 8, 0, 8, 0, 0],
    // 0x40 @
    [0, 28, 34, 46, 42, 46, 32, 28, 0, 0],
    // 0x41 A
    [0, 28, 34, 34, 62, 34, 34, 34, 0, 0],
    // 0x42 B
    [0, 60, 34, 34, 60, 34, 34, 60, 0, 0],
    // 0x43 C
    [0, 28, 34, 32, 32, 32, 34, 28, 0, 0],
    // 0x44 D
    [0, 60, 34, 34, 34, 34, 34, 60, 0, 0],
    // 0x45 E
    [0, 62, 32, 32, 60, 32, 32, 62, 0, 0],
    // 0x46 F
    [0, 62, 32, 32, 60, 32, 32, 32, 0, 0],
    // 0x47 G
    [0, 28, 34, 32, 38, 34, 34, 28, 0, 0],
    // 0x48 H
    [0, 34, 34, 34, 62, 34, 34, 34, 0, 0],
    // 0x49 I
    [0, 28, 8, 8, 8, 8, 8, 28, 0, 0],
    // 0x4A J
    [0, 2, 2, 2, 2, 2, 34, 28, 0, 0],
    // 0x4B K
    [0, 34, 36, 40, 48, 40, 36, 34, 0, 0],
    // 0x4C L
    [0, 32, 32, 32, 32, 32, 32, 62, 0, 0],
    // 0x4D M
    [0, 34, 54, 42, 42, 34, 34, 34, 0, 0],
    // 0x4E N
    [0, 34, 50, 42, 38, 34, 34, 34, 0, 0],
    // 0x4F O
    [0, 28, 34, 34, 34, 34, 34, 28, 0, 0],
    // 0x50 P
    [0, 60, 34, 34, 60, 32, 32, 32, 0, 0],
    // 0x51 Q
    [0, 28, 34, 34, 34, 42, 36, 26, 0, 0],
    // 0x52 R
    [0, 60, 34, 34, 60, 40, 36, 34, 0, 0],
    // 0x53 S
    [0, 28, 34, 32, 28, 2, 34, 28, 0, 0],
    // 0x54 T
    [0, 62, 8, 8, 8, 8, 8, 8, 0, 0],
    // 0x55 U
    [0, 34, 34, 34, 34, 34, 34, 28, 0, 0],
    // 0x56 V
    [0, 34, 34, 34, 34, 20, 20, 8, 0, 0],
    // 0x57 W
    [0, 34, 34, 34, 42, 42, 54, 34, 0, 0],
    // 0x58 X
    [0, 34, 20, 8, 8, 20, 34, 34, 0, 0],
    // 0x59 Y
    [0, 34, 20, 8, 8, 8, 8, 8, 0, 0],
    // 0x5A Z
    [0, 62, 4, 8, 8, 16, 32, 62, 0, 0],
    // 0x5B [
    [0, 28, 16, 16, 16, 16, 16, 28, 0, 0],
    // 0x5C backslash
    [0, 32, 16, 16, 8, 4, 4, 2, 0, 0],
    // 0x5D ]
    [0, 28, 4, 4, 4, 4, 4, 28, 0, 0],
    // 0x5E ^
    [0, 8, 20, 34, 0, 0, 0, 0, 0, 0],
    // 0x5F _
    [0, 0, 0, 0, 0, 0, 0, 62, 0, 0],
    // 0x60 `
    [0, 16, 8, 4, 0, 0, 0, 0, 0, 0],
    // 0x61 a
    [0, 0, 0, 28, 2, 30, 34, 30, 0, 0],
    // 0x62 b
    [0, 32, 32, 60, 34, 34, 34, 60, 0, 0],
    // 0x63 c
    [0, 0, 0, 28, 32, 32, 32, 28, 0, 0],
    // 0x64 d
    [0, 2, 2, 30, 34, 34, 34, 30, 0, 0],
    // 0x65 e
    [0, 0, 0, 28, 34, 62, 32, 28, 0, 0],
    // 0x66 f
    [0, 12, 16, 16, 60, 16, 16, 16, 0, 0],
    // 0x67 g
    [0, 0, 0, 30, 34, 34, 30, 2, 28, 0],
    // 0x68 h
    [0, 32, 32, 60, 34, 34, 34, 34, 0, 0],
    // 0x69 i
    [0, 8, 0, 24, 8, 8, 8, 28, 0, 0],
    // 0x6A j
    [0, 4, 0, 4, 4, 4, 4, 36, 24, 0],
    // 0x6B k
    [0, 32, 32, 36, 40, 48, 40, 36, 0, 0],
    // 0x6C l
    [0, 24, 8, 8, 8, 8, 8, 28, 0, 0],
    // 0x6D m
    [0, 0, 0, 52, 42, 42, 42, 34, 0, 0],
    // 0x6E n
    [0, 0, 0, 60, 34, 34, 34, 34, 0, 0],
    // 0x6F o
    [0, 0, 0, 28, 34, 34, 34, 28, 0, 0],
    // 0x70 p
    [0, 0, 0, 60, 34, 34, 60, 32, 32, 0],
    // 0x71 q
    [0, 0, 0, 30, 34, 34, 30, 2, 2, 0],
    // 0x72 r
    [0, 0, 0, 44, 48, 32, 32, 32, 0, 0],
    // 0x73 s
    [0, 0, 0, 28, 32, 28, 2, 60, 0, 0],
    // 0x74 t
    [0, 16, 16, 60, 16, 16, 16, 12, 0, 0],
    // 0x75 u
    [0, 0, 0, 34, 34, 34, 34, 30, 0, 0],
    // 0x76 v
    [0, 0, 0, 34, 34, 20, 20, 8, 0, 0],
    // 0x77 w
    [0, 0, 0, 34, 42, 42, 54, 34, 0, 0],
    // 0x78 x
    [0, 0, 0, 34, 20, 8, 20, 34, 0, 0],
    // 0x79 y
    [0, 0, 0, 34, 34, 34, 30, 2, 28, 0],
    // 0x7A z
    [0, 0, 0, 62, 4, 8, 16, 62, 0, 0],
    // 0x7B {
    [0, 4, 8, 8, 16, 8, 8, 4, 0, 0],
    // 0x7C |
    [0, 8, 8, 8, 8, 8, 8, 8, 0, 0],
    // 0x7D }
    [0, 16, 8, 8, 4, 8, 8, 16, 0, 0],
    // 0x7E ~
    [0, 18, 44, 0, 0, 0, 0, 0, 0, 0],
    // 0x7F DEL (blank)
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  ];
  function getG0Glyph(charCode) {
    const pixels = new Uint8Array(12 * 10);
    const index = charCode - 32;
    if (index < 0 || index >= FONT_DATA.length) {
      return pixels;
    }
    const rows = FONT_DATA[index];
    for (let y = 0; y < 10; y++) {
      const rowBits = rows[y];
      for (let srcX = 0; srcX < 6; srcX++) {
        const bit = rowBits >> 5 - srcX & 1;
        const dstX = srcX * 2;
        pixels[y * 12 + dstX] = bit;
        pixels[y * 12 + dstX + 1] = bit;
      }
    }
    return pixels;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/glyph-system/glyph-system.ts
  var CELL_WIDTH = 12;
  var CELL_HEIGHT = 10;
  var MOSAIC_COLS = 2;
  var MOSAIC_ROWS = 3;
  var MOSAIC_BLOCK_W = CELL_WIDTH / MOSAIC_COLS;
  var MOSAIC_BLOCK_H = CELL_HEIGHT / MOSAIC_ROWS;
  function renderMosaic(charCode, separated) {
    let bits;
    if (charCode >= 32 && charCode <= 63) {
      bits = charCode - 32;
    } else if (charCode >= 96 && charCode <= 127) {
      bits = charCode - 96 | 32;
    } else {
      bits = 0;
    }
    const pixels = new Uint8Array(CELL_WIDTH * CELL_HEIGHT);
    const rowHeights = [3, 4, 3];
    const colWidths = [MOSAIC_BLOCK_W, CELL_WIDTH - MOSAIC_BLOCK_W];
    const sepGap = separated ? 1 : 0;
    let py = 0;
    for (let br = 0; br < MOSAIC_ROWS; br++) {
      const bh = rowHeights[br];
      for (let dy = 0; dy < bh; dy++) {
        let px = 0;
        for (let bc = 0; bc < MOSAIC_COLS; bc++) {
          const bw = colWidths[bc];
          const bitIndex = br * 2 + bc;
          const filled = bits >> bitIndex & 1;
          for (let dx = 0; dx < bw; dx++) {
            if (filled) {
              const atEdgeX = separated && (dx < sepGap || dx >= bw - sepGap);
              const atEdgeY = separated && (dy < sepGap || dy >= bh - sepGap);
              pixels[(py + dy) * CELL_WIDTH + (px + dx)] = atEdgeX || atEdgeY ? 0 : 1;
            }
          }
          px += bw;
        }
      }
      py += bh;
    }
    return { width: CELL_WIDTH, height: CELL_HEIGHT, pixels };
  }
  function renderG0(charCode) {
    const pixels = getG0Glyph(charCode);
    return { width: CELL_WIDTH, height: CELL_HEIGHT, pixels };
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/glyph-system/national-variants.ts
  var NATIONAL_SUBSETS = {
    english: {},
    // Default ASCII — no remapping
    french: {
      35: 233,
      // é
      36: 239,
      // ï
      64: 224,
      // à
      91: 235,
      // ë
      92: 234,
      // ê
      93: 249,
      // ù
      94: 238,
      // î
      95: 35,
      // #
      96: 232,
      // è
      123: 228,
      // ä
      124: 246,
      // ö
      125: 252,
      // ü
      126: 231
      // ç
    },
    german: {
      35: 35,
      // #
      36: 36,
      // $
      64: 167,
      // §
      91: 196,
      // Ä
      92: 214,
      // Ö
      93: 220,
      // Ü
      94: 94,
      // ^
      95: 95,
      // _
      96: 176,
      // °
      123: 228,
      // ä
      124: 246,
      // ö
      125: 252,
      // ü
      126: 223
      // ß
    },
    swedish: {
      35: 35,
      // #
      36: 164,
      // ¤
      64: 201,
      // É
      91: 196,
      // Ä
      92: 214,
      // Ö
      93: 197,
      // Å
      94: 220,
      // Ü
      95: 95,
      // _
      96: 233,
      // é
      123: 228,
      // ä
      124: 246,
      // ö
      125: 229,
      // å
      126: 252
      // ü
    },
    italian: {
      35: 163,
      // £
      36: 36,
      // $
      64: 233,
      // é
      91: 176,
      // °
      92: 231,
      // ç
      93: 8594,
      // →
      94: 8593,
      // ↑
      95: 35,
      // #
      96: 249,
      // ù
      123: 224,
      // à
      124: 242,
      // ò
      125: 232,
      // è
      126: 236
      // ì
    },
    spanish: {
      35: 231,
      // ç
      36: 36,
      // $
      64: 161,
      // ¡
      91: 225,
      // á
      92: 233,
      // é
      93: 237,
      // í
      94: 243,
      // ó
      95: 250,
      // ú
      96: 191,
      // ¿
      123: 252,
      // ü
      124: 241,
      // ñ
      125: 232,
      // è
      126: 224
      // à
    },
    portuguese: {
      35: 231,
      // ç
      36: 36,
      // $
      64: 161,
      // ¡
      91: 225,
      // á
      92: 234,
      // ê
      93: 237,
      // í
      94: 243,
      // ó
      95: 250,
      // ú
      96: 191,
      // ¿
      123: 252,
      // ü
      124: 241,
      // ñ
      125: 227,
      // ã
      126: 245
      // õ
    },
    polish: {
      35: 35,
      // #
      36: 324,
      // ń
      64: 261,
      // ą
      91: 378,
      // ź
      92: 347,
      // ś
      93: 322,
      // ł
      94: 263,
      // ć
      95: 243,
      // ó
      96: 281,
      // ę
      123: 380,
      // ż
      124: 346,
      // Ś
      125: 321,
      // Ł
      126: 379
      // Ż
    },
    turkish: {
      35: 84,
      // T (with cedilla in full spec)
      36: 287,
      // ğ
      64: 304,
      // İ
      91: 350,
      // Ş
      92: 214,
      // Ö
      93: 199,
      // Ç
      94: 220,
      // Ü
      95: 286,
      // Ğ
      96: 305,
      // ı
      123: 351,
      // ş
      124: 246,
      // ö
      125: 231,
      // ç
      126: 252
      // ü
    }
  };

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/glyph-system/font-national.ts
  var NATIONAL_GLYPHS = {
    // é (U+00E9)
    233: [4, 8, 28, 34, 62, 32, 28, 0, 0, 0],
    // è (U+00E8)
    232: [16, 8, 28, 34, 62, 32, 28, 0, 0, 0],
    // ê (U+00EA)
    234: [8, 20, 28, 34, 62, 32, 28, 0, 0, 0],
    // ë (U+00EB)
    235: [20, 0, 28, 34, 62, 32, 28, 0, 0, 0],
    // à (U+00E0)
    224: [16, 8, 28, 2, 30, 34, 30, 0, 0, 0],
    // â (U+00E2)  — unused in current subsets but good to have
    226: [8, 20, 28, 2, 30, 34, 30, 0, 0, 0],
    // ä (U+00E4)
    228: [20, 0, 28, 2, 30, 34, 30, 0, 0, 0],
    // ö (U+00F6)
    246: [20, 0, 28, 34, 34, 34, 28, 0, 0, 0],
    // ü (U+00FC)
    252: [20, 0, 34, 34, 34, 34, 30, 0, 0, 0],
    // ç (U+00E7)
    231: [0, 0, 28, 32, 32, 28, 8, 16, 0, 0],
    // ñ (U+00F1)
    241: [20, 40, 0, 60, 34, 34, 34, 0, 0, 0],
    // ù (U+00F9)
    249: [16, 8, 34, 34, 34, 34, 30, 0, 0, 0],
    // î (U+00EE)
    238: [8, 20, 0, 24, 8, 8, 28, 0, 0, 0],
    // ï (U+00EF)
    239: [20, 0, 24, 8, 8, 8, 28, 0, 0, 0],
    // ì (U+00EC)
    236: [16, 8, 0, 24, 8, 8, 28, 0, 0, 0],
    // ó (U+00F3)
    243: [4, 8, 28, 34, 34, 34, 28, 0, 0, 0],
    // ò (U+00F2)
    242: [16, 8, 28, 34, 34, 34, 28, 0, 0, 0],
    // ú (U+00FA)
    250: [4, 8, 34, 34, 34, 34, 30, 0, 0, 0],
    // á (U+00E1)
    225: [4, 8, 28, 2, 30, 34, 30, 0, 0, 0],
    // í (U+00ED)
    237: [4, 8, 0, 24, 8, 8, 28, 0, 0, 0],
    // Ä (U+00C4)
    196: [20, 0, 28, 34, 62, 34, 34, 0, 0, 0],
    // Ö (U+00D6)
    214: [20, 0, 28, 34, 34, 34, 28, 0, 0, 0],
    // Ü (U+00DC)
    220: [20, 0, 34, 34, 34, 34, 28, 0, 0, 0],
    // Ç (U+00C7)
    199: [0, 28, 34, 32, 32, 34, 28, 8, 16, 0],
    // É (U+00C9)
    201: [4, 8, 62, 32, 60, 32, 62, 0, 0, 0],
    // Å (U+00C5)
    197: [8, 20, 8, 34, 62, 34, 34, 0, 0, 0],
    // å (U+00E5)
    229: [8, 20, 8, 28, 2, 30, 30, 0, 0, 0],
    // ß (U+00DF)
    223: [0, 28, 34, 60, 34, 34, 60, 32, 0, 0],
    // § (U+00A7)
    167: [0, 28, 32, 28, 34, 28, 2, 28, 0, 0],
    // ° (U+00B0)
    176: [12, 18, 12, 0, 0, 0, 0, 0, 0, 0],
    // £ (U+00A3)
    163: [12, 16, 16, 60, 16, 16, 62, 0, 0, 0],
    // ¡ (U+00A1)
    161: [0, 8, 0, 8, 8, 8, 8, 8, 0, 0],
    // ¿ (U+00BF)
    191: [0, 8, 0, 8, 16, 32, 34, 28, 0, 0],
    // ¤ (U+00A4)
    164: [0, 34, 28, 18, 18, 28, 34, 0, 0, 0],
    // ã (U+00E3)
    227: [18, 44, 0, 28, 2, 30, 30, 0, 0, 0],
    // õ (U+00F5)
    245: [18, 44, 0, 28, 34, 34, 28, 0, 0, 0]
  };
  function getNationalGlyph(codepoint) {
    const rows = NATIONAL_GLYPHS[codepoint];
    if (!rows) return null;
    const pixels = new Uint8Array(12 * 10);
    for (let y = 0; y < 10; y++) {
      const rowBits = rows[y];
      for (let srcX = 0; srcX < 6; srcX++) {
        const bit = rowBits >> 5 - srcX & 1;
        const dstX = srcX * 2;
        pixels[y * 12 + dstX] = bit;
        pixels[y * 12 + dstX + 1] = bit;
      }
    }
    return pixels;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/glyph-system/glyph-cache.ts
  var G0_BASE = 0;
  var G1_CONT_LO = 96;
  var G1_CONT_HI = 128;
  var G1_SEP_LO = 160;
  var G1_SEP_HI = 192;
  var GlyphCache = class {
    constructor() {
      this.glyphs = [];
      this.nationalGlyphs = /* @__PURE__ */ new Map();
      // "subset:charCode" → glyphId
      this.nationalSubset = "english";
      this.buildCache();
    }
    /**
     * Set the active national character subset.
     */
    setNationalSubset(name) {
      this.nationalSubset = name;
    }
    getNationalSubset() {
      return this.nationalSubset;
    }
    /**
     * Resolve a G0 text character to a glyph ID, accounting for national variants.
     */
    resolveG0(charCode) {
      if (charCode < 32 || charCode > 127) return G0_BASE;
      if (this.nationalSubset !== "english") {
        const subset = NATIONAL_SUBSETS[this.nationalSubset];
        if (subset && charCode in subset) {
          return this.getNationalGlyphId(this.nationalSubset, charCode);
        }
      }
      return G0_BASE + (charCode - 32);
    }
    /**
     * Resolve a G1 mosaic character to a glyph ID.
     */
    resolveG1(charCode, separated) {
      if (charCode >= 32 && charCode <= 63) {
        return separated ? G1_SEP_LO + (charCode - 32) : G1_CONT_LO + (charCode - 32);
      }
      if (charCode >= 96 && charCode <= 127) {
        return separated ? G1_SEP_HI + (charCode - 96) : G1_CONT_HI + (charCode - 96);
      }
      return this.resolveG0(charCode);
    }
    /**
     * Get a glyph by its ID.
     */
    getGlyph(id) {
      if (id >= 0 && id < this.glyphs.length) {
        return this.glyphs[id];
      }
      return this.glyphs[0];
    }
    /**
     * Total number of cached glyphs.
     */
    get size() {
      return this.glyphs.length;
    }
    buildCache() {
      for (let ch = 32; ch <= 127; ch++) {
        this.glyphs.push(renderG0(ch));
      }
      for (let ch = 32; ch <= 63; ch++) {
        this.glyphs.push(renderMosaic(ch, false));
      }
      for (let ch = 96; ch <= 127; ch++) {
        this.glyphs.push(renderMosaic(ch, false));
      }
      for (let ch = 32; ch <= 63; ch++) {
        this.glyphs.push(renderMosaic(ch, true));
      }
      for (let ch = 96; ch <= 127; ch++) {
        this.glyphs.push(renderMosaic(ch, true));
      }
    }
    getNationalGlyphId(subset, charCode) {
      const key = `${subset}:${charCode}`;
      const existing = this.nationalGlyphs.get(key);
      if (existing !== void 0) return existing;
      const subsetData = NATIONAL_SUBSETS[subset];
      const unicodeCodepoint = subsetData?.[charCode];
      let pixels = null;
      if (unicodeCodepoint !== void 0) {
        pixels = getNationalGlyph(unicodeCodepoint);
      }
      const glyph = pixels ? { width: CELL_WIDTH, height: CELL_HEIGHT, pixels } : renderG0(charCode);
      const id = this.glyphs.length;
      this.glyphs.push(glyph);
      this.nationalGlyphs.set(key, id);
      return id;
    }
  };

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/render-buffer/render-buffer.ts
  var ROWS2 = 24;
  var COLS2 = 40;
  var BUFFER_WIDTH = COLS2 * CELL_WIDTH;
  var BUFFER_HEIGHT = ROWS2 * CELL_HEIGHT;
  var PALETTE = [
    [0, 0, 0],
    // BLACK
    [255, 0, 0],
    // RED
    [0, 255, 0],
    // GREEN
    [255, 255, 0],
    // YELLOW
    [0, 0, 255],
    // BLUE
    [255, 0, 255],
    // MAGENTA
    [0, 255, 255],
    // CYAN
    [255, 255, 255]
    // WHITE
  ];
  var defaultCache = null;
  function getDefaultCache() {
    if (!defaultCache) defaultCache = new GlyphCache();
    return defaultCache;
  }
  function resolveCell(cell, cache) {
    let glyphId;
    if (cell.charsetMode === 1 /* GRAPHICS */) {
      const isMosaic = cell.char >= 32 && cell.char <= 63 || cell.char >= 96 && cell.char <= 127;
      if (isMosaic) {
        glyphId = cache.resolveG1(cell.char, cell.mosaicType === 1 /* SEPARATED */);
      } else {
        glyphId = cache.resolveG0(cell.char);
      }
    } else {
      glyphId = cache.resolveG0(cell.char);
    }
    return {
      glyphId,
      fg: cell.fgColor,
      bg: cell.bgColor,
      flash: cell.flash,
      conceal: cell.conceal,
      doubleHeight: cell.doubleHeight,
      doubleHeightBottom: cell.doubleHeightBottom
    };
  }
  function resolveGrid(grid, cache) {
    const c = cache ?? getDefaultCache();
    const resolved = new Array(ROWS2);
    for (let row = 0; row < ROWS2; row++) {
      resolved[row] = new Array(COLS2);
      for (let col = 0; col < COLS2; col++) {
        resolved[row][col] = resolveCell(grid[row][col], c);
      }
    }
    return resolved;
  }
  function renderGridToBuffer(renderGrid, flashPhase = true, reveal = false, cache) {
    const c = cache ?? getDefaultCache();
    const data = new Uint8ClampedArray(BUFFER_WIDTH * BUFFER_HEIGHT * 4);
    for (let row = 0; row < ROWS2; row++) {
      for (let col = 0; col < COLS2; col++) {
        const cell = renderGrid[row][col];
        renderCellToPixels(data, row, col, cell, flashPhase, reveal, c);
      }
    }
    return { width: BUFFER_WIDTH, height: BUFFER_HEIGHT, data };
  }
  function renderToBuffer(grid, flashPhase = true, reveal = false, cache) {
    const c = cache ?? getDefaultCache();
    const renderGrid = resolveGrid(grid, c);
    return renderGridToBuffer(renderGrid, flashPhase, reveal, c);
  }
  function renderCellToPixels(data, row, col, cell, flashPhase, reveal, cache) {
    const fg = PALETTE[cell.fg];
    const bg = PALETTE[cell.bg];
    const flashHidden = cell.flash && !flashPhase;
    const concealHidden = cell.conceal && !reveal;
    const hidden = flashHidden || concealHidden;
    const glyph = hidden ? null : cache.getGlyph(cell.glyphId);
    const baseX = col * CELL_WIDTH;
    const baseY = row * CELL_HEIGHT;
    for (let y = 0; y < CELL_HEIGHT; y++) {
      for (let x = 0; x < CELL_WIDTH; x++) {
        let pixel = 0;
        if (glyph) {
          let glyphY = y;
          if (cell.doubleHeight && !cell.doubleHeightBottom) {
            glyphY = Math.floor(y / 2);
          } else if (cell.doubleHeightBottom) {
            glyphY = Math.floor(y / 2) + Math.floor(CELL_HEIGHT / 2);
            if (glyphY >= CELL_HEIGHT) glyphY = CELL_HEIGHT - 1;
          }
          pixel = glyph.pixels[glyphY * CELL_WIDTH + x];
        }
        const color = pixel ? fg : bg;
        const idx = ((baseY + y) * BUFFER_WIDTH + (baseX + x)) * 4;
        data[idx] = color[0];
        data[idx + 1] = color[1];
        data[idx + 2] = color[2];
        data[idx + 3] = 255;
      }
    }
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/timing-engine/timing-engine.ts
  var FLASH_INTERVAL_MS = 1e3;
  function createTimingState() {
    return {
      flashPhase: true,
      elapsed: 0
    };
  }
  function advanceTiming(state, deltaMs) {
    const elapsed = state.elapsed + deltaMs;
    const flashPhase = Math.floor(elapsed / (FLASH_INTERVAL_MS / 2)) % 2 === 0;
    return { flashPhase, elapsed };
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/crt/shaderOverlay.ts
  var vertexShaderSource = `
attribute vec2 a_position;
attribute vec2 a_texCoord;
varying vec2 v_texCoord;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;
  var crtFragmentSource = `
precision highp float;

uniform sampler2D u_texture;
uniform sampler2D u_prevFrame;
uniform sampler2D u_bloom;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_phosphorDecay;

varying vec2 v_texCoord;

#define PI 3.14159265359
#define BLOOM_STRENGTH 0.35
#define HALATION_STRENGTH 0.18
#define MASK_STRENGTH 0.10
#define NOISE_STRENGTH 0.002
#define FLICKER_STRENGTH 0.05
#define CURVATURE_STRENGTH 0.0
#define CORNER_RADIUS 0.0

const vec2 vRes = vec2(480.0, 240.0);
const vec2 vTexel = vec2(1.0 / 480.0, 1.0 / 240.0);

vec3 toLinear(vec3 c) { return c * c; }
vec3 toGamma(vec3 c) { return sqrt(c); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 noise3(vec2 co, float t) {
  float r = fract(sin(dot(co + t, vec2(12.9898, 78.233))) * 43758.5453);
  float g = fract(sin(dot(co + t, vec2(93.9898, 67.345))) * 43758.5453);
  float b = fract(sin(dot(co + t, vec2(41.9898, 29.876))) * 43758.5453);
  return vec3(r, g, b) * 2.0 - 1.0;
}

vec2 curveUV(vec2 uv) {
  vec2 c = uv * 2.0 - 1.0;
  c *= 1.0 + dot(c, c) * CURVATURE_STRENGTH;
  return c * 0.5 + 0.5;
}

float roundedRectSDF(vec2 uv, vec2 s, float r) {
  vec2 d = abs(uv - 0.5) * 2.0 - s + r;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r;
}

vec3 maxSample(vec2 uv) {
  vec2 vs = vec2(0.0, 0.4 * vTexel.y);
  vec2 hs = vec2(0.4 * vTexel.x, 0.0);
  vec3 s0 = toLinear(texture2D(u_texture, uv).rgb);
  vec3 s1 = toLinear(texture2D(u_texture, uv - vs).rgb);
  vec3 s2 = toLinear(texture2D(u_texture, uv + vs).rgb);
  vec3 s3 = toLinear(texture2D(u_texture, uv - hs).rgb);
  vec3 s4 = toLinear(texture2D(u_texture, uv + hs).rgb);
  return max(max(max(s0, s1), max(s2, s3)), s4);
}

vec3 getBlur(vec2 uv) {
  vec3 r = toLinear(texture2D(u_texture, uv).rgb) * 0.4;
  r += toLinear(texture2D(u_texture, uv + vec2(-vTexel.x, 0.0)).rgb) * 0.15;
  r += toLinear(texture2D(u_texture, uv + vec2( vTexel.x, 0.0)).rgb) * 0.15;
  r += toLinear(texture2D(u_texture, uv + vec2(0.0, -vTexel.y)).rgb) * 0.15;
  r += toLinear(texture2D(u_texture, uv + vec2(0.0,  vTexel.y)).rgb) * 0.15;
  return r;
}

void main() {
  vec2 uv = v_texCoord;

  // No corner clipping \u2014 full rectangle
  float cornerMask = 1.0;

  vec2 curved = uv;  // No barrel distortion

  float jitterLine = floor(curved.y * vRes.y);
  float hJitter = fract(sin(jitterLine * 54.37 + floor(u_time * 12.0) * 7.13) * 43758.5) - 0.5;
  curved.x += hJitter * 0.0008;

  const float margin = 0.001;
  if (curved.x < -margin || curved.x > 1.0 + margin ||
      curved.y < -margin || curved.y > 1.0 + margin) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  curved = clamp(curved, 0.0, 1.0);

  vec3 loadSampleCrt = texture2D(u_bloom, vec2(0.25, 0.75)).rgb
                     + texture2D(u_bloom, vec2(0.75, 0.75)).rgb
                     + texture2D(u_bloom, vec2(0.25, 0.25)).rgb
                     + texture2D(u_bloom, vec2(0.75, 0.25)).rgb;
  float screenLoadCrt = luma(loadSampleCrt * 0.25);
  float dynamicBloom = 1.0 + screenLoadCrt * 0.3;

  float pitch = u_resolution.y / vRes.y;

  vec2 vPos = curved * vRes;
  vec2 pxCenter = (floor(vPos) + 0.5) / vRes;

  vec3 center = maxSample(pxCenter);
  vec3 colL = toLinear(texture2D(u_texture, pxCenter - vec2(vTexel.x, 0.0)).rgb);
  vec3 colR = toLinear(texture2D(u_texture, pxCenter + vec2(vTexel.x, 0.0)).rgb);

  float blendAmt = mix(0.12, 0.06, smoothstep(1.5, 3.0, pitch));
  float fx = fract(vPos.x);
  float wL = blendAmt * (1.0 - fx);
  float wR = blendAmt * fx;
  vec3 color = center * (1.0 - wL - wR) + colL * wL + colR * wR;

  float edgeDet = abs(luma(center) - luma(colL)) + abs(luma(center) - luma(colR));
  color += (center - (colL + colR) * 0.5) * edgeDet * 0.15;

  vec3 tightBlur = getBlur(pxCenter);
  color += max(tightBlur - 0.6, 0.0) * 2.5 * BLOOM_STRENGTH * dynamicBloom;

  vec2 ht = vTexel * 3.0;
  vec3 halation = toLinear(texture2D(u_texture, pxCenter + vec2(-ht.x, 0.0)).rgb)
                + toLinear(texture2D(u_texture, pxCenter + vec2( ht.x, 0.0)).rgb)
                + toLinear(texture2D(u_texture, pxCenter + vec2(0.0, -ht.y)).rgb)
                + toLinear(texture2D(u_texture, pxCenter + vec2(0.0,  ht.y)).rgb);
  color += max(halation * 0.25 - 0.45, 0.0) * 1.5 * HALATION_STRENGTH * dynamicBloom;

  float virtualY = curved.y * vRes.y;
  float d = fract(virtualY) - 0.5;

  // Tighter beam = more visible scanline gaps
  float baseSigma = mix(0.38, 0.18, smoothstep(1.5, 3.0, pitch));
  float bright = max(max(color.r, color.g), color.b);
  float sigma = baseSigma + bright * 0.06;
  float beam = exp(-0.5 * d * d / (sigma * sigma));
  // Always apply scanlines (no fade-out at low pitch)
  color *= beam;

  float mx = mod(gl_FragCoord.x, 3.0);
  vec3 mask;
  if (mx < 1.0) {
    mask = vec3(1.0 + MASK_STRENGTH, 1.0 - MASK_STRENGTH * 0.5, 1.0 - MASK_STRENGTH * 0.5);
  } else if (mx < 2.0) {
    mask = vec3(1.0 - MASK_STRENGTH * 0.5, 1.0 + MASK_STRENGTH, 1.0 - MASK_STRENGTH * 0.5);
  } else {
    mask = vec3(1.0 - MASK_STRENGTH * 0.5, 1.0 - MASK_STRENGTH * 0.5, 1.0 + MASK_STRENGTH);
  }
  float sep = smoothstep(0.0, 0.5, mx) * smoothstep(3.0, 2.5, mx);
  mask *= mix(0.88, 1.0, sep);
  color *= mix(vec3(1.0), mask, smoothstep(1.0, 2.0, pitch));

  float moirePhase = sin(curved.y * vRes.y * PI + mx * PI * 0.667 + u_time * 2.0);
  color *= 1.0 + moirePhase * 0.006;

  float convergeDist = length(curved - 0.5);
  float convergeAmt = convergeDist * convergeDist * 0.006;
  vec2 convergeDir = normalize(curved - 0.5 + 0.001);
  vec2 rUV = clamp(curved + convergeDir * convergeAmt, 0.0, 1.0);
  vec2 bUV = clamp(curved - convergeDir * convergeAmt, 0.0, 1.0);
  color.r = mix(color.r, toLinear(texture2D(u_texture, rUV).rgb).r, 0.6);
  color.b = mix(color.b, toLinear(texture2D(u_texture, bUV).rgb).b, 0.6);

  // PAL warm color temperature
  color *= vec3(0.97, 0.94, 0.90);

  float gray = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(gray), color, 1.06);

  float fieldPhase = mod(floor(u_time * 25.0), 2.0);  // 25fps PAL
  float scanIdx = floor(virtualY);
  float interlace = mod(scanIdx + fieldPhase, 2.0);
  color *= 1.0 - interlace * 0.012 * smoothstep(1.5, 2.5, pitch);

  vec2 ctr = curved * 2.0 - 1.0;
  color *= 1.0 - dot(ctr, ctr) * 0.10;

  float bandPos = fract(curved.y * 0.5 - u_time * 0.06);
  float band = smoothstep(0.0, 0.15, bandPos) * smoothstep(0.45, 0.15, bandPos);
  color *= 1.0 + band * 0.10;

  color += noise3(floor(vPos), u_time) * NOISE_STRENGTH;

  float flicker = sin(u_time * 13.7) * 0.5 + sin(u_time * 7.3) * 0.3 + sin(u_time * 23.1) * 0.2;
  float cb = max(max(color.r, color.g), color.b);
  color *= 1.0 + flicker * FLICKER_STRENGTH * (1.0 + cb * 0.5);

  vec3 prevCrt = toLinear(texture2D(u_prevFrame, vec2(uv.x, 1.0 - uv.y)).rgb);
  color = max(color, prevCrt * u_phosphorDecay);

  color *= cornerMask;
  gl_FragColor = vec4(clamp(toGamma(color), 0.0, 1.0), 0.0);
}
`;
  var bloomDownsampleFragSrc = `
precision highp float;
uniform sampler2D u_texture;
uniform vec2 u_resolution;
varying vec2 v_texCoord;

void main() {
  vec2 texelSize = 1.0 / u_resolution;
  vec2 halfTexel = texelSize * 0.5;
  vec3 a = texture2D(u_texture, v_texCoord + vec2(-halfTexel.x, -halfTexel.y)).rgb;
  vec3 b = texture2D(u_texture, v_texCoord + vec2( halfTexel.x, -halfTexel.y)).rgb;
  vec3 c = texture2D(u_texture, v_texCoord + vec2(-halfTexel.x,  halfTexel.y)).rgb;
  vec3 d = texture2D(u_texture, v_texCoord + vec2( halfTexel.x,  halfTexel.y)).rgb;
  vec3 color = (a + b + c + d) * 0.25;
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  float knee = 0.25;
  float threshold = 0.15;
  float soft = luma - threshold + knee;
  soft = clamp(soft / (2.0 * knee), 0.0, 1.0);
  soft = soft * soft;
  float contribution = max(soft, step(threshold + knee, luma));
  gl_FragColor = vec4(color * contribution, 1.0);
}
`;
  var blurFragSrc = `
precision highp float;
uniform sampler2D u_texture;
uniform vec2 u_direction;
uniform vec2 u_resolution;
varying vec2 v_texCoord;

void main() {
  vec2 texelSize = u_direction / u_resolution;
  vec3 result = vec3(0.0);
  result += texture2D(u_texture, v_texCoord + texelSize * -4.0).rgb * 0.0162;
  result += texture2D(u_texture, v_texCoord + texelSize * -3.0).rgb * 0.0540;
  result += texture2D(u_texture, v_texCoord + texelSize * -2.0).rgb * 0.1216;
  result += texture2D(u_texture, v_texCoord + texelSize * -1.0).rgb * 0.1945;
  result += texture2D(u_texture, v_texCoord).rgb * 0.2270;
  result += texture2D(u_texture, v_texCoord + texelSize *  1.0).rgb * 0.1945;
  result += texture2D(u_texture, v_texCoord + texelSize *  2.0).rgb * 0.1216;
  result += texture2D(u_texture, v_texCoord + texelSize *  3.0).rgb * 0.0540;
  result += texture2D(u_texture, v_texCoord + texelSize *  4.0).rgb * 0.0162;
  gl_FragColor = vec4(result, 1.0);
}
`;
  var passthroughFragmentSource = `
precision highp float;
uniform sampler2D u_texture;
varying vec2 v_texCoord;
void main() {
  vec4 c = texture2D(u_texture, vec2(v_texCoord.x, 1.0 - v_texCoord.y));
  gl_FragColor = vec4(c.rgb, 1.0);
}
`;
  function compileShader(gl, src, type) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }
  function buildProgram(gl, vertSrc, fragSrc) {
    const vs = compileShader(gl, vertSrc, gl.VERTEX_SHADER);
    const fs = compileShader(gl, fragSrc, gl.FRAGMENT_SHADER);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(prog));
      return null;
    }
    return {
      program: prog,
      aPosition: gl.getAttribLocation(prog, "a_position"),
      aTexCoord: gl.getAttribLocation(prog, "a_texCoord"),
      uResolution: gl.getUniformLocation(prog, "u_resolution"),
      uTime: gl.getUniformLocation(prog, "u_time")
    };
  }
  function createCRTOverlay(sourceCanvas) {
    const overlay = document.createElement("canvas");
    overlay.style.position = "fixed";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "1000";
    const updatePosition = () => {
      const rect = sourceCanvas.getBoundingClientRect();
      overlay.style.left = rect.left + "px";
      overlay.style.top = rect.top + "px";
      overlay.width = Math.round(rect.width);
      overlay.height = Math.round(rect.height);
      overlay.style.width = rect.width + "px";
      overlay.style.height = rect.height + "px";
    };
    document.body.appendChild(overlay);
    setTimeout(updatePosition, 0);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition);
    const gl = overlay.getContext("webgl") || overlay.getContext("experimental-webgl");
    if (!gl) {
      console.error("WebGL not supported");
      return null;
    }
    const programs = {
      crt: buildProgram(gl, vertexShaderSource, crtFragmentSource),
      bloomDownsample: buildProgram(gl, vertexShaderSource, bloomDownsampleFragSrc),
      blur: buildProgram(gl, vertexShaderSource, blurFragSrc),
      passthrough: buildProgram(gl, vertexShaderSource, passthroughFragmentSource)
    };
    if (!programs.crt || !programs.blur || !programs.bloomDownsample || !programs.passthrough) {
      console.error("Failed to compile CRT shaders");
      return null;
    }
    const blurUDirection = gl.getUniformLocation(programs.blur.program, "u_direction");
    const crtUTexture = gl.getUniformLocation(programs.crt.program, "u_texture");
    const crtUPrevFrame = gl.getUniformLocation(programs.crt.program, "u_prevFrame");
    const crtUBloom = gl.getUniformLocation(programs.crt.program, "u_bloom");
    const crtUPhosphorDecay = gl.getUniformLocation(programs.crt.program, "u_phosphorDecay");
    let persistA = null, persistB = null;
    let persistW = 0, persistH = 0, pingPong = 0;
    let bloomA = null, bloomB = null;
    let bloomW = 0, bloomH = 0;
    function makeFBO(w, h) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { fb, tex };
    }
    function ensurePersistFBOs(w, h) {
      if (persistW === w && persistH === h) return;
      persistA = makeFBO(w, h);
      persistB = makeFBO(w, h);
      persistW = w;
      persistH = h;
      pingPong = 0;
    }
    function ensureBloomFBOs(w, h) {
      const hw = Math.max(1, Math.floor(w / 2));
      const hh = Math.max(1, Math.floor(h / 2));
      if (bloomW === hw && bloomH === hh) return;
      bloomA = makeFBO(hw, hh);
      bloomB = makeFBO(hw, hh);
      bloomW = hw;
      bloomH = hh;
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1,
      -1,
      0,
      1,
      1,
      -1,
      1,
      1,
      -1,
      1,
      0,
      0,
      1,
      1,
      1,
      0
    ]), gl.STATIC_DRAW);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.clearColor(0, 0, 0, 0);
    function activate(prog) {
      gl.useProgram(prog.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(prog.aPosition);
      gl.vertexAttribPointer(prog.aPosition, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(prog.aTexCoord);
      gl.vertexAttribPointer(prog.aTexCoord, 2, gl.FLOAT, false, 16, 8);
    }
    let lastRenderTime = 0;
    function renderCRT() {
      updatePosition();
      if (overlay.width <= 0 || overlay.height <= 0) {
        requestAnimationFrame(renderCRT);
        return;
      }
      const now = performance.now() / 1e3;
      const dt = lastRenderTime > 0 ? Math.min(now - lastRenderTime, 0.1) : 1 / 60;
      lastRenderTime = now;
      ensurePersistFBOs(overlay.width, overlay.height);
      ensureBloomFBOs(overlay.width, overlay.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
      activate(programs.bloomDownsample);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fb);
      gl.viewport(0, 0, bloomW, bloomH);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1i(gl.getUniformLocation(programs.bloomDownsample.program, "u_texture"), 0);
      gl.uniform2f(programs.bloomDownsample.uResolution, sourceCanvas.width, sourceCanvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      activate(programs.blur);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fb);
      gl.viewport(0, 0, bloomW, bloomH);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      gl.uniform1i(gl.getUniformLocation(programs.blur.program, "u_texture"), 0);
      gl.uniform2f(blurUDirection, 1, 0);
      gl.uniform2f(programs.blur.uResolution, bloomW, bloomH);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      activate(programs.blur);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fb);
      gl.viewport(0, 0, bloomW, bloomH);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
      gl.uniform2f(blurUDirection, 0, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const writeFBO = pingPong === 0 ? persistA : persistB;
      const readFBO = pingPong === 0 ? persistB : persistA;
      activate(programs.crt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFBO.fb);
      gl.viewport(0, 0, persistW, persistH);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(crtUTexture, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      gl.uniform1i(crtUBloom, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, readFBO.tex);
      gl.uniform1i(crtUPrevFrame, 2);
      gl.uniform2f(programs.crt.uResolution, overlay.width, overlay.height);
      gl.uniform1f(programs.crt.uTime, now);
      gl.uniform1f(crtUPhosphorDecay, Math.pow(0.15, dt * 60));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      activate(programs.passthrough);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, overlay.width, overlay.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, writeFBO.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      pingPong = 1 - pingPong;
      requestAnimationFrame(renderCRT);
    }
    setTimeout(renderCRT, 50);
    return overlay;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/compile/rowCompiler.ts
  var COLS3 = 40;
  function compileRow(row, diag) {
    const bytes = new Uint8Array(COLS3);
    let col = 0;
    for (const token of row.tokens) {
      if (col >= COLS3) {
        diag?.warning("ROW_OVERFLOW", `Row ${row.index} exceeds 40 columns, truncated`, { row: row.index, col });
        break;
      }
      switch (token.kind) {
        case "char":
          if (token.codepoint7 < 32 || token.codepoint7 > 127) {
            diag?.error("INVALID_CHAR", `Invalid char code 0x${token.codepoint7.toString(16)} at col ${col}`, { row: row.index, col });
            bytes[col++] = 32;
          } else {
            bytes[col++] = token.codepoint7;
          }
          break;
        case "mosaic":
          if (token.codepoint7 < 32 || token.codepoint7 > 127) {
            diag?.error("INVALID_MOSAIC", `Invalid mosaic code 0x${token.codepoint7.toString(16)} at col ${col}`, { row: row.index, col });
            bytes[col++] = 32;
          } else {
            bytes[col++] = token.codepoint7;
          }
          break;
        case "control":
          if (token.codepoint7 < 0 || token.codepoint7 > 31) {
            diag?.error("INVALID_CONTROL", `Invalid control code 0x${token.codepoint7.toString(16)} at col ${col}`, { row: row.index, col });
            bytes[col++] = 32;
          } else {
            bytes[col++] = token.codepoint7;
          }
          break;
        case "fill": {
          const fillByte = token.codepoint7;
          for (let i = 0; i < token.count && col < COLS3; i++) {
            bytes[col++] = fillByte;
          }
          break;
        }
        case "comment":
          break;
      }
    }
    while (col < COLS3) {
      bytes[col++] = 32;
    }
    return { rowNumber: row.index, bytes40: bytes };
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/packet-decoder/hamming.ts
  var HAMMING_8_4_TABLE = new Uint8Array([
    1,
    255,
    1,
    1,
    255,
    0,
    1,
    255,
    255,
    2,
    1,
    255,
    10,
    255,
    255,
    7,
    255,
    0,
    1,
    255,
    0,
    0,
    255,
    0,
    6,
    255,
    255,
    11,
    255,
    0,
    3,
    255,
    255,
    12,
    1,
    255,
    4,
    255,
    255,
    7,
    6,
    255,
    255,
    7,
    255,
    7,
    7,
    7,
    6,
    255,
    255,
    5,
    255,
    0,
    13,
    255,
    6,
    6,
    6,
    255,
    6,
    255,
    255,
    7,
    255,
    2,
    1,
    255,
    4,
    255,
    255,
    9,
    2,
    2,
    255,
    2,
    255,
    2,
    3,
    255,
    8,
    255,
    255,
    5,
    255,
    0,
    3,
    255,
    255,
    2,
    3,
    255,
    3,
    255,
    3,
    3,
    4,
    255,
    255,
    5,
    4,
    4,
    4,
    255,
    255,
    2,
    15,
    255,
    4,
    255,
    255,
    7,
    255,
    5,
    5,
    5,
    4,
    255,
    255,
    5,
    6,
    255,
    255,
    5,
    255,
    14,
    3,
    255,
    255,
    12,
    1,
    255,
    10,
    255,
    255,
    9,
    10,
    255,
    255,
    11,
    10,
    10,
    10,
    255,
    8,
    255,
    255,
    11,
    255,
    0,
    13,
    255,
    255,
    11,
    11,
    11,
    10,
    255,
    255,
    11,
    12,
    12,
    255,
    12,
    255,
    12,
    13,
    255,
    255,
    12,
    15,
    255,
    10,
    255,
    255,
    7,
    255,
    12,
    13,
    255,
    13,
    255,
    13,
    13,
    6,
    255,
    255,
    11,
    255,
    14,
    13,
    255,
    8,
    255,
    255,
    9,
    255,
    9,
    9,
    9,
    255,
    2,
    15,
    255,
    10,
    255,
    255,
    9,
    8,
    8,
    8,
    255,
    8,
    255,
    255,
    9,
    8,
    255,
    255,
    11,
    255,
    14,
    3,
    255,
    255,
    12,
    15,
    255,
    4,
    255,
    255,
    9,
    15,
    255,
    15,
    15,
    255,
    14,
    15,
    255,
    8,
    255,
    255,
    5,
    255,
    14,
    13,
    255,
    255,
    14,
    15,
    255,
    14,
    14,
    255,
    14
  ]);
  function hammingDecode84(byte) {
    const val = HAMMING_8_4_TABLE[byte & 255];
    return val === 255 ? -1 : val;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/compile/hamming.ts
  var HAMMING_ENCODE_TABLE = buildEncodeTable();
  function buildEncodeTable() {
    const table = new Uint8Array(16);
    for (let byte = 0; byte < 256; byte++) {
      const decoded = hammingDecode84(byte);
      if (decoded >= 0 && decoded < 16 && table[decoded] === 0 && decoded !== 0) {
        table[decoded] = byte;
      }
      if (decoded === 0 && byte > 0 && table[0] === 0) {
      }
    }
    for (let byte = 0; byte < 256; byte++) {
      if (hammingDecode84(byte) === 0) {
        table[0] = byte;
        break;
      }
    }
    return table;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/tti/ttiLexer.ts
  function lexTti(input) {
    const lines = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    const records = [];
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const lineNumber = i + 1;
      if (raw.trim() === "") continue;
      const commaIndex = raw.indexOf(",");
      if (commaIndex >= 1 && commaIndex <= 3) {
        const command = raw.substring(0, commaIndex).trim().toUpperCase();
        const payload = raw.substring(commaIndex + 1);
        let parts;
        if (command === "OL") {
          const olComma = payload.indexOf(",");
          if (olComma !== -1) {
            parts = [payload.substring(0, olComma), payload.substring(olComma + 1)];
          } else {
            parts = [payload];
          }
        } else {
          parts = payload.split(",");
        }
        records.push({ command, raw, parts, lineNumber });
      } else {
        records.push({ command: "", raw, parts: [], lineNumber });
      }
    }
    return records;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/tti/ttiParser.ts
  function parseTtiRecords(records) {
    const pages = [];
    const servicePreserved = [];
    let current = null;
    let pendingDescription;
    for (const record of records) {
      if (record.command === "") {
        const scope = current ? "subpage" : "service";
        const target = current ? current.preservedRecords : servicePreserved;
        target.push({ command: "", raw: record.raw, pageScope: scope });
        continue;
      }
      switch (record.command) {
        case "PN": {
          const pn = parsePNRecord(record.parts);
          current = {
            pageNumber: pn.pageNumber,
            subcode: pn.subcode,
            outputLines: [],
            preservedRecords: []
          };
          if (pendingDescription !== void 0) {
            current.description = pendingDescription;
            pendingDescription = void 0;
          }
          pages.push(current);
          break;
        }
        case "DE": {
          if (current) {
            current.description = record.parts.join(",").trim();
          } else {
            pendingDescription = record.parts.join(",").trim();
          }
          break;
        }
        case "CT": {
          if (current) {
            const ct = parseCTRecord(record.parts);
            current.cycleMode = ct.mode;
            current.cycleValue = ct.value;
          }
          break;
        }
        case "SC": {
          if (current) {
            current.subcode = parseInt(record.parts[0], 16) || 0;
          }
          break;
        }
        case "PS": {
          if (current) {
            current.pageStatus = parseInt(record.parts[0], 16) || 0;
          }
          break;
        }
        case "OL": {
          if (current) {
            const ol = parseOLRecord(record.parts);
            if (ol) current.outputLines.push(ol);
          }
          break;
        }
        case "FL": {
          if (current) {
            current.fastextLinks = parseFLRecord(record.parts);
          }
          break;
        }
        default: {
          const scope = current ? "subpage" : "service";
          const target = current ? current.preservedRecords : servicePreserved;
          target.push({ command: record.command, raw: record.raw, pageScope: scope });
          break;
        }
      }
    }
    return { pages, servicePreserved };
  }
  function parsePNRecord(parts) {
    const raw = parts[0]?.trim() ?? "10000";
    if (raw.length < 3) return { pageNumber: 256, subcode: 0 };
    const pageHex = raw.substring(0, 3);
    const pageNumber = parseInt(pageHex, 16);
    if (isNaN(pageNumber)) return { pageNumber: 256, subcode: 0 };
    let subcode = 0;
    if (raw.length > 3) {
      const scHex = raw.substring(3);
      subcode = parseInt(scHex, 16);
      if (isNaN(subcode)) subcode = 0;
    }
    return { pageNumber, subcode };
  }
  function parseCTRecord(parts) {
    const value = parseInt(parts[0]?.trim() ?? "0", 10);
    const modeStr = (parts[1]?.trim() ?? "C").toUpperCase();
    return {
      mode: modeStr === "T" ? "time" : "cycle",
      value: isNaN(value) ? 0 : value
    };
  }
  function parseOLRecord(parts) {
    const lineNum = parseInt(parts[0]?.trim() ?? "", 10);
    if (isNaN(lineNum)) return null;
    const content = parts.length > 1 ? parts[1] : "";
    return { lineNumber: lineNum, content };
  }
  function parseFLRecord(parts) {
    return parts.map((p) => {
      const val = parseInt(p.trim(), 16);
      return isNaN(val) ? 0 : val;
    });
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/model/factories.ts
  var ROWS_PER_PAGE = 24;
  var COLS_PER_ROW = 40;
  function createEmptyPage(pageNumber) {
    return {
      pageNumber,
      subpages: [createEmptySubpage(0)],
      serviceFlags: createDefaultServiceFlags(),
      fastext: null
    };
  }
  function createDefaultServiceFlags() {
    return {
      serialMagazine: false
    };
  }
  function createEmptySubpage(subcode = 0, languageSubset = "english") {
    const rows = [];
    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      rows.push(createEmptyRow(i));
    }
    return {
      subcode,
      rows,
      languageSubset,
      pageFlags: createDefaultPageFlags()
    };
  }
  function createDefaultPageFlags() {
    return {
      erasePage: true,
      newsflash: false,
      subtitle: false,
      suppressHeader: false,
      updateIndicator: false,
      interruptedSequence: false,
      inhibitDisplay: false
    };
  }
  function createEmptyRow(index) {
    return {
      index,
      tokens: [{ kind: "fill", count: COLS_PER_ROW, codepoint7: 32 }]
    };
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/tti/ttiTranslations.ts
  var TTI_CONTROL_OFFSET = 128;
  function ttiByteToTeletext(byte) {
    if (byte >= 128 && byte <= 159) {
      return byte - TTI_CONTROL_OFFSET;
    }
    return byte;
  }
  function decodeOLContent(content) {
    const bytes = [];
    for (let i = 0; i < content.length; i++) {
      if (content[i] === "\\" && i + 3 < content.length && content[i + 1] === "x" && isHexDigit(content[i + 2]) && isHexDigit(content[i + 3])) {
        const code2 = parseInt(content.substring(i + 2, i + 4), 16);
        bytes.push(ttiByteToTeletext(code2));
        i += 3;
        continue;
      }
      const code = content.charCodeAt(i);
      bytes.push(ttiByteToTeletext(code));
    }
    return bytes;
  }
  function isHexDigit(ch) {
    return ch >= "0" && ch <= "9" || ch >= "a" && ch <= "f" || ch >= "A" && ch <= "F";
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/tti/ttiMapper.ts
  var PS_ERASE_PAGE = 1 << 0;
  var PS_NEWSFLASH = 1 << 1;
  var PS_SUBTITLE = 1 << 2;
  var PS_SUPPRESS_HEADER = 1 << 3;
  var PS_UPDATE_INDICATOR = 1 << 4;
  var PS_INTERRUPTED_SEQ = 1 << 5;
  var PS_INHIBIT_DISPLAY = 1 << 6;
  var PS_SERIAL_MAGAZINE = 1 << 7;
  var PS_LANGUAGE_MASK = 1792;
  var PS_LANGUAGE_SHIFT = 8;
  var LANGUAGE_MAP = [
    "english",
    "german",
    "swedish_finnish",
    "italian",
    "french",
    "portuguese_spanish",
    "czech_slovak",
    "undefined"
  ];
  function decodePageFlags(ps) {
    return {
      erasePage: !!(ps & PS_ERASE_PAGE),
      newsflash: !!(ps & PS_NEWSFLASH),
      subtitle: !!(ps & PS_SUBTITLE),
      suppressHeader: !!(ps & PS_SUPPRESS_HEADER),
      updateIndicator: !!(ps & PS_UPDATE_INDICATOR),
      interruptedSequence: !!(ps & PS_INTERRUPTED_SEQ),
      inhibitDisplay: !!(ps & PS_INHIBIT_DISPLAY)
    };
  }
  function decodeLanguageSubset(ps) {
    const idx = (ps & PS_LANGUAGE_MASK) >> PS_LANGUAGE_SHIFT;
    return LANGUAGE_MAP[idx] ?? "english";
  }
  function olBytesToTokens(bytes) {
    const tokens = [];
    for (const byte of bytes) {
      if (byte >= 0 && byte <= 31) {
        tokens.push({ kind: "control", codepoint7: byte });
      } else if (byte >= 32 && byte <= 127) {
        tokens.push({ kind: "char", codepoint7: byte });
      } else {
        tokens.push({ kind: "char", codepoint7: 32 });
      }
    }
    return tokens;
  }
  function mapFastextLinks(links) {
    if (!links || links.length === 0) return null;
    return {
      red: links[0] || null,
      green: links[1] || null,
      yellow: links[2] || null,
      cyan: links[3] || null,
      link: links[4] || null,
      index: links[5] || null
    };
  }
  function mapTtiGroupToSubpage(group) {
    const ps = group.pageStatus ?? 0;
    const pageFlags = decodePageFlags(ps);
    const languageSubset = decodeLanguageSubset(ps);
    const subpage = createEmptySubpage(group.subcode, languageSubset);
    subpage.pageFlags = pageFlags;
    for (const ol of group.outputLines) {
      const rowIndex = ol.lineNumber;
      if (rowIndex >= 0 && rowIndex < 24) {
        const bytes = decodeOLContent(ol.content);
        const tokens = olBytesToTokens(bytes);
        subpage.rows[rowIndex] = { index: rowIndex, tokens };
      }
    }
    return {
      pageNumber: group.pageNumber,
      subpage,
      description: group.description,
      fastext: mapFastextLinks(group.fastextLinks),
      serialMagazine: !!(ps & PS_SERIAL_MAGAZINE),
      cycleMode: group.cycleMode,
      cycleValue: group.cycleValue,
      preserved: group.preservedRecords
    };
  }
  function mapTtiToService(parseResult, serviceId, serviceTitle) {
    const pageMap = /* @__PURE__ */ new Map();
    for (const group of parseResult.pages) {
      const mapped = mapTtiGroupToSubpage(group);
      const pn = mapped.pageNumber;
      let page = pageMap.get(pn);
      if (!page) {
        page = createEmptyPage(pn);
        page.subpages = [];
        page.description = mapped.description;
        page.fastext = mapped.fastext;
        page.serviceFlags.serialMagazine = mapped.serialMagazine;
        if (mapped.cycleMode && mapped.cycleValue !== void 0) {
          page.defaultCycle = { mode: mapped.cycleMode, value: mapped.cycleValue };
        }
        pageMap.set(pn, page);
      }
      page.subpages.push(mapped.subpage);
    }
    return {
      id: serviceId ?? crypto.randomUUID(),
      title: serviceTitle ?? "Imported TTI",
      pages: Array.from(pageMap.values()),
      defaultLanguageSubset: "english"
    };
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/tti/t42Import.ts
  var REVERSE_TABLE = buildReverseTable();
  function buildReverseTable() {
    const table = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      table[i] = (i & 1) << 7 | (i & 2) << 5 | (i & 4) << 3 | (i & 8) << 1 | (i & 16) >> 1 | (i & 32) >> 3 | (i & 64) >> 5 | (i & 128) >> 7;
    }
    return table;
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/tti/index.ts
  function importTti(ttiText, serviceId, serviceTitle) {
    const records = lexTti(ttiText);
    const parsed = parseTtiRecords(records);
    return mapTtiToService(parsed, serviceId, serviceTitle);
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/import/sextantEncode.ts
  function encodeSextant(cell) {
    let bits = 0;
    for (let i = 0; i < 6; i++) {
      if (cell.bits[i]) bits |= 1 << i;
    }
    if (bits <= 31) {
      return 32 + bits;
    } else {
      return 96 + (bits & 31);
    }
  }

  // ../../../../../../../tmp/tmp.Hx55PzsGAi/src-repo/src/import/colorImport.ts
  var PALETTE_RGB = [
    [0, 0, 0],
    [255, 0, 0],
    [0, 255, 0],
    [255, 255, 0],
    [0, 0, 255],
    [255, 0, 255],
    [0, 255, 255],
    [255, 255, 255]
  ];
  function colorDist(r1, g1, b1, r2, g2, b2) {
    return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
  }
  function analyzeCell(rgba, imgWidth, cellX, cellY, bgColor) {
    const bgRGB = PALETTE_RGB[bgColor];
    const subcellRGB = [];
    for (let sy = 0; sy < 3; sy++) {
      for (let sx = 0; sx < 2; sx++) {
        const px = cellX * 2 + sx;
        const py = cellY * 3 + sy;
        const i = (py * imgWidth + px) * 4;
        subcellRGB.push([rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0]);
      }
    }
    let bestFg = 7;
    let bestBits = [0, 0, 0, 0, 0, 0];
    let bestError = Infinity;
    let bestFgPixels = 0;
    for (let candidateFg = 0; candidateFg < 8; candidateFg++) {
      if (candidateFg === bgColor) continue;
      const fgRGB = PALETTE_RGB[candidateFg];
      const bits = [0, 0, 0, 0, 0, 0];
      let totalError = 0;
      let fgCount = 0;
      for (let i = 0; i < 6; i++) {
        const [r, g, b] = subcellRGB[i];
        const distToFg = colorDist(r, g, b, fgRGB[0], fgRGB[1], fgRGB[2]);
        const distToBg = colorDist(r, g, b, bgRGB[0], bgRGB[1], bgRGB[2]);
        if (distToFg < distToBg) {
          bits[i] = 1;
          totalError += distToFg;
          fgCount++;
        } else {
          bits[i] = 0;
          totalError += distToBg;
        }
      }
      if (totalError < bestError) {
        bestError = totalError;
        bestFg = candidateFg;
        bestBits = bits;
        bestFgPixels = fgCount;
      }
    }
    return { fgColor: bestFg, bits: bestBits, fgPixels: bestFgPixels };
  }
  function planColorRuns(cellInfos) {
    if (cellInfos.length === 0) return [];
    const effectiveColors = cellInfos.map((c) => c.fgColor);
    for (let i = 0; i < effectiveColors.length; i++) {
      if (cellInfos[i].fgPixels === 0) {
        effectiveColors[i] = i > 0 ? effectiveColors[i - 1] : effectiveColors[i + 1] ?? 7;
      }
    }
    const rawRuns = [];
    let runStart = 0;
    let runColor = effectiveColors[0];
    for (let i = 1; i <= effectiveColors.length; i++) {
      const color = i < effectiveColors.length ? effectiveColors[i] : -1;
      if (color !== runColor || i === effectiveColors.length) {
        rawRuns.push({ startCell: runStart, endCell: i, fgColor: runColor });
        runStart = i;
        runColor = color;
      }
    }
    if (rawRuns.length <= 1) return rawRuns;
    const merged = [rawRuns[0]];
    for (let i = 1; i < rawRuns.length; i++) {
      const run = rawRuns[i];
      const prev = merged[merged.length - 1];
      const runLen = run.endCell - run.startCell;
      if (runLen === 1 && cellInfos[run.startCell].fgPixels <= 2) {
        prev.endCell = run.endCell;
      } else {
        merged.push({ ...run });
      }
    }
    return merged;
  }
  function buildFullColorRowTokens(rgba, imgWidth, imgHeight, cellRow, numCells, startCol, bgColor, contiguous) {
    const cellInfos = [];
    for (let cx = 0; cx < numCells; cx++) {
      const py = cellRow * 3;
      if (py + 2 < imgHeight && cx * 2 + 1 < imgWidth) {
        cellInfos.push(analyzeCell(rgba, imgWidth, cx, cellRow, bgColor));
      } else {
        cellInfos.push({ fgColor: 7, bits: [0, 0, 0, 0, 0, 0], fgPixels: 0 });
      }
    }
    const runs = planColorRuns(cellInfos);
    const tokens = [];
    if (startCol > 0) {
      tokens.push({ kind: "fill", count: startCol, codepoint7: 32 });
    }
    let colsUsed = startCol;
    if (bgColor !== 0 && colsUsed < 38) {
      tokens.push({ kind: "control", codepoint7: 16 + bgColor });
      tokens.push({ kind: "control", codepoint7: 29 });
      colsUsed += 2;
    }
    let currentFg = -1;
    for (const run of runs) {
      if (run.fgColor !== currentFg && colsUsed < 39) {
        tokens.push({ kind: "control", codepoint7: 16 + run.fgColor });
        currentFg = run.fgColor;
        colsUsed++;
      }
      for (let ci = run.startCell; ci < run.endCell && colsUsed < 40; ci++) {
        let bits;
        if (cellInfos[ci].fgColor === run.fgColor || cellInfos[ci].fgPixels === 0) {
          bits = cellInfos[ci].bits;
        } else {
          const fgRGB = PALETTE_RGB[run.fgColor];
          const bgRGB = PALETTE_RGB[bgColor];
          bits = [0, 0, 0, 0, 0, 0];
          for (let sy = 0; sy < 3; sy++) {
            for (let sx = 0; sx < 2; sx++) {
              const px = ci * 2 + sx;
              const py = cellRow * 3 + sy;
              if (px < imgWidth && py < imgHeight) {
                const idx = (py * imgWidth + px) * 4;
                const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
                const distFg = colorDist(r, g, b, fgRGB[0], fgRGB[1], fgRGB[2]);
                const distBg = colorDist(r, g, b, bgRGB[0], bgRGB[1], bgRGB[2]);
                bits[sy * 2 + sx] = distFg < distBg ? 1 : 0;
              }
            }
          }
        }
        const cell = { bits };
        tokens.push({ kind: "mosaic", codepoint7: encodeSextant(cell), contiguous });
        colsUsed++;
      }
    }
    if (colsUsed < 40) {
      tokens.push({ kind: "fill", count: 40 - colsUsed, codepoint7: 32 });
    }
    return tokens;
  }
  return __toCommonJS(entry_exports);
})();
