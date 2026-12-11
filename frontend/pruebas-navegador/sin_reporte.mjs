/*
 * SIN REPORTE: LA PANTALLA DE SEBASTIAN CON NUESTROS DATOS (17-11-2026; era
 * la vista previa y reemplazo a la pantalla anterior ese mismo dia).
 *
 * Su pantalla copiada tal cual (`views/UnreportedView.vue` y sus
 * componentes), con la fuente de datos cambiada a nuestra API. Lo que se
 * mide es lo que el cambio de fuente puede romper:
 *
 *   la ruta       `/app/<empresa>/offline` dibuja, con la
 *                 empresa sin prefijo doble
 *   los equipos   los que la API dice sin reportar mas del umbral (6 h por
 *                 defecto) estan; los de menos, no
 *   lo vacio      sin consultas registradas: «Pendiente de confirmar» y
 *                 nada inventado
 *   el modal      «Revisar equipo» abre, con el diagnostico de la ultima
 *                 lectura
 *   CONSULTAS     (0065) registrar, editar y borrar contra una API simulada
 *                 CON ESTADO: el cuerpo lleva el id numerico, la columna
 *                 «Revision en terreno» sale de la ultima consulta, un
 *                 error del servidor llega al modal, y quien no tiene el
 *                 permiso no ve «Registrar consulta» ni «Editar»
 *   el historial  sale de /api/offline/historial: los equipos con
 *                 desconexiones terminadas, y «Ver desconexiones»
 *   y no se escribe nada fuera de las consultas
 *
 *     SPEC=sin_reporte.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/sin_reporte"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
const escrituras = []
const empresas = new Set()
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => {
  if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(`consola: ${m.text()}`)
})
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
// La API de las consultas, con estado: lo que se registra se devuelve en
// `registros`, como en el servidor (api/sin_reporte_registro.py).
const registro = { permisos: true, consultas: [], siguiente: 1, fallarProxima: null, cuerpos: [] }
const decisionDe = (s) => (s === "working" ? "field_review" : "pending")
const consultaDe = (datos, previa = {}) => ({
  ...previa,
  ...Object.fromEntries(Object.entries(datos).filter(([k]) =>
    ["situation", "observation", "contactedPerson", "contactedRole"].includes(k))),
  ...(datos.situation === "workshop" ? { workshopDays: Number(datos.workshopDays) } : { workshopDays: undefined }),
  decision: decisionDe(datos.situation ?? previa.situation),
  canEdit: registro.permisos, canDelete: registro.permisos,
})
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
const diasHistorial = []
let demoraHistorial = 0
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const url = q.url()
  const ruta = new URL(url).pathname
  if (/\/api\/offline\/historial/.test(ruta)) {
    diasHistorial.push(new URL(url).searchParams.get("dias"))
    if (demoraHistorial) await new Promise((listo) => setTimeout(listo, demoraHistorial))
  }
  if (/\/api\/offline\/consultas/.test(ruta) && q.method() !== "GET") {
    if (registro.fallarProxima) {
      const detalle = registro.fallarProxima
      registro.fallarProxima = null
      return responder(r, { detail: detalle }, 409)
    }
    const datos = q.postDataJSON() || {}
    registro.cuerpos.push({ metodo: q.method(), datos })
    const id = ruta.split("/").pop()
    if (q.method() === "POST") {
      const nueva = consultaDe(datos, { id: String(registro.siguiente++), equipo: datos.equipo,
        createdAt: new Date().toISOString(), author: "Prueba Firefox", nextCallDate: "", visitResult: "", visitDate: "" })
      registro.consultas.push(nueva)
      return responder(r, nueva, 201)
    }
    if (q.method() === "PATCH") {
      const i = registro.consultas.findIndex((c) => c.id === id)
      registro.consultas[i] = consultaDe(datos, { ...registro.consultas[i], updatedAt: new Date().toISOString(), editedBy: "Prueba Firefox" })
      return responder(r, registro.consultas[i])
    }
    registro.consultas = registro.consultas.filter((c) => c.id !== id)
    return responder(r, { ok: true })
  }
  if (/\/api\/offline\/registros/.test(ruta))
    return responder(r, { permisos: { registrar: registro.permisos, editarPropias: registro.permisos, editarTodas: registro.permisos },
                          contacto: { name: "", phone: "" },
                          consultas: registro.consultas.map((c) => ({ ...c, canEdit: registro.permisos, canDelete: registro.permisos })),
                          notas: [] })
  if (q.method() !== "GET" && !/auth\//.test(url)) escrituras.push(`${q.method()} ${ruta}`)
  if (/\/api\/offline/.test(url)) {
    if (!/resumen=1/.test(url)) empresas.add(new URL(url).searchParams.get("companyId"))
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SIN_REPORTE(url)) })
  }
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(url, q.postData())) })
})

const filas = () => p.locator(".equipment-table-body article")

await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" })
await filas().first().waitFor({ timeout: 15000 })
await p.waitForTimeout(800)

assert.deepEqual([...empresas], ["company-001"], "la empresa viaja sin prefijo doble")
const texto = await p.innerText(".unreported-workspace")
// LA LISTA ES LA MARCA `sinReportar` DE LA API (11-12-2026), no una cuenta
// del navegador: decia 14 porque recalculaba el silencio contra el reloj de
// hoy sobre datos fechados el 11-11. La API la calcula al momento del pedido.
const deLaApi = SIN_REPORTE("/api/offline").equipos.filter((e) => e.sinReportar).length
assert.match(texto, new RegExp(`${deLaApi} equipos|de ${deLaApi}`, "i"), `los ${deLaApi} equipos que la API marca`)
assert.match(texto, /Furgón reparto 053/, "primero el que lleva más tiempo callado, como ordena el diseño")
assert.match(texto, /Pendiente de confirmar|Sin consulta/i, "lo no registrado dice que no hay nada")
assert.doesNotMatch(texto, /Grúa 7/, "la grúa no está sin reportar hoy: no va en esta solapa")
await p.screenshot({ path: `${SALIDA}/1440-ahora.png` })
console.log("  la lista sale de /api/offline")

// ── Revisar equipo y las consultas (0065) ─────────────────────────────
const fila = () => filas().filter({ hasText: "Furgón reparto 053" }).first()
await fila().getByRole("button", { name: "Revisar equipo" }).click()
const dialogo = p.locator("dialog[open]")
await dialogo.waitFor({ timeout: 5000 })
const modal = await dialogo.innerText()
assert.doesNotMatch(modal, /[ap]\.\s*m\./i, "la hora va en 24 h, como el resto de la plataforma")
assert.match(modal, /\d{2}-\d{2}-\d{2}, \d{2}:\d{2}/, "la última evidencia con hora de 24 h")
await p.screenshot({ path: `${SALIDA}/1440-revisar.png` })

// registrar
const registrar = dialogo.getByRole("button", { name: "Registrar consulta" })
assert.ok(await registrar.isEnabled(), "con permiso, «Registrar consulta» está habilitado")
await registrar.click()
await dialogo.locator("select").first().selectOption("working")
await dialogo.getByPlaceholder("Nombre de la persona...").fill("Pedro Soto")
await dialogo.locator("textarea").first().fill("Dicen que el camión anda: revisar el equipo")
await p.screenshot({ path: `${SALIDA}/1440-registrar.png` })
await dialogo.getByRole("button", { name: "Guardar consulta" }).click()
await dialogo.getByText("Dicen que el camión anda").waitFor({ timeout: 5000 })
const alta = registro.cuerpos.at(-1)
assert.equal(alta.metodo, "POST")
assert.ok(Number.isInteger(alta.datos.equipo), `el equipo viaja como número, no «asset-…»: ${alta.datos.equipo}`)
assert.equal(alta.datos.companyId, "company-001")
assert.match(await dialogo.innerText(), /Requiere revision en terreno/i, "la decisión es la de la situación")
assert.match(await fila().innerText(), /Requiere visita/, "la columna «Revisión en terreno» sale de la última consulta")
await p.screenshot({ path: `${SALIDA}/1440-consulta-registrada.png` })
console.log("  registrar: el cuerpo con el id numérico, y la revisión en terreno en la tabla")

// editar
await dialogo.getByRole("button", { name: "Editar consulta" }).click()
await dialogo.locator("select").first().selectOption("workshop")
await dialogo.locator("input[inputmode=numeric]").fill("5")
await dialogo.getByRole("button", { name: "Guardar cambios" }).click()
await dialogo.getByText(/Estadia estimada en taller: 5 dias/).waitFor({ timeout: 5000 })
assert.match(await dialogo.innerText(), /Editada por Prueba Firefox/, "queda quién la editó")
assert.match(await fila().innerText(), /Pendiente de confirmar/, "en taller: pendiente de confirmar")
console.log("  editar: en taller, 5 días, pendiente de confirmar")

// un error del servidor llega al modal y no cierra el formulario
registro.fallarProxima = "El equipo no tiene una incidencia actual disponible."
await dialogo.getByRole("button", { name: "Editar consulta" }).click()
await dialogo.getByRole("button", { name: "Guardar cambios" }).click()
await dialogo.getByText("El equipo no tiene una incidencia actual disponible.").waitFor({ timeout: 5000 })
assert.ok(await dialogo.getByRole("button", { name: "Guardar cambios" }).isVisible(), "el formulario sigue abierto")
await dialogo.getByRole("button", { name: "Cancelar" }).click()
console.log("  un error del servidor se muestra en el modal")

// borrar
await dialogo.getByRole("button", { name: "Eliminar consulta" }).first().click()
await dialogo.getByRole("button", { name: "Eliminar consulta" }).last().click()
await dialogo.getByText("Sin consultas para esta desconexion").waitFor({ timeout: 5000 })
assert.equal(registro.cuerpos.at(-1).metodo, "DELETE")
await dialogo.getByRole("button", { name: "Cerrar" }).last().click()
console.log("  borrar: la consulta deja de verse")

// sin permiso: ni registrar ni editar lo ajeno
registro.consultas.push({ id: "99", equipo: alta.datos.equipo, situation: "not_in_use", decision: "pending",
  observation: "La registró otra persona", contactedPerson: "", contactedRole: "", nextCallDate: "",
  visitResult: "", visitDate: "", createdAt: new Date().toISOString(), author: "Otra persona" })
registro.permisos = false
await p.reload({ waitUntil: "networkidle" }).catch(() => p.reload({ waitUntil: "networkidle" }))
await filas().first().waitFor({ timeout: 15000 })
await fila().getByRole("button", { name: "Revisar equipo" }).click()
await dialogo.waitFor({ timeout: 5000 })
assert.equal(await dialogo.getByRole("button", { name: "Registrar consulta" }).count(), 0,
  "sin permiso, «Registrar consulta» no aparece")
await dialogo.getByRole("button", { name: /Consultas registradas/ }).click()
await dialogo.getByText("La registró otra persona").waitFor({ timeout: 5000 })
assert.equal(await dialogo.getByRole("button", { name: "Editar consulta" }).count(), 0, "ni «Editar»")
assert.equal(await dialogo.getByRole("button", { name: "Eliminar consulta" }).count(), 0, "ni «Eliminar»")
await p.screenshot({ path: `${SALIDA}/1440-sin-permiso.png` })
await dialogo.getByRole("button", { name: "Cerrar" }).last().click()
console.log("  sin permiso: no se ofrece registrar ni tocar lo ajeno")

// ── el historial ──────────────────────────────────────────────────────
// 30 dias primero (17-11-2026), y 90 cuando el filtro lo pide.
assert.ok(diasHistorial.length && diasHistorial.every((d) => d === "30"), `el historial se pide de 30 dias: ${diasHistorial}`)
await p.getByRole("button", { name: /Historial de desconexiones/ }).click()
await p.waitForTimeout(600)
const historial = await p.innerText(".unreported-workspace")
// El filtro de 90 dias pide los 90, y mientras llegan la solapa no dice 0.
demoraHistorial = 2500
const filtrosPlegados = p.getByRole("button", { name: "Filtros", exact: true })
if (await filtrosPlegados.isVisible()) await filtrosPlegados.click()
await p.locator("select").filter({ hasText: "Ultimos 90 dias" }).selectOption("quarter")
await p.waitForTimeout(300)
const solapa = await p.getByRole("button", { name: /Historial de desconexiones/ }).innerText()
assert.match(solapa, /…/, `mientras carga, la solapa dice «…» y no 0: ${solapa}`)
await p.waitForTimeout(2800)
demoraHistorial = 0
assert.equal(diasHistorial.at(-1), "90", "y el filtro de 90 dias pide 90")
console.log("  historial: 30 días primero, «…» mientras carga, 90 cuando el filtro lo pide")
for (const nombre of ["Camión 210", "Bus 4", "Rampla 329", "Grúa 7"])
  assert.match(historial, new RegExp(nombre), `el historial trae ${nombre}`)
await p.screenshot({ path: `${SALIDA}/1440-historial.png` })
await p.getByRole("button", { name: "Ver desconexiones" }).first().click()
await p.waitForTimeout(400)
assert.doesNotMatch(await p.innerText(".unreported-workspace"), /[ap]\.\s*m\./i, "el detalle en 24 h")
await p.screenshot({ path: `${SALIDA}/1440-desconexiones.png` })
console.log("  el historial sale de /api/offline/historial")

// ── teléfono ──────────────────────────────────────────────────────────
await p.setViewportSize({ width: 390, height: 844 })
// La segunda navegacion a veces la corta Firefox (NS_BINDING_ABORTED, el
// mismo corte intermitente de `previa.mjs`): se reintenta una vez.
await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" })
  .catch(() => p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" }))
await filas().first().waitFor({ timeout: 15000 })
await p.screenshot({ path: `${SALIDA}/390-ahora.png`, fullPage: true })

assert.deepEqual(escrituras, [], "fuera de las consultas, la pantalla solo lee")
assert.deepEqual(errores, [], "sin errores en la consola")
console.log("  nada escribe, sin errores")
await nav.close()
console.log("OK sin_reporte")
