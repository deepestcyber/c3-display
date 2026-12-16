#!/usr/bin/env python3
"""Builds dev/deepsplay.js from deepsplay's page helper, for the local preview.

    python3 dev/patch-lib.py ../deepsplay/priv/lib/deepsplay.js

Takes the built helper of a deepsplay checkout (priv/lib/deepsplay.js, made by
`mix assets.build` there) and replaces the one part that needs the deepsplay
server: Deepsplay.state keeps its values in this browser's localStorage
instead of on the server, shared by the pages in this browser only.
Deepsplay.api() stays as it is; dev/serve.py passes its requests on to the
upstreams of the manifest.

It also exposes the helper's TOML parser and parameter rules as
DeepsplayDev for the preview's own pages (dev/index.html, dev/screen.html).
Everything else, including Deepsplay.done(), is the original.
"""

import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent / "deepsplay.js"

LOCAL = r'''
  // ---------- local preview (tinker display, dev/patch-lib.py) ----------
  // Replaces state, which needs the deepsplay server.

  var UPDATE_ATTEMPTS = 10;
  var STATE_PREFIX = "deepsplay-dev-state:";
  var STATE_VERSION = "deepsplay-dev-state-version";
  var STATE_KEY = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
  var MAX_VALUE = 64 * 1024;
  function stateError(status, method, key, message) {
    const error = new Error(`Deepsplay.state: ${method} ${key}: ${status} ${message}`);
    error.status = status;
    return error;
  }
  function stateStorageKey(method, key) {
    configBase("state");
    if (!STATE_KEY.test(key)) throw stateError(400, method, key, "invalid key");
    return STATE_PREFIX + key;
  }
  function stateRead(method, key) {
    const raw = localStorage.getItem(stateStorageKey(method, key));
    return raw === null ? null : JSON.parse(raw);
  }
  function stateCheck(method, key, entry, { ifVersion, onlyNew } = {}) {
    if (ifVersion !== void 0 && (entry === null || entry.version !== Number(ifVersion)))
      throw stateError(412, method, key, "version does not match");
    if (onlyNew && entry !== null) throw stateError(412, method, key, "key exists");
  }
  function stateWrite(method, key, value) {
    const text = JSON.stringify(value === void 0 ? null : value);
    if (new Blob([text]).size > MAX_VALUE) throw stateError(413, method, key, "value too large");
    const version = Number(localStorage.getItem(STATE_VERSION) || 0) + 1;
    localStorage.setItem(STATE_VERSION, String(version));
    localStorage.setItem(stateStorageKey(method, key), JSON.stringify({ value: JSON.parse(text), version }));
    return version;
  }
  var state = Object.freeze({
    async entry(key) {
      const entry = stateRead("GET", key);
      return entry === null ? null : { value: entry.value, version: entry.version };
    },
    async get(key) {
      const entry = await state.entry(key);
      return entry === null ? void 0 : entry.value;
    },
    async set(key, value, opts = {}) {
      stateCheck("PUT", key, stateRead("PUT", key), opts);
      return stateWrite("PUT", key, value);
    },
    async delete(key, opts = {}) {
      stateCheck("DELETE", key, stateRead("DELETE", key), opts);
      localStorage.removeItem(stateStorageKey("DELETE", key));
    },
    async increment(key, by = 1) {
      if (typeof by !== "number") throw stateError(400, "POST", key, 'body must be {"increment": <number>}');
      const entry = stateRead("POST", key);
      const old = entry === null ? 0 : entry.value;
      if (typeof old !== "number") throw stateError(409, "POST", key, "value is not a number");
      stateWrite("POST", key, old + by);
      return old + by;
    },
    async list(prefix = "") {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const name = localStorage.key(i);
        if (name.startsWith(STATE_PREFIX + prefix)) {
          const key = name.slice(STATE_PREFIX.length);
          keys.push({ key, version: JSON.parse(localStorage.getItem(name)).version });
        }
      }
      return keys.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    },
    async update(key, fn) {
      for (let attempt = 1; ; attempt++) {
        const entry = await state.entry(key);
        const value = fn(entry === null ? void 0 : entry.value);
        const opts = entry === null ? { onlyNew: true } : { ifVersion: entry.version };
        try {
          await state.set(key, value, opts);
          return value;
        } catch (error) {
          if (error.status !== 412 || attempt >= UPDATE_ATTEMPTS) throw error;
        }
      }
    }
  });
'''

EXPORT = "  window.Deepsplay = Object.freeze({ version: VERSION, params, helper, page, api, state, done });\n"
DEV_EXPORT = (
    "  window.DeepsplayDev = Object.freeze({ parseToml: parse, cast, normalizeParams });\n"
)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1]).read_text()

    start = source.index("  var UPDATE_ATTEMPTS = 10;")
    end = source.index("  function done() {")
    if source.count(EXPORT) != 1:
        sys.exit("unexpected helper: the export line has changed, update dev/patch-lib.py")
    version = source.split('var VERSION = "', 1)[1].split('"', 1)[0]

    header = (
        f"// deepsplay.js {version} for the local preview of this repository, made by\n"
        "// dev/patch-lib.py from deepsplay's priv/lib/deepsplay.js. Do not edit; run\n"
        "// the script again for a new deepsplay version. Deepsplay.state works without\n"
        "// the deepsplay server, see the script.\n"
    )
    patched = header + source[:start] + LOCAL.lstrip("\n") + source[end:]
    patched = patched.replace(EXPORT, EXPORT + DEV_EXPORT)
    OUT.write_text(patched)
    print(f"wrote {OUT} (deepsplay.js {version})")


if __name__ == "__main__":
    main()
