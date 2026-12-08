// The big achievement moment: a gift charges up through three colours with light beams,
// bursts in a white flash, then a reward card rises on a sunburst.
const TAU = Math.PI * 2
const TIERS = [['Nice!', '#37e06c', '#0c5a2a'], ['Super Nice!', '#38b6ff', '#0b3f86'], ['LEGENDARY!', '#ff5ad0', '#74105c']]
const STEP = 0.75, FLASH = STEP * TIERS.length, REVEAL = FLASH + 0.25, END = REVEAL + 2.6
export const REWARD_SECONDS = END

const canvas = document.createElement('canvas')
canvas.className = 'reward'
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:18;display:none'
document.body.append(canvas)
const g = canvas.getContext('2d')
let run = null

const clamp = (v) => Math.max(0, Math.min(1, v))
const back = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2 // overshoots, then settles

function beams(x, y, length, count, turn, color, alpha, width) {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.globalCompositeOperation = 'lighter'
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, length)
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.3, color); grad.addColorStop(1, 'transparent')
  g.fillStyle = grad
  g.globalAlpha = alpha
  for (let i = 0; i < count; i++) {
    const w = width * (0.5 + 0.5 * Math.abs(Math.sin(i * 7.7)))
    g.rotate(TAU / count)
    g.beginPath(); g.moveTo(0, 0); g.lineTo(length, -length * w); g.lineTo(length, length * w); g.fill()
  }
  g.restore()
}

function gift(x, y, s, color, dark) {
  const box = (bx, by, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x + bx * s, y + by * s, w * s, h * s, s * 0.07); g.fill() }
  g.lineWidth = s * 0.05
  box(-0.85, -0.35, 1.7, 1.25, dark)
  box(-0.8, -0.35, 1.6, 1.18, color)
  box(-1, -0.7, 2, 0.45, dark)
  box(-0.95, -0.7, 1.9, 0.36, color)
  box(-0.2, -0.7, 0.4, 1.53, '#ffd35a')
  g.strokeStyle = '#ffd35a'; g.lineWidth = s * 0.17
  for (const side of [-1, 1]) {
    g.beginPath()
    g.moveTo(x, y - 0.72 * s)
    g.bezierCurveTo(x + side * 0.95 * s, y - 1.6 * s, x + side * 0.95 * s, y - 0.55 * s, x, y - 0.72 * s)
    g.stroke()
  }
  g.globalAlpha = 0.35
  box(-0.7, -0.62, 0.35, 1.3, '#fff')
  g.globalAlpha = 1
}

function words(text, x, y, size, fill) {
  g.font = `400 ${size}px Lobster, cursive`
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const fit = Math.min(1, (canvas.width * 0.9) / g.measureText(text).width)
  g.font = `400 ${size * fit}px Lobster, cursive`
  g.lineJoin = 'round'
  g.strokeStyle = '#3a0a00'; g.lineWidth = size * fit * 0.2
  g.strokeText(text, x, y)
  g.fillStyle = fill
  g.fillText(text, x, y)
}

function frame(now) {
  if (!run) return
  const t = Math.max(0, (now - run.from) / 1000) // the first frame stamp can predate the start
  const W = canvas.width, H = canvas.height, U = Math.min(H, W * 1.2), cx = W / 2, cy = H * 0.52
  g.clearRect(0, 0, W, H)
  g.globalAlpha = 1

  if (t < REVEAL) { // charging up
    const i = Math.min(TIERS.length - 1, Math.floor(t / STEP)), k = clamp((t - i * STEP) / STEP)
    const [label, color, dark] = TIERS[i]
    g.fillStyle = 'rgba(8,3,24,.78)'; g.fillRect(0, 0, W, H)
    beams(cx, cy, U * (0.55 + i * 0.22), 7 + i * 3, t * (0.5 + i * 0.35), color, 0.45 + i * 0.12, 0.05)
    const shake = Math.sin(t * (30 + i * 14)) * (0.03 + 0.1 * k * k)
    g.save()
    g.translate(cx, cy)
    g.rotate(shake)
    const s = U * (0.14 + i * 0.018) * (1 + 0.22 * Math.max(0, 1 - k * 4))
    gift(0, 0, s, color, dark)
    g.restore()
    g.fillStyle = '#fff'
    for (let n = 0; n < 24; n++) { // sparks drawn in toward the box
      const p = (t * 1.4 + n * 0.137) % 1, a = n * 2.4, d = U * 0.5 * (1 - p)
      g.globalAlpha = p
      g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, U * 0.007 * p, 0, TAU); g.fill()
    }
    g.globalAlpha = 1
    words(label, cx, H * 0.2, U * 0.1 * (0.7 + 0.3 * back(clamp(k * 3))), color)
    if (t > FLASH - 0.2) { g.globalAlpha = clamp((t - FLASH + 0.2) / 0.4) * 0.85; g.fillStyle = '#ffe9b0'; g.fillRect(0, 0, W, H) }
  } else { // the reveal
    if (!run.revealed) { run.revealed = true; run.onReveal?.() }
    const since = t - REVEAL, fade = clamp((END - t) / 0.5)
    g.globalAlpha = fade
    const sky = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) / 2)
    sky.addColorStop(0, '#c4161c'); sky.addColorStop(1, '#2a0206')
    g.fillStyle = sky; g.fillRect(0, 0, W, H)
    beams(cx, cy, Math.hypot(W, H) * 0.6, 18, since * 0.35, '#ffb52e', fade * 0.55, 0.075)
    const pop = back(clamp(since / 0.55))
    const s = U * 0.36 * pop
    g.save()
    g.translate(cx, cy)
    g.rotate(Math.sin(since * 2.2) * 0.04)
    const card = g.createLinearGradient(0, -s / 2, 0, s / 2)
    card.addColorStop(0, '#fffbe9'); card.addColorStop(1, '#ffd98a')
    g.globalAlpha = fade
    g.shadowColor = '#ffd36a'; g.shadowBlur = U * 0.06
    g.fillStyle = card; g.strokeStyle = '#b97a14'; g.lineWidth = s * 0.05
    g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, s * 0.14); g.fill(); g.stroke()
    g.shadowBlur = 0
    if (run.icon?.complete && run.icon.naturalWidth) {
      const k = (s * 0.76) / Math.max(run.icon.naturalWidth, run.icon.naturalHeight)
      g.drawImage(run.icon, (-run.icon.naturalWidth * k) / 2, (-run.icon.naturalHeight * k) / 2, run.icon.naturalWidth * k, run.icon.naturalHeight * k)
    } else gift(0, s * 0.08, s * 0.3, '#c4161c', '#7a0a0e')
    g.restore()
    g.globalAlpha = fade
    words(run.title, cx, H * 0.17, U * 0.11 * back(clamp((since - 0.15) / 0.45)) || 1, '#ffe08a')
    words(run.sub, cx, H * 0.85, U * 0.055 * back(clamp((since - 0.4) / 0.45)) || 1, '#fffbe9')
    g.fillStyle = '#fff'
    for (let n = 0; n < 26; n++) { // twinkles
      const p = (since * 0.8 + n * 0.193) % 1, r = U * 0.022 * Math.sin(p * Math.PI)
      const x = ((n * 0.618) % 1) * W, y = ((n * 0.377) % 1) * H
      g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r)
      g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill()
    }
    const white = 1 - since / 0.35
    if (white > 0) { g.globalAlpha = white * 0.85; g.fillStyle = '#ffe9b0'; g.fillRect(0, 0, W, H) }
  }
  g.globalAlpha = 1
  if (t >= END) return cancelReward()
  requestAnimationFrame(frame)
}

export function cancelReward() {
  if (!run) return
  const { done } = run
  run = null
  canvas.style.display = 'none'
  done()
}

// onReveal fires as the card appears; the promise settles when the overlay has gone
export function reward({ title, sub = '', icon = null, onReveal }) {
  cancelReward()
  canvas.width = innerWidth
  canvas.height = innerHeight
  canvas.style.display = 'block'
  return new Promise((done) => {
    run = { title, sub, icon, onReveal, done, from: performance.now(), revealed: false }
    requestAnimationFrame(frame)
  })
}
