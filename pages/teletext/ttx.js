// Teletext helper: shows teletext pages full screen on a simulated CRT, with
// the renderer and shader of Teletext System B (../vendor/teletext/). Load it
// after deepsplay's page helper and the bundle, and name it in the page's
// block (uses = ["teletext"]):
//
//   <script src="/lib/v1/deepsplay.js"></script>
//   <script src="../vendor/teletext/teletext.js"></script>
//   <script src="ttx.js"></script>
//
// Its URL parameters are defined below, in Deepsplay.helper("teletext", ...).
//
// Pages are built from markup lines, one per row:
//   - control codes in braces take one cell each, as on real teletext:
//     {red} {green} {yellow} {blue} {magenta} {cyan} {white} for text,
//     {gred} ... {gwhite} for mosaics, {nbg} new background (the current
//     colour), {bbg} black background, {dh} double height, {nh} normal height,
//     {flash} {steady} {conceal} {sep} {cont} {hold} {rel};
//   - mosaics are Unicode sextants (U+1FB00-U+1FB3B, █ ▌ ▐) after a mosaic
//     colour;
//   - with lang=german, ä ö ü Ä Ö Ü ß § ° are typed directly, and the
//     characters [ \ ] { | } ~ @ ` show as German letters.
// A subpage is an array of 24 rows of 40 bytes; row 0 is replaced by the header.
//
// window.TTX offers:
//   TTX.params                   the helper's parameters
//   TTX.screen({ page })         starts the screen; returns
//     .show(subpages)            shows these subpages, taking turns every `subpage`
//   TTX.line(markup)             one row: 40 bytes
//   TTX.rows(lines)              one subpage from markup lines for rows 1-23
//   TTX.markup(text)             subpages from a markup file (--- starts a subpage)
//   TTX.tti(bytes)               subpages from a .tti file (Uint8Array), first page
//   TTX.esc(text)                any text as markup that shows as itself: no codes,
//                                characters teletext lacks replaced or left out
//   TTX.cells(markup)            how many cells a markup line takes
//   TTX.fit(markup, n)           a markup line cut or padded with spaces to n cells
//   TTX.wrap(parts, width)       word wrap: parts is text or [{ text, color }],
//                                \n breaks lines; returns markup lines of at most
//                                `width` cells, each starting with a colour code
//   TTX.image(blob, cols, rows)  a picture as mosaic: markup lines, each `width`
//                                cells, starting with a mosaic colour; returns
//                                { lines, width }
//   TTX.errorPage(title, lines)  subpages of a page that says what went wrong
(() => {
  'use strict'

  const P = Deepsplay.helper('teletext', `
description = "Teletext pages full screen on a simulated CRT (Teletext System B, CC BY 4.0)."

[params.page]
type        = "string"
default     = "100"
description = "Page number in the header."

[params.service]
type        = "string"
default     = "DEEP CYBER"
description = "Service name in the header (cut to fit)."

[params.lang]
type        = "enum"
values      = ["german", "english"]
default     = "german"
description = "Character set: german has umlauts, ß, § and ° (and the date in German), but no @ [ ] { } | ~."

[params.subpage]
type        = "duration"
default     = "10s"
min         = "1s"
description = "Time per subpage, if there are several."

[params.done]
type        = "bool"
default     = false
description = "End the page once every subpage has been shown, instead of starting over."

[params.aspect]
type        = "enum"
values      = ["4:3", "fill"]
default     = "4:3"
description = "4:3 as on a television, with black bars; fill stretches to the screen."

[params.crt]
type        = "bool"
default     = true
description = "Draw through the CRT shader (WebGL); without it, or without WebGL, the plain pixels."
`)

  const T = window.Teletext
  const COLS = 40, ROWS = 24
  const german = P.lang === 'german'

  // ── Markup ──────────────────────────────────────────────────────

  const CODES = {
    red: 0x01, green: 0x02, yellow: 0x03, blue: 0x04, magenta: 0x05, cyan: 0x06, white: 0x07,
    flash: 0x08, steady: 0x09, nh: 0x0c, dh: 0x0d,
    gred: 0x11, ggreen: 0x12, gyellow: 0x13, gblue: 0x14, gmagenta: 0x15, gcyan: 0x16, gwhite: 0x17,
    conceal: 0x18, cont: 0x19, sep: 0x1a, bbg: 0x1c, nbg: 0x1d, hold: 0x1e, rel: 0x1f,
  }
  const NAMES = Object.fromEntries(Object.entries(CODES).map(([k, v]) => [v, k]))
  // German national subset: the positions these characters take.
  const GERMAN = { '§': 0x40, 'Ä': 0x5b, 'Ö': 0x5c, 'Ü': 0x5d, '°': 0x60, 'ä': 0x7b, 'ö': 0x7c, 'ü': 0x7d, 'ß': 0x7e }

  // Sextant bits run top-left, top-right, middle-left, ... like teletext's.
  // Unicode leaves out the patterns that exist as block elements (empty,
  // left half, right half, full).
  function sextantBits(cp) {
    if (cp === 0x2588) return 63
    if (cp === 0x258c) return 21
    if (cp === 0x2590) return 42
    if (cp < 0x1fb00 || cp > 0x1fb3b) return null
    let bits = cp - 0x1fb00 + 1
    if (bits >= 21) bits++
    if (bits >= 42) bits++
    return bits
  }
  function sextantChar(bits) {
    if (bits === 0) return ' '
    if (bits === 63) return '█'
    if (bits === 21) return '▌'
    if (bits === 42) return '▐'
    return String.fromCodePoint(0x1fb00 + bits - 1 - (bits > 21) - (bits > 42))
  }
  const mosaicByte = bits => 0x20 + (bits & 31) + (bits & 32 ? 0x40 : 0)
  const byteBits = b => (b & 31) | (b & 0x40 ? 32 : 0)

  // Markup to cells; one entry per cell.
  function parse(line) {
    const out = []
    const chars = Array.from(line)
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]
      if (ch === '{') {
        const end = chars.indexOf('}', i)
        const name = end > i ? chars.slice(i + 1, end).join('') : ''
        if (name in CODES) { out.push(CODES[name]); i = end; continue }
      }
      const cp = ch.codePointAt(0)
      const bits = sextantBits(cp)
      if (bits !== null) out.push(mosaicByte(bits))
      else if (german && ch in GERMAN) out.push(GERMAN[ch])
      else if (cp >= 0x20 && cp < 0x7f) out.push(cp)
      else out.push(0x3f) // '?'
    }
    return out
  }

  const blankRow = () => new Array(COLS).fill(0x20)

  function line(markup) {
    const out = parse(markup)
    out.length = Math.min(out.length, COLS)
    while (out.length < COLS) out.push(0x20)
    return out
  }

  const cells = markup => parse(markup).length

  // Cut or pad a markup line to n cells, keeping codes whole.
  function fit(markup, n) {
    const out = []
    let used = 0
    const chars = Array.from(markup)
    for (let i = 0; i < chars.length && used < n; i++) {
      const ch = chars[i]
      if (ch === '{') {
        const end = chars.indexOf('}', i)
        const name = end > i ? chars.slice(i + 1, end).join('') : ''
        if (name in CODES) { out.push(`{${name}}`); used++; i = end; continue }
      }
      out.push(ch)
      used++
    }
    return out.join('') + ' '.repeat(Math.max(0, n - used))
  }

  function rows(lines) {
    const out = [blankRow()]
    for (const l of lines.slice(0, ROWS - 1)) out.push(line(l))
    while (out.length < ROWS) out.push(blankRow())
    return out
  }

  function markup(text) {
    return text.replace(/\r/g, '').replace(/\n$/, '').split(/^-{3,}[ \t]*$\n?/m)
      .map(part => rows(part.split('\n')))
  }

  function tti(bytes) {
    // TTI files are bytes, not UTF-8: one character per byte. Control codes
    // come as 0x80-0x9F or as ESC followed by code + 0x40 (the importer only
    // knows the first form).
    let text = ''
    for (const b of bytes) text += String.fromCharCode(b)
    text = text.replace(/\x1b([\x40-\x5f])/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 0x40))
    const page = T.importTti(text).pages[0]
    if (!page) throw new Error('no page in the file')
    return page.subpages.map(sub => {
      const out = Array.from({ length: ROWS }, blankRow)
      for (const row of sub.rows) {
        if (row.index >= 1 && row.index < ROWS) out[row.index] = Array.from(T.compileRow(row).bytes40)
      }
      return out
    })
  }

  // ── Text ────────────────────────────────────────────────────────

  const REPLACE = {
    '“': '"', '”': '"', '„': '"', '«': '"', '»': '"', '‘': "'", '’': "'", '‚': "'", '`': "'",
    '–': '-', '—': '-', '‐': '-', '…': '...', '•': '*', '·': '*', '×': 'x', '€': 'EUR',
    ' ': ' ', ' ': ' ', ' ': ' ', '\t': ' ',
    '{': '(', '}': ')',
  }
  // Characters the German set puts letters in place of.
  const GERMAN_LACKS = { '[': '(', ']': ')', '\\': '/', '|': '/', '~': '-', '@': '(at)' }
  const ENGLISH_FOR = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss', '§': 'S', '°': ' deg' }

  function esc(text) {
    let out = ''
    for (const ch of String(text)) {
      if (ch === '\n') { out += '\n'; continue }
      if (ch in REPLACE) { out += REPLACE[ch]; continue }
      if (ch in GERMAN) { out += german ? ch : ENGLISH_FOR[ch]; continue }
      if (german && ch in GERMAN_LACKS) { out += GERMAN_LACKS[ch]; continue }
      const cp = ch.codePointAt(0)
      if (cp >= 0x20 && cp < 0x7f) { out += ch; continue }
      // é to e and the like; whatever is left (emoji, other scripts) is dropped.
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '')
      if (/^[\x20-\x7e]+$/.test(base)) out += base
    }
    return out.replace(/ {2,}/g, ' ')
  }

  // Word wrap. Each line starts with a colour code (one cell, in place of an
  // indent); a word in another colour gets its code in place of the space
  // before it, so colours cost no room.
  function wrap(parts, width) {
    if (typeof parts === 'string') parts = [{ text: parts }]
    // Parts run on without a space between them ("#" and "40C3" may come
    // apart); a word takes the colour of its first character.
    const words = [] // { text, color } or { br: true }
    let word = null
    const end = () => { if (word) words.push(word); word = null }
    for (const { text, color = 'white' } of parts) {
      for (const ch of esc(text)) {
        if (ch === '\n') { end(); words.push({ br: true }) }
        else if (ch === ' ') end()
        else if (word) word.text += ch
        else word = { text: ch, color }
      }
    }
    end()
    const lines = []
    let cur = null, used = 0, color = null
    const flush = () => { if (cur !== null) lines.push(cur); cur = null }
    for (const w of words) {
      if (w.br) { if (cur === null) lines.push(''); flush(); continue }
      let text = w.text
      while (text.length) {
        if (cur !== null && used + 1 + text.length > width) flush()
        if (cur === null) { cur = `{${w.color}}`; used = 1; color = w.color }
        else { cur += w.color !== color ? `{${w.color}}` : ' '; used++; color = w.color }
        const room = width - used
        const piece = text.slice(0, room)
        cur += piece
        used += piece.length
        text = text.slice(piece.length)
        if (text.length) flush()
      }
    }
    flush()
    return lines
  }

  // ── Pictures ────────────────────────────────────────────────────

  // A picture as mosaic, cols × rows cells (2 × 3 pixels each). Mosaic pixels
  // are wider than high on a 4:3 screen (about 1.2:1), so a square picture
  // stays square with rows = cols × 0.8. Colour changes take cells of their
  // own; all lines are padded to the widest.
  async function image(blob, cols, rows) {
    const w = cols * 2, h = rows * 3
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    // Eight colours: push saturation and contrast so faces and logos do not
    // all end up white or black.
    ctx.filter = 'saturate(1.8) contrast(1.3)'
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()
    const rgba = ctx.getImageData(0, 0, w, h).data
    const lines = []
    let width = 0
    for (let r = 0; r < rows; r++) {
      const tokens = T.buildFullColorRowTokens(rgba, w, h, r, cols, 0, 0, true)
      let out = '', n = 0
      for (const t of tokens) {
        if (t.kind === 'control') { out += `{${NAMES[t.codepoint7] || 'gwhite'}}`; n++ }
        else if (t.kind === 'mosaic') { out += sextantChar(byteBits(t.codepoint7)); n++ }
        // 'fill' is the padding to 40 cells: left out, padded below.
      }
      lines.push(out)
      width = Math.max(width, n)
    }
    return { lines: lines.map(l => fit(l, width)), width }
  }

  // ── Header ──────────────────────────────────────────────────────

  const DAYS = german ? ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const pad = n => String(n).padStart(2, '0')

  function headerRow(page, now) {
    const date = german
      ? `${DAYS[now.getDay()]} ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`
      : `${DAYS[now.getDay()]} ${pad(now.getDate())} ${MONTHS[now.getMonth()]}`
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    const num = String(page).slice(0, 3)
    const left = `{white}P${num} {yellow}`
    const right = ` {white}${date} {yellow}${time}`
    const room = COLS - cells(left) - cells(right)
    return line(left + fit(esc(P.service.toUpperCase()), room) + right)
  }

  function errorPage(title, lines = []) {
    return [rows([
      '', `{red}{dh}${esc(title)}`, `{red}{dh}${esc(title)}`, '',
      ...lines.flatMap(l => ['', ...wrap(l, 39)]),
    ])]
  }

  // ── Screen ──────────────────────────────────────────────────────

  function screen({ page = P.page } = {}) {
    const style = document.createElement('style')
    style.textContent = `
      html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
      canvas.ttx {
        position: absolute; inset: 0; margin: auto;
        width: min(100vw, calc(100vh * 4 / 3));
        height: min(100vh, calc(100vw * 3 / 4));
        image-rendering: pixelated;
      }
      canvas.ttx.fill { width: 100vw; height: 100vh; }`
    document.head.appendChild(style)
    const canvas = document.createElement('canvas')
    canvas.className = 'ttx' + (P.aspect === 'fill' ? ' fill' : '')
    canvas.width = T.BUFFER_WIDTH
    canvas.height = T.BUFFER_HEIGHT
    document.body.appendChild(canvas)
    const ctx = canvas.getContext('2d')
    const image = ctx.createImageData(T.BUFFER_WIDTH, T.BUFFER_HEIGHT)
    if (P.crt) T.createCRTOverlay(canvas)

    const cache = new T.GlyphCache()
    if (german) cache.setNationalSubset('german')

    let subpages = [rows([])]
    let index = 0, turns = 0, turnAt = 0, ended = false
    let timing = T.createTimingState()
    let last = 0, shownKey = ''

    function frame(t) {
      timing = T.advanceTiming(timing, last ? t - last : 0)
      last = t
      if (!turnAt) turnAt = t + P.subpage
      if (t >= turnAt) {
        turnAt = t + P.subpage
        turns++
        if (P.done && turns >= subpages.length && !ended && Deepsplay.done) { ended = true; Deepsplay.done() }
        index = (index + 1) % subpages.length
      }
      const now = new Date()
      const key = `${index}|${timing.flashPhase}|${now.getSeconds()}`
      if (key !== shownKey) {
        shownKey = key
        const r = subpages[index].slice()
        r[0] = headerRow(page, now)
        image.data.set(T.renderToBuffer(T.processPage(r), timing.flashPhase, false, cache).data)
        ctx.putImageData(image, 0, 0)
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)

    return {
      show(next) {
        if (!next || !next.length) next = [rows([])]
        subpages = next
        index %= subpages.length
        shownKey = ''
      },
    }
  }

  window.TTX = Object.freeze({
    params: P, screen, line, rows, markup, tti, esc, cells, fit, wrap, image, errorPage,
  })
})()
