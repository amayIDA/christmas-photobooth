import express from 'express'
import QRCode from 'qrcode'
import { randomUUID, randomInt } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { writeFile, appendFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(fileURLToPath(import.meta.url))

// minimal .env loader
const envFile = path.join(root, '.env')
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)
    if (m && m[2]) process.env[m[1]] ??= m[2].replace(/^["']|["']$/g, '')
  }
}

const PORT = Number(process.env.PORT || 4201)
const REPLICATE = process.env.REPLICATE_API_TOKEN
const MODEL = 'fottoai/remove-bg-2'
const VERSION = 'd748bcc6882e5567ffe1468356323e6345736494dd9b827ff2871a68fca79be5'
const SB_URL = process.env.SUPABASE_URL?.replace(/\/+$/, '')
const SB_KEY = process.env.SUPABASE_SERVICE_KEY
const SB_TABLE = process.env.SUPABASE_TABLE || 'santa_recruits'
const SB_BUCKET = process.env.SUPABASE_BUCKET || 'santa-passes'
const hasSupabase = Boolean(SB_URL && SB_KEY)

// Vercel: read-only disk and no shared memory between requests, so Supabase is the only store there
const HOSTED = Boolean(process.env.VERCEL)
const BOOTH_KEY = process.env.BOOTH_KEY

const dataDir = path.join(root, 'data')
const photoDir = path.join(dataDir, 'photos')
if (!HOSTED) mkdirSync(photoDir, { recursive: true })

const guests = new Map()

/* ---------- Replicate ---------- */
let imageInput
async function replicate(url, options = {}) {
  const r = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${REPLICATE}`, 'Content-Type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(70000),
  })
  if (!r.ok) throw new Error(`Replicate ${r.status}: ${(await r.text()).slice(0, 300)}`)
  return r.json()
}

// ask the model what its image field is called instead of assuming
async function imageInputName() {
  if (imageInput) return imageInput
  const v = await replicate(`https://api.replicate.com/v1/models/${MODEL}/versions/${VERSION}`)
  const props = v.openapi_schema?.components?.schemas?.Input?.properties || {}
  const names = Object.keys(props)
  imageInput = names.find((n) => /image/i.test(n)) || 'image_url'
  return imageInput
}

async function removeBackground(dataUrl) {
  let p = await replicate('https://api.replicate.com/v1/predictions', {
    method: 'POST',
    headers: { Prefer: 'wait' },
    body: JSON.stringify({ version: VERSION, input: { [await imageInputName()]: dataUrl } }),
  })
  const deadline = Date.now() + 60000
  while (p.status === 'starting' || p.status === 'processing') {
    if (Date.now() > deadline) throw new Error('Replicate timed out')
    await new Promise((ok) => setTimeout(ok, 1000))
    p = await replicate(p.urls.get)
  }
  if (p.status !== 'succeeded') throw new Error(`Replicate ${p.status}: ${p.error || ''}`)
  const out = Array.isArray(p.output) ? p.output[0] : p.output?.image || p.output
  const img = await fetch(out, { signal: AbortSignal.timeout(30000) })
  if (!img.ok) throw new Error('Could not download the cut-out')
  const type = img.headers.get('content-type') || 'image/png'
  return `data:${type};base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}`
}

/* ---------- Supabase (plain REST) ---------- */
async function supabase(route, options) {
  const headers = { apikey: SB_KEY, ...options.headers }
  if (SB_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SB_KEY}`
  const r = await fetch(SB_URL + route, { ...options, headers, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`)
  return r
}

// local log first so nothing is lost if the venue internet drops
async function saveGuest(guest) {
  if (!HOSTED) await appendFile(path.join(dataDir, 'registrations.jsonl'), JSON.stringify(guest) + '\n')
  if (!hasSupabase) return
  await supabase(`/rest/v1/${SB_TABLE}?on_conflict=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(guest),
  }).catch((e) => {
    if (HOSTED) throw e // there is no local backup to fall back on
    console.warn(e.message)
  })
}

function lanAddress() {
  const all = Object.entries(networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|vmware|vbox|wsl|loopback/i.test(name))
    .flatMap(([, list]) => list)
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254'))
  return all[0]?.address
}

/* ---------- the page a guest's phone opens from the QR code ---------- */
// A web page cannot write to the photo library by itself. iPhone and iPad: the share sheet has
// "Save Image" (Photos). Everything else: a normal download, which Android lists in the gallery.
const guestPage = (src) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Your Santa HQ Access Pass</title>
<style>
  body { margin:0; min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center;
    gap:16px; padding:20px; box-sizing:border-box; background:#0b1f17; color:#fff; font:16px system-ui,sans-serif; text-align:center }
  img { max-width:100%; max-height:72vh; border-radius:12px }
  button { font:700 18px system-ui,sans-serif; padding:14px 32px; border:0; border-radius:999px; background:#c8102e; color:#fff }
  button:disabled { opacity:.5 }
  p { margin:0; max-width:32ch }
</style>
<img id="photo" src="${src}" alt="Your Santa HQ Access Pass">
<button id="save" disabled>Download photo</button>
<p id="hint" role="status"></p>
<script>
  const save = document.getElementById('save'), hint = document.getElementById('hint')
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const hold = 'Press and hold the picture, then choose "Save to Photos".'
  let file
  // fetched before the tap: Safari only opens the share sheet straight from a touch
  fetch(document.getElementById('photo').src)
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob() })
    .then((blob) => { file = new File([blob], 'santa-hq-pass.jpg', { type: 'image/jpeg' }); save.disabled = false })
    .catch(() => { hint.textContent = ios ? hold : 'Press and hold the picture to save it.' })
  save.onclick = () => {
    if (ios) {
      if (!navigator.canShare?.({ files: [file] })) { hint.textContent = hold; return }
      hint.textContent = 'Choose "Save Image" to add it to Photos.'
      navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') hint.textContent = hold })
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    document.body.append(a)
    a.click()
    a.remove()
    hint.textContent = 'Saved. Look in your Gallery or Downloads.'
  }
</script>
</html>`

/* ---------- HTTP ---------- */
const app = express()
app.disable('x-powered-by')

// the only things other devices on the network may open: one photo and its page, by its unguessable id
app.get('/s/:id', (req, res) => {
  const { id } = req.params
  if (!/^[0-9a-f-]{36}$/.test(id) || (HOSTED && !hasSupabase)) return res.sendStatus(404)
  res.send(guestPage(HOSTED ? `${SB_URL}/storage/v1/object/public/${SB_BUCKET}/${id}.jpg` : `/p/${id}.jpg`))
})

app.get('/p/:file', (req, res) => {
  if (!/^[0-9a-f-]{36}\.jpg$/.test(req.params.file)) return res.sendStatus(404)
  res.sendFile(path.join(photoDir, req.params.file), (e) => e && !res.headersSent && res.sendStatus(404))
})

app.use((req, res, next) => {
  if (HOSTED) return next()
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  if (local && ['127.0.0.1', 'localhost'].includes(req.hostname)) return next()
  res.sendStatus(403)
})

app.use(express.static(path.join(root, 'public')))
for (const font of ['cinzel', 'lobster', 'montserrat']) {
  app.use(`/fonts/${font}`, express.static(path.join(root, 'node_modules/@fontsource', font)))
}
app.use(express.json({ limit: '15mb' }))

// optional shared secret, so strangers who find a hosted booth cannot spend your credits
app.use('/api', (req, res, next) => {
  if (!BOOTH_KEY || req.get('x-booth-key') === BOOTH_KEY) return next()
  res.status(401).json({ error: 'This booth is locked. Open it with your booth link.' })
})

app.post('/api/register', async (req, res) => {
  const clean = (v) => String(v ?? '').trim().slice(0, 80)
  const name = clean(req.body.name).slice(0, 30)
  const email = clean(req.body.email)
  const phone = clean(req.body.phone)
  if (!name || (!email && !phone) || req.body.consent !== true) {
    return res.status(400).json({ error: 'Name, email or mobile, and consent are required.' })
  }
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const code = Array.from({ length: 3 }, () => abc[randomInt(abc.length)]).join('')
  const guest = {
    id: randomUUID(), recruit_id: `SHQ-1225-${code}`, name,
    email: email || null, phone: phone || null, consent: true,
    photo_url: null, created_at: new Date().toISOString(),
  }
  guests.set(guest.id, guest)
  try {
    await saveGuest(guest)
  } catch (e) {
    console.warn(e.message)
    return res.status(502).json({ error: 'Could not save your registration. Please try again.' })
  }
  res.json({ id: guest.id, recruitId: guest.recruit_id, name })
})

app.post('/api/cutout', async (req, res) => {
  if (!REPLICATE) return res.json({ image: null })
  try {
    res.json({ image: await removeBackground(req.body.image) })
  } catch (e) {
    console.warn(e.message)
    res.json({ image: null })
  }
})

app.post('/api/save', async (req, res) => {
  const id = String(req.body.id || '')
  const base64 = String(req.body.image || '').split(',')[1]
  let guest = guests.get(id)
  // a hosted request can land on an instance that never saw the registration
  if (!guest && HOSTED && /^[0-9a-f-]{36}$/.test(id)) {
    if (!hasSupabase) guest = { id }
    else {
      const found = await supabase(`/rest/v1/${SB_TABLE}?id=eq.${id}&select=*`, { headers: {} })
        .then((r) => r.json()).catch(() => [])
      guest = found[0]
    }
  }
  if (!guest || !base64) return res.status(400).json({ error: 'Unknown guest or empty image' })
  const jpg = Buffer.from(base64, 'base64')
  const file = `${guest.id}.jpg`
  if (!HOSTED) await writeFile(path.join(photoDir, file), jpg)

  let url = null
  let where = 'none'
  if (hasSupabase) {
    try {
      await supabase(`/storage/v1/object/${SB_BUCKET}/${file}`, {
        method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: jpg,
      })
      url = `${SB_URL}/storage/v1/object/public/${SB_BUCKET}/${file}`
      where = 'cloud'
      guest.photo_url = url
      await saveGuest(guest).catch((e) => console.warn(e.message))
    } catch (e) {
      console.warn(e.message)
    }
  }
  const ip = !HOSTED && lanAddress()
  if (!url && ip) {
    url = `http://${ip}:${PORT}/s/${guest.id}`
    where = 'wifi'
  }
  // hosted: the QR opens the download page. A local booth with cloud storage has no public
  // address for that page, so its QR keeps pointing straight at the photo.
  if (HOSTED && where === 'cloud') url = `https://${req.get('host')}/s/${guest.id}`
  const qr = url ? await QRCode.toDataURL(url, { margin: 1, width: 480 }) : null
  res.json({ url, qr, where })
})

export default app

if (!HOSTED) app.listen(PORT, '0.0.0.0', () => {
  console.log(`Santa HQ Access Scan  ->  http://127.0.0.1:${PORT}`)
  console.log(`  Background removal : ${REPLICATE ? 'Replicate' : 'OFF (add REPLICATE_API_TOKEN to .env)'}`)
  console.log(`  Cloud storage      : ${hasSupabase ? 'Supabase' : 'OFF (add Supabase keys to .env)'}`)
})
