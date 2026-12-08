// Background music, looping at 20 % volume. The kiosk browser allows it to start at once;
// in a normal tab it starts on the first touch or key press.
;(() => {
  const music = new Audio('music.mp3')
  music.loop = true
  music.volume = 0.2
  const play = () => music.paused && music.play().catch(() => {})
  play()
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, play, true)
})()
