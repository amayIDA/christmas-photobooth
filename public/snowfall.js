// Snow falling between the screen and the viewer: a few big soft flakes close to the "lens",
// crisp crystals in the middle and fine snow behind. Never captured in photos or printed.
;(() => {
  const canvas = document.createElement('canvas')
  canvas.className = 'snowfall'
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:15'
  const style = document.createElement('style')
  style.textContent = '@media print { .snowfall { display:none !important } }'
  document.head.append(style)
  document.body.append(canvas)
  const g = canvas.getContext('2d')
  const TAU = Math.PI * 2

  // flakes are drawn once, then stamped each frame, which is very cheap
  function sprite(draw) {
    const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 })
    const x = c.getContext('2d')
    x.translate(48, 48)
    draw(x)
    return c
  }
  const soft = sprite((x) => {
    const grad = x.createRadialGradient(0, 0, 0, 0, 0, 46)
    grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(0.45, 'rgba(240,248,255,.55)'); grad.addColorStop(1, 'rgba(230,242,255,0)')
    x.fillStyle = grad; x.beginPath(); x.arc(0, 0, 46, 0, TAU); x.fill()
  })
  const crystal = sprite((x) => {
    x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 6
    x.shadowColor = 'rgba(190,225,255,.9)'; x.shadowBlur = 7
    for (let i = 0; i < 6; i++) {
      x.rotate(TAU / 6)
      x.beginPath()
      x.moveTo(0, 0); x.lineTo(0, -40)
      for (const [at, len] of [[18, 11], [30, 8]]) { x.moveTo(0, -at); x.lineTo(-len, -at - len); x.moveTo(0, -at); x.lineTo(len, -at - len) }
      x.stroke()
    }
  })

  let W = 0, H = 0, flakes = []
  const rnd = (a, b) => a + Math.random() * (b - a)
  const LAYERS = [
    // count, size and fall speed as a share of screen height, opacity, picture
    { count: 60, size: [0.005, 0.011], speed: [0.04, 0.07], alpha: 0.75, image: soft },
    { count: 12, size: [0.018, 0.034], speed: [0.07, 0.11], alpha: 0.85, image: crystal },
    { count: 3, size: [0.07, 0.13], speed: [0.14, 0.24], alpha: 0.26, image: soft }, // right by the camera
    { count: 2, size: [0.045, 0.065], speed: [0.13, 0.19], alpha: 0.4, image: crystal },
  ]
  function build() {
    W = canvas.width = innerWidth
    H = canvas.height = innerHeight
    flakes = LAYERS.flatMap((l) => Array.from({ length: l.count }, () => ({
      x: rnd(0, W), y: rnd(-H * 0.1, H), r: rnd(...l.size) * H, v: rnd(...l.speed) * H,
      alpha: l.alpha, image: l.image, phase: rnd(0, TAU), sway: rnd(0.01, 0.035) * H, spin: rnd(-0.8, 0.8),
    })))
  }
  addEventListener('resize', build)
  build()

  let last = performance.now()
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame)
    if (now - last < 30) return // about 30 fps is plenty for snow
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    g.clearRect(0, 0, W, H)
    const t = now / 1000
    for (const f of flakes) {
      f.y += f.v * dt
      if (f.y - f.r > H) { f.y = -f.r; f.x = rnd(0, W) }
      const x = f.x + Math.sin(t * 0.9 + f.phase) * f.sway
      g.globalAlpha = f.alpha
      if (f.image === crystal) {
        g.save()
        g.translate(x, f.y)
        g.rotate(t * f.spin + f.phase)
        g.drawImage(f.image, -f.r / 2, -f.r / 2, f.r, f.r)
        g.restore()
      } else g.drawImage(f.image, x - f.r / 2, f.y - f.r / 2, f.r, f.r)
    }
  })
})()
