// All artwork is drawn in code: no image downloads, tiny memory use.
const TAU = Math.PI * 2
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })

function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}
function circle(g, x, y, r, fill) {
  g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill()
}
function box(g, x, y, w, h, r, fill) {
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill()
}

export function star(g, x, y, r, fill, points = 5, inner = 0.45) {
  g.fillStyle = fill; g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2
    const d = i % 2 ? r * inner : r
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  g.fill()
}

const PALETTES = [['#ff8d84', '#c4161c', '#5c0508'], ['#fff3cf', '#e3b45a', '#7c5416'], ['#ffffff', '#e8dcc8', '#8d7d68']]

export function bauble(g, x, y, r, kind = 0) {
  const [hi, mid, lo] = PALETTES[kind % 3]
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
  grad.addColorStop(0, hi); grad.addColorStop(0.45, mid); grad.addColorStop(1, lo)
  box(g, x - r * 0.22, y - r * 1.2, r * 0.44, r * 0.3, r * 0.06, '#e8c477')
  circle(g, x, y, r, grad)
  g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip()
  g.strokeStyle = 'rgba(255,236,190,.65)'; g.lineWidth = r * 0.07
  for (const dy of [-0.25, 0.15, 0.55]) {
    g.beginPath(); g.ellipse(x, y + r * dy - r * 0.3, r * 1.1, r * 0.4, 0, 0, Math.PI); g.stroke()
  }
  g.restore()
  circle(g, x - r * 0.38, y - r * 0.42, r * 0.13, 'rgba(255,255,255,.8)')
}
