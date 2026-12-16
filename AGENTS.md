# Building pages for the Lower Cyber Display

This repository holds the pages shown on the Lower Cyber Display screens by
[deepsplay](https://github.com/deepestcyber/deepsplay). deepsplay is a Phoenix kiosk app
that serves this repository and rotates its pages full screen, each in an iframe.
`screen.toml` is the rotation; the pages live in `pages/`. The reference for everything
deepsplay offers (manifest, page block, parameters, upstreams, state, backends,
interrupts) is deepsplay's
[docs/pages.md](https://github.com/deepestcyber/deepsplay/blob/main/docs/pages.md). This
file covers what this repository adds and what we learned building its pages.

## Layout

| Path | What |
|---|---|
| `screen.toml` | the rotation of the Deep Cyber screens: pages, durations, overrides, interrupts, upstreams |
| `basic.toml` | a small rotation of three pages, for trying things |
| `pages/*.html` | the pages, one self-contained HTML file each |
| `pages/40c3/` | pages in the 40C3 style ("model citizens"), with their helpers |
| `pages/theme/` | the shared theme: `theme.css`, `theme.js`, `themes/<name>.css`, `fonts/` |
| `pages/shared/` | small helpers for the basic pages (`progress.js`, `style.css`) |
| `pages/interrupts/`, `pages/overrides/` | pages for interrupts and time-window overrides |
| `pages/guides/` | third-party style guides and assets (40C3). **Never change anything in there.** |
| `pages/images/` | images used by pages |
| `backend/` | the Python backend of `python.html` (`[backend]` in `screen.toml`) |
| `dev/` | local preview without deepsplay, see `dev/README.md` |

## Trying pages

- **Without deepsplay**: `python3 dev/serve.py`, then http://127.0.0.1:8000/: catalog,
  parameter playground, previews at several screen sizes, and the rotation. What differs
  from deepsplay is in `dev/README.md` (no host upstreams, no backend, state in
  localStorage).
- **With deepsplay**: a configuration with `path = "/path/to/this/repo"` serves the working
  tree live. Pages are then at `http://localhost:4000/c/<config>/r/<commit>/<path>`, the
  catalog at `/catalog/<config>`, one page pinned at `/c/<config>?page=<path>`.
- **Look at it** at a screen size (1920×1080), a portrait screen (1080×1920) and a phone
  (390×844) before calling it done. Headless Chromium works for screenshots:
  `chromium --headless --hide-scrollbars --window-size=1920,1080 --virtual-time-budget=4000 --screenshot=out.png <url>`.
  Under `--virtual-time-budget` web workers do not run; give such pages a way to compute
  on the main thread (e.g. `?workers=0`) for screenshots.

## A new page

1. Create `pages/<name>.html` (or `pages/40c3/<name>.html` for the 40C3 style).
2. Describe it and its parameters in the `deepsplay-page` block.
3. Try it in the catalog at different sizes.
4. Add a `[[page]]` entry to `screen.toml` with a `duration` if it should not get the
   default.

The skeleton most pages here follow:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Short title</title>
<link rel="stylesheet" href="theme/theme.css">
<script type="application/toml" id="deepsplay-page">
description = "One sentence for the catalog."
details     = """
What the page shows, how it behaves, where its data comes from, how its parameters
work. Plain text; this is the place for explanations, not a comment in the code.
"""
author      = "your name"
uses        = ["theme"]

[params.speed]
type        = "number"
default     = 1
min         = 0.1
description = "What it changes."
</script>
<script src="/lib/v1/deepsplay.js"></script>
<script src="theme/theme.js"></script>
<style>
  /* page styles: only theme tokens and viewport units */
</style>
</head>
<body>
<!-- markup -->
<script>
(async () => {
  'use strict'
  const P = Deepsplay.params()   // typed, defaults applied, limits enforced
  await Theme.ready              // fonts loaded, tokens readable
  // ...
})()
</script>
</body>
</html>
```

Pages in `pages/40c3/` load the theme with `../theme/...`. Order matters:
`deepsplay.js`, then helpers (`theme.js`, `citizen.js`, ...), then the page's code.

## The theme

`theme.js` reads `?theme=` (`default`, `dc`, `neon`, `40c3`) and loads
`themes/<name>.css` over `base.css`. `screen.toml` sets `theme = "dc"` for all pages
through `[params]`.

- **Use the tokens**, never fixed colours or fonts: `--bg`, `--ink`, `--ink-soft`,
  `--ink-faint`, `--accent` (with `-soft`, `-pale`, `-deep`, `-dark`), `--line`, `--glow`,
  `--surface`, `--font-display`, `--font-ui`, `--font-mono`. Canvas code reads them with
  `Theme.color('--accent')`, `Theme.palette()` (light to dark) and
  `Theme.rgba(c, alpha)`.
- **A page made for one theme** fixes it with `<html data-theme="dc">` (or `"40c3"`);
  `?theme=` is then ignored. Say so in `details`. The 40C3 theme has colour variants,
  picked at random per load; `<html data-variant="...">` fixes one.
- **Margins**: `--margin` keeps text and other overlay content off the screen edge.
  `--field-margin` (almost zero) is only for full-screen fields such as a canvas.
  A text layout with `--field-margin` looks fine on a phone and glued to the edge on a
  screen.
- **Size everything in viewport units** (`vmin` for type and spacing, `vw`/`vh` where a
  direction matters). Screens have different resolutions and some stand upright; add an
  `@media (orientation: portrait)` layout when side-by-side content would not fit.
  On wide screens, cap and centre text layouts (`max-width`, `margin: auto`) rather than
  stretching them across.
- Layout helpers in `base.css`: `.stage` (full-screen canvas), `.overlay` with corner
  classes `.tl .tr .bl .br`, `.caption`, `.plate`, `.kicker`.
- Fonts: only from `pages/theme/fonts/` (`fonts.css`), with their licences next to them.

## 40C3 helpers

- `40c3/citizen.js`: random citizens from the style guide's Citizen Creator
  (`Citizen.load()`, `C.random(seed)`, `C.svg(spec)`, recolouring, `Citizen.encode`).
  Its header documents placement and colours; new parts need a placement entry.
- `40c3/assets.js`: boxes, icons, patterns and logos from the style guide
  (`C3Assets.load()`, `A.svg(name)`, `A.random(kind)`), coloured by the theme variant.
- `asset-lab14.html`, `asset-lab10.html`, `citizen14-lab.html`: workbenches to see the
  assets and citizens in different situations. They are not in the rotation.
- `models.html` fills text templates from `40c3/models/*.txt` with the citizen's
  pronouns: `[they] [them] [their] [theirs] [themself]` (capitalised as written), and
  every verb that changes with the pronoun as `{plural|singular}`, e.g.
  `[They] {try|tries}`. A present-tense verb without braces reads wrong for she/he/xe/ze.

## Parameters, durations and the manifest

- A page's **display time** comes from the manifest: top-level `duration` for pages
  without their own, or `duration` in its `[[page]]` entry. `duration` under `[params]`
  is only a default *parameter* for pages that declare one; it does not change how long
  pages are shown.
- A page that needs its display time declares a `duration` parameter with
  `from = "duration"`.
- **Pages with a natural end** (a game won, a fractal zoomed to its limit) call
  `Deepsplay.done()`. Pages that also make sense looping make it optional with a
  `done` bool parameter, and the manifest turns it on:

  ```toml
  [params.done]
  type        = "bool"
  default     = false
  description = "End the page when ..., instead of starting over."
  ```

  ```js
  if (P.done && Deepsplay.done && !ended) { ended = true; Deepsplay.done() }
  ```

  ```toml
  [[page]]
  path = "mandelbrot.html?done=true"
  duration = "2m"   # at most; ends when the zoom has gone as deep as it can
  ```

  `duration` is then an upper limit; give it a comment saying so.
- Query parameters in a manifest `path` select a variant of a page; the same page may
  appear several times with different queries.

## External data

- Pages fetch external APIs only through deepsplay: `Deepsplay.api('<upstream>', '/path')`.
  Never put keys or tokens in a page.
- **Manifest upstreams** (`[upstream.<name>]` in `screen.toml`) are public URLs with
  caching options; they appear in the catalog.
- **Host upstreams** (such as `cyberalarm`, the d3 data dump) are defined in the host's
  deepsplay configuration with their secrets; the manifest only names them in the
  page's `uses`. They are not listed in the catalog and answer 404 in `dev/serve.py`.
- Every page that fetches shows an error state when the request fails, keeps the last
  good data, and refreshes on an interval parameter (`every`, type `duration`).

## Performance

The screens run on modest hardware for hours. What made pages smooth:

- One `requestAnimationFrame` loop; scale movement by the frame's elapsed time, not by
  frame count.
- No allocations and no `shadowBlur` / `filter` in the frame loop: pre-render glows,
  sprites and static parts into offscreen canvases once and `drawImage` them.
- Cache what does not change (level chunks, backgrounds) instead of redrawing it.
- Cap `devicePixelRatio` (e.g. at 2) for full-screen canvases.
- Heavy computation (fractals) goes to web workers, in bands, with a main-thread
  fallback.
- Particle bursts: draw pre-rendered pictures, not paths with blur.

## Conventions

- Pages are in English, with little text, readable from across the room, and fill the
  screen. There is no mouse or keyboard on a screen.
- Everything a page needs is in the repository: no CDNs, no external fonts or images.
  Only assets that may be redistributed, with their licence.
- Explanations for the catalog go into `details`; code comments explain code.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `chore:`).
- Do not change deepsplay itself from here; what a page needs from deepsplay goes to
  its repository.
