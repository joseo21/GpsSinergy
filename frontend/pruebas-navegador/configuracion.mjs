/*
 * CONFIGURACION (paquete 5 del rediseño, 11-11-2026): lo que cambio de
 * FUNCIONAMIENTO, que es lo que una captura no muestra.
 *
 *   Etiquetas  lista y detalle: elegir una muestra SUS activos, y el
 *              buscador del detalle filtra dentro de ellos.
 *   Avanzado   escribir NO guarda: marca «sin guardar», Guardar abre una
 *              REVISION con el antes y el despues, y «Volver» no escribe.
 *              Restablecer vuelve a fabrica sin guardar.
 *   Los dos    salir de la pantalla con cambios PREGUNTA; sin cambios no.
 *
 * La API va simulada (`datos.mjs`), y se cuentan las escrituras: ninguna
 * de estas acciones puede mandar un PUT hasta que se confirma.
 *
 *     SPEC=configuracion.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/configuracion"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 1000 } })
const p = await ctx.newPage()
const errores = []
const escrituras = []
p.on("pageerror", (e) => errores.push(String(e)))
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  if (q.method() !== "GET" && !/auth\//.test(q.url())) escrituras.push(`${q.method()} ${new URL(q.url()).pathname}`)
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
})

const abrir = async (seccion) => {
  await p.goto(`${BASE}/app/company-001/configuracion/${seccion}`, { waitUntil: "networkidle" })
  await p.waitForTimeout(1200)
}
const texto = () => p.innerText("body")

// ── ETIQUETAS: lista y detalle ──────────────────────────────────────
await abrir("etiquetas")
await p.locator("[data-prueba='etiqueta-detalle']").waitFor({ timeout: 15000 })
let detalle = await p.innerText("[data-prueba='etiqueta-detalle']")
assert.ok(detalle.includes("Contratistas"), "el detalle arranca en la primera de la lista (orden alfabético)")
await p.locator("[data-prueba='etiqueta-1']").click()
await p.waitForTimeout(200)
detalle = await p.innerText("[data-prueba='etiqueta-detalle']")
console.log(`etiquetas · detalle: ${detalle.replace(/\s+/g, " ").slice(0, 120)}`)
assert.ok(detalle.includes("Flota norte") && detalle.includes("Camión 1"),
  "elegir una muestra SUS activos")
assert.ok(!detalle.includes("Camión 2"), "y no los de otra")
await p.locator("[data-prueba='etiqueta-buscar-activo']").fill("zzz")
await p.waitForTimeout(200)
detalle = await p.innerText("[data-prueba='etiqueta-detalle']")
assert.ok(detalle.includes("coincide con la búsqueda"), "el buscador del detalle filtra y dice que no hay coincidencias")
await p.locator("[data-prueba='etiqueta-2']").click()
await p.waitForTimeout(200)
detalle = await p.innerText("[data-prueba='etiqueta-detalle']")
assert.ok(detalle.includes("Contratistas") && detalle.includes("todavía no tiene activos"),
  "elegir otra la muestra, y una sin activos lo dice")
await p.screenshot({ path: `${SALIDA}/etiquetas.png` })

// ── AVANZADO: escribir no guarda, Guardar revisa ────────────────────
await abrir("avanzado")
const estado = p.locator("[data-prueba='avanzado-estado']")
assert.equal((await estado.innerText()).trim(), "Sin cambios", "arranca sin cambios")
const campo = p.locator("input[type=number]").first()
await campo.fill("1.5")
await p.waitForTimeout(200)
assert.match(await estado.innerText(), /1 sin guardar/, "escribir marca «1 sin guardar»")
await p.locator("[data-prueba='avanzado-guardar']").click()
const revision = p.locator("[data-prueba='avanzado-revision']")
await revision.waitFor({ timeout: 5000 })
const r = await revision.innerText()
console.log(`avanzado · revision: ${r.replace(/\s+/g, " ").slice(0, 140)}`)
assert.ok(r.includes("0.5") && r.includes("1.5"), "la revision muestra el antes y el despues")
await p.screenshot({ path: `${SALIDA}/avanzado-revision.png` })
await revision.getByRole("button", { name: "Volver" }).click()
await p.waitForTimeout(200)
assert.deepEqual(escrituras, [], `hasta confirmar no se escribe nada: ${escrituras.join(", ")}`)
await p.locator("[data-prueba='avanzado-restablecer']").click()
await p.waitForTimeout(200)
assert.equal((await estado.innerText()).trim(), "Sin cambios", "Restablecer todo vuelve a fabrica, que es lo guardado")

// ── SALIR CON CAMBIOS PREGUNTA ──────────────────────────────────────
// UN solo registrador para toda la seccion: `p.once` mezclado con el
// rechazo automatico de Playwright termina con un dialogo atendido dos
// veces. `respuesta` decide que se contesta en cada fase.
const dialogos = []
let respuesta = "dismiss"
p.on("dialog", (d) => { dialogos.push(d.message()); (respuesta === "accept" ? d.accept() : d.dismiss()).catch(() => {}) })

await campo.fill("2")
await p.locator("[data-prueba='configuracion-limites']").click()
await p.waitForTimeout(800)
console.log(`avanzado · al salir con cambios: «${dialogos.at(-1) || "nada"}»`)
assert.equal(dialogos.length, 1, "salir con cambios pregunta UNA vez")
assert.match(dialogos[0], /sin guardar/, "y dice que hay cambios sin guardar")
assert.ok(new URL(p.url()).pathname.endsWith("/avanzado"), "y si no se acepta, se queda")

await p.locator("[data-prueba='avanzado-restablecer']").click()
await p.waitForTimeout(200)
respuesta = "accept"
await p.locator("[data-prueba='configuracion-limites']").click()
await p.waitForTimeout(1000)
assert.equal(dialogos.length, 1, "sin cambios, salir no pregunta")
assert.ok(new URL(p.url()).pathname.endsWith("/limites"), "y se va")

// ── LIMITES: tambien pregunta ───────────────────────────────────────
await p.locator("[data-prueba='limite-campo']").fill("77")
await p.locator("[data-prueba='configuracion-etiquetas']").click()
await p.waitForTimeout(1000)
assert.equal(dialogos.length, 2, "Límites también pregunta antes de descartar")
assert.match(dialogos[1], /sin guardar/, "con su texto")
assert.deepEqual(escrituras, [], `y nada se escribio sin confirmar: ${escrituras.join(", ")}`)

await nav.close()
assert.deepEqual(errores, [], `sin errores de pagina: ${errores.join(" | ")}`)
console.log("\n  OK: Etiquetas en lista y detalle; Avanzado revisa antes de guardar; salir con cambios pregunta y sin cambios no")
