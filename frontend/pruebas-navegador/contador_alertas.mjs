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

const contador = p.locator('[data-prueba="contador-alertas"]')
ok((await contador.count()) > 0, "el contador «Alertas» está en la columna")

const texto = await contador.innerText()

console.log(`       dice: ${texto.replace(/\s+/g, " ")}`)
ok(
  /\b1\b/.test(texto),
  `cuenta 1 VEHÍCULO con pendientes y no las 3 alertas que tiene (dijo «${texto.replace(/\s+/g, " ")}»)`,
)
ok(/alertas/i.test(texto), "y se llama Alertas")

/*
 * VA AL FINAL DE LA COLUMNA, no entre los estados: los otros cinco son
 * el estado del equipo y son excluyentes entre sí, y «con alertas» no lo
 * es -- un vehículo con alerta está además en ruta o detenido.
 */
const orden = await p.evaluate(() =>
  [...document.querySelectorAll("[data-prueba^='contador-']")].map((b) =>
    b.getAttribute("data-prueba"),
  ),
)

console.log(`       orden: ${orden.join(" · ")}`)
ok(
  orden[orden.length - 1] === "contador-alertas",
  "y es el último: los cinco estados siguen juntos y sumando la flota",
)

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

// ── 3 · El filtro ──────────────────────────────────────────────────
console.log("\n3 · Apretar el contador filtra el mapa y la lista")

const filasAntes = await p.evaluate(
  () => document.querySelectorAll("tbody tr[data-activo-id]").length,
)

await contador.click()
await p.waitForTimeout(1500)

ok(
  (await contador.getAttribute("aria-pressed")) === "true" ||
    (await contador.evaluate((b) => b.className.includes("FF6600"))),
  "el contador queda marcado como activo",
)

const filasDespues = await p.evaluate(
  () => document.querySelectorAll("tbody tr[data-activo-id]").length,
)

console.log(`       filas de la lista: ${filasAntes} -> ${filasDespues}`)
ok(
  filasDespues > 0 && filasDespues < filasAntes,
  `la lista queda con los que tienen alertas (${filasDespues} de ${filasAntes})`,
)

await captura("2-filtrado")

// Apretar el activo lo apaga, como el resto de los filtros.
await contador.click()
await p.waitForTimeout(1200)

const filasVuelta = await p.evaluate(
  () => document.querySelectorAll("tbody tr[data-activo-id]").length,
)

ok(filasVuelta === filasAntes, `y apretarlo de nuevo lo apaga (${filasVuelta})`)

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

console.log("\n  OK: el contador cuenta vehículos, la marca dice cuántas, el filtro")
console.log("      mueve el mapa y la lista, y el clic lleva a sus alertas")
