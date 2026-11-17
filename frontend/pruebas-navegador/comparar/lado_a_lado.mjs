/*
 * Pone cada par --la suya a la izquierda, la nuestra a la derecha-- en
 * una sola imagen, dibujada por Firefox: así no hace falta ImageMagick en
 * la máquina, y el rótulo de cada mitad no se puede confundir.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs"
import { firefox } from "playwright"

import { pantallas } from "/comparar/capturar.mjs"

const DIR = "/salida"
mkdirSync(`${DIR}/lado-a-lado`, { recursive: true })
const nav = await firefox.launch()
const p = await nav.newPage({ viewport: { width: 1600, height: 900 } })
const b64 = (f) => `data:image/png;base64,${readFileSync(f).toString("base64")}`
let n = 0
for (const medida of Object.keys(pantallas.medidas)) {
  for (const x of pantallas.pantallas) {
    const suya = `${DIR}/suya/${medida}-${x.clave}.png`
    const nuestra = `${DIR}/nuestra/${medida}-${x.clave}.png`
    if (!existsSync(suya) || !existsSync(nuestra)) continue
    const ancho = medida === "movil" ? 390 : 1440
    await p.setViewportSize({ width: ancho * 2 + 60, height: 900 })
    await p.setContent(`<body style="margin:0;background:#e9edf3;font:600 15px system-ui;color:#172033">
      <div style="padding:10px 20px">${x.nombre} · ${medida}</div>
      <div style="display:flex;gap:20px;padding:0 20px 20px">
        <figure style="margin:0"><figcaption style="padding:4px 0">Sebastián</figcaption>
          <img src="${b64(suya)}" style="width:${ancho}px;display:block;border:1px solid #c5cedb"></figure>
        <figure style="margin:0"><figcaption style="padding:4px 0">Nuestra</figcaption>
          <img src="${b64(nuestra)}" style="width:${ancho}px;display:block;border:1px solid #c5cedb"></figure>
      </div></body>`)
    await p.screenshot({ path: `${DIR}/lado-a-lado/${medida}-${x.clave}.png`, fullPage: true })
    n += 1
  }
}
await nav.close()
console.log(`lado a lado: ${n} pares`)
