/*
 * MANTENCIONES DE SEBASTIAN, ETAPA 1 (20-11-2026): sus pantallas con
 * NUESTROS datos, solo lectura.
 *
 *   los datos     lo que la API simulada devuelve aparece en sus pantallas:
 *                 los planes en su vehiculo, la OT abierta en Ordenes, la
 *                 cerrada con su costo en Analisis
 *   nada inventado  ni responsables, ni talleres, ni VIN, ni fechas, ni OT
 *                 de demostracion que la API no mando
 *   solo lectura  ningun boton de crear, editar, cerrar o renovar: la API
 *                 todavia no tiene esas operaciones
 *   el resto      «Licencias de conducir» lleva a Conductores; desde el
 *                 24-11-2026 es LA pantalla: `/mantenciones-previa` redirige
 *                 y un Visualizador entra sin ver acciones de escritura
 *   anchos        1.920 a telefono sin desborde
 *
 *     SPEC=mantenciones_previa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones-pantalla"
mkdirSync(SALIDA, { recursive: true })

const TIPOS = [
  { id: "cambio-aceite", name: "Cambio de aceite y filtros", criterion: "odometro", interval: 10000, warning: 1000, companyId: null, system: true, description: "", customOrder: 1 },
  { id: "revision-tecnica", name: "Revision tecnica", criterion: "fecha", interval: 365, warning: 30, companyId: null, system: true, description: "", customOrder: 2 },
  { id: "filtro-combustible", name: "Filtro de combustible", criterion: "horometro", interval: 450, warning: 50, companyId: null, system: true, description: "", customOrder: 3 },
]
// EL PLAN POR FECHA PARTE HACE 60 DIAS, contado desde hoy (29-12-2026): con
// la fecha fija del 15-01-2026 pasaba a «por vencer» el 16-12-2026 y ofrecia
// «Crear OT», y la prueba fallaba sola segun el almanaque.
const HACE_60_DIAS = new Date(Date.now() - 60 * 864e5).toISOString()
const PLANES = [
  { id: "71", assetId: "asset-1", assetName: "BHVR49 - 25 - TF", assetPatente: "ABCD11", typeId: "cambio-aceite", name: "Cambio de aceite y filtros",
    criterion: "odometro", interval: 10000, warning: 1000, baseValue: 150000, baseDate: "2026-10-01T15:00:00+00:00", baseManual: false,
    notes: "", currentReading: 165754.9, readingSource: "equipo", status: "vencida" },
  { id: "72", assetId: "asset-2", assetName: "866948061373067", assetPatente: "", typeId: "revision-tecnica", name: "Revision tecnica",
    criterion: "fecha", interval: 365, warning: 30, baseValue: null, baseDate: HACE_60_DIAS, baseManual: false,
    notes: "", status: "al-dia" },
  { id: "73", assetId: "asset-2", assetName: "866948061373067", assetPatente: "", typeId: "filtro-combustible", name: "Filtro de combustible",
    criterion: "horometro", interval: 450, warning: 50, baseValue: 1000, baseDate: "2026-11-10T11:00:00+00:00", baseManual: false,
    notes: "", status: "al-dia", readingOrigin: "encendido", planReading: 1203.5, cycle: 1, version: 1 },
]
const ORDENES = [
  { id: "31", assetId: "asset-1", assetName: "BHVR49 - 25 - TF", assetPatente: "ABCD11", planId: "71", number: 12, title: "Cambio de aceite y filtros",
    description: "", status: "programada", priority: "alta", assignedTo: "Pedro Soto", workshop: "Taller Norte",
    scheduledFor: "2026-11-25", dueDate: "2026-11-28", createdAt: "2026-11-19T13:00:00+00:00", startedAt: null, closedAt: null, notes: "", total: 0, itemCount: 0 },
  { id: "32", assetId: "asset-2", assetName: "866948061373067", assetPatente: "", planId: null, number: 11, title: "Cambio de neumaticos",
    description: "", status: "finalizada", priority: "media", assignedTo: "Ana Rojas", workshop: "Neumaticos Sur",
    scheduledFor: "2026-11-02", startedAt: "2026-11-02T12:00:00+00:00", closedAt: "2026-11-02T16:00:00+00:00",
    odometerClose: 98000, notes: "", total: 170000, itemCount: 2 },
]
const ITEMS = [
  { id: "1", type: "mano-obra", description: "Montaje", quantity: 1, unitPrice: 50000, supplier: "", document: "F-12", date: "2026-11-02", total: 50000 },
  { id: "2", type: "repuesto", description: "Neumatico", quantity: 2, unitPrice: 60000, supplier: "", document: "", date: "2026-11-02", total: 120000 },
]
const VEHICULO = { 1: "BHVR49 - 25 - TF", 2: "866948061373067" }
const INVENTADOS = [/Sin patente/, /Juan Vivar/, /Mario Torres/, /Luis Araya/, /VIN\d/, /Mecanica Vivar/, /Frenos del Sur/, /ElectroCam/, /17\/08\/2026/, /OT-DEMO/, /OT-9\d\d/, /RLSX67/]
// Desde la etapa 3 (20-11-2026) los tipos y los planes se escriben; las
// ORDENES todavia no (etapa 4), y no se ofrece ninguna accion sobre ellas.
const ESCRITURA = /^(Crear OT|Nueva OT|Crear orden|Cerrar OT|Cerrar orden|Programar|Iniciar|Reanudar|Cancelar OT|Renovar|Registrar)/i

const nav = await firefox.launch()
const abrir = async ({ ancho = 1440, alto = 900, usuario = null } = {}) => {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } })
  const p = await ctx.newPage()
  const errores = []
  const escrituras = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() !== "GET" && !/auth\//.test(ruta)) escrituras.push(`${q.method()} ${ruta}`)
    if (usuario && /\/api\/auth\/(me|refresh|login)/.test(q.url())) return json(usuario)
    // Como la API real (`fila_a_activo`): el id del activo es `asset-N`.
    if (ruta === "/api/assets") {
      // Como produccion: `vehiculo` es el nombre de la columna «Activo» de
      // Flota, casi ninguno tiene patente, y el tipo decide la imagen. El
      // Camión 1 es un camion CON patente; el 2, una camioneta SIN patente.
      return json(para(q.url(), q.postData()).map((a) => ({
        ...a, id: `asset-${a.id}`, dbId: Number(a.id), applicationId: "app-001",
        vehiculo: VEHICULO[a.id], nombrePantalla: VEHICULO[a.id],
        patente: a.id === "1" ? "ABCD11" : null, patent: null, plate: null,
        assetType: a.id === "1" ? "truck" : "pickup", tipo: a.id === "1" ? "truck" : "pickup",
      })))
    }
    if (ruta === "/api/maintenance-plan-types") return json(TIPOS)
    if (ruta === "/api/maintenance-plans") return json(PLANES)
    if (ruta === "/api/maintenance-work-orders") return json(ORDENES)
    if (ruta === "/api/maintenance-work-orders/32/items") return json(ITEMS)
    return json(para(q.url(), q.postData()))
  })
  return { ctx, p, errores, escrituras }
}
const ir = async (p, url) => {
  const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(1500)
}
const vista = (p) => p.locator("[data-prueba='mantenciones']")
const botonesVisibles = (p) => p.evaluate(() => [...document.querySelectorAll("main button, main a[href], main [role='button']")]
  .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
  .map((b) => (b.innerText || b.getAttribute("aria-label") || b.title || "").replace(/\s+/g, " ").trim()))
const solapa = async (p, nombre) => {
  await p.locator(".maintenance-navigation-bar button", { hasText: nombre }).first().click()
  await p.waitForTimeout(900)
}

// ── 1 · Flota, Ordenes y Analisis con nuestros datos ──────────────
{
  const { ctx, p, errores, escrituras } = await abrir()
  await ir(p, "/app/company-001/mantenciones")
  await vista(p).locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  const pestanas = (await p.locator(".maintenance-navigation-bar button").allInnerTexts()).map((t) => t.trim())
  console.log(`  pestañas: ${pestanas.join(" | ")}`)
  assert.ok(pestanas.length >= 3, "sus pestañas")

  const flota = await p.innerText("main")
  // EL VEHICULO SE NOMBRA COMO EN FLOTA, con la patente debajo solo si hay.
  const filas = await p.evaluate(() => [...document.querySelectorAll("main tbody tr")]
    .map((tr) => ({ texto: tr.innerText.replace(/\s+/g, " "), img: tr.querySelector("img")?.getAttribute("src") || "" }))
    .filter((f) => /BHVR49|866948061373067/.test(f.texto)))
  console.log(`  filas: ${JSON.stringify(filas.map((f) => [f.texto.slice(0, 60), f.img.split("/").pop()]))}`)
  const camion = filas.find((f) => f.texto.includes("BHVR49 - 25 - TF"))
  const camioneta = filas.find((f) => f.texto.includes("866948061373067"))
  assert.ok(camion && camioneta, "los dos vehiculos con el nombre de Flota")
  assert.match(camion.texto, /BHVR49 - 25 - TF ABCD11/, "el titulo es el de Flota y la patente va debajo")
  assert.doesNotMatch(camioneta.texto, /ABCD12|Sin patente/, "sin patente no se escribe nada")
  assert.match(camion.img, /truck/, "el camion con la imagen de camion")
  assert.match(camioneta.img, /pickup/, "la camioneta con la de camioneta")
  await p.screenshot({ path: `${SALIDA}/flota-1440.png` })
  // Los planes del vehiculo: el de aceite en el Camión 1.
  assert.match(flota, /Cambio de aceite y filtros|Revision tecnica/, "los planes de la API")

  // La lectura de un plan por motor encendido dice su fuente (etapa 2).
  await p.locator("tr", { hasText: "866948061373067" }).getByRole("button", { name: /Ver planes/ }).first().click()
  await p.waitForTimeout(600)
  const desplegado = await p.innerText("main")
  await p.screenshot({ path: `${SALIDA}/planes-encendido.png` })
  assert.match(desplegado, /247 hrs restantes · motor encendido, hasta ayer/, "lo que falta, medido en la fuente del plan, y cual es")
  await p.keyboard.press("Escape")

  await solapa(p, "Ordenes")
  const ordenes = await p.innerText("main")
  await p.screenshot({ path: `${SALIDA}/ordenes-1440.png` })
  assert.match(ordenes, /Cambio de aceite y filtros/, "la OT abierta de la API")
  assert.match(ordenes, /OT-12/, "con el numero de la empresa, no el id de la base")
  assert.match(ordenes, /2026-11-28/, "la fecha LIMITE es la limite, no la programada")
  assert.doesNotMatch(ordenes, /Creada Sin fecha/, "con su fecha de creacion")
  assert.match(ordenes, /Taller Norte|Pedro Soto/, "con su taller o responsable")

  await solapa(p, "Analisis")
  await p.waitForTimeout(1200)
  await p.screenshot({ path: `${SALIDA}/analisis-1440.png` })

  const todo = await p.innerText("body")
  const inventados = INVENTADOS.filter((re) => re.test(todo)).map(String)
  assert.deepEqual(inventados, [], "nada inventado por su prototipo")
  await solapa(p, "Flota")
  const escritura = (await botonesVisibles(p)).filter((t) => ESCRITURA.test(t))
  // Desde la etapa 4 las OT se crean y se mueven, pero desde «Ver planes» y
  // su detalle: la vista de la flota no tiene botones que escriban.
  assert.deepEqual(escritura, [], `la vista de la flota no escribe por si sola: ${JSON.stringify(escritura)}`)
  assert.deepEqual(escrituras, [], "y ninguna escritura a la API")
  assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)

  // «Licencias de conducir» lleva a nuestra pantalla Conductores.
  await p.locator("[data-prueba='ir-a-conductores']").click()
  await p.waitForURL(/\/conductores/, { timeout: 15000 })
  await ctx.close()
  console.log("  Flota, Ordenes y Analisis con los datos de la API; nada inventado; solo lectura; Licencias -> Conductores")
}

// ── 2 · Es LA pantalla: la direccion vieja redirige y un cliente entra ─
// (24-11-2026: la vista previa reemplazo a la pantalla anterior.)
{
  const { ctx, p, errores } = await abrir()
  await ir(p, "/app/company-001/mantenciones-previa?seccion=x")
  assert.match(new URL(p.url()).pathname, /\/app\/company-001\/mantenciones$/, `la previa lleva a la definitiva (${p.url()})`)
  assert.equal(new URL(p.url()).searchParams.get("seccion"), "x", "con su consulta")
  assert.equal(await vista(p).count(), 1, "/mantenciones es la pantalla de Sebastian")
  assert.deepEqual(errores, [])
  await ctx.close()

  const funciones = { "assets-view": { view: true }, "maintenance-view": { view: true } }
  const cliente = {
    id: "user-011", dbId: 11, email: "mira@sinergy.cl", username: "mira@sinergy.cl", name: "Mira", nombre: "Mira", apellido: "",
    isPlatformAdmin: false, debeCambiarPassword: false,
    accesses: [{ id: "110", userId: "user-011", companyId: "company-001", applicationId: "app-001", tenantId: 1,
      companyName: "Sinergy Interno", role: "4", roleId: "4", roleName: "Visualizador", status: "active", alcance: "todos",
      modules: [{ moduleId: "assets", enabled: true }, { moduleId: "maintenance", enabled: true }],
      functions: Object.entries(funciones).map(([functionId, permissions]) => ({ functionId, enabled: true, permissions })),
      scope: { type: "all-assets", assetIds: [], assetTagIds: [] }, permissions: funciones }],
  }
  const b = await abrir({ usuario: cliente })
  await ir(b.p, "/app/company-001/mantenciones")
  await vista(b.p).locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  // Quien solo ve, ve: y no se le ofrece nada que la API le rechazaria.
  const ofrecidas = (await botonesVisibles(b.p)).filter((t) => /Nuevo plan|Tipos de mantenci|Crear OT|Cerrar OT|Agregar costos/i.test(t))
  assert.deepEqual(ofrecidas, [], `un Visualizador no ve acciones de escritura (${ofrecidas})`)
  assert.deepEqual(b.errores, [])
  await b.ctx.close()
  console.log("  /mantenciones es la pantalla nueva; la previa redirige con su consulta; un Visualizador entra y no ve escrituras")
}

// ── 3 · Anchos ─────────────────────────────────────────────────────
for (const [n, w, h] of [["1920", 1920, 1080], ["1366", 1366, 768], ["1280", 1280, 800], ["1024", 1024, 768],
                         ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  const { ctx, p, errores } = await abrir({ ancho: w, alto: h })
  await ir(p, "/app/company-001/mantenciones")
  await vista(p).locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main input, main select")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).map((b) => (b.innerText || b.getAttribute("aria-label") || b.tagName).trim().slice(0, 30))
    return { desborde: document.documentElement.scrollWidth - ancho, fuera }
  })
  await p.screenshot({ path: `${SALIDA}/flota-${n}.png` })
  console.log(`  ${n}: desborde ${m.desborde} px, controles fuera ${m.fuera.length} ${m.fuera.join(" ; ")}`)
  assert.deepEqual(errores, [])
  await ctx.close()
}

await nav.close()
console.log("OK mantenciones_previa")
