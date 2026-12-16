# Local preview

Shows this repository in the browser roughly as
[deepsplay](https://github.com/deepestcyber/deepsplay) does on the screens,
without deepsplay itself: the catalog of all pages, a playground for their
parameters, and the rotation. Needs only Python 3 (3.9 or later, no
packages).

```sh
python3 dev/serve.py          # then open http://127.0.0.1:8000/
python3 dev/serve.py 8080     # on another port
```

On Windows, `py dev\serve.py` if `python3` is not found.

Everything is read anew on each load: save a page, reload the browser. A
running rotation picks up changes to the manifest and the pages within 10
seconds, at its next page change.

## What there is

- **Catalog** (`/dev/`): the rotation of a manifest (pick it at the top) with
  durations, weights, time windows and whether they are active now; the
  overrides, interrupts and upstreams; every page with its description; the
  shared helpers.
- **Page** (click a page): its documentation and parameters (its own and
  those of its helpers), and a playground: set parameters, pick a variant,
  try a display time, and see the page at different screen sizes. The URL
  shows what deepsplay would add (the manifest's `[params]`, the display
  time).
- **Screen** (`/dev/screen.html?manifest=screen.toml`, "Start the rotation"):
  the rotation as on a screen, with crossfades, time windows, overrides,
  `Deepsplay.done()` and the random rotation without recent repeats. "pin"
  shows one page (`&page=life.html%3Fcells%3D40`). The overlay at the bottom
  left shows the page and its time; keys: `n` or `→` next page, `h` hide
  the overlay, `i` lets the visible page take the mouse.

## Building a page

A page is one HTML file in `pages/` (40C3 pages in `pages/40c3/`). The
quickest start is to copy a small page that is close to what you want, such
as `seashells.html` for text and pictures or `life.html` for a canvas
animation, and change it. At the top of every page is a `deepsplay-page`
block: a one-line description, a longer explanation, and the page's URL
parameters with their defaults. The catalog shows all of it, and the
playground lets you try the parameters. The full reference is deepsplay's
[docs/pages.md](https://github.com/deepestcyber/deepsplay/blob/main/docs/pages.md).

To get the page into the rotation, add an entry to `screen.toml`:

```toml
[[page]]
path = "my-page.html"
duration = "30s"   # leave it out for the default at the top of the file
```

### The look

The pages share a theme in `pages/theme/`. The screens use the Deep Cyber
theme (`dc`: black, the blues of the logo, silver); there are also `40c3`,
`neon` and a plain default. Switch between them with `?theme=` in the
playground: a page built on the theme looks right in all of them.

- Take colours and fonts from the theme's variables (`var(--accent)`,
  `var(--ink)`, `var(--font-display)`, ...), not fixed values. In a canvas,
  `Theme.color('--accent')` and `Theme.palette()` give the same colours.
- A page made for one look only sets it in its first line,
  `<html lang="en" data-theme="dc">`.
- Keep text away from the screen edge with `var(--margin)`.
  `var(--field-margin)` is nearly zero and only meant for pictures that fill
  the whole screen.
- Size things relative to the screen (`vmin`, `vw`, `vh`), not in pixels.
  The screens differ in size, and some stand upright: check your page in the
  playground at a wide, an upright and a phone size.
- Little text, large enough to read from across the room, in English.
  Nobody can click or type on a screen.
- Only fonts from `pages/theme/fonts/` and nothing loaded from the internet:
  the screens must work offline.

### The 40C3 citizens

The 40C3 style guide is in `pages/guides/40c3/` (the PDF, fonts, assets and
the Citizen Creator parts). Use it, but do not change anything in there.

- `40c3/citizen.js` puts random citizens together from the Citizen Creator
  parts: head, hair, eyes, nose, mouth, body and decorations. The same seed
  always gives the same citizen, and its three colours can be changed.
- `40c3/assets.js` gives the boxes, icons, patterns and logos of the guide,
  in the theme's colours.
- The lab pages (`40c3/asset-lab14.html`, `40c3/asset-lab10.html`,
  `40c3/citizen14-lab.html`) show all parts and let you try them in
  different situations. Open them before building something with citizens.
- `40c3/models.html` introduces a random citizen with a name and two
  sentences, picked from the files in `40c3/models/`. Add your own lines
  there: write `[They]`, `[their]` etc. for the pronouns, and every verb
  that changes with them as `{plural|singular}`, for example
  `[They] {try|tries} to watch every talk.` The page fills in she, he,
  they, xe or ze.

### Pages that end by themselves

A game that is won or an animation that has run its course can end early
with `Deepsplay.done()`; the `duration` in `screen.toml` is then only the
longest it may run. Pages that can also loop forever make this a parameter
(`?done=true`, see `mandelbrot.html`).

More details, including what keeps animations smooth on the screens, are in
[AGENTS.md](../AGENTS.md).

## What differs from deepsplay

- **Upstreams of the manifest** (`[upstream.<name>]`) are passed on by
  `dev/serve.py`, without deepsplay's cache, `accepted_types`, `stale_ttl`
  and the other options. It reads only `url` from the manifest, with a
  simple line parser: write `[upstream.<name>]` tables with `url = "…"`, as
  `screen.toml` does.
- **Upstreams of the host** (named in `uses`, not declared in the
  manifest, such as `cyberalarm`) need deepsplay and its secrets. Their
  requests answer 404 here; pages using them show their error state.
- **Shared state** (`Deepsplay.state`) lives in this browser's
  localStorage: shared by the pages in this browser, not across screens.
- **Interrupts** cannot be triggered; pin their pages in the catalog.
  **Overrides** run only during their windows, by the clock of this
  computer; pin them to see them at other times.
- **Backends** (`[backend]`) do not run. A page that needs one (here
  `python.html`) shows its error state, unless you start the backend
  yourself.
- **Checks** are fewer: a mistake in the manifest becomes a warning in the
  catalog, where deepsplay would refuse the revision. Before a pull request,
  the catalog of a real deepsplay is the final word.
- **Host configuration parameters** (`params` of a configuration) do not
  exist here; only the manifest's `[params]` are added.

## How it works

- `dev/serve.py` serves the repository on 127.0.0.1 only, with
  `Cache-Control: no-store`, and maps deepsplay's URLs:
  `/lib/v1/deepsplay.js` to `dev/deepsplay.js`, `/c/<config>/r/<rev>/<path>`
  to `pages/<path>`, `/c/<config>/api/<upstream>/…` to the upstream. The
  configuration name stands for a manifest: `/c/screen/…` is `screen.toml`,
  `/c/rotations~kitchen/…` is `rotations/kitchen.toml`. Hidden files and
  directories are never served.
- `dev/deepsplay.js` is deepsplay's page helper with `Deepsplay.state` on
  localStorage, made by `dev/patch-lib.py`. `dev/schedule.js` (time windows,
  random rotation) is copied unchanged from deepsplay,
  `dev/rotation.js` is a port of the rotation in deepsplay's screen shell,
  and `dev/repo.js` builds the plan from the manifest and the pages as the
  deepsplay server does.

### Updating to a new deepsplay version

In a deepsplay checkout next to this repository, after `mix assets.build`:

```sh
python3 dev/patch-lib.py ../deepsplay/priv/lib/deepsplay.js
```

and take over `assets/js/schedule.js` into `dev/schedule.js` (keeping the
two comment lines at the top) and changes to the rotation hook in
`lib/deepsplay_web/live/shell_live.ex` into `dev/rotation.js`.
