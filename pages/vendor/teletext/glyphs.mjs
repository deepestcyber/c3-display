// Replaces the German national glyphs in src/glyph-system/font-national.ts
// (path given as the only argument), called by build.sh.
//
// Upstream draws ä ö ü Ä Ö Ü ß one pixel row too high: their baseline is row 6,
// the G0 letters stand on row 7. Here the small umlauts stand on row 7 with the
// dots two rows above the x-height, as in the G0 letters a o u; the capitals
// are squeezed to six rows (rows 2-7) under the dots, so Ö is taller than ö;
// ß reaches cap height (row 1) and has its tail below the baseline (row 8).
// Each glyph is 10 rows of 6 pixels, MSB left, as in font-g0.ts.
import { readFileSync, writeFileSync } from 'node:fs'

const GLYPHS = {
  0x00E4: [ // ä
    '......',
    '.#.#..',
    '......',
    '.###..',
    '....#.',
    '.####.',
    '#...#.',
    '.####.',
    '......',
    '......',
  ],
  0x00F6: [ // ö
    '......',
    '.#.#..',
    '......',
    '.###..',
    '#...#.',
    '#...#.',
    '#...#.',
    '.###..',
    '......',
    '......',
  ],
  0x00FC: [ // ü
    '......',
    '.#.#..',
    '......',
    '#...#.',
    '#...#.',
    '#...#.',
    '#...#.',
    '.####.',
    '......',
    '......',
  ],
  0x00C4: [ // Ä
    '.#.#..',
    '......',
    '.###..',
    '#...#.',
    '#...#.',
    '#####.',
    '#...#.',
    '#...#.',
    '......',
    '......',
  ],
  0x00D6: [ // Ö
    '.#.#..',
    '......',
    '.###..',
    '#...#.',
    '#...#.',
    '#...#.',
    '#...#.',
    '.###..',
    '......',
    '......',
  ],
  0x00DC: [ // Ü
    '.#.#..',
    '......',
    '#...#.',
    '#...#.',
    '#...#.',
    '#...#.',
    '#...#.',
    '.###..',
    '......',
    '......',
  ],
  0x00DF: [ // ß
    '......',
    '.###..',
    '#...#.',
    '#...#.',
    '####..',
    '#...#.',
    '#...#.',
    '####..',
    '#.....',
    '......',
  ],
}

const file = process.argv[2]
let src = readFileSync(file, 'utf8')
for (const [cp, rows] of Object.entries(GLYPHS)) {
  const key = '0x' + Number(cp).toString(16).toUpperCase().padStart(4, '0')
  const re = new RegExp(`(${key}\\s*:\\s*)\\[[^\\]]*\\]`, 'g')
  const hits = src.match(re)
  if (!hits || hits.length !== 1) {
    console.error(`glyph ${key}: expected one definition in ${file}, found ${hits ? hits.length : 0}`)
    process.exit(1)
  }
  const bits = rows.map(r => '0b' + r.replace(/\./g, '0').replace(/#/g, '1'))
  src = src.replace(re, `$1[${bits.join(',')}]`)
}
writeFileSync(file, src)
console.log(`glyphs: ${Object.keys(GLYPHS).length} German national glyphs replaced`)
