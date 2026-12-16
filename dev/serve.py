#!/usr/bin/env python3
"""Local preview server for this display repository, without deepsplay.

Serves the repository on http://127.0.0.1:8000/ (only this machine), with no
caching, so every saved change shows on the next reload. Needs only Python 3.

    python3 dev/serve.py        # port 8000
    python3 dev/serve.py 8080   # another port

Paths, as deepsplay serves them:

    /lib/v1/deepsplay.js          dev/deepsplay.js (the page helper)
    /lib/deepsplay@X.Y.Z.js       dev/deepsplay.js (any pinned version)
    /c/<config>/r/<rev>/<path>    pages/<path> (a page as on a screen)
    /c/<config>/api/<name>/<path> passed on to the upstream <name> of the
                                  manifest (GET, without cache)
    /                             the catalog, dev/index.html
    /_dev/files.json              the files in pages/ and the manifests
    anything else                 the file in the repository

The configuration name stands for a manifest: /c/screen/… is screen.toml,
/c/rotations~kitchen/… is rotations/kitchen.toml. Upstreams of the host
(those not declared in the manifest) need deepsplay and its secrets; their
requests answer 404. Hidden files and directories (names starting with ".")
are never served.
"""

import http.server
import json
import os
import re
import sys
from pathlib import Path
import urllib.error
import urllib.request
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
LIB = ROOT / "dev" / "deepsplay.js"

LIB_PATH = re.compile(r"^/lib/(v1/deepsplay|deepsplay@\d+\.\d+\.\d+)\.js$")
PAGE_PATH = re.compile(r"^/c/[^/]+/r/[^/]+/(.*)$")
API_PATH = re.compile(r"^/c/([^/]+)/api/([^/?]+)(/[^?]*)?(\?.*)?$")

# Enough TOML for [upstream.<name>] tables and their url, without tomllib
# (Python 3.11), so the server runs on the Python 3.9 of macOS.
TABLE = re.compile(r"^\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(#.*)?$")
UPSTREAM_TABLE = re.compile(r"^upstream\.(\"?)([A-Za-z0-9_-]+)\1$")
URL_KEY = re.compile(r"^\s*url\s*=\s*\"([^\"]*)\"")
UPSTREAM_TIMEOUT = 30


def visible_files(directory):
    """Paths below `directory`, relative to it, without hidden files or symlinks."""
    found = []
    for current, dirs, files in os.walk(directory):
        dirs[:] = [d for d in dirs if not d.startswith(".") and not os.path.islink(os.path.join(current, d))]
        for name in files:
            path = os.path.join(current, name)
            if not name.startswith(".") and not os.path.islink(path):
                found.append(Path(path).relative_to(directory).as_posix())
    return sorted(found)


def manifests():
    """The manifests: *.toml in the repository root and in rotations/."""
    names = [p.name for p in sorted(ROOT.glob("*.toml"))]
    rotations = ROOT / "rotations"
    if rotations.is_dir():
        names += ["rotations/" + p.name for p in sorted(rotations.glob("*.toml"))]
    return names


def manifest_upstreams(config):
    """The upstreams declared in the manifest a configuration name stands for: {name: url}."""
    name = unquote(config)
    if not re.fullmatch(r"[A-Za-z0-9_.~-]+", name) or ".." in name or name.startswith("."):
        return None
    path = ROOT / (name.replace("~", "/") + ".toml")
    if not path.is_file():
        return None
    upstreams = {}
    current = None
    for line in path.read_text(encoding="utf-8").splitlines():
        table = TABLE.match(line)
        if table:
            upstream = UPSTREAM_TABLE.match(table.group(1))
            current = upstream.group(2) if upstream else None
            continue
        url = URL_KEY.match(line)
        if current and url:
            upstreams[current] = url.group(1)
    return upstreams


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        url_path = urlsplit(self.path).path
        if url_path == "/":
            self.send_response(302)
            self.send_header("Location", "/dev/")
            self.end_headers()
            return
        api = API_PATH.match(self.path)
        if api:
            self.proxy(*api.groups())
            return
        if url_path == "/_dev/files.json":
            body = json.dumps({"pages": visible_files(ROOT / "pages"), "manifests": manifests()}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def proxy(self, config, upstream, rest, query):
        upstreams = manifest_upstreams(config)
        if upstreams is None:
            self.send_error(404, f"no manifest for the configuration {unquote(config)}")
            return
        base = upstreams.get(unquote(upstream))
        if base is None:
            self.send_error(404, f"upstream {unquote(upstream)} is not declared in the manifest; "
                                 "upstreams of the host are not available in the local preview")
            return
        if not base.startswith("https://"):
            self.send_error(502, f"upstream {unquote(upstream)}: only https is allowed")
            return
        headers = {"User-Agent": "deepsplay-local-preview"}
        for name in ("Accept", "Accept-Language"):
            if self.headers.get(name):
                headers[name] = self.headers[name]
        request = urllib.request.Request(base + (rest or "") + (query or ""), headers=headers)
        # One more attempt after a failed connection: providers drop some
        # when a page asks for many tiles at once.
        for attempt in (1, 2):
            try:
                with urllib.request.urlopen(request, timeout=UPSTREAM_TIMEOUT) as response:
                    status, content_type, body = response.status, response.headers.get("Content-Type"), response.read()
                break
            except urllib.error.HTTPError as error:
                status, content_type, body = error.code, error.headers.get("Content-Type"), error.read()
                break
            except (urllib.error.URLError, OSError) as error:
                if attempt == 2:
                    self.send_error(502, f"upstream {unquote(upstream)}: {error}")
                    return
        self.send_response(status)
        if content_type:
            self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def translate_path(self, path):
        url_path = unquote(urlsplit(path).path)
        if any(part.startswith(".") for part in url_path.split("/") if part):
            return str(ROOT / ".hidden-not-served")
        if LIB_PATH.match(url_path):
            return str(LIB)
        page = PAGE_PATH.match(url_path)
        if page:
            return super().translate_path("/pages/" + page.group(1))
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Serving {ROOT} on http://127.0.0.1:{port}/ (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
