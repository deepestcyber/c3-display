# c3-display

Pages for the Lower Cyber Display screens, shown by
[deepsplay](https://github.com/deepestcyber/deepsplay). The manifest
`screen.toml` says how they rotate; the pages are in `pages/`.

## Try it locally

```sh
python3 dev/serve.py
```

Then open http://127.0.0.1:8000/: the catalog of all pages, a playground for
their parameters, and the rotation. Needs only Python 3.9 or later. Details
and what differs from deepsplay: [dev/README.md](dev/README.md).

## New pages

Add an HTML file to `pages/`, document it in a `deepsplay-page` block, and add
it to `screen.toml`. How pages, parameters and manifests work:
[deepsplay docs/pages.md](https://github.com/deepestcyber/deepsplay/blob/main/docs/pages.md).

Pull requests welcome.
