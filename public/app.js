import { drawPass } from './pass.js'
import { reward, cancelReward } from './reward.js'

const $ = (s) => document.querySelector(s)
const video = $('#video'), form = $('#form')
let guest = null, stream = null, session = 0, idle
let facing = 'user', cameraRequest = 0, passFile = null

// a hosted booth with BOOTH_KEY set is opened once as /?key=..., then remembered on this device
const keyInLink = new URLSearchParams(location.search).get('key')
if (keyInLink) localStorage.setItem('boothKey', keyInLink)

document.body.dataset.screen = 'attract'

function show(id) {
  document.body.dataset.screen = id
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id))
  if (id !== 'camera') stopCamera()
  if (id !== 'result') cancelReward()
  armIdle()
}

function reset() {
  session++ // abandons any countdown or scan still running
  guest = null; facing = 'user'; passFile = null; form.reset(); $('#formError').textContent = ''; $('#count').textContent = ''
  $('#pass').removeAttribute('src'); $('#printImage').removeAttribute('src'); $('#shot').removeAttribute('src')
  show('attract')
}

// never leave one guest's details on screen for the next one
function armIdle() {
  clearTimeout(idle)
  if ($('#attract').classList.contains('active') || $('#scanning').classList.contains('active')) return
  idle = setTimeout(reset, 90000)
}
addEventListener('pointerdown', armIdle)
addEventListener('keydown', armIdle)
addEventListener('contextmenu', (e) => e.preventDefault())

async function api(route, body) {
  const r = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-booth-key': localStorage.getItem('boothKey') || '' }, body: JSON.stringify(body) })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error || 'Something went wrong')
  return data
}

const loadImage = (src) => new Promise((ok, fail) => {
  const img = new Image()
  img.onload = () => ok(img); img.onerror = fail; img.src = src
})

async function startCamera() {
  show('camera')
  const mine = session, request = ++cameraRequest
  const stale = () => mine !== session || request !== cameraRequest || !$('#camera').classList.contains('active')
  $('#camError').textContent = ''; $('#count').textContent = ''; $('#shoot').disabled = true; $('#flip').disabled = true
  stopCamera() // iPad allows one live camera at a time, so release it before asking for the other
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: { ideal: facing } }, audio: false })
    if (stale()) return s.getTracks().forEach((t) => t.stop())
    stream = s; video.srcObject = s
    // mirror only a selfie view; a rear camera must read the right way round
    const rear = s.getVideoTracks()[0].getSettings().facingMode === 'environment'
    document.body.classList.toggle('rear', rear)
    $('#flipText').textContent = rear ? 'Front camera' : 'Rear camera'
    $('#flip').setAttribute('aria-label', rear ? 'Switch to front camera' : 'Switch to rear camera')
    await video.play()
    const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
    if (stale()) return
    $('#flip').hidden = cameras.length < 2
    $('#shoot').disabled = false; $('#flip').disabled = false
  } catch {
    if (stale()) return
    $('#flip').disabled = false
    $('#camError').textContent = 'Camera not available. Allow camera access for this site, then press Cancel and try again.'
  }
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null; video.srcObject = null
}

function grabFrame() {
  const vw = video.videoWidth, vh = video.videoHeight
  const w = Math.min(vw, vh * 0.75), h = w / 0.75
  const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 })
  c.getContext('2d').drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, 900, 1200)
  return c.toDataURL('image/jpeg', 0.9)
}

async function scan() {
  const mine = session
  const request = cameraRequest
  $('#shoot').disabled = true; $('#flip').disabled = true
  for (const n of [3, 2, 1]) {
    $('#count').textContent = n
    await new Promise((ok) => setTimeout(ok, 900))
    if (mine !== session || request !== cameraRequest) return
  }
  $('#count').textContent = ''
  const shot = grabFrame()
  $('#shot').src = shot
  show('scanning')

  const lines = ['Checking the Nice List', 'Syncing with the sleigh', 'Calibrating elf sensors', 'Setting your access level']
  let i = 0
  const ticker = setInterval(() => ($('#scanText').textContent = lines[++i % lines.length]), 1400)
  try {
    const [cut] = await Promise.all([
      api('/api/cutout', { image: shot }).catch(() => ({ image: null })),
      new Promise((ok) => setTimeout(ok, 2500)),
    ])
    const photo = await loadImage(shot)
    const cutout = cut.image ? await loadImage(cut.image).catch(() => null) : null
    if (mine !== session) return
    const statuses = ['NICE', 'VERY NICE', 'SUPER NICE']
    const pass = await drawPass({ photo, cutout, name: guest.name, recruitId: guest.recruitId, status: statuses[Math.floor(Math.random() * statuses.length)] })
    if (mine !== session) return
    const jpg = pass.toDataURL('image/jpeg', 0.92)
    $('#pass').src = jpg; $('#printImage').src = jpg
    // built ahead of the tap: Safari only opens the share sheet straight from a touch
    const blob = await new Promise((ok) => pass.toBlob(ok, 'image/jpeg', 0.92))
    if (mine !== session) return
    passFile = new File([blob], 'santa-hq-pass.jpg', { type: 'image/jpeg' })
    $('#share').hidden = !navigator.canShare?.({ files: [passFile] })
    $('#qr').removeAttribute('src'); $('#qrText').textContent = 'Preparing your QR code…'
    show('result')
    reward({ title: 'Access Granted!', sub: `Welcome to Santa HQ, ${guest.name}`, icon: Object.assign(new Image(), { src: 'bell.png' }) })
    const saved = await api('/api/save', { id: guest.id, image: jpg }).catch(() => ({}))
    if (mine !== session) return
    if (saved.qr) $('#qr').src = saved.qr
    $('#qrText').textContent = saved.where === 'cloud' ? 'Scan to save your pass to your phone'
      : saved.where === 'wifi' ? 'Join the booth Wi-Fi, then scan to save your pass'
        : 'QR code unavailable. Please save or print your pass.'
  } catch (e) {
    console.error(e)
    if (mine === session) startCamera().then(() => ($('#camError').textContent = 'Scan failed. Please try again.'))
  } finally {
    clearInterval(ticker)
  }
}

document.addEventListener('click', (e) => {
  const to = e.target.closest('[data-go]')?.dataset.go
  if (to === 'attract') reset()
  else if (to) show(to)
})

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = new FormData(form)
  const body = { name: f.get('name').trim(), email: f.get('email').trim(), phone: f.get('phone').trim(), consent: f.has('consent') }
  const problem = !body.name ? 'Please enter the recruit name.'
    : !body.email && !body.phone ? 'Please enter an email or a mobile number.'
      : body.email && !form.elements.email.validity.valid ? 'That email does not look right.'
        : !body.consent ? 'Please tick the consent box.' : ''
  $('#formError').textContent = problem
  if (problem) return
  $('#continue').disabled = true
  const mine = session
  try {
    const registered = await api('/api/register', body)
    if (mine !== session) return
    guest = registered
    document.activeElement.blur()
    startCamera()
  } catch (err) {
    $('#formError').textContent = err.message
  } finally {
    $('#continue').disabled = false
  }
})

$('#shoot').addEventListener('click', scan)
$('#flip').addEventListener('click', () => {
  facing = document.body.classList.contains('rear') ? 'user' : 'environment'
  startCamera()
})
$('#share').addEventListener('click', () => passFile && navigator.share({ files: [passFile] }).catch(() => {}))

// iPadOS freezes the camera when the booth is backgrounded or the screen sleeps
document.addEventListener('visibilitychange', () => {
  if (!$('#camera').classList.contains('active')) return
  if (document.hidden) { cameraRequest++; stopCamera() } else startCamera()
})
// put the page back after the on-screen keyboard has pushed it up
form.addEventListener('focusout', () => setTimeout(() => form.contains(document.activeElement) || scrollTo(0, 0), 100))
$('#retake').addEventListener('click', startCamera)
$('#done').addEventListener('click', reset)
$('#print').addEventListener('click', () => print())
