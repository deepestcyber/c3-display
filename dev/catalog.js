// The catalog of the local preview: the rotation of a manifest, its
// overrides, interrupts and upstreams, every page with its documentation,
// and a playground to try a page's parameters at different screen sizes.
// Like deepsplay's /catalog, without what needs the server.

import { loadRepo, paramsOf, addedParams, entryUrl, pageUrl, splitRef, formatDuration, parseDuration } from "./repo.js"
import { active } from "./schedule.js"

const SIZES = [
  ["1920×1080 (Full HD)", 1920, 1080],
  ["1280×720 (HD)", 1280, 720],
  ["3840×2160 (4K)", 3840, 2160],
  ["1080×1920 (portrait)", 1080, 1920],
  ["1024×768 (4:3)", 1024, 768],
  ["800×480 (small)", 800, 480],
]

const query = new URLSearchParams(location.search)
const manifest = query.get("manifest") || "screen.toml"
const main = document.getElementById("main")

// ---------- tiny DOM helper ----------

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value)
    else if (key === "class") el.className = value
    else el.setAttribute(key, value === true ? "" : value)
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue
    el.append(child instanceof Node ? child : String(child))
  }
  return el
}

const screenLink = params => `screen.html?${new URLSearchParams({ manifest, ...params })}`
const pageLink = path => `#page=${encodeURIComponent(path)}`
const ms = value => (value === null || value === undefined ? "–" : formatDuration(value))

function table(head, rows) {
  return h("table", {}, h("thead", {}, h("tr", {}, head.map(c => h("th", {}, c)))), h("tbody", {}, rows))
}

function warningList(warnings) {
  if (warnings.length === 0) return null
  return h("ul", { class: "warnings" }, warnings.map(w => h("li", {}, w)))
}

function pageRef(path, q) {
  return h("span", {}, h("a", { href: pageLink(path) }, path), q ? h("span", { class: "query" }, `?${q}`) : null)
}

// ---------- overview ----------

function overview(repo) {
  const s = repo.screen
  const now = new Date()
  const parts = []

  parts.push(h("section", {},
    h("h2", {}, s.title || repo.manifest),
    s.description ? h("p", {}, s.description) : null,
    h("p", { class: "meta" },
      `${s.rotation} rotation · default duration ${ms(s.duration)}`,
      s.rotation === "random" ? ` · no repeat: ${s.noRepeatEntries} entries, ${s.noRepeatPages} pages` : "",
      ` · when empty: ${s.whenEmpty ? s.whenEmpty.filter(Boolean).join("?") : "black"}`),
    h("p", {}, h("a", { class: "button", href: screenLink({}) }, "▶ Start the rotation")),
    warningList([...repo.warnings, ...s.warnings]),
  ))

  parts.push(h("section", {},
    h("h3", {}, `Rotation (${s.entries.length})`),
    table(["", "Page", "Duration", "Weight", "When", "Now", ""], s.entries.map((e, i) => h("tr", {},
      h("td", { class: "num" }, i + 1),
      h("td", {}, pageRef(e.path, e.query), e.glob ? h("div", { class: "note" }, `from ${e.glob}`) : null,
        e.description ? h("div", { class: "note" }, e.description) : null),
      h("td", {}, ms(e.duration)),
      h("td", {}, e.weight),
      h("td", {}, e.whenText),
      h("td", {}, active(e.when, now) ? "active" : h("span", { class: "dim" }, "inactive")),
      h("td", {}, h("a", { href: screenLink({ page: e.query ? `${e.path}?${e.query}` : e.path }) }, "pin")),
    ))),
    s.disabled.length ? h("p", { class: "meta" }, "Disabled entries: ", s.disabled.map(e => e.path).join(", ")) : null,
  ))

  if (s.overrides.length) {
    parts.push(h("section", {},
      h("h3", {}, `Overrides (${s.overrides.length})`),
      h("p", { class: "meta" }, "Shown in the rotation during their windows only (the clock of this computer)."),
      table(["Page", "When", "Priority", "Now", ""], s.overrides.map(o => h("tr", { class: o.enabled ? null : "dim" },
        h("td", {}, pageRef(o.path, o.query), o.description ? h("div", { class: "note" }, o.description) : null),
        h("td", {}, o.whenText),
        h("td", {}, o.priority),
        h("td", {}, !o.enabled ? "disabled" : active(o.when, now) ? "active" : h("span", { class: "dim" }, "inactive")),
        h("td", {}, h("a", { href: screenLink({ page: o.query ? `${o.path}?${o.query}` : o.path }) }, "pin")),
      ))),
    ))
  }

  if (s.interrupts.length) {
    parts.push(h("section", {},
      h("h3", {}, `Interrupts (${s.interrupts.length})`),
      h("p", { class: "meta" }, "Only the deepsplay server triggers interrupts; here they can be pinned like a page."),
      table(["Name", "Page", "Duration", "Priority", ""], s.interrupts.map(it => h("tr", { class: it.enabled ? null : "dim" },
        h("td", {}, it.name, it.description ? h("div", { class: "note" }, it.description) : null),
        h("td", {}, pageRef(it.path, it.query)),
        h("td", {}, ms(it.duration)),
        h("td", {}, it.priority),
        h("td", {}, h("a", { href: screenLink({ page: it.query ? `${it.path}?${it.query}` : it.path }) }, "pin")),
      ))),
    ))
  }

  const upstreams = Object.entries(s.upstreams)
  if (upstreams.length || s.hostUpstreams.length) {
    parts.push(h("section", {},
      h("h3", {}, "Upstreams"),
      h("p", { class: "meta" }, "dev/serve.py passes requests to the upstreams of the manifest on, without deepsplay's cache. Upstreams of the host need its secrets and are not available."),
      table(["Name", "URL", "Here"], [
        ...upstreams.map(([name, u]) => h("tr", {}, h("td", {}, name), h("td", {}, u.url), h("td", {}, "passed on"))),
        ...s.hostUpstreams.map(name => h("tr", {}, h("td", {}, name), h("td", { class: "dim" }, "of the host"), h("td", { class: "bad" }, "not available"))),
      ]),
    ))
  }

  const pages = repo.htmlFiles.filter(p => repo.docs.get(p).page)
  const fragments = repo.htmlFiles.filter(p => !repo.docs.get(p).page)
  const inRotation = new Set(s.entries.map(e => e.path))
  parts.push(h("section", {},
    h("h3", {}, `Pages (${pages.length})`),
    h("ul", { class: "pages" }, pages.map(path => {
      const doc = repo.docs.get(path)
      return h("li", {},
        h("a", { href: pageLink(path) }, doc.title || path),
        " ", h("span", { class: "path" }, path),
        inRotation.has(path) ? null : h("span", { class: "tag" }, "not in rotation"),
        doc.documented ? null : h("span", { class: "tag bad" }, "undocumented"),
        doc.description ? h("div", { class: "note" }, doc.description) : null,
      )
    })),
    fragments.length ? h("p", { class: "meta" }, "Fragments (page = false): ", fragments.join(", ")) : null,
  ))

  const helpers = Object.values(repo.helpers)
  if (helpers.length) {
    parts.push(h("section", {},
      h("h3", {}, `Helpers (${helpers.length})`),
      helpers.map(helper => h("div", { class: "helper" },
        h("h4", {}, helper.name, " ", h("span", { class: "path" }, helper.file)),
        helper.description ? h("p", {}, helper.description) : null,
        paramTable(Object.fromEntries(Object.entries(helper.params).map(([n, def]) => [n, { def, origin: `helper ${helper.name}` }]))),
      )),
    ))
  }
  return parts
}

// ---------- one page ----------

function paramTable(params) {
  const names = Object.keys(params)
  if (names.length === 0) return h("p", { class: "meta" }, "No parameters.")
  return table(["Name", "Type", "Default", "Limits", "From", "Description"], names.map(name => {
    const { def, origin } = params[name]
    const limits = [
      def.values ? def.values.join(" | ") : null,
      def.min !== undefined ? `min ${def.type === "duration" ? ms(def.min) : def.min}` : null,
      def.max !== undefined ? `max ${def.type === "duration" ? ms(def.max) : def.max}` : null,
    ].filter(Boolean).join(", ")
    const fallback = def.default === undefined ? "–" : def.type === "duration" ? ms(def.default) : String(def.default)
    return h("tr", {},
      h("td", {}, h("code", {}, name)),
      h("td", {}, def.type, def.from ? h("div", { class: "note" }, `from = "${def.from}"`) : null),
      h("td", {}, fallback),
      h("td", {}, limits),
      h("td", {}, origin),
      h("td", {}, def.description || ""),
    )
  }))
}

function input(name, def, value, onchange) {
  const attrs = { name, oninput: onchange, onchange }
  if (def.type === "enum" || def.type === "bool") {
    const values = def.type === "enum" ? def.values : ["true", "false"]
    return h("select", attrs, h("option", { value: "" }, "(default)"),
      values.map(v => h("option", { value: v, selected: v === value }, v)))
  }
  const placeholder = def.default === undefined ? "" : def.type === "duration" ? ms(def.default) : String(def.default)
  const field = h("input", { ...attrs, type: "text", value, placeholder })
  if (def.type !== "color") return field
  const picker = h("input", {
    type: "color",
    value: /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000",
    oninput: event => { field.value = event.target.value; onchange() },
  })
  return h("span", { class: "color" }, field, picker)
}

function pageView(repo, path, initialQuery) {
  const doc = repo.docs.get(path)
  if (!doc) return [h("p", { class: "bad" }, `pages/${path} does not exist.`)]
  const { params, warnings } = paramsOf(repo, path)
  const names = Object.keys(params)
  const entries = repo.screen.entries.filter(e => e.path === path)

  const form = h("form", { class: "params", onsubmit: event => event.preventDefault() })
  const durationField = h("input", { type: "text", placeholder: "none (pinned)", oninput: () => update() })
  const sizeSelect = h("select", { onchange: () => layout() }, SIZES.map(([label], i) => h("option", { value: i }, label)))
  const frame = h("iframe", { class: "preview-frame" })
  const box = h("div", { class: "preview-box" }, frame)
  const urlLine = h("code", { class: "url" })
  const addedLine = h("p", { class: "meta" })
  const pinLink = h("a", { class: "button" }, "Pin on the screen")
  const openLink = h("a", { target: "_blank" }, "open in a tab")

  const values = Object.fromEntries(new URLSearchParams(initialQuery || ""))
  for (const name of names) {
    form.append(h("label", {}, h("code", {}, name), input(name, params[name].def, values[name] ?? "", () => update())))
  }

  function currentQuery() {
    const q = new URLSearchParams()
    for (const name of names) {
      const value = form.elements[name].value.trim()
      if (value !== "") q.set(name, value)
    }
    return q.toString()
  }

  function update(reload = true) {
    const q = currentQuery()
    const duration = parseDuration(durationField.value.trim()) ?? null
    const added = addedParams(repo, path, q, duration)
    const url = entryUrl(repo, path, q || null, duration)
    urlLine.textContent = url
    addedLine.textContent = added.length
      ? `Added as deepsplay would: ${added.map(a => `${a.name}=${a.value} (${a.origin})`).join(", ")}`
      : ""
    pinLink.href = screenLink({ page: q ? `${path}?${q}` : path })
    openLink.href = url
    history.replaceState(null, "", `${location.pathname}${location.search}#page=${encodeURIComponent(path)}${q ? `&q=${encodeURIComponent(q)}` : ""}`)
    if (reload) frame.src = url
  }

  function setQuery(q) {
    const given = new URLSearchParams(q)
    for (const name of names) form.elements[name].value = given.get(name) ?? ""
    update()
  }

  // The preview keeps the chosen screen size, scaled down to the width there is.
  function layout() {
    const [, width, height] = SIZES[Number(sizeSelect.value)]
    const available = Math.min(box.parentElement.clientWidth, 1400)
    const scale = Math.min(1, available / width)
    frame.style.width = `${width}px`
    frame.style.height = `${height}px`
    frame.style.transform = `scale(${scale})`
    box.style.width = `${width * scale}px`
    box.style.height = `${height * scale}px`
  }
  window.onresize = layout

  const view = [
    h("p", {}, h("a", { href: "#" }, "← all pages")),
    h("section", {},
      h("h2", {}, doc.title || path, " ", h("span", { class: "path" }, path)),
      doc.description ? h("p", {}, doc.description) : null,
      doc.details ? h("details", {}, h("summary", {}, "Details"), h("div", { class: "pre" }, doc.details)) : null,
      h("p", { class: "meta" }, [
        doc.authors.length ? `by ${doc.authors.join(", ")}` : null,
        doc.credits ? `credits: ${doc.credits}` : null,
        doc.license ? `license: ${doc.license}` : null,
        doc.uses.length ? `uses: ${doc.uses.join(", ")}` : null,
      ].filter(Boolean).join(" · ")),
      doc.documented ? null : h("p", { class: "bad" }, "This page has no deepsplay-page block: no documentation, no parameters."),
      warningList([...doc.warnings, ...warnings]),
      entries.length
        ? h("p", { class: "meta" }, "In the rotation: ", entries.map(e => `${e.query ? `?${e.query}` : "(no query)"} for ${ms(e.duration)}`).join("; "))
        : h("p", { class: "meta" }, "Not in the rotation of this manifest."),
    ),
    h("section", {},
      h("h3", {}, "Parameters"),
      paramTable(params),
    ),
    h("section", {},
      h("h3", {}, "Playground"),
      doc.variants.length || entries.length
        ? h("p", { class: "variants" }, "Variants: ",
          h("button", { type: "button", onclick: () => setQuery("") }, "defaults"),
          doc.variants.map(v => h("button", { type: "button", onclick: () => setQuery(v.query) }, v.label)),
          entries.filter(e => e.query).map(e => h("button", { type: "button", onclick: () => setQuery(e.query) }, `rotation: ${e.query}`)))
        : null,
      form,
      h("p", { class: "controls" },
        h("label", {}, "Display time ", durationField),
        h("label", {}, "Screen ", sizeSelect),
        h("button", { type: "button", onclick: () => update() }, "Reload"),
        pinLink, openLink),
      addedLine,
      h("p", {}, urlLine),
      h("div", { class: "preview" }, box),
    ),
  ]
  requestAnimationFrame(() => { layout(); update() })
  return view
}

// ---------- routing ----------

async function render() {
  let repo
  try {
    repo = await loadRepo(manifest)
  } catch (error) {
    main.replaceChildren(h("p", { class: "bad" }, `Cannot read the repository: ${error.message}`))
    return
  }
  const select = document.getElementById("manifest")
  select.replaceChildren(...repo.manifests.map(m => h("option", { value: m, selected: m === manifest }, m)))
  select.onchange = () => { location.href = `?manifest=${encodeURIComponent(select.value)}${location.hash}` }

  if (repo.screen.error) {
    main.replaceChildren(h("p", { class: "bad" }, repo.screen.error))
    return
  }
  const hash = new URLSearchParams(location.hash.slice(1))
  const path = hash.get("page")
  main.replaceChildren(...(path ? pageView(repo, path, hash.get("q")) : overview(repo)))
  window.scrollTo(0, 0)
}

let lastPage = new URLSearchParams(location.hash.slice(1)).get("page")
window.addEventListener("hashchange", () => {
  // The playground writes its query into the hash; only another page renders anew.
  const page = new URLSearchParams(location.hash.slice(1)).get("page")
  if (page !== lastPage) {
    lastPage = page
    render()
  }
})
render()
