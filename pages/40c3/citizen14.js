// Citizen creator for the 40C3 style guide 1.4: composes a random citizen from the parts in
// guides/40c3-1.4/Citizen_Creator_Assets (head, hair, hat, eyes, nose, mouth, body, deco
// for the head, deco for the body).
//
//   <script src="40c3/citizen14.js"></script>
//
//   const C = await Citizen14.load()           // fetches all parts once
//   const spec = C.random()                    // { head: "Head_Cat", hat: "Hat_Cap", ..., seed }
//   el.append(C.svg(spec))                     // an <svg> element, scales to its box
//
//   C.random(1234)                             // the same citizen for the same seed
//   C.svg(spec, { colors: { green: "#13aea3", light: "#dfeed5", dark: "#031202" } })
//   const img = await Citizen14.image(svg)     // as an <img>, e.g. for a canvas
//   Citizen14.encode(spec) / Citizen14.decode(s)   // "hCat.tCap.e1.n0.m4.bHoodie.fBlush.kMate"
//   C.check(spec)                              // [] if random could make it, else the rules it breaks
//
// Unlike the parts of guide 1.3, these share one scale: every outline is 30 units wide, and a
// cap, a body or a pair of glasses fits a head at its own size. So no part is scaled; each is
// only placed, by anchors of the head (where its features, its top and its neck are) and by
// outlines measured from the drawn parts (the head's top and sides, the body's shoulders).
//
// Colours: the parts use the guide's green, A (light) and B (dark). They are mapped to the CSS
// variables --cc-green, --cc-light and --cc-dark on the root <svg>, so a citizen can be
// recoloured with `colors` or later with CSS.
(() => {
    'use strict'

    const DEFAULT_BASE = new URL('../guides/40c3-1.4/Citizen_Creator_Assets/', document.currentScript.src)
    const ORIGINAL = {green: '#75b54b', light: '#dfeed5', dark: '#031202'}

    // ---------- the parts ----------
    const PARTS = {
        head: ['Head_Cat', 'Head_Creature', 'Head_Knight', 'Head_Round0', 'Head_Round1', 'Head_Round2',
            'Head_Skull', 'Head_Squared', 'Head_Triangle', 'Head_Unicorn'],
        hair: ['Hair_Long', 'Hair_Pony', 'Hair_Pot', 'Hair_Punk'],
        hat: ['Hat_Beanie', 'Hat_Cap', 'Hat_GNOME', 'Hat_Helmet', 'Hat_Large'],
        eyes: ['Eyes0', 'Eyes1', 'Eyes2', 'Eyes3', 'Eyes4', 'Eyes5', 'Eyes6', 'Eyes7', 'Eyes8', 'Eyes9', 'Eyes10', 'Eyes11'],
        nose: ['Nose0', 'Nose1', 'Nose2', 'Nose3', 'Nose4', 'Nose5'],
        mouth: ['Mouth0', 'Mouth1', 'Mouth2', 'Mouth3', 'Mouth4', 'Mouth5', 'Mouth6', 'Mouth7', 'Mouth8', 'Mouth9'],
        body: ['Body_Cape', 'Body_Ghost', 'Body_Halfcircle', 'Body_Hoodie', 'Body_Jacket', 'Body_Rectangle', 'Body_Triangle'],
        decoHead: ['DecoHead_Beard0', 'DecoHead_Beard1', 'DecoHead_Beard2', 'DecoHead_Blush', 'DecoHead_Catears',
            'DecoHead_Earrings0', 'DecoHead_Earrings1', 'DecoHead_Eyepatch', 'DecoHead_Glasses', 'DecoHead_Headset',
            'DecoHead_Horn', 'DecoHead_Lemon', 'DecoHead_Mask', 'DecoHead_Meow'],
        decoBody: ['DecoBody_Agent_DECKT', 'DecoBody_Bell', 'DecoBody_Collar', 'DecoBody_Keyboard', 'DecoBody_MagicWand',
            'DecoBody_Mate', 'DecoBody_Music', 'DecoBody_Paw', 'DecoBody_Telephone'],
    }
    const FOLDERS = {
        head: 'Head', hair: 'Hair', hat: 'Hat', eyes: 'Eyes', nose: 'Nose', mouth: 'Mouth', body: 'Body',
        decoHead: 'Deco_Head', decoBody: 'Deco_Body'
    }
    const KINDS = Object.keys(PARTS)

    // ---------- placement ----------
    // Heads, all as shares of the head's own width and height:
    //   x: the middle of the face; eyes, nose, mouth: the height of each feature's middle;
    //   eyesX, noseX, mouthX: a feature moved right from the face's middle by this share of
    //   the head width (left if negative), with the deco on its line;
    //   scale: features smaller (or larger) on this head; top: where hats and hair sit (the
    //   head's top at its middle is measured; this moves it down, e.g. between ears);
    //   neck: where the body's top meets the head; noMouth: the head has its own (a mouth
    //   part is left off); hairOn: per hair, what differs on this head: any field of HAIR
    //   (e.g. `back`, `layer`, `size`, `rest`, `x`, `sink`), and `depth` of its `fit`;
    //   hatOn: per hat, what differs on this head: any field of HATS (`rest`, `x`, `size`,
    //   `sink`, `tilt`);
    //   decoOn: per head deco, what differs on this head: any field of DECO_HEAD (e.g. `rest`,
    //   `size`, `dy`), and `sink`: then down by this share of the head height, `x`: then right
    //   by this share of its width, and `tilt`: then turned by this many degrees (clockwise)
    //   about its middle;
    //   hats / hair / decoHead: only these, or `false` for none.
    const HEADS = {
        Head_Cat: {
            eyes: 0.42,
            nose: 0.60,
            mouth: 0.76,
            top: 0.05,
            hair: ['Hair_Pony', 'Hair_PonySmall', 'Hair_Pot', 'Hair_PotSmall', 'Hair_Punk'], // no long hair
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: 1, x: 0, tilt: 2},
                Hat_Cap: {sink: 0.2},
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0.2, size: 1},
            },
            hairOn: {
                Hair_Pony: {sink: .4, size: 1, x: -0},
                Hair_PonySmall: {sink: .3, size: .5, x: -0},
                Hair_Pot: {sink: 0.2, size: 0.8},
                Hair_PotSmall: {sink: 0.2, size: 0.55},
                Hair_Punk: {sink: 0.01, size: 1},
            },
            decoOn: {
                DecoHead_Horn: {sink: 0.13},
                DecoHead_Catears: {sink: 0, size: 1},
                DecoHead_Headset: {size: 1.4, x: -0.02, sink: -.1}
            }
        },
        Head_Creature: {
            x: 0.56, eyes: 0.30, nose: 0.52, mouth: 0.72, scale: 0.72, noMouth: true, neck: 0.80, noseX: -.3,
            hatOn: {
                Hat_Beanie: {sink: 0, size: 1, x: 0, tilt: 3},
                Hat_Helmet: {sink: -0.2, size: 1, x: .1 , tilt: 10},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: 0.05, size: 1.2},
                Hair_Pony: {sink: 0.3, x: .1, size: 1},
                Hair_PonySmall: {sink: 0.2, x: .35, size: 0.5, tilt: 45},
                Hair_Pot: {sink: 0, size: .7, x: .1, tilt: 10},
                Hair_PotSmall: {sink: 0, size: .4, x: .3, tilt: 10},
                Hair_Punk: {sink: 0.01, size: 1}
            }
        },
        Head_Knight: {
            eyes: 0.43, nose: 0.60, mouth: 0.73, scale: 0.6, neck: 0.95, mouthX: -0.2,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .72, x: 0.04, tilt: 10},
                Hat_Cap: {sink: 0.2, size: 0.8},
                Hat_Helmet: {sink: 0.2, size: 0.8},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: 0.1, size: 1},
                Hair_Punk: {depth: 0.35, sink: 0.01, size: .75},
                Hair_Pony: {sink: .3, size: 1, x: 0},
                Hair_PonySmall: {sink: .3, size: .5, x: 0},
                Hair_Pot: {sink: 0.2, size: 1},
                Hair_PotSmall: {sink: 0.0, size: .7}
            }
        }, // the mane behind the helmet
        Head_Round0: {
            eyes: 0.40, nose: 0.58, mouth: 0.76,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .9, x: 0.01, tilt: 4},
                Hat_Cap: {sink: 0.2, size: 1},
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: .1, size: 1.1},
                Hair_Pony: {sink: 0.35, size: 1, x: 0},
                Hair_PonySmall: {sink: 0.1, size: 0.5, x: 0},
                Hair_Pot: {sink: 0.1, size: 1},
                Hair_PotSmall: {sink: 0.1, size: .8},
                Hair_Punk: {sink: 0.01, size: 1}
            }
        },
        Head_Round1: {
            eyes: 0.40, nose: 0.60, mouth: 0.78,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: 1.05, x: 0, tilt: 4},
                Hat_Cap: {sink: 0.1, size: 1},
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: .1, size: 1.1},
                Hair_Pony: {sink: 0.35, size: 1, x: 0},
                Hair_PonySmall: {sink: 0.1, size: 0.5, x: 0, tilt: 45},
                Hair_Pot: {sink: 0.1, size: 1},
                Hair_PotSmall: {sink: 0.1, size: .8},
                Hair_Punk: {sink: 0.01, size: 1}
            },
            decoOn: {DecoHead_Headset: {size: 1.3}}
        },
        Head_Round2: {
            eyes: 0.40, nose: 0.58, mouth: 0.76,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .9, x: 0, tilt: 3},
                Hat_Cap: {sink: 0.1, size: 1},
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: 0.1, size: 1.1},
                Hair_Pony: {sink: 0.35, size: 1, x: 0.05},
                Hair_PonySmall: {sink: 0.1, size: .5, x: -0.05, tilt: 80},
                Hair_Pot: {sink: 0.1, size: 1},
                Hair_PotSmall: {sink: 0.1, size: .8},
                Hair_Punk: {sink: 0.01, size: 1}
            }
        },
        Head_Skull: {
            x: 0.53, eyes: 0.40, nose: 0.58, mouth: 0.76, neck: 0.88,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .8, x: -.04, tilt: 1},
                Hat_Cap: {sink: 0.1, size: 0.9 },
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {x: -.05, sink: 0.1, size: 1},
                Hair_Pony: {sink: 0.4, size: 1, x: 0, tilt: 15},
                Hair_PonySmall: {sink: 0.2, size: .4, x: +0.0},
                Hair_Pot: {sink: 0.1, size: 1},
                Hair_PotSmall: {sink: 0.1, size: .75, x: -0.03},
                Hair_Punk: {sink: 0.06, size: 0.9}
            }
        }, // its right side falls away steeply
        Head_Squared: {
            eyes: 0.40, nose: 0.58, mouth: 0.76,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .85, x: 0, tilt: 2},
                Hat_Cap: {sink: 0, size: 1},
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: 0.1, size: 1.0},
                Hair_Pony: {sink: 0.45, size: 1, x: 0.05, tilt: 25},
                Hair_PonySmall: {sink: 0.2, size: .5, x: 0},
                Hair_Pot: {sink: 0.1, size: 1},
                Hair_PotSmall: {sink: 0.1, size: .8},
                Hair_Punk: {sink: 0.01, size: 1}
            },
            decoOn: {DecoHead_Headset: {sink: -0.1, size: 1.2, tilt: 7, x: 0.02}}

        },
        Head_Triangle: {
            eyes: 0.52, nose: 0.66, mouth: 0.78, scale: 0.6, top: 0.12,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .6, x: 0.01, tilt: 4},
                Hat_Cap: {sink: -0.01, size: 0.3},
                Hat_Helmet: {sink: 0, size: 0.3},
                Hat_Large: {sink: 0.2, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: 0.1, size: .8},
                Hair_Punk: {depth: 0.35, sink: 0.1, size: 1},
                Hair_Pony: {sink: 0.3, size: 1, x: 0},
                Hair_PonySmall: {sink: -0, size: .3, x: 0},
                Hair_Pot: {sink: 0.1, size: .6},
                Hair_PotSmall: {sink: -0.03, size: .3}
            },
            decoOn: {DecoHead_Horn: {sink: -0.03}, DecoHead_Headset: {size: 0.4}}
        }, // the mane behind the triangle
        Head_Unicorn: {
            x: 0.50, eyes: 0.38, nose: 0.58, mouth: 0.76, scale: 0.85, eyesX: -.03, noseX: -.06, mouthX: -.09,
            hatOn: {
                Hat_Beanie: {sink: 0.2, size: .8, x: 0, tilt: 2},
                Hat_Cap: {sink: 0.18, size: 0.8},
                Hat_Helmet: {sink: 0, size: 1},
                Hat_Large: {sink: 0.2, size: 1},
            },
            hairOn: {
                Hair_Long: {sink: 0.1, size: 1},
                Hair_Pony: {sink: 0.35, size: .9, x: 0.0},
                Hair_PonySmall: {sink: 0.2, size: .4, x: 0.0},
                Hair_Pot: {sink: 0.15, size: .9},
                Hair_PotSmall: {sink: 0.1, size: .7},
                Hair_Punk: {sink: 0.01, size: 1}
            },
            decoOn: {DecoHead_Headset: {sink: 0, size: 1, tilt: 8}}
        },
    }

    // Hats: `rest`: how far down the hat the head's top touches it (share of the hat's height
    // from its top); `x`: shift by a share of its width; `size`: drawn at this share of its
    // own size; `sink`: then down by this share of the head height; `tilt`: then turned by
    // this many degrees (clockwise) about its middle. A head's `hatOn` changes any of these
    // for a hat on that head (sizes multiply).
    const HATS = {
        Hat_Beanie: {rest: 0.72},
        Hat_Cap: {rest: 0.72, x: 0.05},
        Hat_GNOME: {rest: 0.80},
        Hat_Helmet: {rest: 0.55, front: true},
        Hat_Large: {rest: 0.80},
    }

    // Hair: `rest` as for hats; `back`: drawn behind the head; `x`: shift by a share of the
    // head width; `hat`: a hat may sit on it;
    // `fit`: instead of `rest`, lowered until its lower edge (measured per column) reaches the
    // head's outline everywhere above `depth` (share of the head height below its crown), then
    // `sink` (share of the head height) further: a mane closes around the head, whatever its
    // shape, and no gap stays between hair and head;
    // `size`: drawn at this share of its own size (about its middle; the fit works on that);
    // `sink`: after placing, down by this share of the head height (any hair; a fitted one
    // takes its `fit.sink` if it has none of its own);
    // `tilt`: then turned by this many degrees (clockwise) about its middle (a fitted hair is
    // fitted unturned, so a large tilt can open a gap on one side);
    // `layer`: where it is drawn instead of `back` (0.5) or in front (3.5): the head is 2, the
    // eyes, nose and mouth 3, glasses and beards 3.2, hats 5 (see the layers in `layout`).
    const HAIR = {
        Hair_Long: {rest: 0.10, back: false, hat: true},
        Hair_Pony: {rest: 0.80, x: 0.26, hat: true},
        // derived: the pony tail smaller (on every head at this share of its size there)
        Hair_PonySmall: {part: 'Hair_Pony', rest: 0.80, x: 0.26, hat: true, size: 0.8},
        Hair_Pot: {rest: 0.50},
        // derived: the pot cut smaller (on every head at this share of its size there)
        Hair_PotSmall: {part: 'Hair_Pot', rest: 0.50, size: 0.8},
        Hair_Punk: {fit: {depth: 0.35, sink: 0.01}, back: true},
    }

    // Bodies: how far the head's neck reaches into the body (share of the body's height).
    const BODIES = {
        Body_Cape: {overlap: 0.12},
        Body_Ghost: {overlap: 0.10},
        Body_Halfcircle: {overlap: 0.10},
        Body_Hoodie: {overlap: 0.18},
        Body_Jacket: {overlap: 0.10},
        Body_Rectangle: {overlap: 0.05},
        Body_Triangle: {overlap: 0.10},
    }

    // Deco on the head. `slot`: at most one per slot; `at`:
    //   feature: centred on a feature line (`on`: eyes, nose, mouth) shifted by `dy` of the
    //            head height, over the features;
    //   eye:     over one eye (`side`), `lens`: the centre of the covering part as shares of it;
    //   top:     on the head's top like a hat, `rest` as for hats;
    //   sides:   centred on the head at `y` of its height (earrings, headset);
    //   (`band`: instead of `rest`, the part's own top in its middle, measured, goes this share
    //   of its height below the head's top: a headband)
    // `size`: drawn at this share of its own size; `hat`: false if not worn with a hat;
    // `sink`: then down by this share of the head height; `x`: then right by this share of
    // the head width (left if negative); `tilt`: then turned by this many degrees
    // (clockwise) about its middle.
    const DECO_HEAD = {
        DecoHead_Beard0: {slot: 'chin', at: 'feature', on: 'mouth', dy: 0.12, noMouth: true},
        DecoHead_Beard1: {slot: 'lip', at: 'feature', on: 'mouth', dy: -0.07},
        DecoHead_Beard2: {slot: 'chin', at: 'feature', on: 'mouth', dy: 0.08},
        DecoHead_Blush: {slot: 'cheeks', at: 'feature', on: 'nose', dy: 0.0, under: true},
        DecoHead_Catears: {slot: 'top', at: 'top', band: 0.06},
        DecoHead_Earrings0: {slot: 'ears', at: 'sides', y: 0.62, behind: true, hat: true},
        DecoHead_Earrings1: {slot: 'ears', at: 'sides', y: 0.62, behind: true, hat: true},
        DecoHead_Eyepatch: {slot: 'eyes', at: 'eye', side: 'right', lens: [0.55, 0.62], size: 0.75},
        DecoHead_Glasses: {slot: 'eyes', at: 'feature', on: 'eyes', dy: 0.0, hat: true},
        DecoHead_Headset: {slot: 'ears', at: 'sides', y: 0.2, size: 1, hat: false},
        DecoHead_Horn: {slot: 'top', at: 'top', rest: 0.6, size: 0.6}, // its base sunk into the head
        DecoHead_Lemon: {slot: 'eyes', at: 'eye', side: 'left', lens: [0.5, 0.5], size: 0.55, hat: true},
        DecoHead_Mask: {slot: 'chin', at: 'feature', on: 'mouth', dy: -0.04, noMouth: true},
        DecoHead_Meow: {slot: 'cheeks', at: 'feature', on: 'nose', dy: 0.04, hat: true},
    }
    // Deco on the body. `at`:
    //   neck:  at the top of the body, `dy` of its own height down;
    //   front: in front of the body, its bottom at the body's bottom, `x` shift (share of the body width);
    //   hand:  held beside the body at `x` (share of the body width from its middle), its bottom at
    //          `y` of the body height; `tilt` in degrees;
    // `size`: drawn at this share of its own size; `notBodies`: never with these bodies.
    const DECO_BODY = {
        DecoBody_Agent_DECKT: {slot: 'hand', at: 'hand', x: 0.36, y: 0.95, tilt: 8},
        DecoBody_Bell: {slot: 'bell', at: 'neck', dy: 0.15},
        DecoBody_Collar: {slot: 'neck', at: 'neck', dy: -0.05},
        DecoBody_Keyboard: {slot: 'front', at: 'front', x: 0, notBodies: ['Body_Rectangle']}, // too flat: it would cover the face
        DecoBody_MagicWand: {slot: 'hand', at: 'hand', x: -0.38, y: 0.90, tilt: -12},
        DecoBody_Mate: {slot: 'hand', at: 'hand', x: 0.36, y: 0.98, tilt: 6},
        DecoBody_Music: {slot: 'front', at: 'front', x: 0, size: 0.8},
        DecoBody_Paw: {slot: 'hand', at: 'hand', x: -0.40, y: 0.92, tilt: -8, size: 0.85},
        DecoBody_Telephone: {slot: 'hand', at: 'hand', x: 0.36, y: 0.98, tilt: 10},
    }

    // decos that must not meet: the headset's band is where cat ears or a horn would be
    // mouths that bring their own nose: no nose part with them
    const NO_NOSE = ['Mouth7']

    const CLASHES = [['DecoHead_Headset', 'DecoHead_Catears'], ['DecoHead_Headset', 'DecoHead_Horn']]
    const clashes = (a, b) => CLASHES.some(([x, y]) => (a === x && b === y) || (a === y && b === x))

    // chances: of having a part at all, and of how many decos
    const OPTIONAL = {hair: 0.55, hat: 0.4, body: 1, nose: 0.9}
    const DECO_HEAD_COUNT = [0.35, 0.40, 0.18, 0.07]
    const DECO_BODY_COUNT = [0.45, 0.40, 0.15]

    // ---------- loading ----------
    function colorName(value) {
        const v = (value || '').trim().toLowerCase()
        if (!v || v === 'none') return null
        if (v === '#75b54b' || v === '#75b44b') return 'green'
        if (v === '#dfeed5' || v === '#fff' || v === '#ffffff') return 'light'
        return 'dark'
    }

    // A part: its size, its markup with colours as CSS variables (fill and stroke).
    function parsePart(text) {
        const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
        const root = doc.documentElement
        const [, , w, h] = root.getAttribute('viewBox').split(/[\s,]+/).map(Number)
        // class rules from the <style>s; a rule may name several classes (".a, .b { }")
        const classes = {}
        const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-miterlimit', 'stroke-linecap', 'stroke-linejoin', 'opacity']
        for (const style of root.querySelectorAll('style')) {
            for (const m of style.textContent.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
                const rule = {}
                for (const decl of m[2].split(';')) {
                    const [k, ...v] = decl.split(':')
                    if (k && PROPS.includes(k.trim())) rule[k.trim()] = v.join(':').trim()
                }
                for (const sel of m[1].split(',')) {
                    const name = sel.trim().replace(/^\./, '')
                    if (/^[\w-]+$/.test(name)) classes[name] = {...(classes[name] || {}), ...rule}
                }
            }
        }
        root.querySelectorAll('defs, style, title, metadata').forEach(n => n.remove())
        const paint = v => {
            const n = colorName(v);
            return n ? `var(--cc-${n})` : 'none'
        }
        for (const node of root.querySelectorAll('*')) {
            node.removeAttribute('id');
            node.removeAttribute('data-name')
            const rule = {...(classes[node.getAttribute('class')] || {})}
            node.removeAttribute('class')
            for (const k of ['fill', 'stroke']) if (node.hasAttribute(k)) {
                rule[k] = node.getAttribute(k);
                node.removeAttribute(k)
            }
            const isShape = /^(path|polygon|circle|ellipse|rect|polyline|line)$/.test(node.localName)
            if (!isShape && !rule.fill && !rule.stroke) continue
            const style = []
            if (rule.fill !== undefined || isShape) style.push(`fill:${rule.fill === undefined ? 'var(--cc-dark)' : paint(rule.fill)}`)
            if (rule.stroke) style.push(`stroke:${paint(rule.stroke)}`)
            for (const k of ['stroke-width', 'stroke-miterlimit', 'stroke-linecap', 'stroke-linejoin', 'opacity']) if (rule[k]) style.push(`${k}:${rule[k]}`)
            node.setAttribute('style', style.join(';'))
        }
        const inner = [...root.childNodes].map(n => new XMLSerializer().serializeToString(n)).join('')
            .replace(/ xmlns="[^"]*"/g, '')
        return {w, h, inner}
    }

    async function load({base = DEFAULT_BASE} = {}) {
        const parts = {}
        await Promise.all(KINDS.flatMap(kind => PARTS[kind].map(async name => {
            const res = await fetch(new URL(`${FOLDERS[kind]}/${name}.svg`, base))
            if (!res.ok) throw new Error(`citizen14: ${name}: ${res.status}`)
            parts[name] = parsePart(await res.text())
        })))
        await measure(parts)
        return makeCreator(parts)
    }

    // A part drawn at width W, all in one colour: its alpha values.
    async function raster(part, W) {
        const h = Math.max(1, Math.round(W * part.h / part.w))
        const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" ` +
            `viewBox="0 0 ${part.w} ${part.h}" style="--cc-green:#000;--cc-light:#000;--cc-dark:#000">${part.inner}</svg>`
        const img = new Image()
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
        try {
            await img.decode()
        } catch {
            return null
        }
        const c = document.createElement('canvas')
        c.width = W;
        c.height = h
        const g = c.getContext('2d', {willReadFrequently: true})
        g.drawImage(img, 0, 0)
        return {d: g.getImageData(0, 0, W, h).data, h, W}
    }

    // Outlines: for heads, bodies and the parts set on a head's top, the top per column and
    // the bottom per column (shares of the height); for heads the sides per row; for eyes the
    // box of each eye.
    const N = 100

    async function measure(parts) {
        const tops = [...PARTS.head, ...PARTS.body, ...PARTS.hat, ...PARTS.hair, 'DecoHead_Catears', 'DecoHead_Headset', 'DecoHead_Horn']
        await Promise.all(tops.map(async name => {
            const r = await raster(parts[name], N)
            if (!r) return
            const on = (x, y) => r.d[(y * N + x) * 4 + 3] > 40
            parts[name].top = Array.from({length: N}, (_, x) => {
                for (let y = 0; y < r.h; y++) if (on(x, y)) return y / r.h;
                return null
            })
            parts[name].bottom = Array.from({length: N}, (_, x) => {
                for (let y = r.h - 1; y >= 0; y--) if (on(x, y)) return (y + 1) / r.h;
                return null
            })
        }))
        await Promise.all(PARTS.head.map(async name => {
            const W = 300, r = await raster(parts[name], W)
            if (!r) return
            parts[name].sides = Array.from({length: N}, (_, i) => {
                const y = Math.min(r.h - 1, Math.floor((i + 0.5) / N * r.h))
                let l = -1, rt = -1
                for (let x = 0; x < W; x++) if (r.d[(y * W + x) * 4 + 3] > 40) {
                    if (l < 0) l = x;
                    rt = x
                }
                return l < 0 ? null : [l / W, (rt + 1) / W]
            })
        }))
        await Promise.all(PARTS.eyes.map(async name => {
            const W = 300, r = await raster(parts[name], W)
            if (!r) return
            const box = (from, to) => {
                let x0 = W, y0 = r.h, x1 = -1, y1 = -1
                for (let y = 0; y < r.h; y++) for (let x = from; x < to; x++) if (r.d[(y * W + x) * 4 + 3] > 40) {
                    x0 = Math.min(x0, x);
                    x1 = Math.max(x1, x);
                    y0 = Math.min(y0, y);
                    y1 = Math.max(y1, y)
                }
                return x1 < 0 ? null : {
                    cx: (x0 + x1 + 1) / 2 / W,
                    cy: (y0 + y1 + 1) / 2 / r.h,
                    w: (x1 - x0 + 1) / W,
                    h: (y1 - y0 + 1) / r.h
                }
            }
            parts[name].eye = {left: box(0, W / 2), right: box(W / 2, W)}
        }))
    }

    // ---------- random ----------
    function rng(seed) {
        let a = seed >>> 0
        return () => {
            a = (a + 0x6d2b79f5) >>> 0
            let t = a
            t = Math.imul(t ^ (t >>> 15), t | 1)
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        }
    }

    // a hair's placement on a head: HAIR with what the head's `hairOn` changes
    const hairOf = (head, name) => ({...HAIR[name], ...((HEADS[head] || {}).hairOn || {})[name]})
    // every hair: the files and those derived from them (`part`)
    const HAIR_NAMES = Object.keys(HAIR)

    function makeCreator(parts) {
        const pick = (r, list) => list[Math.floor(r() * list.length)]
        const allowed = (H, key, name) => H[key] === undefined ? true : H[key] === false ? false : H[key].includes(name)

        function count(r, chances) {
            let u = r(), n = 0
            while (n < chances.length - 1 && u >= chances[n]) u -= chances[n++]
            return n
        }

        function pickDecos(r, table, names, n) {
            const out = []
            for (let i = 0; i < n; i++) {
                const free = names.filter(d => !out.includes(d) && !out.some(o => table[o].slot === table[d].slot || clashes(o, d)))
                if (!free.length) break
                out.push(pick(r, free))
            }
            return out
        }

        function random(seed = Math.floor(Math.random() * 2 ** 32)) {
            const r = rng(seed)
            const head = pick(r, PARTS.head), H = HEADS[head]
            const hair = r() < OPTIONAL.hair ? pick(r, HAIR_NAMES.filter(n => allowed(H, 'hair', n))) || null : null
            const hatOk = !hair || hairOf(head, hair).hat
            const hat = hatOk && r() < OPTIONAL.hat ? pick(r, PARTS.hat.filter(n => allowed(H, 'hats', n))) || null : null
            const eyes = pick(r, PARTS.eyes)
            let nose = r() < OPTIONAL.nose ? pick(r, PARTS.nose) : null
            const mouth = H.noMouth ? null : pick(r, PARTS.mouth)
            if (NO_NOSE.includes(mouth)) nose = null   // dropped after picking: seeds stay the same
            const body = pick(r, PARTS.body)
            // deco on the head: not on the top with a hat or hair on top; no second mouth cover
            const dh = PARTS.decoHead.filter(n => allowed(H, 'decoHead', n))
                .filter(n => !(hat && DECO_HEAD[n].hat === false) && !(hat && DECO_HEAD[n].at === 'top'))
                .filter(n => !(hair && !hairOf(head, hair).back && DECO_HEAD[n].at === 'top'))
                .filter(n => !(H.noMouth && DECO_HEAD[n].on === 'mouth'))
            const decoHead = pickDecos(r, DECO_HEAD, dh, count(r, DECO_HEAD_COUNT))
            // a mask or a full beard and a moustache do not go together
            if (decoHead.includes('DecoHead_Beard1') && decoHead.some(d => DECO_HEAD[d].noMouth)) decoHead.splice(decoHead.indexOf('DecoHead_Beard1'), 1)
            const db = PARTS.decoBody.filter(n => !(DECO_BODY[n].notBodies || []).includes(body))
            const decoBody = pickDecos(r, DECO_BODY, db, count(r, DECO_BODY_COUNT))
            return {head, hair, hat, eyes, nose, mouth, body, decoHead, decoBody, seed}
        }

        // Why a citizen could not come from `random`: the rules it breaks, as short texts (an
        // empty list if it is allowed). For working through combinations.
        function check(spec) {
            const out = [], H = HEADS[spec.head]
            if (!H) return [`unknown head ${spec.head}`]
            const decoHead = [].concat(spec.decoHead || []), decoBody = [].concat(spec.decoBody || [])
            if (spec.hair && !allowed(H, 'hair', spec.hair)) out.push(`${spec.hair} not on this head`)
            if (spec.hat && !allowed(H, 'hats', spec.hat)) out.push(`${spec.hat} not on this head`)
            if (spec.hat && spec.hair && !hairOf(spec.head, spec.hair).hat) out.push(`no hat on ${spec.hair}`)
            for (const d of decoHead) {
                const D = DECO_HEAD[d]
                if (!allowed(H, 'decoHead', d)) out.push(`${d} not on this head`)
                if (spec.hat && (D.hat === false || D.at === 'top')) out.push(`${d} not with a hat`)
                if (spec.hair && !hairOf(spec.head, spec.hair).back && D.at === 'top') out.push(`${d} not with ${spec.hair}`)
                if (H.noMouth && D.on === 'mouth') out.push(`${d}: the head has no mouth line`)
            }
            if (decoHead.includes('DecoHead_Beard1') && decoHead.some(d => DECO_HEAD[d].noMouth)) out.push('no moustache with a mask or full beard')
            for (const d of decoBody) if ((DECO_BODY[d].notBodies || []).includes(spec.body)) out.push(`${d} not on ${spec.body}`)
            if (decoBody.length && !spec.body) out.push('body deco without a body')
            for (const [list, table] of [[decoHead, DECO_HEAD], [decoBody, DECO_BODY]]) {
                list.forEach((a, i) => list.slice(i + 1).forEach(b => {
                    if (table[a].slot === table[b].slot) out.push(`${a} and ${b}: one slot (${table[a].slot})`)
                    else if (clashes(a, b)) out.push(`${a} and ${b} clash`)
                }))
            }
            return out
        }

        // Places every part (head units: the head at 0,0 at its own size).
        function layout(spec) {
            const head = parts[spec.head], H = HEADS[spec.head]
            const hw = head.w, hh = head.h
            const placed = []
            const put = (name, x, y, layer, {flip = false, rotate = null} = {}) => {
                const p = parts[name]
                placed.push({name, x, y, w: p.w, h: p.h, layer, flip, rotate})
            }
            const col = (arr, f) => arr && arr[Math.max(0, Math.min(N - 1, Math.floor(f * N)))]
            // the head's top in the middle (where hats sit), its own `top` shift added
            const topAt = f => (col(head.top, f) ?? 0) * hh
            const mid = (H.x ?? 0.5) * hw
            const crown = Math.min(topAt(0.45), topAt(0.5), topAt(0.55)) + (H.top || 0) * hh
            const s = H.scale || 1
            const rowSides = y => col(head.sides, y / hh) || [0, 1]

            // a part whose own top (measured, in its middle) should meet the head's crown, `rest` of
            // its height below its top
            const onTop = (name, rest, layer, dx = 0) => {
                const p = parts[name]
                put(name, mid - p.w / 2 + dx * p.w, crown - rest * p.h, layer)
            }

            // the body below the head
            let body = null
            if (spec.body) {
                const p = parts[spec.body], B = BODIES[spec.body]
                const neck = (H.neck ?? 0.92) * hh
                body = {x: mid - p.w / 2, y: neck - B.overlap * p.h, w: p.w, h: p.h, part: p}
                put(spec.body, body.x, body.y, 1)
            }
            if (spec.hair) {
                const own = (H.hairOn || {})[spec.hair] || {}, R = hairOf(spec.head, spec.hair)
                const file = HAIR[spec.hair].part || spec.hair, p = parts[file]
                // the hair's own size times the head's (so a derived smaller hair stays smaller)
                const k = (HAIR[spec.hair].size ?? 1) * (own.size ?? 1), w = p.w * k, h = p.h * k
                const x = mid - w / 2 + (R.x || 0) * hw
                let y = crown - (R.rest || 0) * h
                const fit = R.fit && {...R.fit, ...(own.depth != null && {depth: own.depth})}
                if (fit && p.bottom) {
                    // the highest place where the hair's lower edge is at or below the head's outline
                    // in every column of the head's upper part
                    y = -Infinity
                    for (let i = 0; i < N; i++) {
                        const t = head.top[i]
                        if (t == null || t * hh - crown > fit.depth * hh) continue
                        const hx = ((i + 0.5) / N * hw - x) / w
                        if (hx < 0 || hx >= 1) continue
                        const b = col(p.bottom, hx)
                        if (b == null) continue
                        y = Math.max(y, t * hh - b * h)
                    }
                    if (y === -Infinity) y = crown - h
                }
                // then down by `sink` (share of the head height), for every hair: the head's own value,
                // else the hair's, else its fit's
                y += (own.sink ?? HAIR[spec.hair].sink ?? (R.fit && R.fit.sink) ?? 0) * hh
                // turned by `tilt` degrees (clockwise) about its middle, after the fit
                const rotate = R.tilt ? {a: R.tilt, cx: x + w / 2, cy: y + h / 2} : null
                placed.push({name: file, x, y, w, h, layer: R.layer ?? (R.back ? 0.5 : 3.5), rotate})
            }
            put(spec.head, 0, 0, 2)

            // features, scaled down on some heads about their own middle
            const feature = {}
            // the middle of each feature line: the face's middle, moved by `eyesX`, `noseX`,
            // `mouthX` (shares of the head width)
            const lineX = on => mid + (H[on + 'X'] || 0) * hw
            const scaled = (name, cx, cy, layer) => {
                const p = parts[name], w = p.w * s, h = p.h * s
                placed.push({name, x: cx - w / 2, y: cy - h / 2, w, h, layer})
                return {x: cx - w / 2, y: cy - h / 2, w, h}
            }
            for (const kind of ['eyes', 'nose', 'mouth']) {
                if (!spec[kind] || (kind === 'mouth' && H.noMouth)) continue   // a head with its own mouth
                // a mouth with its own nose (on a head that draws mouths)
                if (kind === 'nose' && !H.noMouth && NO_NOSE.includes(spec.mouth)) continue
                feature[kind] = scaled(spec[kind], lineX(kind), H[kind] * hh, 3)
            }
            const lineY = on => H[on] * hh

            for (const name of spec.decoHead || []) {
                const D = {...DECO_HEAD[name], ...(H.decoOn || {})[name]}, p = parts[name], k = D.size || 1
                const before = placed.length
                if (D.at === 'feature') {
                    const w = p.w * s * k, h = p.h * s * k
                    placed.push({
                        name,
                        x: lineX(D.on) - w / 2,
                        y: lineY(D.on) + (D.dy || 0) * hh - h / 2,
                        w,
                        h,
                        layer: D.under ? 2.5 : 3.2
                    })
                } else if (D.at === 'eye') {
                    const f = feature.eyes, e = f && parts[spec.eyes].eye && parts[spec.eyes].eye[D.side]
                    const ex = e ? f.x + e.cx * f.w : mid + (D.side === 'right' ? 0.22 : -0.22) * hw
                    const ey = e ? f.y + e.cy * f.h : lineY('eyes')
                    const w = p.w * s * k, h = p.h * s * k
                    placed.push({name, x: ex - D.lens[0] * w, y: ey - D.lens[1] * h, w, h, layer: 3.3})
                } else if (D.at === 'top') {
                    const w = p.w * k, h = p.h * k
                    const rest = D.band != null ? (col(p.top, 0.5) ?? 0) + D.band : D.rest
                    placed.push({name, x: mid - w / 2, y: crown - rest * h, w, h, layer: 4.5})
                } else if (D.at === 'sides') {
                    const y = D.y * hh
                    const [l, rr] = rowSides(y)
                    const cx = (l + rr) / 2 * hw
                    const w = p.w * k, h = p.h * k
                    placed.push({name, x: cx - w / 2, y: y - h / 2, w, h, layer: D.behind ? 1.8 : 4.6})
                }
                // then down by `sink` (share of the head height), as for hair
                if (D.sink) for (let i = before; i < placed.length; i++) placed[i].y += D.sink * hh
                // and right by `x` (share of the head width; left if negative)
                if (D.x) for (let i = before; i < placed.length; i++) placed[i].x += D.x * hw
                // and turned by `tilt` degrees (clockwise) about its own middle
                if (D.tilt) for (let i = before; i < placed.length; i++) {
                    const q = placed[i]
                    q.rotate = {a: D.tilt, cx: q.x + q.w / 2, cy: q.y + q.h / 2}
                }
            }
            if (spec.hat) {
                // the head's `hatOn` over HATS; sizes multiply, as for hair
                const own = (H.hatOn || {})[spec.hat] || {}, T = {...HATS[spec.hat], ...own}, p = parts[spec.hat]
                const k = (HATS[spec.hat].size ?? 1) * (own.size ?? 1), w = p.w * k, h = p.h * k
                const x = mid - w / 2 + (T.x || 0) * w, y = crown - T.rest * h + (T.sink || 0) * hh
                const rotate = T.tilt ? {a: T.tilt, cx: x + w / 2, cy: y + h / 2} : null
                placed.push({name: spec.hat, x, y, w, h, layer: 5, rotate})
            }

            for (const name of spec.decoBody || []) {
                const D = DECO_BODY[name], p = parts[name], k = D.size || 1, w = p.w * k, h = p.h * k
                if (!body) continue
                if (D.at === 'neck') placed.push({name, x: mid - w / 2, y: body.y + (D.dy || 0) * h, w, h, layer: 2.2})
                else if (D.at === 'front') {
                    // no taller than the body nor wider, so it does not cover the face on small bodies
                    const f = Math.min(1, body.h * 0.95 / h, body.w * 0.95 / w), fw = w * f, fh = h * f
                    placed.push({
                        name,
                        x: mid - fw / 2 + D.x * body.w,
                        y: body.y + body.h - fh,
                        w: fw,
                        h: fh,
                        layer: 2.3
                    })
                } else if (D.at === 'hand') {
                    const cx = mid + D.x * body.w, by = body.y + D.y * body.h
                    placed.push({name, x: cx - w / 2, y: by - h, w, h, layer: 6, rotate: {a: D.tilt || 0, cx, cy: by}})
                }
            }
            return placed.sort((a, b) => a.layer - b.layer)
        }

        // The citizen as <svg>, in a square box around all parts.
        function svg(spec, {colors = {}, padding = 0.03} = {}) {
            const placed = layout(spec)
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
            for (const p of placed) {
                const t = p.rotate ? p.rotate.a * Math.PI / 180 : 0, cos = Math.cos(t), sin = Math.sin(t)
                for (const [px, py] of [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]) {
                    const x = p.rotate ? p.rotate.cx + (px - p.rotate.cx) * cos - (py - p.rotate.cy) * sin : px
                    const y = p.rotate ? p.rotate.cy + (px - p.rotate.cx) * sin + (py - p.rotate.cy) * cos : py
                    x0 = Math.min(x0, x);
                    y0 = Math.min(y0, y);
                    x1 = Math.max(x1, x);
                    y1 = Math.max(y1, y)
                }
            }
            const side = Math.max(x1 - x0, y1 - y0) * (1 + 2 * padding)
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
            const c = {...ORIGINAL, ...colors}
            const r = n => Math.round(n * 100) / 100
            const body = placed.map(p => {
                const part = parts[p.name]
                const inner = p.flip ? `<g transform="matrix(-1 0 0 1 ${part.w} 0)">${part.inner}</g>` : part.inner
                const el = `<svg x="${r(p.x)}" y="${r(p.y)}" width="${r(p.w)}" height="${r(p.h)}" viewBox="0 0 ${part.w} ${part.h}" overflow="visible">${inner}</svg>`
                return p.rotate ? `<g transform="rotate(${r(p.rotate.a)} ${r(p.rotate.cx)} ${r(p.rotate.cy)})">${el}</g>` : el
            }).join('')
            const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(cx - side / 2)} ${r(cy - side / 2)} ${r(side)} ${r(side)}" ` +
                `style="--cc-green:${c.green};--cc-light:${c.light};--cc-dark:${c.dark}"><title>Citizen ${encode(spec)}</title>${body}</svg>`
            return new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
        }

        return {
            random,
            svg,
            layout,
            check,
            parts,
            names: kind => kind === 'hair' ? HAIR_NAMES.slice() : PARTS[kind].slice()
        }
    }

    // ---------- helpers ----------
    // short names: the part's name without its kind ("Head_Cat" -> "Cat", "Eyes4" -> "4")
    const LETTER = {
        head: 'h',
        hair: 'r',
        hat: 't',
        eyes: 'e',
        nose: 'n',
        mouth: 'm',
        body: 'b',
        decoHead: 'f',
        decoBody: 'k'
    }
    const PREFIX = {
        head: 'Head_', hair: 'Hair_', hat: 'Hat_', eyes: 'Eyes', nose: 'Nose', mouth: 'Mouth', body: 'Body_',
        decoHead: 'DecoHead_', decoBody: 'DecoBody_'
    }
    const LIST = ['decoHead', 'decoBody']
    const encode = spec => KINDS.map(k => {
        const v = [].concat(spec[k] || [])
        return LETTER[k] + (v.length ? v.map(n => n.slice(PREFIX[k].length)).join('+') : '-')
    }).join('.')

    function decode(text) {
        const spec = {}
        for (const token of String(text).split('.')) {
            const kind = KINDS.find(k => LETTER[k] === token[0])
            if (!kind) continue
            const n = token.slice(1), list = n === '-' || n === '' ? [] : n.split('+').map(x => PREFIX[kind] + x)
            spec[kind] = LIST.includes(kind) ? list : list[0] || null
        }
        return spec
    }

    function image(svgElement) {
        const blob = new Blob([new XMLSerializer().serializeToString(svgElement)], {type: 'image/svg+xml'})
        const url = URL.createObjectURL(blob)
        const img = new Image()
        img.src = url
        return img.decode().then(() => {
            URL.revokeObjectURL(url);
            return img
        })
    }

    window.Citizen14 = {load, encode, decode, image, ORIGINAL, KINDS, PREFIX}
})()
