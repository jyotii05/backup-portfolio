import { useEffect, useRef } from 'react'

// A glowing "Tree of Life" (Yggdrasil): one trunk forks again and again into fine branches that grow out
// segment by segment, with energy pulses running up the branches and sparks twinkling at the tips.
// By default it hangs from the top edge; `up` grows it from the bottom edge.

// gold at the trunk -> cyan -> violet at the tips
const STOPS = [
  [255, 214, 150],
  [125, 225, 255],
  [168, 132, 255],
]
const colorAt = (k) => {
  const x = Math.min(Math.max(k, 0), 1) * (STOPS.length - 1)
  const i = Math.min(Math.floor(x), STOPS.length - 2)
  const f = x - i
  return STOPS[i].map((v, n) => Math.round(v + (STOPS[i + 1][n] - v) * f))
}

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function buildTree(w, h, up, sp = 0.62, fit = true) {
  const MAX_DEPTH = up ? 9 : 8
  const rand = rng(20260)
  const dir = up ? -1 : 1
  const ox = w / 2
  const oy = up ? h : 0
  const segs = []
  const base = up ? Math.min(h * 0.2, w * 0.2) : Math.min(h * 0.29, w * 0.3)

  const grow = (x, y, ang, len, depth, parent, t0, side) => {
    const x1 = x + Math.sin(ang) * len
    const y1 = y + dir * Math.cos(ang) * len
    const bend = side * len * 0.22 + (rand() - 0.5) * len * 0.12
    const seg = {
      x0: x, y0: y, x1, y1,
      cx: (x + x1) / 2 + Math.cos(ang) * bend,
      cy: (y + y1) / 2 - dir * Math.sin(ang) * bend,
      depth, parent, len,
      start: t0,
      dur: 0.45 + len / 520,
      lw: Math.max(0.6, 3.4 - depth * 0.36),
      kids: 0,
    }
    const id = segs.push(seg) - 1
    if (depth >= MAX_DEPTH) return id
    const n = depth < 2 ? 3 : rand() < 0.2 ? 3 : 2
    const spread = sp - depth * 0.025
    for (let k = 0; k < n; k++) {
      const off = n === 1 ? 0 : (k / (n - 1)) * 2 - 1
      const a = ang + off * spread + (rand() - 0.5) * 0.1
      const l = len * (0.74 + rand() * 0.08)
      grow(x1, y1, a, l, depth + 1, id, t0 + seg.dur * 0.78, off)
      seg.kids++
    }
    return id
  }
  grow(ox, oy, 0, base, 0, -1, 0, 0)

  // hero: stretch the finished tree so it spans the whole canvas edge to edge, top to bottom
  if (!up && fit) {
    let mx = 1
    let my = 1
    for (const s of segs) {
      for (const x of [s.x0, s.x1, s.cx]) mx = Math.max(mx, Math.abs(x - ox))
      for (const y of [s.y0, s.y1, s.cy]) my = Math.max(my, Math.abs(y - oy))
    }
    const sx = (w / 2 - 10) / mx
    const sy = (h - 10) / my
    for (const s of segs) {
      s.x0 = ox + (s.x0 - ox) * sx; s.x1 = ox + (s.x1 - ox) * sx; s.cx = ox + (s.cx - ox) * sx
      s.y0 = oy + (s.y0 - oy) * sy; s.y1 = oy + (s.y1 - oy) * sy; s.cy = oy + (s.cy - oy) * sy
      s.len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) * 1.04
    }
  }

  // chains root -> tip for the pulses
  const leaves = segs.map((s, i) => (s.kids === 0 ? i : -1)).filter((i) => i >= 0)
  const chains = []
  for (let n = 0; n < Math.min(18, leaves.length); n++) {
    const leaf = leaves[Math.floor(rand() * leaves.length)]
    const chain = []
    for (let i = leaf; i >= 0; i = segs[i].parent) chain.unshift(i)
    const total = chain.reduce((a, i) => a + segs[i].len, 0)
    chains.push({ chain, total, ph: rand(), sp: 0.07 + rand() * 0.07 })
  }
  const end = Math.max(...segs.map((s) => s.start + s.dur))
  return { segs, leaves, chains, end, maxD: MAX_DEPTH }
}

// On tall, narrow screens (phones) the tree keeps its natural proportions: it is scaled up evenly (never
// stretched), so the trunk and main forks fill the height and the outermost branches run off the sides.
function pickTree(w, h, up) {
  if (up || w / h >= 0.9) return buildTree(w, h, up)
  const tree = buildTree(w, h, false, 0.62, false)
  const ox = w / 2
  let mx = 1
  let my = 1
  for (const s of tree.segs) {
    for (const x of [s.x0, s.x1, s.cx]) mx = Math.max(mx, Math.abs(x - ox))
    for (const y of [s.y0, s.y1, s.cy]) my = Math.max(my, Math.abs(y))
  }
  const k = Math.min((h - 10) / my, (w * 1.0) / mx)
  for (const s of tree.segs) {
    s.x0 = ox + (s.x0 - ox) * k; s.x1 = ox + (s.x1 - ox) * k; s.cx = ox + (s.cx - ox) * k
    s.y0 *= k; s.y1 *= k; s.cy *= k
    s.len *= k
  }
  return tree
}

const quad = (s, u) => {
  const m = 1 - u
  return [m * m * s.x0 + 2 * m * u * s.cx + u * u * s.x1, m * m * s.y0 + 2 * m * u * s.cy + u * u * s.y1]
}

export default function TreeOfLife({ up = false, className = '' }) {
  const ref = useRef(null)

  useEffect(() => {
    const cv = ref.current
    const ctx = cv.getContext('2d')
    const root = document.documentElement
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce) and (min-width: 701px)').matches
    const delay = !up && root.classList.contains('has-intro') && !root.classList.contains('intro-done') ? 1.5 : 0.15
    let tree = null
    let w = 0
    let h = 0
    let raf = 0
    let visible = true
    let started = null

    const resize = () => {
      const r = cv.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = r.height
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      tree = pickTree(w, h, up)
    }

    const draw = (t) => {
      ctx.clearRect(0, 0, w, h)
      ctx.lineCap = 'round'
      const { segs, leaves, chains, maxD } = tree
      const glowA = 0.85 + 0.15 * Math.sin(t * 0.9)

      for (const s of segs) {
        const g = Math.min(Math.max((t - s.start) / s.dur, 0), 1)
        if (g <= 0) continue
        const e = 1 - Math.pow(1 - g, 2.4)
        const c = colorAt(s.depth / maxD)
        const steps = Math.max(3, Math.round(10 * e))
        ctx.beginPath()
        ctx.moveTo(s.x0, s.y0)
        for (let i = 1; i <= steps; i++) {
          const [px, py] = quad(s, (i / steps) * e)
          ctx.lineTo(px, py)
        }
        ctx.strokeStyle = `rgba(${c},${0.09 * glowA})`
        ctx.lineWidth = s.lw * 4.5
        ctx.stroke()
        ctx.strokeStyle = `rgba(${c},${0.5 + 0.3 * (1 - s.depth / maxD)})`
        ctx.lineWidth = s.lw
        ctx.stroke()
      }

      // sparks at the tips once a branch has fully grown
      for (const i of leaves) {
        const s = segs[i]
        const g = (t - s.start) / s.dur
        if (g < 1) continue
        const tw = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.7)
        const born = Math.min((g - 1) * 2, 1)
        ctx.fillStyle = `rgba(190,170,255,${0.16 * tw * born})`
        ctx.beginPath()
        ctx.arc(s.x1, s.y1, 6, 0, 6.283)
        ctx.fill()
        ctx.fillStyle = `rgba(255,248,230,${0.85 * tw * born})`
        ctx.beginPath()
        ctx.arc(s.x1, s.y1, 1.3, 0, 6.283)
        ctx.fill()
      }

      // energy pulses travelling from the trunk to the tips
      if (t > tree.end * 0.7) {
        for (const c of chains) {
          const p = (t * c.sp + c.ph) % 1
          let d = p * c.total
          for (const i of c.chain) {
            const s = segs[i]
            if (d <= s.len) {
              const [px, py] = quad(s, d / s.len)
              const fade = Math.sin(p * Math.PI)
              ctx.fillStyle = `rgba(255,220,160,${0.22 * fade})`
              ctx.beginPath()
              ctx.arc(px, py, 7, 0, 6.283)
              ctx.fill()
              ctx.fillStyle = `rgba(255,255,255,${0.95 * fade})`
              ctx.beginPath()
              ctx.arc(px, py, 1.7, 0, 6.283)
              ctx.fill()
              break
            }
            d -= s.len
          }
        }
      }
    }

    const loop = (now) => {
      if (visible) {
        if (started === null) started = now
        draw((now - started) / 1000 - delay)
      }
      raf = requestAnimationFrame(loop)
    }

    resize()
    const ro = new ResizeObserver(() => {
      resize()
      if (reduce) draw(tree.end + 6)
    })
    ro.observe(cv)
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(cv)
    if (reduce) draw(tree.end + 6)
    else raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
    }
  }, [up])

  return <canvas ref={ref} className={`strands ${up ? 'strands--bottom' : 'strands--top'} ${className}`} aria-hidden="true" />
}
