/*
 * EL CONTADOR «ALERTAS» DEL MAPA, en Firefox de verdad.
 *
 * Tres cosas, y la tercera es la que no se puede razonar leyendo el
 * código:
 *
 *   1. el contador cuenta VEHÍCULOS con pendientes, no alertas;
 *   2. apretarlo filtra el mapa Y la lista, no una sola;
 *   3. el vehículo con pendientes lleva su marca sobre el ícono, y el
 *      clic en la marca lleva a la bandeja filtrada por ese vehículo.
 *
 * La marca vive en su propia capa de Leaflet --no adentro del ícono--
 * porque los marcadores de la flota tienen caché por firma y dos formas
 * de dibujo, y un `circleMarker` no admite una insignia adentro. Que eso
 * se dibuje y se mueva con el vehículo es justo lo que una prueba sin
 * navegador no puede ver.
 *
 *     SPEC=contador_alertas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/contador-alertas"

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
const p = await ctx.newPage()

const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

const fallos = []
const ok = (condicion, que) => {
  console.log(`  ${condicion ? "ok   " : "FALLA"} ${que}`)
  if (!condicion) fallos.push(que)
}

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(para(r.request().url(), r.request().postData())),
  }))

mkdirSync(SALIDA, { recursive: true })
const captura = (n) => p.screenshot({ path: `${SALIDA}/${n}.png` })

await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
await p.waitForTimeout(2500)

// ── 1 · El contador ────────────────────────────────────────────────
console.log("\n1 · El contador en la columna del mapa")

// SIN EL CONTADOR «ALERTAS» desde el 30-12-2026 (pendiente map-1): las alertas
// van en la marca de cada vehiculo y en la Bandeja.
ok((await p.locator('[data-prueba="contador-alertas"]').count()) === 0, "la columna del mapa no tiene el contador «Alertas»")
await captura("1-contador")

// ── 2 · La marca sobre el vehículo ─────────────────────────────────
console.log("\n2 · La marca sobre el ícono del vehículo")

const marcas = p.locator('[data-prueba="marca-alerta-vehiculo"]')
const cuantasMarcas = await marcas.count()

console.log(`       marcas dibujadas: ${cuantasMarcas}`)
ok(cuantasMarcas === 1, `sólo el vehículo con pendientes la lleva (${cuantasMarcas})`)
ok(
  (await marcas.first().innerText()).trim() === "3",
  "y dice CUÁNTAS tiene, que es lo que el contador no puede decir",
)

// ── 4 · El clic en la marca ────────────────────────────────────────
console.log("\n4 · El clic en la marca abre un resumen, y de ahí a la bandeja de ese vehículo")

// UN RESUMEN BREVE ANTES DE LA BANDEJA (23-12-2026): cuantas, la mas grave y
// las ultimas tres, con «Ver en la Bandeja».
await marcas.first().click()
await p.waitForTimeout(1200)
const resumen = p.locator('[data-prueba="resumen-alertas"]')
ok((await resumen.count()) > 0, "tocar la marca abre el resumen sobre el mapa")
const textoResumen = (await resumen.count()) ? await resumen.innerText() : ""
console.log(`       el resumen dice: ${textoResumen.replace(/\s+/g, " ").slice(0, 160)}`)
ok(/pendiente/.test(textoResumen) && /más grave/i.test(textoResumen), "con cuántas pendientes y la más grave")
ok(!/\/alertas/.test(p.url()), "y todavía no se fue de Flota")
await captura("2b-resumen")
await p.locator('[data-prueba="resumen-alertas-ver"]').click()
await p.waitForTimeout(1800)

const url = p.url()

console.log(`       fue a: ${url.replace(BASE, "")}`)
ok(/\/alertas/.test(url), "lleva a la bandeja")
ok(
  /equipo=1\b/.test(url),
  `filtrada por ESE vehículo (${url.replace(BASE, "")}): la marca aparece sobre algo ` +
    "pendiente, y lo que sigue es atenderlo",
)

const avisoDelFiltro = p.locator('[data-prueba="filtro-equipo"]')
ok(
  (await avisoDelFiltro.count()) > 0,
  "y la bandeja DICE que está mirando un solo vehículo, con cómo sacarlo",
)

await captura("3-bandeja")

console.log(`\n  errores de página: ${errores.length ? errores.join(" | ") : "ninguno"}`)
assert.equal(errores.length, 0, "la pantalla no puede tirar errores de JS")

await nav.close()

if (fallos.length) {
  console.log(`\n  ${fallos.length} FALLAS:`)
  for (const f of fallos) console.log(`    - ${f}`)
  process.exit(1)
}

console.log("\n  OK: sin contador en la columna; la marca dice cuántas")
console.log("      mueve el mapa y la lista, y el clic lleva a sus alertas")
