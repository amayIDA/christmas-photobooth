// Opening title card: the artwork swoops in over a sunburst, then an iris wipe reveals the app.
// Any key or tap skips it, and that press never reaches the game underneath.
;(() => {
  const el = document.createElement('div')
  el.id = 'splash'
  const stars = Array.from({ length: 18 }, (_, i) => `<b style="left:${(i * 61.8) % 96 + 2}%;top:${(i * 37.7) % 92 + 4}%;animation-delay:${(i % 9) * 0.17}s"></b>`).join('')
  el.innerHTML = `<div class="rays"></div>${stars}<p>✦ Santa HQ presents ✦</p><div class="logo"><img src="title.png" alt=""></div><div class="load"><i></i></div>`
  document.body.append(el)
  document.body.classList.add('splashing')

  let leaving = false
  function leave() {
    if (leaving) return
    leaving = true
    el.classList.add('out')
    document.body.classList.remove('splashing')
    setTimeout(() => el.remove(), 750)
  }
  const skip = (e) => {
    if (!el.isConnected) return
    e.preventDefault(); e.stopImmediatePropagation()
    leave()
  }
  addEventListener('keydown', skip, true)
  addEventListener('pointerdown', skip, true)
  setTimeout(leave, 3200)
})()
