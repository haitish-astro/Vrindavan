/**
 * Gentle snowfall that slowly settles in little drifts on top of the cards.
 * One canvas above the page (it never catches a tap), drawn only while the tab is visible.
 * Cards that collect snow: `.paper` boxes (not nested ones) and anything marked `data-snowcap`.
 */
import { useEffect, useRef } from 'react'

const STEP = 4 // px between drift columns
const GROW_SECONDS = 40 // a bare card is fully snow-capped after about this long

interface Flake {
  x: number
  y: number
  r: number
  vy: number
  sway: number
  freq: number
  phase: number
  sprite: number
}

interface Drift {
  width: number
  depth: Float32Array
  max: Float32Array
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a)
}

function makeSprite(r: number, dpr: number): HTMLCanvasElement {
  const pad = 3
  const size = Math.ceil((r + pad) * 2 * dpr)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  const mid = r + pad
  // a soft blue-grey halo, so white flakes still read against our cream pages
  const halo = g.createRadialGradient(mid, mid, r * 0.4, mid, mid, r + pad)
  halo.addColorStop(0, 'rgba(120,150,180,0.35)')
  halo.addColorStop(1, 'rgba(120,150,180,0)')
  g.fillStyle = halo
  g.beginPath()
  g.arc(mid, mid, r + pad, 0, Math.PI * 2)
  g.fill()
  const body = g.createRadialGradient(mid - r * 0.3, mid - r * 0.3, 0, mid, mid, r)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(1, '#eef4fa')
  g.fillStyle = body
  g.beginPath()
  g.arc(mid, mid, r, 0, Math.PI * 2)
  g.fill()
  return c
}

function newDrift(width: number): Drift {
  const n = Math.max(2, Math.ceil(width / STEP) + 1)
  const depth = new Float32Array(n)
  const max = new Float32Array(n)
  const tallest = Math.min(14, Math.max(9, width / 36))
  const p1 = Math.random() * 6
  const p2 = Math.random() * 6
  for (let i = 0; i < n; i++) {
    const x = i * STEP
    const fromEdge = Math.min(x, width - x)
    const t = Math.min(1, fromEdge / 22)
    const taper = t * t * (3 - 2 * t)
    const wave = 0.72 + 0.16 * Math.sin(x / 37 + p1) + 0.12 * Math.sin(x / 13 + p2)
    max[i] = tallest * taper * wave
    depth[i] = max[i] * 0.35
  }
  return { width, depth, max }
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
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = 0
    let h = 0
    let dpr = 1
    let sprites: HTMLCanvasElement[] = []
    const RADII = [1.5, 2.2, 3.1]
    const flakes: Flake[] = []

    const spawn = (f: Partial<Flake> = {}, anywhere = false): Flake => {
      const sprite = Math.random() < 0.5 ? 0 : Math.random() < 0.7 ? 1 : 2
      const r = RADII[sprite]!
      return {
        x: rand(-20, w + 20),
        y: anywhere ? rand(-h * 0.1, h) : rand(-40, -8),
        r,
        vy: rand(18, 30) + r * 9,
        sway: rand(8, 26),
        freq: rand(0.25, 0.7),
        phase: rand(0, Math.PI * 2),
        sprite,
        ...f,
      }
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sprites = RADII.map((r) => makeSprite(r, dpr))
      const want = Math.round(Math.min(75, Math.max(24, (w * h) / 20000)) * density)
      while (flakes.length < want) flakes.push(spawn({}, true))
      flakes.length = want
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
    let time = 0

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      time += dt
      ctx.clearRect(0, 0, w, h)
      // a dialog or full-screen viewer is open: let it be (the drifts wait underneath)
      if (document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"], [data-snow-pause]')) return

      // the fixed site header hides anything under it — snow neither lands nor shows there
      const ceiling = document.querySelector('[data-site-header]')?.getBoundingClientRect().bottom ?? 0
      const visible: { rect: DOMRect; drift: Drift }[] = []
      for (const el of boxes) {
        const rect = el.getBoundingClientRect()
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
        visible.push({ rect, drift })
      }

      for (let k = 0; k < flakes.length; k++) {
        const f = flakes[k]!
        const prevY = f.y
        f.y += f.vy * dt
        const x = f.x + Math.sin(time * f.freq + f.phase) * f.sway
        // …and a little faster where flakes land
        let landed = false
        for (const { rect, drift } of visible) {
          if (x < rect.left + 6 || x > rect.right - 6) continue
          const i = Math.round((x - rect.left) / STEP)
          const surface = rect.top + 3 - (drift.depth[i] ?? 0)
          if (prevY + f.r <= surface && f.y + f.r >= surface) {
            for (let j = -4; j <= 4; j++) {
              const c = i + j
              if (c < 0 || c >= drift.depth.length) continue
              const add = f.r * 0.22 * Math.exp(-(j * j) / 6)
              drift.depth[c] = Math.min(drift.max[c]!, drift.depth[c]! + add)
            }
            landed = true
            break
          }
        }
        if (landed || f.y > h + 12) {
          flakes[k] = spawn()
          continue
        }
        if (f.y < ceiling - 2) continue
        const s = sprites[f.sprite]!
        const size = s.width / dpr
        ctx.drawImage(s, x - size / 2, f.y - size / 2, size, size)
      }

      // the drifts themselves
      for (const { rect, drift } of visible) {
        const { depth } = drift
        const n = depth.length
        const base = rect.top + 3
        const left = rect.left
        const trace = (p: Path2D) => {
          for (let i = 1; i < n; i++) {
            const x0 = left + (i - 1) * STEP
            const x1 = left + i * STEP
            p.quadraticCurveTo(x0, base - depth[i - 1]!, (x0 + x1) / 2, base - (depth[i - 1]! + depth[i]!) / 2)
          }
          p.lineTo(left + rect.width, base - depth[n - 1]!)
        }
        const top = new Path2D()
        top.moveTo(left, base - depth[0]!)
        trace(top)
        const shape = new Path2D()
        shape.moveTo(left, base)
        shape.lineTo(left, base - depth[0]!)
        trace(shape)
        shape.lineTo(left + rect.width, base)
        shape.closePath()
        const fill = ctx.createLinearGradient(0, base - 14, 0, base)
        fill.addColorStop(0, '#ffffff')
        fill.addColorStop(1, '#dbe7f1')
        ctx.fillStyle = fill
        ctx.shadowColor = 'rgba(90,120,150,0.25)'
        ctx.shadowBlur = 3
        ctx.shadowOffsetY = 1
        ctx.fill(shape)
        ctx.shadowColor = 'transparent'
        ctx.strokeStyle = 'rgba(140,165,190,0.45)'
        ctx.lineWidth = 0.8
        ctx.stroke(top)
      }
    }
    frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      clearInterval(finder)
      window.removeEventListener('resize', resize)
      ctx.clearRect(0, 0, w, h)
    }
  }, [density, caps])

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-20" aria-hidden />
}
