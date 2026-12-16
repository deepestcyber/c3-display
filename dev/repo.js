// The repository as deepsplay sees it, read in the browser for the local
// preview: the manifest, the pages with their documentation blocks, the
// shared helpers, and the rotation plan built from them. This follows what
// the deepsplay server does (Deepsplay.Screen, PageDoc, HelperIndex,
// PageParams, DeepsplayWeb.ScreenPlan), but checks less: problems become
// warnings, never a refusal.
//
// Needs dev/deepsplay.js loaded first (window.DeepsplayDev).

const { parseToml, cast, normalizeParams } = window.DeepsplayDev

const UNITS = { ms: 1, s: 1000, m: 60000, h: 3600000 }
const DEFAULT_DURATION = 15000
const WEEKDAYS = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 }
const HELPER = /Deepsplay\.helper\(\s*(["'])([^"'\n]+)\1\s*,\s*`([^`]*)`/g

// ---------- small helpers ----------

export function parseDuration(text) {
  const m = typeof text === "string" && /^(\d+)(ms|s|m|h)$/.exec(text)
  if (!m) return undefined
  const ms = Number(m[1]) * UNITS[m[2]]
  return ms > 0 ? ms : undefined
}

// As deepsplay writes display times into page URLs: seconds or milliseconds.
export function formatDuration(ms) {
  return ms % 1000 === 0 ? `${ms / 1000}s` : `${ms}ms`
}

// "a.html?x=1" -> ["a.html", "x=1"]; an empty query is none.
export function splitRef(ref) {
  const i = ref.indexOf("?")
  if (i < 0) return [ref, null]
  const query = ref.slice(i + 1)
  return [ref.slice(0, i), query === "" ? null : query]
}

// The configuration name standing for a manifest in page URLs: dev/deepsplay.js
// reads it back to find the manifest's upstreams.
export function configName(manifest) {
  return manifest.replace(/\.toml$/, "").replace(/\//g, "~")
}

export function pageUrl(manifest, path, query) {
  const segments = path.split("/").map(encodeURIComponent).join("/")
  const url = `/c/${encodeURIComponent(configName(manifest))}/r/local/${segments}`
  return query ? `${url}?${query}` : url
}

function mergeQuery(query, added) {
  if (added.length === 0) return query
  const text = new URLSearchParams(added.map(a => [a.name, a.value])).toString()
  return query ? `${query}&${text}` : text
}

async function fetchText(url) {
  const response = await fetch(url, { cache: "no-store" })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.text()
}

// ---------- globs (Deepsplay.Screen.Glob) ----------

function escapeRegex(char) {
  return /[\\^$.*+?()[\]{}|/]/.test(char) ? "\\" + char : char
}

export function compileGlob(pattern) {
  const segments = pattern.split("/")
  if (pattern === "") throw new Error("must not be empty")
  if (pattern.startsWith("/")) throw new Error("must be relative to pages/")
  if (segments.includes("..")) throw new Error("must not leave pages/ (..)")
  if (segments.some(s => s === "" || s === ".")) throw new Error("must not have empty or . segments")
  const last = segments.length - 1
  let source = ""
  segments.forEach((segment, i) => {
    if (segment === "**") {
      source += i === last ? ".+" : "(?:[^/]+/)*"
      return
    }
    let alt = false
    const chars = [...segment]
    for (let c = 0; c < chars.length; c++) {
      const char = chars[c]
      if (char === "*" && chars[c + 1] === "*") throw new Error("may use ** only as a whole segment")
      if (char === "*") source += "[^/]*"
      else if (char === "?") source += "[^/]"
      else if (char === "{") {
        if (alt) throw new Error("must not nest { }")
        alt = true
        source += "(?:"
      } else if (char === "," && alt) source += "|"
      else if (char === "}") {
        if (!alt) throw new Error("has a } without {")
        alt = false
        source += ")"
      } else source += escapeRegex(char)
    }
    if (alt) throw new Error("has an unclosed {")
    if (i !== last) source += "/"
  })
  return new RegExp("^" + source + "$", "u")
}

// ---------- time windows (Deepsplay.TimeWindow, plan form) ----------

function parsePoint(value, key) {
  const m = typeof value === "string" && /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(value)
  if (!m) throw new Error(`${key} must be "YYYY-MM-DD", "YYYY-MM-DD HH:MM" or "YYYY-MM-DD HH:MM:SS"`)
  const [, y, mo, d, h = "00", mi = "00", s = "00"] = m
  return `${y}-${mo}-${d}T${h}:${mi}:${s}`
}

function parseDateSpec(text) {
  const m = /^(?:(\d{4})-)?(?:(\d{2})-)?(\d{2})$/.exec(text.trim())
  if (!m) return null
  const [, year, month, day] = m
  if (year && month) return { kind: "full", spec: { year: +year, month: +month, day: +day } }
  if (month) return { kind: "yearly", spec: { month: +month, day: +day } }
  if (year) return null
  return +day >= 1 && +day <= 31 ? { kind: "monthly", spec: { day: +day } } : null
}

function parseDates(value) {
  if (value === undefined) return null
  const list = typeof value === "string" ? [value] : value
  if (!Array.isArray(list) || list.length === 0) throw new Error("dates must be a string or a list of strings")
  return list.map(item => {
    const parts = typeof item === "string" ? item.split("..") : []
    const specs = parts.map(parseDateSpec)
    if (parts.length < 1 || parts.length > 2 || specs.includes(null) || (specs.length === 2 && specs[0].kind !== specs[1].kind)) {
      throw new Error(`dates: "${item}" is not a date, MM-DD, DD or a range of one of them`)
    }
    return [specs[0].spec, (specs[1] || specs[0]).spec]
  })
}

function parseDays(value) {
  if (value === undefined) return null
  const list = typeof value === "string" ? [value] : value
  if (!Array.isArray(list) || list.length === 0) throw new Error("days must be a string or a list of strings")
  const days = []
  for (const item of list) {
    const parts = String(item).split("-").map(p => WEEKDAYS[p.trim()])
    if (parts.length > 2 || parts.includes(undefined)) throw new Error(`days: "${item}" is not a weekday or a range like "mon-fri"`)
    const [a, b = a] = parts
    for (let d = a; ; d = (d % 7) + 1) {
      if (!days.includes(d)) days.push(d)
      if (d === b) break
    }
  }
  return days
}

function parseTime(value, key) {
  if (value === undefined) return null
  const m = typeof value === "string" && /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value)
  if (!m) throw new Error(`${key} must be "HH:MM" or "HH:MM:SS" (24-hour)`)
  const [h, mi, s] = [+m[1], +m[2], +(m[3] || 0)]
  if (h === 24 && mi === 0 && s === 0) return 86400
  if (h > 23 || mi > 59 || s > 59) throw new Error(`${key} must be "HH:MM" or "HH:MM:SS" (24-hour)`)
  return h * 3600 + mi * 60 + s
}

export function parseWhen(value) {
  if (value === undefined) return null
  const windows = Array.isArray(value) ? value : [value]
  if (windows.length === 0) throw new Error("when must be a table or a list of tables")
  return windows.map(w => {
    if (typeof w !== "object" || w === null || Array.isArray(w)) throw new Error("when must be a table or a list of tables")
    const unknown = Object.keys(w).filter(k => !["start", "end", "dates", "days", "from", "until"].includes(k))
    if (unknown.length) throw new Error(`when: unknown key "${unknown[0]}"`)
    const window = {
      start: w.start === undefined ? null : parsePoint(w.start, "start"),
      end: w.end === undefined ? null : parsePoint(w.end, "end"),
      dates: parseDates(w.dates),
      days: parseDays(w.days),
      from: parseTime(w.from, "from"),
      until: parseTime(w.until, "until"),
    }
    if (window.from === 86400) throw new Error("from must be before 24:00")
    if (window.start && window.end && window.start >= window.end) throw new Error("start must be before end")
    return window
  })
}

// Text for the catalog, as written in the manifest.
export function describeWhen(value) {
  if (value === undefined) return "always"
  const windows = Array.isArray(value) ? value : [value]
  return windows
    .map(w => Object.entries(w).map(([k, v]) => `${k} ${Array.isArray(v) ? v.join(",") : v}`).join(", "))
    .join("; ")
}

// ---------- page documentation (Deepsplay.PageDoc) ----------

function readBlock(html) {
  const doc = new DOMParser().parseFromString(html, "text/html")
  const block = doc.getElementById("deepsplay-page")
  const title = doc.title || null
  if (!block || block.type !== "application/toml") return { block: null, title }
  return { block: block.textContent, title }
}

function asList(value) {
  if (value === undefined) return []
  return typeof value === "string" ? [value] : Array.isArray(value) ? value.filter(v => typeof v === "string") : []
}

// The documentation of a page or helper from its TOML block.
function docFrom(toml, fallbackTitle) {
  const warnings = []
  let data = {}
  if (toml !== null) {
    try {
      data = parseToml(toml)
    } catch (error) {
      warnings.push(`invalid TOML in the block (${error.message})`)
    }
  }
  const raw = data.params && typeof data.params === "object" && !Array.isArray(data.params) ? data.params : {}
  const defs = normalizeParams(raw)
  const params = {}
  for (const [name, def] of Object.entries(defs)) params[name] = { ...def, from: raw[name].from, description: raw[name].description }
  for (const name of Object.keys(raw)) if (!(name in defs)) warnings.push(`parameter "${name}" is invalid, see the console`)
  return {
    documented: toml !== null,
    title: typeof data.title === "string" ? data.title : fallbackTitle,
    description: typeof data.description === "string" ? data.description : null,
    details: typeof data.details === "string" ? data.details.trim() : null,
    authors: asList(data.author),
    credits: typeof data.credits === "string" ? data.credits : null,
    license: typeof data.license === "string" ? data.license : null,
    uses: asList(data.uses),
    page: data.page !== false,
    variants: Array.isArray(data.variants)
      ? data.variants.filter(v => v && typeof v.label === "string").map(v => ({ label: v.label, query: typeof v.query === "string" ? v.query : "" }))
      : [],
    params,
    warnings,
  }
}

// ---------- the repository ----------

export async function loadRepo(manifest) {
  const files = JSON.parse(await fetchText("/_dev/files.json"))
  const fileSet = new Set(files.pages)
  const htmlFiles = files.pages.filter(p => p.endsWith(".html"))
  const scripts = files.pages.filter(p => p.endsWith(".js") || p.endsWith(".mjs"))

  const [docs, helperSources] = await Promise.all([
    Promise.all(htmlFiles.map(async path => {
      const { block, title } = readBlock(await fetchText(`/pages/${path}`))
      return [path, docFrom(block, title || path)]
    })),
    Promise.all(scripts.map(async path => [path, await fetchText(`/pages/${path}`)])),
  ])

  const helpers = {}
  const warnings = []
  for (const [file, source] of helperSources) {
    for (const [, , name, toml] of source.matchAll(HELPER)) {
      if (name in helpers) warnings.push(`helper "${name}" in ${file} is ignored; ${helpers[name].file} registers it first`)
      else helpers[name] = { name, file, ...docFrom(toml, name) }
    }
  }

  const repo = { manifest, manifests: files.manifests, files: fileSet, htmlFiles, docs: new Map(docs), helpers, warnings }
  repo.screen = await loadManifest(repo)
  return repo
}

// A page's parameters: its own, then those of the helpers it uses (the page
// wins, an earlier helper over a later one).
export function paramsOf(repo, path) {
  const doc = repo.docs.get(path)
  const params = {}
  const warnings = []
  if (!doc) return { params, warnings }
  for (const [name, def] of Object.entries(doc.params)) params[name] = { def, origin: "page" }
  for (const helperName of doc.uses) {
    const helper = repo.helpers[helperName]
    if (!helper) {
      warnings.push(`uses unknown helper "${helperName}"`)
      continue
    }
    for (const name of Object.keys(helper.params).sort()) {
      if (!(name in params)) params[name] = { def: helper.params[name], origin: `helper ${helperName}` }
    }
  }
  return { params, warnings }
}

// The parameters deepsplay adds to a page URL (Deepsplay.PageParams): for
// each declared parameter not set in the query, the manifest's [params]
// value, or the display time for `from = "duration"`. `duration` is null for
// pinned pages.
export function addedParams(repo, path, query, duration) {
  const { params } = paramsOf(repo, path)
  const given = new Set(new URLSearchParams(query || "").keys())
  const defaults = repo.screen.params
  const added = []
  for (const name of Object.keys(params).sort()) {
    if (given.has(name)) continue
    const def = params[name].def
    const candidates = [
      ["manifest", defaults[name]],
      ["display time", def.from === "duration" && duration ? formatDuration(duration) : undefined],
    ]
    for (const [origin, value] of candidates) {
      if (value === undefined) continue
      const text = typeof value === "string" ? value : String(value)
      if (cast(def, text) !== undefined) {
        added.push({ name, value: text, origin })
        break
      }
    }
  }
  return added
}

// ---------- the manifest (Deepsplay.Screen) ----------

async function loadManifest(repo) {
  const warnings = []
  const screen = {
    title: null, description: null, rotation: "sequential", duration: DEFAULT_DURATION,
    noRepeatEntries: 1, noRepeatPages: 0, whenEmpty: null, params: {}, upstreams: {},
    entries: [], disabled: [], overrides: [], interrupts: [], warnings, error: null,
  }
  let data
  try {
    data = parseToml(await fetchText(`/${repo.manifest}`))
  } catch (error) {
    screen.error = `${repo.manifest}: ${error.message}`
    return screen
  }

  const where = (kind, i, item) => `${kind} ${i + 1}${item && (item.path || item.glob || item.name) ? ` (${item.path || item.glob || item.name})` : ""}`
  const pageRef = (value, label) => {
    if (typeof value !== "string" || value === "") throw new Error(`${label}: path missing`)
    const [path, query] = splitRef(value)
    if (!repo.files.has(path)) throw new Error(`${label}: pages/${path} does not exist`)
    return [path, query]
  }
  const durationOf = (value, label, fallback) => {
    if (value === undefined) return fallback
    const ms = parseDuration(value)
    if (ms === undefined) throw new Error(`${label}: invalid duration ${JSON.stringify(value)}`)
    return ms
  }

  screen.title = typeof data.title === "string" ? data.title : null
  screen.description = typeof data.description === "string" ? data.description : null
  if (data.rotation !== undefined) {
    if (data.rotation === "sequential" || data.rotation === "random") screen.rotation = data.rotation
    else warnings.push(`rotation must be "sequential" or "random"`)
  }
  try {
    screen.duration = durationOf(data.duration, "duration", DEFAULT_DURATION)
  } catch (error) {
    warnings.push(error.message)
  }
  if (Number.isInteger(data.no_repeat_entries) && data.no_repeat_entries >= 0) screen.noRepeatEntries = data.no_repeat_entries
  if (Number.isInteger(data.no_repeat_pages) && data.no_repeat_pages >= 0) screen.noRepeatPages = data.no_repeat_pages
  if (typeof data.when_empty === "string" && data.when_empty !== "black") {
    try {
      screen.whenEmpty = pageRef(data.when_empty, "when_empty")
    } catch (error) {
      warnings.push(error.message)
    }
  }
  if (data.params && typeof data.params === "object") screen.params = data.params
  if (data.upstream && typeof data.upstream === "object") screen.upstreams = data.upstream

  const pages = Array.isArray(data.page) ? data.page : []
  const explicit = new Set(pages.filter(p => typeof p.path === "string").map(p => splitRef(p.path)[0]))
  pages.forEach((item, i) => {
    const label = where("page", i, item)
    try {
      const base = {
        duration: durationOf(item.duration, label, screen.duration),
        weight: typeof item.weight === "number" && item.weight > 0 ? item.weight : 1.0,
        when: parseWhen(item.when),
        whenText: describeWhen(item.when),
        uses: asList(item.uses),
        description: typeof item.description === "string" ? item.description : null,
        enabled: item.enabled !== false,
      }
      let found
      if (item.glob !== undefined) {
        const glob = compileGlob(String(item.glob))
        const excludes = asList(item.exclude).map(compileGlob)
        found = repo.htmlFiles
          .filter(p => glob.test(p) && !excludes.some(e => e.test(p)) && !explicit.has(p) && repo.docs.get(p)?.page !== false)
          .map(p => ({ ...base, path: p, query: typeof item.query === "string" && item.query !== "" ? item.query : null, glob: item.glob }))
        if (found.length === 0) warnings.push(`${label}: the pattern finds no page`)
      } else {
        const [path, query] = pageRef(item.path, label)
        found = [{ ...base, path, query, glob: null }]
      }
      for (const entry of found) (entry.enabled ? screen.entries : screen.disabled).push(entry)
    } catch (error) {
      warnings.push(error.message)
    }
  })
  if (pages.length === 0) warnings.push("the manifest has no [[page]] entries")

  ;(Array.isArray(data.override) ? data.override : []).forEach((item, i) => {
    const label = where("override", i, item)
    try {
      if (item.when === undefined) throw new Error(`${label}: when is missing`)
      const [path, query] = pageRef(item.path, label)
      screen.overrides.push({
        path, query, when: parseWhen(item.when), whenText: describeWhen(item.when),
        priority: Number.isInteger(item.priority) ? item.priority : 0,
        description: typeof item.description === "string" ? item.description : null,
        enabled: item.enabled !== false,
      })
    } catch (error) {
      warnings.push(error.message)
    }
  })

  ;(Array.isArray(data.interrupt) ? data.interrupt : []).forEach((item, i) => {
    const label = where("interrupt", i, item)
    try {
      const [path, query] = pageRef(item.path, label)
      screen.interrupts.push({
        name: String(item.name), path, query,
        duration: durationOf(item.duration, label, undefined),
        priority: Number.isInteger(item.priority) ? item.priority : 0,
        description: typeof item.description === "string" ? item.description : null,
        enabled: item.enabled !== false,
      })
    } catch (error) {
      warnings.push(error.message)
    }
  })

  // Upstreams the entries use but the manifest does not declare: of the host.
  const uses = [...screen.entries, ...screen.disabled].flatMap(e => e.uses)
  screen.hostUpstreams = [...new Set(uses)].filter(name => !(name in screen.upstreams)).sort()

  for (const entry of [...screen.entries, ...screen.overrides, ...screen.interrupts]) {
    for (const w of paramsOf(repo, entry.path).warnings) warnings.push(`${entry.path}: ${w}`)
  }
  return screen
}

// ---------- plans (DeepsplayWeb.ScreenPlan) ----------

function planBase(repo, mode) {
  return {
    mode,
    apply: "next",
    no_repeat_entries: repo.screen.noRepeatEntries,
    no_repeat_pages: repo.screen.noRepeatPages,
    pages: [],
    overrides: [],
    empty: null,
  }
}

// The URL of a page as the screen loads it, with the added parameters.
export function entryUrl(repo, path, query, duration) {
  return pageUrl(repo.manifest, path, mergeQuery(query, addedParams(repo, path, query, duration)))
}

export function rotationPlan(repo) {
  const s = repo.screen
  const plan = planBase(repo, s.rotation)
  plan.pages = s.entries.map(e => ({
    url: entryUrl(repo, e.path, e.query, e.duration),
    entry: e.query ? `${e.path}?${e.query}` : e.path,
    file: e.path,
    duration: e.duration,
    weight: e.weight,
    when: e.when,
  }))
  plan.overrides = s.overrides.filter(o => o.enabled).map(o => {
    const names = addedParams(repo, o.path, o.query, 1000).filter(a => a.origin === "display time").map(a => a.name)
    return { url: entryUrl(repo, o.path, o.query, null), when: o.when, priority: o.priority, duration_params: names }
  })
  if (s.whenEmpty) plan.empty = { url: entryUrl(repo, s.whenEmpty[0], s.whenEmpty[1], null) }
  return plan
}

// A screen pinned to one page (`?page=`), without rotation and overrides.
export function pinnedPlan(repo, ref) {
  const [path, query] = splitRef(ref)
  const plan = planBase(repo, "pinned")
  plan.pages = [{ url: entryUrl(repo, path, query, null), entry: ref, file: path, duration: null, weight: 1.0, when: null }]
  return plan
}
