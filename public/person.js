// Keeps one person in a background-removed photo: the one standing in the middle and nearest the camera.
// The cut-out model keeps everybody, so friends and strangers behind the guest are removed here.
const W = 300

export function isolateMainPerson(img) {
  const w = W, h = Math.round((W * img.height) / img.width)
  const small = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const sg = small.getContext('2d', { willReadFrequently: true })
  sg.drawImage(img, 0, 0, w, h)
  const px = sg.getImageData(0, 0, w, h).data
  const on = new Uint8Array(w * h)
  for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] > 40

  // 1. separate blobs (8-connected flood fill)
  const label = new Int16Array(w * h)
  const blobs = []
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || label[start]) continue
    const id = blobs.length + 1
    const b = { id, area: 0, sx: 0, x0: w, x1: 0, y0: h, y1: 0 }
    const stack = [start]
    label[start] = id
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w
      b.area++; b.sx += x
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const n = ny * w + nx
        if (on[n] && !label[n]) { label[n] = id; stack.push(n) }
      }
    }
    blobs.push(b)
  }
  if (!blobs.length) return img

  // the main person is big and central; a small figure far away loses to a closer one
  const score = (b) => b.area * Math.exp(-(((b.sx / b.area / w - 0.5) / 0.28) ** 2))
  const main = blobs.reduce((a, b) => (score(b) > score(a) ? b : a))
  if (main.area < w * h * 0.01) return img

  // bits that came loose from the same person (a hand, a hat pom-pom) sit inside their outline
  const keep = new Set([main.id])
  for (const b of blobs) {
    const cx = b.sx / b.area
    if (b.area < main.area * 0.08 && cx >= main.x0 && cx <= main.x1 && (b.y0 + b.y1) / 2 >= main.y0) keep.add(b.id)
  }

  // 2. people who touch the guest are one blob, so cut at the valley between two bodies
  const col = new Float32Array(w)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (keep.has(label[y * w + x])) col[x]++
  const S = col.map((_, x) => {
    let t = 0, n = 0
    for (let k = -4; k <= 4; k++) if (col[x + k] !== undefined) { t += col[x + k]; n++ }
    return t / n
  })
  let peak = main.x0
  for (let x = main.x0; x <= main.x1; x++) if (S[x] * Math.exp(-(((x / w - 0.5) / 0.28) ** 2)) > S[peak] * Math.exp(-(((peak / w - 0.5) / 0.28) ** 2))) peak = x
  const rise = S[peak] * 0.18 // a raised arm is thinner than this; a second body is not
  const walk = (dir) => {
    let low = S[peak], at = peak
    for (let x = peak + dir; x >= 0 && x < w; x += dir) {
      if (S[x] < low) { low = S[x]; at = x } else if (S[x] > low + rise) return at
    }
    return dir < 0 ? 0 : w - 1
  }
  const left = walk(-1), right = walk(1)

  // 3. mask, grown by one pixel so the person's own soft edge survives, then applied at full size
  const mask = sg.createImageData(w, h)
  for (let y = 0; y < h; y++) for (let x = left; x <= right; x++) {
    let hit = false
    for (let dy = -1; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx >= left && nx <= right && ny >= 0 && ny < h && keep.has(label[ny * w + nx])) { hit = true; break }
    }
    if (hit) mask.data[(y * w + x) * 4 + 3] = 255
  }
  sg.clearRect(0, 0, w, h)
  sg.putImageData(mask, 0, 0)

  const out = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
  const g = out.getContext('2d')
  g.drawImage(img, 0, 0)
  g.globalCompositeOperation = 'destination-in'
  g.imageSmoothingQuality = 'high'
  g.drawImage(small, 0, 0, out.width, out.height)
  return out
}
