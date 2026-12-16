// The screen rotation for the local preview: a port of the rotation hook of
// deepsplay's shell (DeepsplayWeb.ShellLive, 0.6.1), without the server
// parts (LiveView events, presence) and without interrupts, which only a
// server can trigger.
//
// It rotates the pages of a plan in two iframes: the visible one, and a
// hidden one that loads the next page when it is due. Nothing is preloaded;
// the old page stays visible until the new one has loaded, then they
// crossfade and the old frame is cleared. Time windows, overrides,
// Deepsplay.done() and the random rotation without recent repeats work as on
// a screen. A new plan (the preview rebuilds it while it runs) takes effect
// at the next page change.
//
// Plan: {mode: "sequential" | "random" | "pinned", apply,
//        no_repeat_entries, no_repeat_pages,
//        pages: [{url, entry, file, duration, weight, when}],
//        overrides: [{url, when, priority, duration_params}], empty}
//
// It reports what is shown as the window event deepsplay:shown with
// {url, mode, limit, since}, and skips the page on deepsplay:skip.

import {
  activeIndices,
  currentOverride,
  dismiss,
  remainingMs,
  secondPrecise,
  msToNextCheck,
  pickRandom,
  remember,
} from "./schedule.js"

const LOAD_TIMEOUT = 10000
const FADE = 500 // matches the transition of .frame in screen.html
const MIN_SHOWN = 2000 // before Deepsplay.done() takes effect

export class Rotation {
  constructor(el, plan) {
    this.el = el
    this.frames = [this.createFrame(), this.createFrame()]
    this.active = 0
    this.index = -1
    this.mode = "rotation" // or "override", "empty"
    this.overrideIndex = -1
    this.resumeIndex = -1
    this.plan = null
    this.planKey = null
    this.pending = null
    this.recent = [] // random picks, newest first
    this.dismissed = new Map()
    this.shownUrl = ""
    this.loading = false
    this.shownAt = 0
    this.doneTimer = null
    window.addEventListener("message", event => this.message(event))
    window.addEventListener("deepsplay:skip", () => this.skip())
    this.setPlan(plan)
    this.tick()
  }

  announce() {
    let mode = this.mode
    let limit = null
    if (this.mode === "rotation") {
      if (this.plan.mode === "pinned") mode = "pinned"
      else limit = this.plan.pages[this.index]?.duration ?? null
    } else if (this.mode === "override") {
      limit = remainingMs(this.plan.overrides[this.overrideIndex]?.when, new Date())
    }
    const detail = { url: this.shownUrl, mode, limit, since: Date.now() }
    window.dispatchEvent(new CustomEvent("deepsplay:shown", { detail }))
  }

  // Deepsplay.done() from the visible page, once it has been fully visible
  // for MIN_SHOWN.
  message(event) {
    if (event.origin !== location.origin || event.data?.deepsplay !== "done") return
    const frame = this.frames[this.active]
    if (event.source !== frame.contentWindow) return
    if (this.loading || !frame.classList.contains("shown") || this.doneTimer) return
    const wait = Math.max(0, this.shownAt + MIN_SHOWN - performance.now())
    this.doneTimer = setTimeout(() => {
      this.doneTimer = null
      this.done()
    }, wait)
  }

  // Ends what is shown at once, as Deepsplay.done() would.
  skip() {
    if (!this.plan || this.plan.mode === "pinned") return
    clearTimeout(this.doneTimer)
    this.doneTimer = null
    this.done()
  }

  done() {
    if (this.loading) return
    if (this.mode === "override") {
      const override = this.plan.overrides[this.overrideIndex]
      if (override) dismiss(this.dismissed, override, new Date())
      this.checkOverride()
    } else if (this.mode === "empty") {
      if (this.activeNow().length > 0) this.showNext()
      else if (this.plan.empty) this.display(this.plan.empty.url, () => {})
    } else {
      clearTimeout(this.timer)
      this.showNext(true)
    }
  }

  createFrame() {
    const frame = document.createElement("iframe")
    frame.className = "frame"
    frame.setAttribute("aria-hidden", "true")
    this.el.appendChild(frame)
    return frame
  }

  setPlan(plan) {
    const key = JSON.stringify(plan)
    if (key === this.planKey) return
    this.planKey = key
    if (!this.plan || plan.mode === "pinned" || this.plan.mode === "pinned") {
      this.plan = plan
      this.pending = null
      this.restart()
    } else {
      this.pending = plan
    }
  }

  restart() {
    clearTimeout(this.timer)
    this.index = -1
    this.mode = "rotation"
    this.overrideIndex = -1
    if (!this.checkOverride()) this.showNext()
  }

  tick() {
    this.tickTimer = setTimeout(() => {
      if (!this.checkOverride() && this.mode === "empty" && this.activeNow().length > 0) this.showNext()
      this.tick()
    }, msToNextCheck(new Date(), this.secondPrecise()) + 50)
  }

  secondPrecise() {
    return [this.plan, this.pending].some(
      plan => plan && [...plan.pages, ...plan.overrides].some(e => secondPrecise(e.when))
    )
  }

  activeNow() {
    return activeIndices(this.plan.pages, new Date())
  }

  // Starts, switches or ends an override. Returns true while one is shown.
  checkOverride(force = false) {
    if (this.plan.mode === "pinned") return false
    const now = new Date()
    const overrides = this.plan.overrides
    const current = currentOverride(overrides, now, this.dismissed)
    if (current >= 0) {
      if (force || this.mode !== "override" || current !== this.overrideIndex) {
        if (this.mode !== "override") this.resumeIndex = this.mode === "rotation" ? this.index : -1
        clearTimeout(this.timer)
        this.mode = "override"
        this.overrideIndex = current
        this.display(this.overrideUrl(overrides[current], now), () => {})
      }
      return true
    }
    if (this.mode === "override") this.resume()
    return false
  }

  // After an override, the rotation goes on with the page after the one it
  // cut off.
  resume() {
    this.mode = "rotation"
    this.overrideIndex = -1
    if (this.resumeIndex >= 0) this.index = this.resumeIndex
    this.showNext(true)
  }

  // An override's URL, with the remaining time of its window for parameters
  // that ask for the display time.
  overrideUrl(override, now) {
    const remaining = remainingMs(override.when, now)
    if (remaining === null || override.duration_params.length === 0) return override.url
    const added = override.duration_params.map(name => `${encodeURIComponent(name)}=${remaining}ms`)
    return override.url + (override.url.includes("?") ? "&" : "?") + added.join("&")
  }

  showNext(force = false) {
    if (this.mode === "override") return
    if (this.pending) {
      this.plan = this.pending
      this.pending = null
      this.index = -1
      if (this.checkOverride()) return
    }
    const next = this.pick()
    if (next === null) return this.showEmpty()
    // A single active page stays on screen without reloading.
    if (!force && next === this.index && this.mode === "rotation") {
      this.schedule(this.plan.pages[next])
      return this.announce()
    }
    this.showPage(next)
  }

  showPage(index) {
    const page = this.plan.pages[index]
    this.mode = "rotation"
    this.display(page.url, () => {
      this.index = index
      this.schedule(page)
    })
  }

  showEmpty() {
    if (this.mode === "empty") return
    clearTimeout(this.timer)
    this.mode = "empty"
    this.index = -1
    if (this.plan.empty) this.display(this.plan.empty.url, () => {})
    else this.blank()
  }

  // A black screen: the visible frame fades out and stops.
  blank() {
    clearTimeout(this.loadTimer)
    clearTimeout(this.doneTimer)
    this.doneTimer = null
    this.loading = false
    const old = this.frames[this.active]
    old.classList.remove("shown")
    this.shownUrl = ""
    this.announce()
    clearTimeout(this.clearTimer)
    this.clearTimer = setTimeout(() => {
      old.onload = null
      old.src = "about:blank"
    }, FADE)
  }

  pick() {
    const pages = this.plan.pages
    const candidates = this.plan.mode === "pinned" ? [0] : this.activeNow()
    if (candidates.length === 0) return null
    if (this.plan.mode !== "random") {
      for (let step = 1; step <= pages.length; step++) {
        const i = (this.index + step + pages.length) % pages.length
        if (candidates.includes(i)) return i
      }
      return candidates[0]
    }
    const { no_repeat_entries: entries, no_repeat_pages: files } = this.plan
    const next = pickRandom(pages, candidates, this.recent, entries, files)
    this.recent = remember(this.recent, pages[next], entries, files)
    return next
  }

  // Loads a URL into the hidden frame and crossfades once it has loaded, or
  // after LOAD_TIMEOUT at the latest; then calls `shown`.
  display(url, shown) {
    const frame = this.frames[1 - this.active]
    clearTimeout(this.clearTimer)
    clearTimeout(this.loadTimer)
    clearTimeout(this.doneTimer)
    this.doneTimer = null
    this.loading = true

    let swapped = false
    const swap = () => {
      if (swapped) return
      swapped = true
      clearTimeout(this.loadTimer)
      frame.onload = null
      this.loading = false
      this.shownAt = performance.now() + FADE

      const old = this.frames[this.active]
      old.classList.remove("shown")
      frame.classList.add("shown")
      this.active = 1 - this.active

      this.clearTimer = setTimeout(() => {
        old.onload = null
        old.src = "about:blank"
      }, FADE)

      shown()
      this.shownUrl = url
      this.announce()
    }

    frame.onload = () => {
      try {
        if (frame.contentWindow.location.href === "about:blank") return
      } catch (_error) {}
      swap()
    }
    this.loadTimer = setTimeout(swap, LOAD_TIMEOUT)
    frame.src = url
  }

  schedule(page) {
    clearTimeout(this.timer)
    if (this.plan.mode === "pinned") return
    this.timer = setTimeout(() => this.showNext(), page.duration)
  }
}
