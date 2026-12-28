/*
 * MANTENCIONES, ETAPA 3 (20-11-2026): sus pantallas de TIPOS y PLANES
 * guardando en la API.
 *
 * Contra una API simulada CON ESTADO que anota cada escritura, se exige que
 * lo que su pantalla hace llegue a la API con la forma correcta:
 *
 *   tipos   uno de fabrica solo ofrece «Crear copia para mi empresa» (y la
 *           copia lo reemplaza); uno de la empresa se renombra con su version
 *   planes  editar manda SOLO lo que cambio y la version que se vio; si otra
 *           persona lo cambio (409) la pantalla lo dice y conserva el borrador;
 *           borrar manda el DELETE
 *   OT      se prueban aparte (mantenciones_ordenes.mjs, etapa 4)
 *
 *     SPEC=mantenciones_tipos_planes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones-tipos-planes"
mkdirSync(SALIDA, { recursive: true })

const estado = {
  tipos: [
    { id: "cambio-aceite", name: "Cambio de aceite y filtros", criterion: "odometro", interval: 10000, warning: 1000, companyId: null, system: true, version: 1, copyOf: null, customOrder: 1 },
    { id: "t1-correa", name: "Correa", criterion: "horometro", interval: null, warning: null, companyId: "company-001", system: false, version: 1, copyOf: null, customOrder: 2 },
  ],
  planes: [
    { id: "71", assetId: "asset-1", assetName: "BHVR49 - 25 - TF", assetPatente: "", typeId: "cambio-aceite", name: "Cambio de aceite y filtros",
      criterion: "odometro", interval: 10000, warning: 1000, baseValue: 150000, baseDate: "2026-10-01T15:00:00+00:00", baseManual: false,
      notes: "", readingOrigin: "equipo", planReading: 155000, cycle: 1, version: 4, status: "al-dia" },
  ],
}
const escrituras = []
let conflictoEnElProximoPatch = false

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
// La puerta de salida avisa con «[ids]» cuando corrige un id con prefijo:
// ninguna escritura de Mantenciones tiene que necesitarlo.
const avisosDeIds = []
p.on("console", (m) => { if (m.text().includes("[ids]")) avisosDeIds.push(m.text()) })
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const ruta = new URL(q.url()).pathname
  const metodo = q.method()
  const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
  const cuerpo = () => JSON.parse(q.postData() || "{}")
  if (metodo !== "GET" && !/auth\//.test(ruta)) escrituras.push({ metodo, ruta, cuerpo: q.postData() ? cuerpo() : null })

  if (ruta === "/api/assets") {
    return json(para(q.url(), q.postData()).map((a) => ({ ...a, id: `asset-${a.id}`, dbId: Number(a.id), applicationId: "app-001",
      vehiculo: a.id === "1" ? "BHVR49 - 25 - TF" : "863719067362203", patente: null, assetType: "truck" })))
  }
  if (ruta === "/api/maintenance-plan-types" && metodo === "GET") {
    const copiados = new Set(estado.tipos.map((t) => t.copyOf).filter(Boolean))
    return json(estado.tipos.filter((t) => !copiados.has(t.id)))
  }
  if (/\/api\/maintenance-plan-types\/[^/]+\/copia$/.test(ruta)) {
    const de = estado.tipos.find((t) => t.id === ruta.split("/")[3])
    const copia = { ...de, id: `t1-${de.id}`, companyId: "company-001", system: false, copyOf: de.id, version: 1 }
    estado.tipos.push(copia)
    return json(copia, 201)
  }
  if (ruta === "/api/maintenance-plan-types" && metodo === "POST") {
    const c = cuerpo()
    const nuevo = { id: `t1-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: c.name, criterion: c.criterion,
      interval: null, warning: null, companyId: "company-001", system: false, version: 1, copyOf: null, customOrder: null }
    estado.tipos.push(nuevo)
    return json(nuevo, 201)
  }
  if (ruta === "/api/maintenance-plans" && metodo === "POST") {
    const c = cuerpo()
    const ya = estado.planes.find((x) => x.clientKey && x.clientKey === c.clientKey)
    if (ya) return json(ya)
    const nuevo = { ...c, id: String(100 + estado.planes.length), assetName: "BHVR49 - 25 - TF", assetPatente: "",
      readingOrigin: c.criterion === "fecha" ? "fecha" : "equipo", planReading: c.criterion === "fecha" ? null : 155000,
      cycle: 1, version: 1, status: "al-dia" }
    estado.planes.push(nuevo)
    return json(nuevo, 201)
  }
  const tipoMatch = ruta.match(/^\/api\/maintenance-plan-types\/([^/]+)$/)
  if (tipoMatch && metodo === "PATCH") {
    const t = estado.tipos.find((x) => x.id === tipoMatch[1])
    Object.assign(t, { name: cuerpo().name ?? t.name, version: t.version + 1 })
    return json(t)
  }
  if (ruta === "/api/maintenance-plans" && metodo === "GET") return json(estado.planes)
  const planMatch = ruta.match(/^\/api\/maintenance-plans\/([^/]+)$/)
  if (planMatch && metodo === "PATCH") {
    if (conflictoEnElProximoPatch) {
      conflictoEnElProximoPatch = false
      return json({ detail: "Otra persona cambió este plan mientras lo editabas. Recarga para ver la última versión; tu cambio no se guardó." }, 409)
    }
    const pl = estado.planes.find((x) => x.id === planMatch[1])
    const c = cuerpo()
    for (const [k, v] of Object.entries(c)) if (k !== "version") pl[k] = v
    pl.version += 1
    return json(pl)
  }
  if (planMatch && metodo === "DELETE") {
    estado.planes = estado.planes.filter((x) => x.id !== planMatch[1])
    return r.fulfill({ status: 204, body: "" })
  }
  if (ruta === "/api/maintenance-work-orders") return json([])
  return json(para(q.url(), q.postData()))
})

const ir = async (url) => {
  const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(1500)
}
const captura = (n) => p.screenshot({ path: `${SALIDA}/${n}.png` })
const ultimas = (n) => escrituras.slice(-n)

await ir("/app/company-001/mantenciones")
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })

// ── 1 · Sin ordenes todavia ────────────────────────────────────────
const textos = await p.evaluate(() => [...document.querySelectorAll("main button")].filter((b) => b.offsetParent).map((b) => b.innerText.trim()))
assert.ok(textos.some((t) => /Tipos de mantención/.test(t)), "se ofrecen los tipos")
assert.ok(textos.some((t) => /Nuevo plan de mantención/.test(t)), "y el plan nuevo")
// Las OT (etapa 4) se crean desde «Ver planes»: las prueba mantenciones_ordenes.mjs.
assert.ok(!textos.some((t) => /^(Crear OT|Nueva OT|Programar)/.test(t)), "la barra no crea OT: eso es desde el plan")

// ── 2 · Tipos: fabrica se copia, la empresa se renombra ────────────
await p.getByRole("button", { name: /Tipos de mantención/ }).click()
await p.waitForTimeout(700)
await captura("1-catalogo")
const fila = (nombre) => p.locator(".maintenance-types-row", { hasText: nombre }).first()
await fila("Cambio de aceite y filtros").locator(".maintenance-type-menu-trigger").click()
const menuFabrica = (await p.locator(".maintenance-type-menu").innerText()).replace(/\s+/g, " ")
console.log(`  menu de un tipo de fabrica: ${menuFabrica}`)
assert.doesNotMatch(menuFabrica, /Editar|Eliminar/, "un tipo de fabrica no se edita ni se borra")
assert.match(menuFabrica, /Editable en tu empresa; el original no cambia/, "y dice que hace «Crear copia para mi empresa» (28-12-2026)")
await p.getByRole("button", { name: /Crear copia para mi empresa/ }).click()
await p.waitForTimeout(1200)
assert.deepEqual(ultimas(1).map((e) => [e.metodo, e.ruta]), [["POST", "/api/maintenance-plan-types/cambio-aceite/copia"]], "la copia va a la API")
assert.equal(ultimas(1)[0].cuerpo.companyId, "company-001")
await captura("2-copiado")
assert.match(await fila("Cambio de aceite y filtros").innerText(), /Personalizado/, "la copia reemplaza al de fabrica, y es de la empresa")

await fila("Correa").locator(".maintenance-type-menu-trigger").click()
await p.locator(".maintenance-type-menu").getByRole("button", { name: /Editar/ }).click()
await p.waitForTimeout(400)
const campo = p.locator(".maintenance-types-new-row input[placeholder='Nombre del tipo']")
await campo.fill("Correa de distribucion")
await p.locator(".maintenance-types-new-row button[title='Guardar']").click()
await p.waitForTimeout(1200)
await captura("3-renombrado")
const renombre = escrituras.find((e) => e.metodo === "PATCH" && e.ruta === "/api/maintenance-plan-types/t1-correa")
console.log(`  renombrar: ${JSON.stringify(renombre)}`)
assert.ok(renombre && renombre.cuerpo.name === "Correa de distribucion" && renombre.cuerpo.version === 1, "renombrar manda el nombre y la version")

// Un tipo NUEVO desde su catalogo.
await p.locator(".maintenance-type-new-button").click()
await p.waitForTimeout(400)
await p.locator(".maintenance-types-new-row input[placeholder='Nombre del tipo']").fill("Engrase general")
await p.locator(".maintenance-types-new-row select").selectOption("Fecha/Hora")
await p.locator(".maintenance-types-new-row button[title='Guardar']").click()
await p.waitForTimeout(1200)
await captura("3b-tipo-nuevo")
const tipoNuevo = escrituras.find((e) => e.metodo === "POST" && e.ruta === "/api/maintenance-plan-types")
console.log(`  tipo nuevo: ${JSON.stringify(tipoNuevo)}`)
assert.deepEqual(tipoNuevo?.cuerpo, { companyId: "company-001", name: "Engrase general", criterion: "fecha" }, "un tipo nuevo es un nombre y un criterio")
assert.match(await fila("Engrase general").innerText(), /Personalizado/, "y queda en la lista como de la empresa")
await p.keyboard.press("Escape")
await p.waitForTimeout(400)

// ── 3 · Planes: editar con version, el 409, borrar ─────────────────
await ir("/app/company-001/mantenciones")
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
// Despues de guardar los planes quedan desplegados («Ocultar planes»).
const abrirPlanes = async () => {
  if (await p.locator("button.fleet-plan-edit").first().isVisible().catch(() => false)) return
  await p.locator("tr", { hasText: "BHVR49 - 25 - TF" }).getByRole("button", { name: /Ver planes/ }).first().click()
  await p.waitForTimeout(600)
}
const editarPlan = async (aviso) => {
  await abrirPlanes()
  await p.locator("button.fleet-plan-edit").first().click()
  await p.waitForTimeout(900)
  await captura(`4-editar-${aviso}`)
  const avisoCampo = p.locator('[data-prueba="plan-aviso"]:visible').last()
  await avisoCampo.fill(String(aviso))
  await p.getByRole("button", { name: /^Guardar cambios$/ }).last().click()
  await p.waitForTimeout(1500)
}
await editarPlan(1500)
const edicion = escrituras.filter((e) => e.metodo === "PATCH" && e.ruta === "/api/maintenance-plans/71").at(-1)
console.log(`  editar: ${JSON.stringify(edicion)}`)
assert.ok(edicion, "editar el plan llega a la API")
assert.deepEqual(edicion.cuerpo, { warning: 1500, version: 4 }, "SOLO lo que cambio, y la version que se vio")
await captura("5-editado")

conflictoEnElProximoPatch = true
await p.keyboard.press("Escape")
await editarPlan(1700)
const aviso = await p.innerText("body")
await captura("6-conflicto")
assert.match(aviso, /Otra persona cambió este plan/, "el 409 se dice con el motivo de la API")
assert.match(aviso, /borrador se conserva/, "y el borrador se conserva")
assert.equal(await p.locator('[data-prueba="plan-aviso"]:visible').last().inputValue(), "1.700", "con lo que se habia escrito, en formato chileno")
await p.locator(".maintenance-action-modal").getByRole("button", { name: /^Cancelar$/ }).last().click()
// El borrador tiene cambios sin guardar: Cancelar pregunta (tanda 5).
await p.locator('[data-prueba="descartar-cambios"]').click()
await p.waitForTimeout(400)
assert.equal(await p.locator(".maintenance-action-modal").count(), 0, "descartado, el cuadro se cierra")

await abrirPlanes()
await p.locator("button.fleet-plan-delete").first().click()
await p.waitForTimeout(700)
await captura("7-borrar")
await p.getByRole("button", { name: /^Eliminar mantencion$/i }).last().click()
await p.waitForTimeout(1500)
const borrado = escrituras.find((e) => e.metodo === "DELETE" && e.ruta === "/api/maintenance-plans/71")
assert.ok(borrado, "borrar el plan manda el DELETE")
assert.doesNotMatch(await p.innerText("main"), /Cambio de aceite y filtros\s+160\.000/, "y ya no esta en la lista")

// ── 4 · Un plan NUEVO desde su asistente ───────────────────────────
// Con el tipo recien creado: su id lo resuelve el guardado por nombre.
await p.getByRole("button", { name: /Nuevo plan de mantención/ }).click()
await p.waitForTimeout(800)
const asistente = p.locator(".maintenance-action-modal")
await asistente.locator(".maintenance-create-picker select").first().selectOption("asset-2")
await p.waitForTimeout(400)
await asistente.locator(".maintenance-create-types button", { hasText: "Engrase general" }).click()
await p.waitForTimeout(700)
await asistente.getByRole("button", { name: /^Configurar/ }).click()
await p.waitForTimeout(700)
await captura("8-plan-nuevo")
const fechas = asistente.locator("input[data-campo-fecha]:visible")
console.log(`  campos de fecha visibles: ${await fechas.count()}`)
await fechas.nth(0).fill("2026-11-01")
await fechas.nth(1).fill("2027-05-01")
await asistente.locator('[data-prueba="plan-aviso"]').fill("15")
await captura("9-plan-nuevo-lleno")
await p.keyboard.press("Tab")
await p.waitForTimeout(300)
const guardar = asistente.getByRole("button", { name: /^Guardar plan$/ })
console.log(`  «Guardar plan» habilitado: ${await guardar.isEnabled()}`)
await guardar.click()
await p.waitForTimeout(1500)
await captura("10-plan-creado")
const alta = escrituras.find((e) => e.metodo === "POST" && e.ruta === "/api/maintenance-plans")
console.log(`  plan nuevo: ${JSON.stringify(alta)}`)
assert.ok(alta, "crear un plan llega a la API")
const { clientKey, ...resto } = alta.cuerpo
assert.match(clientKey, /^maint-extra-/, "con su clave de alta (reintento seguro)")
assert.deepEqual(resto, { companyId: "company-001", assetId: "2", typeId: "t1-engrase-general", name: "Engrase general",
  criterion: "fecha", interval: 181, warning: 15, baseValue: null, baseDate: "2026-11-01T12:00:00-03:00", notes: "" },
  "el vehiculo, el tipo por su id real, los dias y el dia base")

console.log(`  escrituras: ${escrituras.map((e) => `${e.metodo} ${e.ruta}`).join(" ; ")}`)
assert.deepEqual(avisosDeIds, [], "ningun id viajo con prefijo")
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK mantenciones_tipos_planes")
