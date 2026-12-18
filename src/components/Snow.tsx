/**
 * Our winter snow: little white hearts drifting down, settling in soft drifts on top of the cards.
 *
 * Three depths, moved by a slow, easy breeze:
 *  - far:  tiny soft specks drawn BEHIND the page, so they slip behind the cards
 *  - mid:  white hearts that rock as they fall, and land on the cards to build the drifts
 *  - near: a few big, softly blurred hearts that tumble past in front
 * Extra touches: hearts that shimmer now and then, a little puff where one lands, glints on the
 * drifts, and a gentle push away from your finger or cursor.
 *
 * Drifts follow each box's own rounded corners, and are sized to the box (a slim tab bar gets a
 * light dusting, a big card a proper drift). Two canvases (behind and in front of the page);
 * neither ever catches a tap. Boxes that collect snow: `.paper` (not nested) and `data-snowcap`.
 */
import { useEffect, useRef } from 'react'

const STEP = 4 // px between drift columns
const SAMPLE = 2 // px between points on a drift's outline
const GROW_SECONDS = 50 // a bare box is fully snowed-on after about this long
const HEART = 16 // the heart sprite's size in CSS px (drawn smaller or larger per flake)

type Layer = 0 | 1 | 2 // far, mid, near

interface Flake {
  layer: Layer
  x: number
  y: number
  /** extra sideways speed from the breeze of a finger or cursor; fades away */
  vx: number
  size: number
  vy: number
  sway: number
  freq: number
  phase: number
  /** how fast it turns over (0 = only rocks) */
  spin: number
  shimmer: boolean
  age: number
}

interface Blob {
  x: number
  half: number
  k: number
}

interface Drift {
  width: number
  height: number
  rl: number
  rr: number
  depth: Float32Array
  max: Float32Array
  blobs: Blob[]
  outline: Float32Array
  /** how far below the box's top its border is at each outline point (the rounded corners) */
  edge: Float32Array
  glints: { s: number; phase: number; speed: number }[]
  /** its own little canvas, placed in the page so it scrolls with the box (no lag on phones) */
  canvas?: HTMLCanvasElement
  g?: CanvasRenderingContext2D | null
  pos?: string
  cw?: number
  ch?: number
  dpr?: number
}

/** a heart that just landed: it rests on the drift and melts into it */
interface Settled {
  el: Element
  dx: number
  dy: number
  size: number
  tilt: number
  life: number
}

/** a speck of snow kicked up where a heart lands */
interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  life: number
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath()
  g.moveTo(cx, cy - 0.22 * s)
  g.bezierCurveTo(cx, cy - 0.52 * s, cx - 0.5 * s, cy - 0.52 * s, cx - 0.5 * s, cy - 0.18 * s)
  g.bezierCurveTo(cx - 0.5 * s, cy + 0.1 * s, cx - 0.2 * s, cy + 0.28 * s, cx, cy + 0.48 * s)
  g.bezierCurveTo(cx + 0.2 * s, cy + 0.28 * s, cx + 0.5 * s, cy + 0.1 * s, cx + 0.5 * s, cy - 0.18 * s)
  g.bezierCurveTo(cx + 0.5 * s, cy - 0.52 * s, cx, cy - 0.52 * s, cx, cy - 0.22 * s)
  g.closePath()
}

/** A snow-white heart with a faint blush shadow; `blur` makes the soft, out-of-focus kind. */
function makeHeart(dpr: number, blur: number): HTMLCanvasElement {
  const scale = dpr * 2 // drawn sharp enough to be scaled up a little
  const pad = 6 + blur * 2
  const size = Math.ceil((HEART + pad * 2) * scale)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.scale(scale, scale)
  const mid = HEART / 2 + pad
  if (blur > 0) {
    // a blurred heart, made with a shadow (canvas filters aren't everywhere yet)
    g.fillStyle = '#fff'
    g.shadowBlur = blur * scale
    g.shadowOffsetX = 1000 * scale
    // a faint blush underneath first, then the soft white heart over it
    g.shadowColor = 'rgba(150,90,110,0.22)'
    g.shadowOffsetY = 1.2 * scale
    heartPath(g, mid - 1000, mid, HEART)
    g.fill()
    g.shadowColor = 'rgba(255,255,255,0.95)'
    g.shadowOffsetY = 0
    heartPath(g, mid - 1000, mid, HEART)
    g.fill()
    return c
  }
  g.shadowColor = 'rgba(120,70,90,0.32)'
  g.shadowBlur = 2.5 * scale
  g.shadowOffsetY = 1 * scale
  heartPath(g, mid, mid, HEART)
  const body = g.createLinearGradient(0, mid - HEART / 2, 0, mid + HEART / 2)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(1, '#fbf1f4')
  g.fillStyle = body
  g.fill()
  g.shadowColor = 'transparent'
  // a soft highlight on the left lobe
  heartPath(g, mid, mid, HEART)
  g.clip()
  const shine = g.createRadialGradient(mid - HEART * 0.24, mid - HEART * 0.24, 0, mid - HEART * 0.24, mid - HEART * 0.24, HEART * 0.2)
  shine.addColorStop(0, 'rgba(255,255,255,1)')
  shine.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = shine
  g.fillRect(0, 0, size, size)
  return c
}

/** A tiny soft speck, for the far-away snow. */
function makeSpeck(dpr: number): HTMLCanvasElement {
  const r = 4
  const pad = 4
  const size = Math.ceil((r + pad) * 2 * dpr)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  const mid = r + pad
  const sh = g.createRadialGradient(mid, mid + r * 0.45, 0, mid, mid + r * 0.45, r * 1.4)
  sh.addColorStop(0, 'rgba(78,96,122,0.35)')
  sh.addColorStop(1, 'rgba(78,96,122,0)')
  g.fillStyle = sh
  g.fillRect(0, 0, size, size)
  const body = g.createRadialGradient(mid, mid, 0, mid, mid, r)
  body.addColorStop(0, 'rgba(255,255,255,1)')
  body.addColorStop(0.5, 'rgba(255,255,255,0.95)')
  body.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = body
  g.beginPath()
  g.arc(mid, mid, r, 0, Math.PI * 2)
  g.fill()
  return c
}

/** The box's top border, which dips down at rounded corners: depth below the top, and how flat it is there (1 = flat). */
function edgeAt(x: number, width: number, rl: number, rr: number): { dip: number; flat: number } {
  if (rl > 0 && x < rl) {
    const u = rl - x
    const v = Math.sqrt(Math.max(0, rl * rl - u * u))
    return { dip: rl - v, flat: v / rl }
  }
  if (rr > 0 && x > width - rr) {
    const u = x - (width - rr)
    const v = Math.sqrt(Math.max(0, rr * rr - u * u))
    return { dip: rr - v, flat: v / rr }
  }
  return { dip: 0, flat: 1 }
}

function newDrift(width: number, height: number, rl: number, rr: number): Drift {
  const n = Math.max(2, Math.ceil(width / STEP) + 1)
  const depth = new Float32Array(n)
  const max = new Float32Array(n)
  // big cards get a proper drift; slim boxes (tab bars) just a light dusting
  const tallest = Math.min(15, Math.max(6, width / 32), Math.max(4.5, height * 0.17))
  const p1 = Math.random() * 6
  const p2 = Math.random() * 6
  for (let i = 0; i < n; i++) {
    const x = Math.min(width, i * STEP)
    const { flat } = edgeAt(x, width, rl, rr)
    // snow thins out as the corner curves away, and slides off where it's steep
    let fall = Math.pow(flat, 1.4)
    // square-ish corners: just soften the very ends
    if (rl < 4 && x < 6) fall *= x / 6
    if (rr < 4 && width - x < 6) fall *= (width - x) / 6
    const wave = 0.72 + 0.17 * Math.sin(x / 43 + p1) + 0.11 * Math.sin(x / 17 + p2)
    max[i] = tallest * fall * wave
    depth[i] = max[i] * 0.3
  }
  // the lumps: overlapping rounded mounds, so the top looks piled rather than poured
  const blobs: Blob[] = []
  const lump = Math.max(6, tallest * 1.1)
  for (let x = rand(0, 6); x < width; x += rand(lump * 0.7, lump * 1.2)) {
    blobs.push({ x, half: rand(lump * 0.9, lump * 1.6), k: rand(0.88, 1.1) })
  }
  const samples = Math.ceil(width / SAMPLE) + 1
  const edge = new Float32Array(samples)
  for (let s = 0; s < samples; s++) edge[s] = edgeAt(Math.min(width, s * SAMPLE), width, rl, rr).dip
  const glints = Array.from({ length: Math.max(2, Math.round(width / 70)) }, () => ({
    s: Math.floor(rand(0.08, 0.92) * samples),
    phase: rand(0, Math.PI * 2),
    speed: rand(0.6, 1.4),
  }))
  return { width, height, rl, rr, depth, max, blobs, outline: new Float32Array(samples), edge, glints }
}

/** Builds a drift's outline (heights every SAMPLE px) from its depth and lumps. */
function shapeDrift(d: Drift) {
  const { outline, depth, blobs } = d
  const at = (x: number) => {
    const f = x / STEP
    const i = Math.max(0, Math.min(depth.length - 2, Math.floor(f)))
    const t = Math.min(1, Math.max(0, f - i))
    return depth[i]! * (1 - t) + depth[i + 1]! * t
  }
  for (let s = 0; s < outline.length; s++) outline[s] = at(s * SAMPLE) * 0.7
  for (const b of blobs) {
    const h = at(b.x) * b.k
    if (h <= 0.05) continue
    const from = Math.max(0, Math.floor((b.x - b.half) / SAMPLE))
    const to = Math.min(outline.length - 1, Math.ceil((b.x + b.half) / SAMPLE))
    for (let s = from; s <= to; s++) {
      const u = (s * SAMPLE - b.x) / b.half
      if (u <= -1 || u >= 1) continue
      // never more than the column allows (keeps the corners thin)
      const v = Math.min(h * Math.sqrt(1 - u * u), at(s * SAMPLE) * 1.25)
      if (v > outline[s]!) outline[s] = v
    }
  }
  // soften where the mounds meet, so it reads as fluffy snow
  for (let pass = 0; pass < 3; pass++) {
    let prev = outline[0]!
    for (let s = 1; s < outline.length - 1; s++) {
      const cur = outline[s]!
      outline[s] = (prev + 2 * cur + outline[s + 1]!) / 4
      prev = cur
    }
  }
}

/** Snow shouldn't sit on a box that is still fading in (or hidden). */
function shownEnough(el: Element): boolean {
  let opacity = 1
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const style = getComputedStyle(n)
    if (style.visibility === 'hidden' || style.display === 'none') return false
    opacity *= Number(style.opacity)
    if (opacity < 0.85) return false
  }
  return true
}

/** A tiny four-point glint. */
function glint(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
  g.globalAlpha = alpha
  g.fillStyle = '#fff8e6'
  g.beginPath()
  g.moveTo(x, y - r)
  g.quadraticCurveTo(x, y, x + r * 0.35, y)
  g.quadraticCurveTo(x, y, x, y + r)
  g.quadraticCurveTo(x, y, x - r * 0.35, y)
  g.quadraticCurveTo(x, y, x, y - r)
  g.moveTo(x - r * 0.7, y)
  g.quadraticCurveTo(x, y, x, y - r * 0.25)
  g.quadraticCurveTo(x, y, x + r * 0.7, y)
  g.quadraticCurveTo(x, y, x, y + r * 0.25)
  g.quadraticCurveTo(x, y, x - r * 0.7, y)
  g.fill()
  g.globalAlpha = alpha * 0.5
  g.fillStyle = '#e8c46a'
  g.beginPath()
  g.arc(x, y, r * 0.45, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1
}

export function Snowfall({ density = 1, caps = true }: { density?: number; caps?: boolean }) {
  const backRef = useRef<HTMLCanvasElement>(null)
  const frontRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const back = backRef.current
    const front = frontRef.current
    if (!back || !front) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bctx = back.getContext('2d')
    const ctx = front.getContext('2d')
    if (!ctx || !bctx) return

    let w = 0
    let h = 0
    let dpr = 1
    let speck: HTMLCanvasElement | null = null
    let heart: HTMLCanvasElement | null = null
    let softHeart: HTMLCanvasElement | null = null
    const flakes: Flake[] = []
    const settled: Settled[] = []
    const puffs: Puff[] = []

    const LAYERS = [
      { share: 0.42, size: [2.2, 3.6], vy: [9, 15], sway: [6, 14], wind: 0.4, alpha: 0.75 },
      { share: 0.48, size: [6, 9.5], vy: [15, 26], sway: [12, 28], wind: 0.75, alpha: 1 },
      { share: 0.1, size: [12, 17], vy: [26, 38], sway: [20, 40], wind: 1.1, alpha: 0.75 },
    ] as const

    const spawn = (layer: Layer, anywhere = false): Flake => {
      const L = LAYERS[layer]
      return {
        layer,
        x: rand(-30, w + 30),
        y: anywhere ? rand(-h * 0.1, h) : rand(-60, -14),
        vx: 0,
        size: rand(L.size[0], L.size[1]),
        vy: rand(L.vy[0], L.vy[1]),
        sway: rand(L.sway[0], L.sway[1]),
        freq: rand(0.22, 0.5),
        phase: rand(0, Math.PI * 2),
        spin: layer === 2 || (layer === 1 && Math.random() < 0.35) ? rand(0.5, 1.3) : 0,
        shimmer: layer > 0 && Math.random() < 0.14,
        age: anywhere ? 1 : 0,
      }
    }

    let lastWidth = -1
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      for (const [c, g] of [
        [back, bctx],
        [front, ctx],
      ] as const) {
        c.width = Math.round(w * dpr)
        c.height = Math.round(h * dpr)
        c.style.width = `${w}px`
        c.style.height = `${h}px`
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      speck = makeSpeck(dpr)
      heart = makeHeart(dpr, 0)
      softHeart = makeHeart(dpr, 1.6)
      // Phones resize the page whenever the address bar slides away: keep the snow where it is,
      // and only start fresh when the width really changes (turning the phone).
      if (Math.abs(w - lastWidth) < 40) return
      lastWidth = w
      const total = Math.round(Math.min(95, Math.max(30, (w * h) / 15000)) * density)
      flakes.length = 0
      LAYERS.forEach((L, layer) => {
        const count = Math.max(layer === 2 ? 2 : 6, Math.round(total * L.share))
        for (let i = 0; i < count; i++) flakes.push(spawn(layer as Layer, true))
      })
    }
    resize()
    window.addEventListener('resize', resize)

    // a gentle push away from a finger or cursor
    const pointer = { x: -999, y: -999, vx: 0, vy: 0, at: 0 }
    const onPointer = (e: PointerEvent) => {
      const now = performance.now()
      const dt = Math.max(16, now - pointer.at) / 1000
      if (pointer.at && now - pointer.at < 200) {
        pointer.vx = (e.clientX - pointer.x) / dt
        pointer.vy = (e.clientY - pointer.y) / dt
      }
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.at = now
    }
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('pointerdown', onPointer, { passive: true })

    // which boxes collect snow, and how round their corners are (refreshed now and then)
    const drifts = new Map<Element, Drift>()
    // Drifts live in a layer that is part of the page (not fixed to the screen), so when a phone
    // scrolls, they move together with their boxes instead of trailing a frame behind.
    const layer = document.createElement('div')
    layer.setAttribute('aria-hidden', 'true')
    layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:20;pointer-events:none'
    document.body.appendChild(layer)
    const dropDrift = (el: Element) => {
      drifts.get(el)?.canvas?.remove()
      drifts.delete(el)
    }
    let boxes: { el: Element; rl: number; rr: number }[] = []
    const findBoxes = () => {
      if (!caps) return (boxes = [])
      boxes = Array.from(document.querySelectorAll('.paper, [data-snowcap]'))
        .filter(
          (el) =>
            !el.parentElement?.closest('.paper, [data-snowcap]') &&
            !el.closest('[role="dialog"], [role="alertdialog"], [data-no-snow]') &&
            (el as HTMLElement).offsetWidth >= 110 &&
            shownEnough(el),
        )
        .map((el) => {
          const s = getComputedStyle(el)
          const he = (el as HTMLElement).offsetHeight
          const we = (el as HTMLElement).offsetWidth
          const cap = Math.min(he / 2, we / 2)
          return { el, rl: Math.min(cap, parseFloat(s.borderTopLeftRadius) || 0), rr: Math.min(cap, parseFloat(s.borderTopRightRadius) || 0) }
        })
      for (const el of [...drifts.keys()]) if (!el.isConnected) dropDrift(el)
    }
    findBoxes()
    const finder = setInterval(findBoxes, 700)

    let last = performance.now()
    let frame = 0
    let time = Math.random() * 100
    let breeze = 0

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      time += dt
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      bctx.clearRect(0, 0, w, h)
      // a dialog or full-screen viewer is open: let it be (the drifts wait underneath)
      if (document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"], [data-snow-pause]')) {
        layer.style.display = 'none'
        return
      }
      if (layer.style.display) layer.style.display = ''

      // a slow, easy breeze, eased so it never jerks
      const target = 5 * Math.sin(time * 0.07) + 2.5 * Math.sin(time * 0.23 + 1) + 12 * Math.max(0, Math.sin(time * 0.05 + 2)) ** 6
      breeze += (target - breeze) * Math.min(1, dt * 0.8)

      // the site header hides anything under it — snow neither lands nor shows there
      const ceiling = document.querySelector('[data-site-header]')?.getBoundingClientRect().bottom ?? 0
      const visible: { el: Element; rect: DOMRect; drift: Drift }[] = []
      const rectOf = new Map<Element, DOMRect>()
      for (const { el, rl, rr } of boxes) {
        const rect = el.getBoundingClientRect()
        rectOf.set(el, rect)
        if (rect.bottom < 0 || rect.top > h || rect.top < ceiling + 4 || rect.width < 110) continue
        let drift = drifts.get(el)
        if (!drift || Math.abs(drift.width - rect.width) > 2 || Math.abs(drift.rl - rl) > 1 || Math.abs(drift.rr - rr) > 1) {
          drift?.canvas?.remove()
          drift = newDrift(rect.width, rect.height, rl, rr)
          drifts.set(el, drift)
        }
        // snow keeps settling slowly everywhere…
        const grow = dt / GROW_SECONDS
        for (let i = 0; i < drift.depth.length; i++) {
          drift.depth[i] = Math.min(drift.max[i]!, drift.depth[i]! + drift.max[i]! * grow)
        }
        visible.push({ el, rect, drift })
      }

      // pointer breeze fades if the finger/cursor stops
      const pointerFresh = now - pointer.at < 120
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy)

      for (let k = 0; k < flakes.length; k++) {
        const f = flakes[k]!
        const L = LAYERS[f.layer]
        const prevY = f.y
        f.age = Math.min(1, f.age + dt * 1.2)
        // falls (a little faster as it swings through the bottom of each sway, like a leaf)
        const swing = Math.sin(time * f.freq + f.phase)
        f.y += f.vy * dt * (1 + 0.25 * Math.abs(Math.cos(time * f.freq + f.phase)))
        f.x += (breeze * L.wind + f.vx) * dt
        f.vx *= Math.exp(-dt * 1.8)
        if (pointerFresh && f.layer > 0 && pointerSpeed > 30) {
          const dx = f.x + swing * f.sway - pointer.x
          const dy = f.y - pointer.y
          const d2 = dx * dx + dy * dy
          if (d2 < 110 * 110) {
            const d = Math.sqrt(d2) || 1
            const push = (1 - d / 110) * Math.min(260, pointerSpeed * 0.35)
            f.vx += (dx / d) * push * dt * 8 + pointer.vx * 0.01
            f.y += (dy / d) * push * dt * 0.5
          }
        }
        if (f.x < -50) f.x += w + 100
        else if (f.x > w + 50) f.x -= w + 100
        const x = f.x + swing * f.sway

        // only the middle hearts land: far ones are behind the page, near ones in front
        if (f.layer === 1) {
          let landed = false
          for (const { el, rect, drift } of visible) {
            if (x < rect.left + 3 || x > rect.right - 3) continue
            const lx = x - rect.left
            const s = Math.min(drift.outline.length - 1, Math.round(lx / SAMPLE))
            const surface = rect.top + 1.2 + drift.edge[s]! - drift.outline[s]!
            const bottom = f.size * 0.35
            if (prevY + bottom <= surface && f.y + bottom >= surface) {
              const i = Math.round(lx / STEP)
              for (let j = -4; j <= 4; j++) {
                const c = i + j
                if (c < 0 || c >= drift.depth.length) continue
                drift.depth[c] = Math.min(drift.max[c]!, drift.depth[c]! + f.size * 0.05 * Math.exp(-(j * j) / 5))
              }
              if (settled.length < 50) {
                settled.push({ el, dx: lx, dy: surface - rect.top, size: f.size, tilt: swing * 0.4, life: 1 })
              }
              if (puffs.length < 80) {
                for (let p = 0; p < 4; p++) {
                  puffs.push({ x, y: surface, vx: rand(-22, 22), vy: rand(-28, -10), life: 1 })
                }
              }
              landed = true
              break
            }
          }
          if (landed) {
            flakes[k] = spawn(1)
            continue
          }
        }
        if (f.y > h + 24) {
          flakes[k] = spawn(f.layer)
          continue
        }
        if (f.layer > 0 && f.y < ceiling - 6) continue

        const g = f.layer === 0 ? bctx : ctx
        g.globalAlpha = L.alpha * f.age
        if (f.layer === 0) {
          const size = f.size * 2.2
          g.drawImage(speck!, x - size / 2, f.y - size / 2, size, size)
          continue
        }
        // hearts rock with their sway, and some turn over as they fall
        const tilt = Math.cos(time * f.freq + f.phase) * 0.5
        const turn = f.spin ? Math.cos(time * f.spin + f.phase * 2) : 1
        const sprite = f.layer === 2 ? softHeart! : heart!
        const k2 = f.size / HEART
        const sw = (sprite.width / (dpr * 2)) * k2
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.translate(x, f.y)
        g.rotate(tilt)
        g.scale(turn, 1)
        g.drawImage(sprite, -sw / 2, -sw / 2, sw, sw)
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        if (f.shimmer) {
          const a = Math.pow(Math.max(0, Math.sin(time * 1.3 + f.phase * 3)), 14)
          if (a > 0.02) glint(g, x + f.size * 0.2, f.y - f.size * 0.25, f.size * 0.45, a * f.age)
        }
      }
      bctx.globalAlpha = 1
      ctx.globalAlpha = 1

      // the drifts, hugging each box's top edge and rounded corners — each on its own little
      // canvas in the page, so it scrolls with its box
      const PADX = 10
      const ROOM = 28 // space above the box's top edge
      const shownDrifts = new Set<Drift>()
      for (const { el, rect, drift } of visible) {
        shapeDrift(drift)
        const { outline, edge } = drift
        const n = outline.length
        let peak = 0
        for (let s = 0; s < n; s++) if (outline[s]! > peak) peak = outline[s]!
        const cw = Math.ceil(rect.width) + PADX * 2
        const ch = ROOM + Math.ceil(Math.max(drift.rl, drift.rr)) + 12
        if (!drift.canvas) {
          const c = document.createElement('canvas')
          c.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform'
          layer.appendChild(c)
          drift.canvas = c
          drift.g = c.getContext('2d')
        }
        const c = drift.canvas
        const g = drift.g
        if (!g) continue
        if (drift.cw !== cw || drift.ch !== ch || drift.dpr !== dpr) {
          c.width = Math.round(cw * dpr)
          c.height = Math.round(ch * dpr)
          c.style.width = `${cw}px`
          c.style.height = `${ch}px`
          drift.cw = cw
          drift.ch = ch
          drift.dpr = dpr
        }
        const px = Math.round((rect.left + window.scrollX - PADX) * dpr) / dpr
        const py = Math.round((rect.top + window.scrollY - ROOM) * dpr) / dpr
        const pos = `translate(${px}px, ${py}px)`
        if (drift.pos !== pos) {
          c.style.transform = pos
          drift.pos = pos
        }
        if (c.style.display) c.style.display = ''
        shownDrifts.add(drift)
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.clearRect(0, 0, cw, ch)

        const top = ROOM + 1.2
        const left = PADX
        const xAt = (s: number) => left + Math.min(rect.width, s * SAMPLE)
        if (peak >= 0.4) {
          const shape = new Path2D()
          shape.moveTo(xAt(0), top + edge[0]!)
          for (let s = 0; s < n; s++) shape.lineTo(xAt(s), top + edge[s]! - outline[s]!)
          // back along the border itself, so the snow sits snugly in the curve of each corner
          for (let s = n - 1; s >= 0; s--) shape.lineTo(xAt(s), top + edge[s]!)
          shape.closePath()

          // 1. bright white snow, casting a soft shadow onto the box
          g.save()
          g.shadowColor = 'rgba(45,62,88,0.22)'
          g.shadowBlur = 5 * dpr
          g.shadowOffsetY = 1.5 * dpr
          g.fillStyle = '#ffffff'
          g.fill(shape)
          g.restore()

          // 2. a little roundness: cool shade low down, where the pile curls under
          g.save()
          g.clip(shape)
          const shade = g.createLinearGradient(0, top - peak, 0, top + Math.max(drift.rl, drift.rr) * 0.6 + 1)
          shade.addColorStop(0, 'rgba(205,220,236,0)')
          shade.addColorStop(0.55, 'rgba(205,220,236,0.16)')
          shade.addColorStop(1, 'rgba(176,196,218,0.5)')
          g.fillStyle = shade
          g.fillRect(0, 0, cw, ch)
          g.restore()

          // 3. glints that catch the light now and then
          for (const gl of drift.glints) {
            const hgt = outline[gl.s] ?? 0
            if (hgt < 2.5) continue
            const a = Math.pow(Math.max(0, Math.sin(time * gl.speed + gl.phase)), 18)
            if (a > 0.02) glint(g, xAt(gl.s), top + edge[gl.s]! - hgt + 1.5, 2.6, a)
          }
        }

        // hearts that just landed here, melting into the pile
        for (const p of settled) {
          if (p.el !== el) continue
          const k2 = (p.size / HEART) * (0.55 + 0.45 * p.life)
          const sw = (heart!.width / (dpr * 2)) * k2
          g.globalAlpha = Math.min(1, p.life * 1.5)
          g.setTransform(dpr, 0, 0, dpr, 0, 0)
          g.translate(left + p.dx, ROOM + p.dy - p.size * 0.15)
          g.rotate(p.tilt)
          g.drawImage(heart!, -sw / 2, -sw / 2, sw, sw)
        }
        g.globalAlpha = 1
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      for (const d of drifts.values()) {
        if (!shownDrifts.has(d) && d.canvas && d.canvas.style.display !== 'none') d.canvas.style.display = 'none'
      }
      for (let i = settled.length - 1; i >= 0; i--) {
        const p = settled[i]!
        p.life -= dt / 1.8
        if (p.life <= 0 || !p.el.isConnected) settled.splice(i, 1)
      }

      // little puffs of snow where hearts land
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]!
        p.life -= dt / 0.7
        if (p.life <= 0) {
          puffs.splice(i, 1)
          continue
        }
        p.vy += 90 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        ctx.globalAlpha = p.life * 0.9
        ctx.drawImage(speck!, p.x - 2.5, p.y - 2.5, 5, 5)
      }
      ctx.globalAlpha = 1
    }
    frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      clearInterval(finder)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
      layer.remove()
      ctx.clearRect(0, 0, w, h)
      bctx.clearRect(0, 0, w, h)
    }
  }, [density, caps])

  return (
    <>
      {/* far snow, behind the page */}
      <canvas ref={backRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden />
      {/* the hearts that land, and the drifts */}
      <canvas ref={frontRef} className="pointer-events-none fixed inset-0 z-20" aria-hidden />
    </>
  )
}
