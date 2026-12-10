// Draws the 4x6 in (1200 x 1800) Santa HQ Access Pass.
import { canvas, star, bauble } from './art.js'

const W = 1200, H = 1800, TAU = Math.PI * 2
const GOLD = '#f2cb82', CREAM = '#ffe9c2'

function panel(g, x, y, w, h, r = 24, line = 2) {
  const fill = g.createLinearGradient(x, y, x + w, y + h)
  fill.addColorStop(0, 'rgba(255,255,255,.10)'); fill.addColorStop(0.5, 'rgba(255,255,255,.02)'); fill.addColorStop(1, 'rgba(0,0,0,.22)')
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill()
  g.strokeStyle = 'rgba(242,203,130,.75)'; g.lineWidth = line; g.stroke()
}

function text(g, str, x, y, { size, color = CREAM, font = 'Montserrat', weight = 700, align = 'center', spacing = 0, max, glow } = {}) {
  g.save()
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.letterSpacing = `${spacing}px`
  do { g.font = `${weight} ${size}px ${font}` } while (max && g.measureText(str).width > max && --size > 14)
  if (glow) { g.shadowColor = glow; g.shadowBlur = 24 }
  g.fillText(str, x, y)
  g.restore()
}

// public/sleigh.png is black artwork: turn its darkness into a gold silhouette
let sleighArt
async function loadSleigh() {
  if (sleighArt) return sleighArt
  const img = new Image()
  img.src = 'sleigh.png'
  await img.decode()
  const c = canvas(700, Math.round((700 * img.height) / img.width))
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, c.width, c.height)
  const pixels = g.getImageData(0, 0, c.width, c.height), d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = (d[i + 3] * (255 - (d[i] + d[i + 1] + d[i + 2]) / 3)) / 255
    d[i] = 242; d[i + 1] = 203; d[i + 2] = 130 // GOLD
  }
  g.putImageData(pixels, 0, 0)
  return (sleighArt = c)
}

// dotted world map: each ellipse is [x, y, rx, ry] in a 100 x 50 grid
const LAND = [[16, 12, 12, 7], [22, 20, 6, 5], [30, 33, 6, 10], [33, 6, 5, 3], [51, 12, 6, 5], [54, 27, 8, 10], [68, 13, 18, 9], [70, 23, 5, 5], [84, 36, 8, 5]]
function routeMap(g, x, y, w, h) {
  const sx = w / 100, sy = h / 50
  g.fillStyle = 'rgba(242,203,130,.6)'
  for (let i = 0; i < 100; i += 2.4) for (let j = 0; j < 50; j += 2.4) {
    if (LAND.some(([a, b, rx, ry]) => ((i - a) / rx) ** 2 + ((j - b) / ry) ** 2 < 1)) g.fillRect(x + i * sx, y + j * sy, 4, 4)
  }
  const stops = [[10, 22], [30, 32], [52, 14], [68, 26], [88, 18]].map(([a, b]) => [x + a * sx, y + b * sy])
  g.save(); g.strokeStyle = '#ffdf9a'; g.lineWidth = 4; g.setLineDash([8, 9]); g.beginPath(); g.moveTo(...stops[0])
  for (let i = 1; i < stops.length; i++) {
    const [ax, ay] = stops[i - 1], [bx, by] = stops[i]
    g.quadraticCurveTo((ax + bx) / 2, Math.min(ay, by) - 28, bx, by)
  }
  g.stroke(); g.shadowColor = '#ffcf6a'; g.shadowBlur = 16
  for (const [a, b] of stops) star(g, a, b, 13, '#fff0c4', 4, 0.35)
  g.restore()
}

// head-and-shoulders box of the person in a cut-out, framed like a passport photo wherever they stood
function portraitCrop(img) {
  const w = 150, h = Math.round((150 * img.height) / img.width)
  const c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  if (x1 <= x0 || y1 <= y0) return null
  // walk down from the top of the head until the outline widens into shoulders. Only the widest
  // unbroken run in each row counts, so a raised hand beside the head is ignored.
  let head = 0, centre = (x0 + x1) / 2, shoulders = 0
  for (let y = y0; y <= y1 && !shoulders; y++) {
    let run = 0, best = 0, end = 0
    for (let x = x0; x <= x1; x++) {
      run = d[(y * w + x) * 4 + 3] > 60 ? run + 1 : 0
      if (run > best) { best = run; end = x }
    }
    if (y - y0 > Math.max(6, head * 0.8) && best > head * 1.5) shoulders = y - y0
    else if (best > head) { head = best; centre = end - (best - 1) / 2 }
  }
  // no clear shoulder line (long hair, a big hood): go by the width of the outline instead
  const tall = Math.min(y1 - y0 + 1, shoulders ? shoulders * 1.65 : head * 1.6)
  const k = img.width / w
  return { x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: tall * k, centre: centre * k }
}

function portrait(g, photo, cutout, x, y, w, h) {
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 28); g.clip()
  const cx = x + w / 2, cy = y + h * 0.43
  const bg = g.createRadialGradient(cx, cy, 40, cx, cy, h * 0.75)
  bg.addColorStop(0, '#d8453a'); bg.addColorStop(0.5, '#8d161b'); bg.addColorStop(1, '#3d070b')
  g.fillStyle = bg; g.fillRect(x, y, w, h)
  const rings = () => {
    g.strokeStyle = GOLD
    for (const [r, lw, dash, a] of [[330, 3, [], 0.9], [372, 9, [2, 14], 0.8], [410, 2, [90, 30], 0.6], [455, 2, [], 0.3]]) {
      g.globalAlpha = a; g.lineWidth = lw; g.setLineDash(dash); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke()
    }
    g.setLineDash([]); g.globalAlpha = 1
    for (const a of [0.5, 2.2, 3.9, 5.6]) star(g, cx + Math.cos(a) * 410, cy + Math.sin(a) * 410, 18, '#fff2cc', 4, 0.25)
  }
  const crop = cutout && portraitCrop(cutout)
  if (crop) {
    rings()
    // head near the top, chest on the bottom edge; whatever is below or too far to the side is cut off
    const k = (h * 0.9) / crop.h
    g.shadowColor = 'rgba(255,200,110,.75)'; g.shadowBlur = 30
    g.drawImage(cutout, crop.x, crop.y, crop.w, crop.h, cx - (crop.centre - crop.x) * k, y + h - crop.h * k, crop.w * k, crop.h * k)
    g.shadowBlur = 0
  } else {
    const k = Math.max(w / photo.width, h / photo.height)
    g.drawImage(photo, cx - (photo.width * k) / 2, y + (h - photo.height * k) * 0.3, photo.width * k, photo.height * k)
    const v = g.createRadialGradient(cx, cy, 300, cx, cy, h * 0.72)
    v.addColorStop(0, 'rgba(90,10,14,0)'); v.addColorStop(1, 'rgba(90,10,14,.85)')
    g.fillStyle = v; g.fillRect(x, y, w, h)
    rings()
  }
  g.restore()
  panel(g, x, y, w, h, 28, 3)
}

export async function drawPass({ photo, cutout, name, recruitId, status }) {
  await Promise.all(['700 80px Cinzel', '700 40px Montserrat', '500 30px Montserrat'].map((f) => document.fonts.load(f)))
  const c = canvas(W, H), g = c.getContext('2d')

  const outer = g.createLinearGradient(0, 0, W, H)
  outer.addColorStop(0, '#2a0508'); outer.addColorStop(1, '#4d1408')
  g.fillStyle = outer; g.fillRect(0, 0, W, H)
  for (let i = 0; i < 40; i++) { // bokeh behind the card edge
    g.fillStyle = `rgba(255,190,90,${0.05 + (i % 5) * 0.03})`; g.beginPath()
    g.arc(i % 2 ? (i * 37) % 70 : W - ((i * 53) % 70), (i * 137) % H, 12 + ((i * 29) % 40), 0, TAU); g.fill()
  }

  const card = g.createRadialGradient(W / 2, H * 0.38, 100, W / 2, H * 0.4, H * 0.75)
  card.addColorStop(0, '#7e1519'); card.addColorStop(1, '#37070b')
  g.beginPath(); g.roundRect(36, 36, W - 72, H - 72, 56); g.fillStyle = card; g.fill()
  const edge = g.createLinearGradient(0, 0, W, H)
  ;['#fff0c0', '#b9802f', '#ffe3a0', '#a56d22', '#ffe9b0'].forEach((col, i) => edge.addColorStop(i / 4, col))
  g.strokeStyle = edge; g.lineWidth = 16; g.stroke()
  g.strokeStyle = 'rgba(242,203,130,.55)'; g.lineWidth = 2
  g.beginPath(); g.roundRect(62, 62, W - 124, H - 124, 36); g.stroke()
  g.setLineDash([12, 12]); g.beginPath(); g.moveTo(130, 98); g.lineTo(780, 98); g.stroke(); g.setLineDash([])
  star(g, 105, 98, 20, GOLD, 4, 0.3)

  // header
  panel(g, 935, 84, 180, 60, 14)
  text(g, 'SANTA HQ', 1025, 115, { size: 24, color: GOLD })
  const title = { size: 78, font: 'Cinzel', align: 'left', color: '#ffe2a8', max: 690, glow: 'rgba(255,190,90,.5)' }
  text(g, 'SANTA HQ', 96, 172, title)
  text(g, 'ACCESS PASS', 96, 260, title)
  const art = await loadSleigh()
  g.drawImage(art, 806, 158, 308, (308 * art.height) / art.width) // stays right of the name box (ends x 776)
  star(g, 790, 175, 11, GOLD, 4, 0.3)
  panel(g, 96, 312, 680, 58, 14)
  text(g, `✦  HQ RECRUIT · ${name.toUpperCase()}`, 120, 342, { size: 28, align: 'left', color: GOLD, spacing: 2, max: 630 })

  portrait(g, photo, cutout, 96, 394, 1008, 800)
  g.fillStyle = '#4a0a0e'; g.beginPath(); g.roundRect(390, 1168, 420, 56, 28); g.fill()
  panel(g, 390, 1168, 420, 56, 28)
  text(g, '✦ SCAN COMPLETE ✦', W / 2, 1197, { size: 26, color: GOLD, spacing: 2 })

  // data panels
  const label = (s, x, y) => text(g, s, x, y, { size: 23, align: 'left', color: GOLD, spacing: 2, max: 440 })
  panel(g, 96, 1244, 492, 178); label('RECRUIT ID', 124, 1280)
  panel(g, 120, 1308, 444, 90, 14)
  text(g, recruitId, 144, 1355, { size: 42, align: 'left', spacing: 2, max: 340 })
  star(g, 528, 1353, 24, GOLD, 6, 0.3)

  panel(g, 612, 1244, 492, 178); label('NAUGHTY / NICE STATUS', 640, 1280)
  panel(g, 636, 1308, 444, 90, 14)
  text(g, status, 664, 1355, { size: 56, align: 'left', color: '#d9f77f', max: 300, glow: '#9fd02a' })
  g.strokeStyle = '#d9f77f'; g.lineWidth = 6; g.beginPath(); g.arc(1030, 1353, 32, 0, TAU); g.stroke()
  g.lineWidth = 9; g.beginPath(); g.moveTo(1015, 1353); g.lineTo(1027, 1366); g.lineTo(1048, 1340); g.stroke()

  panel(g, 96, 1442, 492, 232); label('HQ ROUTE TRACKER', 124, 1476)
  routeMap(g, 122, 1494, 440, 170)

  panel(g, 612, 1442, 492, 232); label('ACCESS LEVEL', 640, 1476)
  g.save(); g.translate(858, 1580); g.rotate(-0.09)
  g.strokeStyle = 'rgba(242,203,130,.35)'; g.lineWidth = 3
  for (const r of [82, 70]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke() }
  g.fillStyle = 'rgba(70,8,12,.85)'; g.fillRect(-215, -45, 430, 90)
  g.strokeStyle = CREAM; g.lineWidth = 6; g.strokeRect(-215, -45, 430, 90)
  g.lineWidth = 2; g.strokeRect(-204, -35, 408, 70)
  text(g, 'MISSION READY', 0, 3, { size: 42, spacing: 2, max: 385 })
  g.restore()

  // keep the footer above the inner border line at y = H - 62
  text(g, '✦  WELCOME TO SANTA HQ  ✦', W / 2, 1697, { size: 26, color: GOLD, spacing: 4 })
  text(g, 'THE MAGIC STARTS WITH YOU', W / 2, 1723, { size: 18, weight: 500, spacing: 4 })
  bauble(g, 118, 1710, 18, 0); bauble(g, 1082, 1710, 18, 1)
  return c
}
