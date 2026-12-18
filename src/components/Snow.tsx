/**
 * Snowfall that slowly settles in soft, lumpy drifts on top of the cards.
 *
 * Three depths of snow, moved by a gentle, gusting wind:
 *  - far:  tiny, slow flakes drawn BEHIND the page, so they disappear behind the cards
 *  - mid:  the flakes that land on the cards and build the drifts
 *  - near: a few big, soft, out-of-focus flakes that drift past in front
 * Two canvases (behind and in front of the page); neither ever catches a tap.
 * Cards that collect snow: `.paper` boxes (not nested ones) and anything marked `data-snowcap`.
 */
import { useEffect, useRef } from 'react'

const STEP = 4 // px between drift columns
const SAMPLE = 2 // px between points on a drift's outline
const GROW_SECONDS = 45 // a bare card is fully snowed-on after about this long

type Layer = 0 | 1 | 2 // far, mid, near

interface Flake {
  layer: Layer
  x: number
  y: number
  r: number
  vy: number
  sway: number
  freq: number
  freq2: number
  phase: number
  sprite: number
  /** fades in at the top of the screen */
  age: number
}

interface Blob {
  x: number
  half: number
  k: number
}

interface Drift {
  width: number
  depth: Float32Array
  max: Float32Array
  blobs: Blob[]
  outline: Float32Array
  tallest: number
}

/** a flake that just landed: it rests on the drift and melts into it */
interface Settled {
  el: Element
  dx: number
  dy: number
  r: number
  life: number
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/**
 * A soft white flake with a faint cool shadow underneath, so it still reads on our cream pages.
 * `clump` draws a few flakes stuck together, like real wet snow.
 */
function makeSprite(r: number, dpr: number, soft: number, shadow: number, clump: boolean): HTMLCanvasElement {
  const pad = r * 1.2 + 2
  const size = Math.ceil((r + pad) * 2 * dpr)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  const mid = r + pad
  const parts = clump
    ? [
        { x: 0, y: 0, r: r * 0.8 },
        { x: r * 0.55, y: r * 0.25, r: r * 0.6 },
        { x: -r * 0.45, y: r * 0.35, r: r * 0.55 },
        { x: r * 0.1, y: -r * 0.5, r: r * 0.5 },
      ]
    : [{ x: 0, y: 0, r }]
  // the cool shadow, a little below
  for (const p of parts) {
    const sx = mid + p.x
    const sy = mid + p.y + p.r * 0.45
    const sh = g.createRadialGradient(sx, sy, 0, sx, sy, p.r * 1.35)
    sh.addColorStop(0, `rgba(78,96,122,${shadow})`)
    sh.addColorStop(1, 'rgba(78,96,122,0)')
    g.fillStyle = sh
    g.beginPath()
    g.arc(sx, sy, p.r * 1.35, 0, Math.PI * 2)
    g.fill()
  }
  // the white flake, soft at the edges
  for (const p of parts) {
    const fx = mid + p.x
    const fy = mid + p.y
    const body = g.createRadialGradient(fx - p.r * 0.25, fy - p.r * 0.3, 0, fx, fy, p.r)
    body.addColorStop(0, 'rgba(255,255,255,1)')
    body.addColorStop(Math.max(0.05, 1 - soft), 'rgba(255,255,255,0.96)')
    body.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = body
    g.beginPath()
    g.arc(fx, fy, p.r, 0, Math.PI * 2)
    g.fill()
  }
  return c
}

function newDrift(width: number): Drift {
  const n = Math.max(2, Math.ceil(width / STEP) + 1)
  const depth = new Float32Array(n)
  const max = new Float32Array(n)
  const tallest = Math.min(20, Math.max(11, width / 26))
  const p1 = Math.random() * 6
  const p2 = Math.random() * 6
  for (let i = 0; i < n; i++) {
    const x = i * STEP
    const fromEdge = Math.min(x, width - x)
    const t = Math.min(1, fromEdge / 16)
    const taper = Math.sqrt(t * (2 - t)) // rounded ends, like snow sitting on a rounded corner
    const wave = 0.7 + 0.18 * Math.sin(x / 41 + p1) + 0.12 * Math.sin(x / 17 + p2)
    max[i] = tallest * taper * wave
    depth[i] = max[i] * 0.3
  }
  // the lumps: overlapping rounded mounds, so the top looks piled up rather than poured
  const blobs: Blob[] = []
  for (let x = rand(0, 6); x < width; x += rand(9, 16)) {
    blobs.push({ x, half: rand(12, 22), k: rand(0.85, 1.12) })
  }
  return { width, depth, max, blobs, outline: new Float32Array(Math.ceil(width / SAMPLE) + 1), tallest }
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
      const v = h * Math.sqrt(1 - u * u)
      if (v > outline[s]!) outline[s] = v
    }
  }
  // soften where the mounds meet, so it reads as fluffy snow rather than torn paper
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
    // sprites per layer: [plain, clump]
    let sprites: HTMLCanvasElement[][] = []
    const flakes: Flake[] = []
    const settled: Settled[] = []

    const LAYERS = [
      { share: 0.45, r: [0.9, 1.6], vy: [12, 22], sway: [4, 12], wind: 0.45, alpha: 0.75 },
      { share: 0.45, r: [1.7, 2.7], vy: [24, 40], sway: [8, 22], wind: 0.8, alpha: 1 },
      { share: 0.1, r: [3.4, 5.2], vy: [46, 72], sway: [14, 34], wind: 1.2, alpha: 0.7 },
    ] as const

    const spawn = (layer: Layer, anywhere = false): Flake => {
      const L = LAYERS[layer]
      const r = rand(L.r[0], L.r[1])
      return {
        layer,
        x: rand(-30, w + 30),
        y: anywhere ? rand(-h * 0.1, h) : rand(-50, -10),
        r,
        // bigger flakes fall a little faster, but each has its own pace
        vy: rand(L.vy[0], L.vy[1]),
        sway: rand(L.sway[0], L.sway[1]),
        freq: rand(0.35, 0.9),
        freq2: rand(1.1, 2.3),
        phase: rand(0, Math.PI * 2),
        sprite: layer > 0 && Math.random() < 0.18 ? 1 : 0,
        age: anywhere ? 1 : 0,
      }
    }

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
      // a sprite drawn at each layer's typical size, scaled per flake
      sprites = [
        [makeSprite(4, dpr, 0.55, 0.4, false), makeSprite(4, dpr, 0.55, 0.4, true)],
        [makeSprite(5, dpr, 0.45, 0.46, false), makeSprite(5, dpr, 0.45, 0.46, true)],
        [makeSprite(8, dpr, 0.85, 0.26, false), makeSprite(8, dpr, 0.85, 0.26, true)],
      ]
      const total = Math.round(Math.min(110, Math.max(36, (w * h) / 13000)) * density)
      flakes.length = 0
      LAYERS.forEach((L, layer) => {
        const count = Math.max(layer === 2 ? 2 : 6, Math.round(total * L.share))
        for (let i = 0; i < count; i++) flakes.push(spawn(layer as Layer, true))
      })
    }
    resize()
    window.addEventListener('resize', resize)

    // which boxes collect snow (refreshed now and then; pages change under us)
    const drifts = new WeakMap<Element, Drift>()
    let boxes: Element[] = []
    const findBoxes = () => {
      if (!caps) return (boxes = [])
      boxes = Array.from(document.querySelectorAll('.paper, [data-snowcap]')).filter(
        (el) =>
          !el.parentElement?.closest('.paper, [data-snowcap]') &&
          !el.closest('[role="dialog"], [role="alertdialog"], [data-no-snow]') &&
          (el as HTMLElement).offsetWidth >= 110 &&
          shownEnough(el),
      )
    }
    findBoxes()
    const finder = setInterval(findBoxes, 700)

    let last = performance.now()
    let frame = 0
    let time = Math.random() * 100

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      time += dt
      ctx.clearRect(0, 0, w, h)
      bctx.clearRect(0, 0, w, h)
      // a dialog or full-screen viewer is open: let it be (the drifts wait underneath)
      if (document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"], [data-snow-pause]')) return

      // a soft breeze that rises and falls, with the odd gust
      const gust = Math.max(0, Math.sin(time * 0.09 + 2)) ** 6
      const wind = 7 * Math.sin(time * 0.13) + 4 * Math.sin(time * 0.41 + 1) + 22 * gust

      // the site header hides anything under it — snow neither lands nor shows there
      const ceiling = document.querySelector('[data-site-header]')?.getBoundingClientRect().bottom ?? 0
      const visible: { el: Element; rect: DOMRect; drift: Drift }[] = []
      const rectOf = new Map<Element, DOMRect>()
      for (const el of boxes) {
        const rect = el.getBoundingClientRect()
        rectOf.set(el, rect)
        if (rect.bottom < 0 || rect.top > h || rect.top < ceiling + 4 || rect.width < 110) continue
        let drift = drifts.get(el)
        if (!drift || Math.abs(drift.width - rect.width) > 2) {
          drift = newDrift(rect.width)
          drifts.set(el, drift)
        }
        // snow keeps settling slowly everywhere…
        const grow = dt / GROW_SECONDS
        for (let i = 0; i < drift.depth.length; i++) {
          drift.depth[i] = Math.min(drift.max[i]!, drift.depth[i]! + drift.max[i]! * grow)
        }
        visible.push({ el, rect, drift })
      }

      for (let k = 0; k < flakes.length; k++) {
        const f = flakes[k]!
        const L = LAYERS[f.layer]
        const prevY = f.y
        f.age = Math.min(1, f.age + dt * 1.5)
        // falls, flutters (two rhythms, so it never looks like a pendulum) and rides the wind
        f.y += f.vy * dt * (1 + 0.15 * Math.sin(time * f.freq2 + f.phase))
        f.x += wind * L.wind * dt
        if (f.x < -40) f.x += w + 80
        else if (f.x > w + 40) f.x -= w + 80
        const x = f.x + Math.sin(time * f.freq + f.phase) * f.sway + Math.sin(time * f.freq2 * 1.7 + f.phase) * f.sway * 0.25

        // …and faster where flakes actually land (only the middle layer: far ones are behind the page, near ones in front)
        if (f.layer === 1) {
          let landed = false
          for (const { el, rect, drift } of visible) {
            if (x < rect.left + 4 || x > rect.right - 4) continue
            const i = Math.round((x - rect.left) / STEP)
            const s = Math.round((x - rect.left) / SAMPLE)
            const surface = rect.top + 1.5 - (drift.outline[s] ?? 0)
            if (prevY + f.r * 0.6 <= surface && f.y + f.r * 0.6 >= surface) {
              for (let j = -4; j <= 4; j++) {
                const c = i + j
                if (c < 0 || c >= drift.depth.length) continue
                const add = f.r * 0.3 * Math.exp(-(j * j) / 5)
                drift.depth[c] = Math.min(drift.max[c]!, drift.depth[c]! + add)
              }
              if (settled.length < 60) settled.push({ el, dx: x - rect.left, dy: surface - rect.top, r: f.r, life: 1 })
              landed = true
              break
            }
          }
          if (landed) {
            flakes[k] = spawn(1)
            continue
          }
        }
        if (f.y > h + 20) {
          flakes[k] = spawn(f.layer)
          continue
        }
        if (f.layer > 0 && f.y < ceiling - 4) continue
        const s = sprites[f.layer]![f.sprite]!
        const base = f.layer === 0 ? 4 : f.layer === 1 ? 5 : 8
        const size = (s.width / dpr) * (f.r / base)
        const g = f.layer === 0 ? bctx : ctx
        g.globalAlpha = L.alpha * f.age
        g.drawImage(s, x - size / 2, f.y - size / 2, size, size)
      }
      bctx.globalAlpha = 1
      ctx.globalAlpha = 1

      // the drifts themselves
      for (const { rect, drift } of visible) {
        shapeDrift(drift)
        const { outline } = drift
        const n = outline.length
        const base = rect.top + 1.5
        const left = rect.left
        let peak = 0
        for (let s = 0; s < n; s++) if (outline[s]! > peak) peak = outline[s]!
        if (peak < 0.4) continue

        const shape = new Path2D()
        shape.moveTo(left, base)
        for (let s = 0; s < n; s++) shape.lineTo(left + Math.min(rect.width, s * SAMPLE), base - outline[s]!)
        shape.lineTo(left + rect.width, base)
        shape.closePath()

        // 1. the snow, bright white, casting a soft shadow onto the card below it
        ctx.save()
        ctx.shadowColor = 'rgba(45,62,88,0.24)'
        ctx.shadowBlur = 5 * dpr
        ctx.shadowOffsetY = 1.6 * dpr
        ctx.fillStyle = '#ffffff'
        ctx.fill(shape)
        ctx.restore()

        // 2. a little roundness: cool shade low down, where the pile curls under
        ctx.save()
        ctx.clip(shape)
        const shade = ctx.createLinearGradient(0, base - peak, 0, base)
        shade.addColorStop(0, 'rgba(205,220,236,0)')
        shade.addColorStop(0.55, 'rgba(205,220,236,0.18)')
        shade.addColorStop(1, 'rgba(176,196,218,0.55)')
        ctx.fillStyle = shade
        ctx.fillRect(left, base - peak - 1, rect.width, peak + 1)
        // and light catching the tops of the lumps
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        for (let s = 0; s < n; s++) {
          const px = left + Math.min(rect.width, s * SAMPLE)
          const py = base - outline[s]! + 0.8
          if (s === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.stroke()
        ctx.restore()
      }

      // flakes that just landed, melting into the pile
      for (let i = settled.length - 1; i >= 0; i--) {
        const p = settled[i]!
        p.life -= dt / 1.6
        const rect = rectOf.get(p.el)
        if (p.life <= 0 || !rect || rect.top < ceiling + 4) {
          settled.splice(i, 1)
          continue
        }
        const s = sprites[1]![0]!
        const size = (s.width / dpr) * (p.r / 5)
        ctx.globalAlpha = Math.min(1, p.life * 1.4)
        ctx.drawImage(s, rect.left + p.dx - size / 2, rect.top + p.dy - size / 2 - p.r * 0.3, size, size)
      }
      ctx.globalAlpha = 1
    }
    frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      clearInterval(finder)
      window.removeEventListener('resize', resize)
      ctx.clearRect(0, 0, w, h)
      bctx.clearRect(0, 0, w, h)
    }
  }, [density, caps])

  return (
    <>
      {/* far snow, behind the page */}
      <canvas ref={backRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden />
      {/* the snow that lands, and the drifts */}
      <canvas ref={frontRef} className="pointer-events-none fixed inset-0 z-20" aria-hidden />
    </>
  )
}
