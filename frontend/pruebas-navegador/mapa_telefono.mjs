/*
 * LOS CONTADORES DEL MAPA NO TAPAN NADA, en el telefono y en escritorio.
 *
 * En el telefono el mapa queda de ~300 px de alto y la columna de seis
 * contadores mide 318: le subia encima al boton de herramientas del
 * mapa (visto en la captura del 10-11-2026). Ahora `TopStatsBar` pasa a
 * FILA cuando el MAPA es bajo --un `@container` sobre el alto del mapa,
 * no una media query-- y esto mide la geometria, que es lo unico que lo
 * dice: la clase puede estar escrita y no aplicarse.
 *
 * Exige, a 390 y a 1.440 px:
 *   - que ningun contador se cruce con el boton de herramientas ni con
 *     el zoom de Leaflet;
 *   - que los siete (seis hasta el 11-12-2026) queden DENTRO del mapa;
 *   - fila cuando el mapa es bajo (el telefono acostado) y columna
 *     cuando entra, para que una regla que pasara todo a fila no pase
 *     igual;
 *   - que en el telefono el mapa tenga al menos 300 px de alto: hasta
 *     el 10-11-2026 quedaba de 136, debajo de la paginacion de la lista.
 *
 *     SPEC=mapa_telefono.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mapa-telefono"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const errores = []

const medir = async (p) =>
  p.evaluate(() => {
    const caja = (el) => {
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, d: r.right, a: r.bottom }
    }
    const contadores = [...document.querySelectorAll("[data-prueba^='contador-']")].map(caja)
    const mapa = document.querySelector("[data-prueba='herramientas-mapa']").closest("section")
    return {
      contadores,
      herramientas: caja(document.querySelector("[data-prueba='herramientas-mapa']")),
      zoom: caja(document.querySelector(".leaflet-control-zoom")),
      mapa: caja(mapa),
    }
  })

const cruza = (a, b) => a.x < b.d && b.x < a.d && a.y < b.a && b.y < a.a
const adentro = (a, m) => a.x >= m.x && a.d <= m.d && a.y >= m.y && a.a <= m.a

/*
 * El telefono PARADO deja el mapa en 62svh (~500 px): ahi entra la
 * columna. ACOSTADO el mapa queda en su piso de 320 px y es donde la
 * columna tapaba el boton: ahi tiene que ser fila. Los dos casos hacen
 * falta, o una regla que pasara todo a fila pasaria igual.
 */
for (const [nombre, ancho, alto, forma] of [
  ["telefono", 390, 844, "columna"],
  ["telefono-acostado", 844, 390, "fila"],
  ["escritorio", 1440, 900, "columna"],
]) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } })
  const p = await ctx.newPage()
  p.on("pageerror", (e) => errores.push(`${nombre}: ${e}`))
  await ctx.route("**/*", async (r) =>
    r.request().url().startsWith(BASE) ? r.continue() : r.abort())
  await ctx.route("**/api/**", async (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(para(r.request().url(), r.request().postData())),
    }))

  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
  await p.waitForTimeout(2000)
  // Hasta el FINAL del mapa: con `scrollIntoViewIfNeeded` sobre el boton
  // se frena apenas asoma, y la captura no muestra los contadores.
  await p.evaluate(() =>
    document
      .querySelector("[data-prueba='herramientas-mapa']")
      .closest("section")
      .scrollIntoView({ block: "end" }),
  )
  await p.waitForTimeout(400)

  const g = await medir(p)
  await p.screenshot({ path: `${SALIDA}/${nombre}.png`, fullPage: true })

  console.log(
    `${nombre}: mapa ${Math.round(g.mapa.d - g.mapa.x)}x${Math.round(g.mapa.a - g.mapa.y)} px, ` +
      `${g.contadores.length} contadores`,
  )

  if (ancho < 1280) {
    assert.ok(g.mapa.a - g.mapa.y >= 300, `${nombre}: el mapa mide al menos 300 px de alto`)
  }
  assert.equal(g.contadores.length, 6, `${nombre}: estan los seis contadores (con «Nunca» y sin «Alertas», 30-12-2026)`)
  g.contadores.forEach((c, i) => {
    assert.ok(!cruza(c, g.herramientas), `${nombre}: el contador ${i + 1} tapa el boton de herramientas`)
    assert.ok(!cruza(c, g.zoom), `${nombre}: el contador ${i + 1} tapa el zoom`)
    assert.ok(adentro(c, g.mapa), `${nombre}: el contador ${i + 1} queda fuera del mapa`)
  })

  const ys = new Set(g.contadores.map((c) => Math.round(c.y)))
  const xs = new Set(g.contadores.map((c) => Math.round(c.x)))
  if (forma === "fila") assert.equal(ys.size, 1, `${nombre}: los contadores van en fila`)
  else assert.equal(xs.size, 1, `${nombre}: los contadores van en columna`)

  await ctx.close()
}

await nav.close()
assert.deepEqual(errores, [], `sin errores de pagina: ${errores.join(" | ")}`)
console.log("\n  OK: los contadores no tapan el boton del mapa ni el zoom, fila con el mapa bajo y columna cuando entra, y el mapa del telefono con alto de mapa")
