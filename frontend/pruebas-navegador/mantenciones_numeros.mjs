/*
 * LOS NUMEROS EN FORMATO CHILENO, en el plan de mantencion (23-11-2026).
 *
 * El caso que reporto el usuario: un vehiculo con 78.644,1 km, «78.540»
 * escrito en «Proxima mantencion a los (km)». Antes el campo `type=number`
 * lo tomaba como 78,54 y el resumen decia «78.5399999999361». Se exige:
 *
 *   - «78.540» es setenta y ocho mil quinientos cuarenta, y como es MENOR
 *     que la lectura el mensaje lo dice con la lectura en formato chileno
 *   - ningun texto de la pantalla tiene restos de punto flotante
 *   - «Avisar con» queda a la MISMA altura con y sin mensaje de error
 *   - «Cada 10.000 km» calcula la proxima desde la lectura y la muestra
 *   - «Cada 6 meses» en un plan por tiempo da la fecha y los dias
 *   - lo que llega a la API son numeros, no textos con puntos
 *
 *     SPEC=mantenciones_numeros.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones-numeros"
mkdirSync(SALIDA, { recursive: true })

const estado = {
  tipos: [
    { id: "cambio-aceite", name: "Cambio de aceite y filtros", criterion: "odometro", interval: 10000, warning: 1000, companyId: null, system: true, version: 1, copyOf: null, customOrder: 1 },
    { id: "revision-tecnica", name: "Revision tecnica", criterion: "fecha", interval: 365, warning: 30, companyId: null, system: true, version: 1, copyOf: null, customOrder: 3 },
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
      vehiculo: a.id === "1" ? "BHVR49 - 25 - TF" : "863719067362203", patente: null, assetType: "truck",
      odometro: a.id === "2" ? "78.644,1 km" : a.odometro })))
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
const esperar = (ms = 500) => p.waitForTimeout(ms)
const asistente = p.locator(".maintenance-action-modal")
const campo = (x) => asistente.locator(`[data-prueba="${x}"]:visible`)
const mensaje = () => campo("plan-mensaje").innerText()
const basura = /\d[.,]\d*9{5,}\d|\d[.,]\d*0{5,}[1-9]/

const abrirPlan = async (tipo) => {
  await ir("/app/company-001/mantenciones-previa")
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.getByRole("button", { name: /Nuevo plan de mantención/ }).click()
  await esperar(800)
  await asistente.locator(".maintenance-create-picker select").first().selectOption("asset-2")
  await esperar(400)
  await asistente.locator(".maintenance-create-types button", { hasText: tipo }).click()
  await esperar(600)
  await asistente.getByRole("button", { name: /^Configurar/ }).click()
  await esperar(700)
}

// ── 1 · El caso reportado: «78.540» con 78.644,1 km ───────────────
await abrirPlan("Cambio de aceite y filtros")
const proxima = campo("plan-proxima")
await proxima.fill("78.540")
await esperar(300)
assert.equal(await mensaje(), "Debe ser mayor que la lectura actual (78.644,1 km).", "el mensaje dice QUE esta mal")
await p.keyboard.press("Tab")
await esperar(300)
assert.equal(await proxima.inputValue(), "78.540", "se queda como se escribio, en formato chileno")
const todo = await asistente.innerText()
assert.doesNotMatch(todo, basura, "sin restos de punto flotante en ninguna parte")
assert.ok(!(await asistente.getByRole("button", { name: /^Guardar plan$/ }).isEnabled()), "no se puede guardar")
await captura("1-menor-que-la-lectura")

// ── 2 · Los dos campos a la misma altura, con y sin mensaje ───────
const alturas = async () => {
  const a = await proxima.boundingBox()
  const b = await campo("plan-aviso").boundingBox()
  return [Math.round(a.y), Math.round(b.y), Math.round(a.height), Math.round(b.height)]
}
const conError = await alturas()
await proxima.fill("88.644,1")
await esperar(300)
const sinError = await alturas()
console.log(`  alturas con error ${conError}, sin error ${sinError}`)
assert.equal(conError[0], conError[1], "con el mensaje de error, a la misma altura")
assert.equal(sinError[0], sinError[1], "sin el mensaje, a la misma altura")
assert.equal(await mensaje(), "", "88.644,1 es valido")
await p.keyboard.press("Tab")
await esperar(300)
assert.match(await asistente.innerText(), /88\.644,1 km/, "el resumen en formato chileno")

// ── 3 · «Cada 10.000 km» ──────────────────────────────────────────
await campo("modo-intervalo").click()
await esperar(300)
await campo("plan-intervalo").fill("10.000")
await esperar(300)
assert.equal(await mensaje(), "Proxima mantencion: 88.644,1 km", "calcula la proxima desde la lectura")
await campo("plan-aviso").fill("1.000")
await p.keyboard.press("Tab")
await esperar(300)
assert.equal(await campo("plan-aviso").inputValue(), "1.000")
assert.equal(await campo("plan-aviso-mensaje").innerText(), "", "con aviso menor que el intervalo no dice nada")
// El caso de produccion: intervalo de 355 km y aviso de 1.000 (24-11-2026).
await campo("plan-intervalo").fill("355")
await p.keyboard.press("Tab")
await esperar(300)
assert.match(await campo("plan-aviso-mensaje").innerText(), /aviso \(1\.000 km\) es mayor o igual que el intervalo \(355 km\)/,
  `avisa el aviso mayor que el intervalo (${await campo("plan-aviso-mensaje").innerText()})`)
await campo("plan-intervalo").fill("10.000")
await p.keyboard.press("Tab")
await esperar(300)
await captura("2-cada-10000")
await asistente.getByRole("button", { name: /^Guardar plan$/ }).click()
await esperar(1500)
const alta = escrituras.find((e) => e.metodo === "POST" && e.ruta === "/api/maintenance-plans")
assert.ok(alta, "se guardo")
assert.deepEqual([alta.cuerpo.interval, alta.cuerpo.warning, alta.cuerpo.baseValue, alta.cuerpo.criterion], [10000, 1000, 78644.1, "odometro"],
  `numeros, no textos con puntos (${JSON.stringify(alta.cuerpo)})`)
console.log(`  plan por km: ${JSON.stringify({ interval: alta.cuerpo.interval, warning: alta.cuerpo.warning, baseValue: alta.cuerpo.baseValue })}`)

// ── 4 · Un plan por tiempo: «Cada 6 meses» ─────────────────────────
await abrirPlan("Revision tecnica")
await asistente.locator("input[type='date']:visible").first().fill("2026-11-01")
await campo("modo-intervalo").click()
await esperar(300)
await campo("plan-intervalo-unidad").selectOption("meses")
await campo("plan-intervalo").fill("6")
await esperar(300)
assert.equal(await mensaje(), "Proxima mantencion: 01-05-2027", "seis meses desde el 01-11-2026")
await campo("plan-aviso").fill("30")
await captura("3-cada-6-meses")
await asistente.getByRole("button", { name: /^Guardar plan$/ }).click()
await esperar(1500)
const porTiempo = escrituras.filter((e) => e.metodo === "POST" && e.ruta === "/api/maintenance-plans").at(-1)
assert.deepEqual([porTiempo.cuerpo.criterion, porTiempo.cuerpo.interval, porTiempo.cuerpo.warning], ["fecha", 181, 30],
  `181 dias (${JSON.stringify(porTiempo.cuerpo)})`)

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK mantenciones_numeros")
