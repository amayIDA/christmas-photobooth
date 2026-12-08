// Copies the fonts into public/ so Vercel can serve them as static files
import { cpSync } from 'node:fs'

for (const font of ['cinzel', 'lobster', 'montserrat']) {
  const from = `node_modules/@fontsource/${font}`, to = `public/fonts/${font}`
  cpSync(`${from}/files`, `${to}/files`, { recursive: true })
  for (const weight of font === 'montserrat' ? [500, 700] : font === 'cinzel' ? [700] : [400]) {
    cpSync(`${from}/${weight}.css`, `${to}/${weight}.css`)
  }
}
