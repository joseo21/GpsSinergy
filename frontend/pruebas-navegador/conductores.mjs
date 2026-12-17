/*
 * CONDUCTORES CON EL DISEÑO DE SEBASTIÁN (vista previa el 17-11-2026, la
 * pantalla desde el 18-11-2026).
 *
 * Su `MaintenanceDriversTab.vue` tal cual, con nuestros datos. Contra una
 * API simulada CON ESTADO que se comporta como `/api/conductores` (0064 y
 * 0066), se mide lo que el cambio de fuente puede romper:
 *
 *   la lista      los activos de la API (el dado de baja no), con su estado
 *   el alta       manda el RUT, el nombre y la licencia; despues sube la
 *                 foto del frente a la licencia NUEVA, con su tipo
 *   renovar       manda la renovacion y sube fotos y comprobante a la
 *                 licencia que nacio de ella; la anterior va al historial
 *   corregir      cambiar el vencimiento pide motivo y manda una correccion
 *   ver la foto   la pide a /api/conductores/archivos/<id>
 *   lo que no hay seguimiento, dias de aviso, notificaciones, fecha y notas
 *                 de la renovacion: no se ofrecen
 *   permisos      quien solo ve no ve Agregar, Renovar, Editar ni Exportar
 *   anchos        1.440, 1.366, 1.280, 1.024 y 390 sin desborde
 *
 *     GUARDAR=1 SPEC=conductores.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CONDUCTORES, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/conductores"
mkdirSync(SALIDA, { recursive: true })
const RUTA = `${BASE}/app/company-001/conductores`
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)])
const PDF = Buffer.from("%PDF-1.4 comprobante de prueba")

// ── la API simulada, con estado ────────────────────────────────────────
const api = {
  conductores: structuredClone(CONDUCTORES),
  archivos: new Map(),
  siguiente: 1000,
  pedidos: [],
}
const hoyChile = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date())
const licenciaNueva = (clases, vence, motivo) => ({
  id: api.siguiente++, clases: [...clases].sort(), numero: null, municipalidad: null, otorgada: null, vence,
  vigente: true, motivo, creadaEn: new Date().toISOString(), creadaPor: "Prueba Firefox", archivos: [], correcciones: [],
})
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })

const instalar = async (ctx, permisosDeConductores) => {
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", async (r) => {
    const q = r.request()
    const url = new URL(q.url())
    const ruta = url.pathname
    if (ruta === "/api/me" || /\/api\/auth\/me/.test(ruta)) {
      const yo = para(q.url(), q.postData())
      if (permisosDeConductores) {
        // La pantalla lee `functions` (`useAccessControl`): ahi es donde cuenta.
        for (const acceso of yo.accesses || []) {
          acceso.permissions = { ...acceso.permissions, ...permisosDeConductores }
          for (const f of acceso.functions || [])
            if (f.functionId in permisosDeConductores) f.permissions = permisosDeConductores[f.functionId]
        }
        yo.isPlatformAdmin = false
      }
      return responder(r, yo)
    }
    if (!ruta.startsWith("/api/conductores")) return responder(r, para(q.url(), q.postData()))
    api.pedidos.push({ metodo: q.method(), ruta, query: url.search, tipo: q.headers()["content-type"] })
    let m
    if (ruta === "/api/conductores" && q.method() === "GET") return responder(r, { conductores: api.conductores })
    if (ruta === "/api/conductores" && q.method() === "POST") {
      const d = q.postDataJSON()
      const c = { id: api.siguiente++, companyId: d.companyId, rut: d.rut, nombre: d.nombre, telefono: d.telefono,
        email: null, notas: null, activo: true, diasAviso: d.diasAviso ?? 30, creadoEn: new Date().toISOString(), actualizadoEn: new Date().toISOString(),
        estado: "vigente", diasParaVencer: 500, licencia: licenciaNueva(d.licencia.clases, d.licencia.vence, "alta"), historial: [] }
      api.conductores.push(c)
      return responder(r, c, 201)
    }
    if ((m = ruta.match(/^\/api\/conductores\/archivos\/(\d+)$/)) && q.method() === "DELETE") {
      const id = Number(m[1])
      api.archivos.delete(id)
      for (const c of api.conductores)
        for (const l of [c.licencia, ...c.historial]) l.archivos = (l.archivos || []).filter((a) => a.id !== id)
      return responder(r, { ok: true })
    }
    if ((m = ruta.match(/^\/api\/conductores\/(\d+)\/eliminacion$/))) {
      const c = api.conductores.find((x) => x.id === Number(m[1]))
      const igual = (t) => String(t).trim().split(/\s+/).join(" ").toLowerCase()
      if (igual(q.postDataJSON().nombre) !== igual(c.nombre)) return responder(r, { detail: "nombre" }, 400)
      api.conductores = api.conductores.filter((x) => x !== c)
      return responder(r, { ok: true, licencias: 1, archivos: 0, registrosAnonimizados: 3 })
    }
    if ((m = ruta.match(/^\/api\/conductores\/archivos\/(\d+)$/))) {
      const a = api.archivos.get(Number(m[1]))
      return r.fulfill({ status: 200, contentType: a.mime, body: a.cuerpo })
    }
    if ((m = ruta.match(/^\/api\/conductores\/(\d+)\/licencias\/(\d+)\/archivos$/))) {
      const c = api.conductores.find((x) => x.id === Number(m[1]))
      const lic = [c.licencia, ...c.historial].find((l) => l.id === Number(m[2]))
      const tipo = url.searchParams.get("tipo")
      const cuerpo = q.postDataBuffer()
      const mime = cuerpo[0] === 0x25 ? "application/pdf" : "image/jpeg"
      const id = api.siguiente++
      api.archivos.set(id, { mime, cuerpo })
      lic.archivos = [...(lic.archivos || []).filter((a) => a.tipo !== tipo),
        { id, tipo, nombre: url.searchParams.get("nombre"), mime, bytes: cuerpo.length }]
      return responder(r, { id, tipo, mime, bytes: cuerpo.length }, 201)
    }
    if ((m = ruta.match(/^\/api\/conductores\/(\d+)\/renovaciones$/))) {
      const c = api.conductores.find((x) => x.id === Number(m[1]))
      const d = q.postDataJSON()
      c.historial = [{ ...c.licencia, vigente: false }, ...c.historial]
      c.licencia = { ...licenciaNueva(d.clases, d.vence, "renovacion"), renovadaEl: d.renovadaEl, notas: d.notas }
      return responder(r, c, 201)
    }
    if ((m = ruta.match(/^\/api\/conductores\/(\d+)\/correcciones$/))) {
      const c = api.conductores.find((x) => x.id === Number(m[1]))
      const d = q.postDataJSON()
      c.licencia.correcciones = [...(c.licencia.correcciones || []), { id: api.siguiente++, motivo: d.motivo,
        antes: { vence: c.licencia.vence, clases: c.licencia.clases }, despues: { vence: d.vence, clases: d.clases },
        creadaEn: new Date().toISOString(), creadaPor: "Prueba Firefox" }]
      c.licencia = { ...c.licencia, vence: d.vence, clases: d.clases }
      return responder(r, c)
    }
    if ((m = ruta.match(/^\/api\/conductores\/(\d+)$/)) && q.method() === "PATCH") {
      const c = api.conductores.find((x) => x.id === Number(m[1]))
      Object.assign(c, q.postDataJSON())
      return responder(r, c)
    }
    return responder(r, { detail: `sin simular: ${q.method()} ${ruta}` }, 500)
  })
}

const nav = await firefox.launch()
const errores = []
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await instalar(ctx, null)
const p = await ctx.newPage()
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(m.text()) })
const ir = () => p.goto(RUTA, { waitUntil: "networkidle" })
await ir().catch(ir)
await p.getByText("Licencias de conducir").first().waitFor({ timeout: 15000 })
await p.waitForTimeout(800)

// ── la lista ───────────────────────────────────────────────────────────
const texto = await p.innerText("main")
assert.match(texto, /Beto Díaz/, "la lista trae los conductores de la API")
assert.doesNotMatch(texto, /Luis Paredes/, "el dado de baja no se lista entre los activos")
assert.match(await p.innerText("header"), /Conductores/, "la cabecera dice el módulo")
await p.screenshot({ path: `${SALIDA}/1440-lista.png` })
console.log("  la lista sale de /api/conductores")

// ── exportar queda en Auditoría (17-12-2026): datos personales ─────────
const avisosDeExportacion = []
p.on("request", (q) => { if (q.url().includes("/api/audit/exportacion")) avisosDeExportacion.push(q.postDataJSON()) })
const bajadaDeConductores = p.waitForEvent("download", { timeout: 30000 })
await p.locator(".driver-export-control > button").click()
await p.getByRole("button", { name: "Excel (.xlsx)" }).click()
await bajadaDeConductores
await p.waitForTimeout(600)
assert.equal(avisosDeExportacion.length, 1, "exportar avisa UNA vez a Auditoría")
const aviso = avisosDeExportacion[0]
assert.deepEqual([aviso.companyId, aviso.modulo, aviso.formato], ["company-001", "conductores", "excel"],
  `qué se exportó: ${JSON.stringify(aviso)}`)
assert.ok(aviso.filas >= 1 && /Todos|Vigentes|clases/.test(aviso.filtros), `cuántas filas y con qué filtros: ${JSON.stringify(aviso)}`)
assert.ok(!JSON.stringify(aviso).includes("Beto"), "el aviso no lleva los datos del archivo")
console.log(`  exportar: Auditoría recibe «conductores, excel, ${aviso.filas} filas» y no el archivo`)

// ── lo que la API no guarda, no se ofrece ──────────────────────────────
const dialogo = p.locator("dialog[open]")
await p.getByRole("button", { name: "Ver licencia de Carla Soto" }).click()
await dialogo.waitFor({ timeout: 5000 })
const detalle = await dialogo.innerText()
assert.doesNotMatch(detalle, /seguimiento/i, "sin seguimiento de la renovación")
await dialogo.getByRole("button", { name: /Historial/ }).first().click()
await p.waitForTimeout(300)
assert.match(await dialogo.innerText(), /2[0-9]-11-2020|23-11-2020/, "la renovación anterior en el historial")
await p.screenshot({ path: `${SALIDA}/1440-historial.png` })
await dialogo.getByRole("button", { name: "Cerrar", exact: true }).last().click()

// ── el alta, con la foto del frente ────────────────────────────────────
await p.getByRole("button", { name: "Agregar conductor" }).click()
await dialogo.waitFor({ timeout: 5000 })
const alta = await dialogo.innerText()
assert.doesNotMatch(alta, /WhatsApp|notificaci/i, "sin notificaciones")
assert.match(alta, /Anticipacion del aviso/, "con los días de aviso (0067)")
await dialogo.locator(".driver-notice-days input").fill("45")
await dialogo.getByPlaceholder("Ej: Juan Pérez González").fill("Marta Lillo")
await dialogo.getByPlaceholder("Ej: 12.345.678-9").fill("12345678-5")
await dialogo.getByPlaceholder("Ej: +56 9 1234 5678").fill("+56 9 1111 2222")
await dialogo.locator('input[data-campo-fecha]').first().fill("2030-03-15")
await dialogo.locator(".driver-class", { hasText: /^B$/ }).click()
// Una foto de telefono: 3.000 x 2.000, mas de 5 MB en PNG. Se tiene que
// aceptar y subir achicada (`achicarImagen`).
const GRANDE = Buffer.from(await p.evaluate(() => {
  const c = document.createElement("canvas")
  c.width = 3000
  c.height = 2000
  const g = c.getContext("2d")
  const img = g.createImageData(3000, 2000)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 255) | 0
    img.data[i] = v; img.data[i + 1] = (i / 4000) % 255; img.data[i + 2] = 255 - v; img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  g.fillStyle = "#102372"
  g.font = "bold 160px sans-serif"
  g.fillText("LICENCIA CLASE B", 200, 1000)
  return c.toDataURL("image/png").split(",")[1]
}), "base64")
assert.ok(GRANDE.length > 5 * 1024 * 1024, `la foto de prueba pesa más de 5 MB: ${GRANDE.length}`)
await dialogo.locator('input[type="file"]').first().setInputFiles({ name: "frente.png", mimeType: "image/png", buffer: GRANDE })
await p.waitForTimeout(1500)
await p.screenshot({ path: `${SALIDA}/1440-alta.png` })
await dialogo.locator('button[type="submit"].primary').click()
await p.waitForTimeout(2000)
if (await dialogo.isVisible().catch(() => false)) {
  await p.screenshot({ path: `${SALIDA}/1440-alta-error.png` })
  console.log("  DIALOGO SIGUE ABIERTO:", (await dialogo.locator(".driver-error").allInnerTexts()).join(" | "), JSON.stringify(api.pedidos.slice(-3)), errores.join(" | "))
}
await p.getByPlaceholder("Buscar conductor o RUT...").fill("Lillo")
await p.getByText("Marta Lillo").first().waitFor({ timeout: 8000 })
await p.getByPlaceholder("Buscar conductor o RUT...").fill("")
const marta = api.conductores.find((c) => c.nombre === "Marta Lillo")
assert.ok(marta, "el alta llegó a la API")
assert.equal(marta.rut, "12.345.678-5")
assert.equal(marta.diasAviso, 45, "manda los días de aviso")
const subida = api.pedidos.find((x) => x.ruta.endsWith(`/licencias/${marta.licencia.id}/archivos`))
assert.ok(subida && /tipo=frente/.test(subida.query) && subida.tipo === "image/jpeg",
  `la foto se sube a la licencia nueva, como frente: ${JSON.stringify(subida)}`)
const frente = marta.licencia.archivos.find((a) => a.tipo === "frente")
const cuerpo = api.archivos.get(frente.id).cuerpo
assert.equal(cuerpo[0], 0xff, "la foto achicada es JPEG")
assert.match(frente.nombre, /\.jpg$/, "con el nombre en .jpg")
let lado = 0
for (let i = 2; i < cuerpo.length - 9; i++)
  if (cuerpo[i] === 0xff && (cuerpo[i + 1] === 0xc0 || cuerpo[i + 1] === 0xc2)) {
    lado = Math.max(cuerpo.readUInt16BE(i + 5), cuerpo.readUInt16BE(i + 7))
    break
  }
assert.equal(lado, 1600, `el lado mayor queda en 1.600 px: ${lado}`)
assert.ok(cuerpo.length < GRANDE.length / 4, `pesa mucho menos que la original: ${cuerpo.length} de ${GRANDE.length}`)
console.log(`  el alta: el conductor y la foto del frente a su licencia (${(GRANDE.length / 1048576).toFixed(1)} MB -> ${Math.round(cuerpo.length / 1024)} KB, 1.600 px)`)

// ── renovar, con fotos y comprobante ───────────────────────────────────
await p.getByRole("button", { name: "Ver licencia de Beto Díaz" }).click()
await dialogo.waitFor({ timeout: 5000 })
await dialogo.getByRole("button", { name: "Renovar licencia" }).click()
await p.waitForTimeout(300)
assert.ok(await dialogo.getByText("Fecha de renovacion", { exact: false }).count(), "con la fecha de renovación (0067)")
const renovadaEl = (() => { const d = new Date(`${hoyChile()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 3); return d.toISOString().slice(0, 10) })()
await dialogo.locator('input[data-campo-fecha]').first().fill(renovadaEl)
const venceNueva = `${Number(hoyChile().slice(0, 4)) + 6}-11-20`
await dialogo.locator('input[data-campo-fecha]').nth(1).fill(venceNueva)
await dialogo.getByLabel("Fotografia de la nueva licencia: frente").setInputFiles({ name: "nueva-frente.jpg", mimeType: "image/jpeg", buffer: JPG })
await dialogo.getByLabel("Fotografia de la nueva licencia: reverso").setInputFiles({ name: "nueva-reverso.jpg", mimeType: "image/jpeg", buffer: JPG })
await dialogo.locator("details.driver-renewal-additional summary").click()
await dialogo.getByPlaceholder("Ej: Renovacion realizada en Direccion de Transito...").fill("Renovada en la DT de Maipú")
await dialogo.locator('.driver-renewal-receipt input[type="file"]').setInputFiles({ name: "boleta.pdf", mimeType: "application/pdf", buffer: PDF })
await p.screenshot({ path: `${SALIDA}/1440-renovar.png` })
await dialogo.locator('button[type="submit"].primary').click()
await p.waitForTimeout(400)
if (await dialogo.locator('button[type="submit"].primary').isVisible().catch(() => false))
  await dialogo.locator('button[type="submit"].primary').click() // su paso de confirmación
await p.waitForTimeout(1500)
const beto = api.conductores.find((c) => c.nombre === "Beto Díaz")
assert.equal(beto.licencia.vence, venceNueva, "la renovación llegó a la API")
assert.equal(beto.historial.length, 1, "la anterior pasó al historial")
assert.equal(beto.licencia.renovadaEl, renovadaEl, "manda la fecha de renovación")
assert.equal(beto.licencia.notas, "Renovada en la DT de Maipú", "y sus notas")
const tipos = api.pedidos.filter((x) => x.ruta.endsWith(`/licencias/${beto.licencia.id}/archivos`)).map((x) => new URLSearchParams(x.query).get("tipo")).sort()
assert.deepEqual(tipos, ["comprobante", "frente", "reverso"], "fotos y comprobante a la licencia NUEVA")
console.log("  renovar: la licencia nueva, sus dos fotos y el comprobante")

// ── ver la foto: sale de la API ────────────────────────────────────────
if (!(await dialogo.isVisible())) {
  await p.getByRole("button", { name: "Ver licencia de Beto Díaz" }).click()
  await dialogo.waitFor({ timeout: 5000 })
}
await p.waitForTimeout(1200)
const pedidasFotos = api.pedidos.filter((x) => /^\/api\/conductores\/archivos\/\d+$/.test(x.ruta) && x.metodo === "GET")
assert.ok(pedidasFotos.length >= 2, `las miniaturas de la licencia nueva se piden a la API: ${pedidasFotos.length}`)
await p.screenshot({ path: `${SALIDA}/1440-licencia-con-fotos.png` })

// ── bajar el comprobante desde el historial (en Firefox) ───────────────
await dialogo.getByRole("button", { name: "Historial", exact: true }).first().click()
await p.waitForTimeout(400)
const [bajada] = await Promise.all([
  p.waitForEvent("download", { timeout: 8000 }),
  dialogo.locator(".driver-receipt-link").first().click(),
])
assert.equal(bajada.suggestedFilename(), "boleta.pdf", "el comprobante baja con su nombre")
const historialBeto = await dialogo.innerText()
const [aa, mm, dd] = renovadaEl.split("-")
assert.ok(historialBeto.includes(`${dd}-${mm}-${aa}`), `el historial dice la fecha DICHA, no la de carga: ${dd}-${mm}-${aa}`)
assert.match(historialBeto, /Renovada en la DT de Maipú/, "y las notas de la renovación")
console.log("  el comprobante de la renovación se descarga; el historial muestra la fecha y las notas (0067)")
await dialogo.getByRole("button", { name: "Cerrar", exact: true }).last().click()
await p.getByPlaceholder("Buscar conductor o RUT...").fill("Beto")
await p.getByRole("button", { name: "Ver licencia de Beto Díaz" }).click()
await dialogo.waitFor({ timeout: 5000 })

// ── corregir el vencimiento ────────────────────────────────────────────
await dialogo.getByRole("button", { name: "Editar datos y fotos" }).click()
await p.waitForTimeout(300)
const corregida = `${Number(venceNueva.slice(0, 4))}-12-20`
await dialogo.locator('input[data-campo-fecha]').first().fill(corregida)
await dialogo.getByPlaceholder("Ej: Fecha ingresada incorrectamente").fill("Se cargó mal el mes")
await dialogo.getByText("Confirmo que es una correccion y no una renovacion.").click()
await dialogo.locator('button[type="submit"].primary').click()
await p.waitForTimeout(1500)
const correccion = api.pedidos.find((x) => x.ruta === `/api/conductores/${beto.id}/correcciones`)
assert.ok(correccion, "corregir manda una corrección")
assert.equal(api.conductores.find((c) => c.id === beto.id).licencia.vence, corregida)
console.log("  corregir: con motivo, sin renovación")
await p.keyboard.press("Escape")

// ── quitar una foto, dar de baja, reactivar y eliminar (18-11-2026) ────
const filtro = p.locator('select[aria-label="Filtrar licencias por vencimiento"]')
await p.getByPlaceholder("Buscar conductor o RUT...").fill("Lillo")
await p.getByRole("button", { name: "Ver licencia de Marta Lillo" }).click()
await dialogo.waitFor({ timeout: 5000 })
await dialogo.getByRole("button", { name: "Quitar foto: frente" }).click()
assert.match(await dialogo.innerText(), /Quitar la foto del frente/, "quitar una foto pide confirmar")
assert.ok(api.pedidos.every((x) => x.metodo !== "DELETE"), "y antes de confirmar no borra nada")
await dialogo.locator("footer").getByRole("button", { name: "Quitar fotografia" }).click()
await p.waitForTimeout(1200)
assert.ok(api.pedidos.some((x) => x.metodo === "DELETE" && x.ruta.startsWith("/api/conductores/archivos/")), "quitar la foto la borra en la API")
assert.equal(api.conductores.find((c) => c.nombre === "Marta Lillo").licencia.archivos.filter((a) => a.tipo === "frente").length, 0)
assert.match(await dialogo.innerText(), /Foto pendiente/, "y la ficha queda sin esa foto")
console.log("  quitar foto: con confirmación, borra en la API")

await dialogo.getByRole("button", { name: "Dar de baja" }).click()
assert.match(await dialogo.innerText(), /se conservan/, "dar de baja dice que conserva el historial")
await dialogo.locator("footer").getByRole("button", { name: "Dar de baja" }).click()
await p.waitForTimeout(1200)
assert.equal(api.conductores.find((c) => c.nombre === "Marta Lillo").activo, false, "dar de baja manda activo: false")
assert.match(await dialogo.innerText(), /Dado de baja/, "la ficha dice que está de baja")
assert.equal(await dialogo.getByRole("button", { name: "Renovar licencia" }).count(), 0, "de baja no se renueva")
await dialogo.getByRole("button", { name: "Cerrar", exact: true }).last().click()
await p.waitForTimeout(400)
assert.doesNotMatch(await p.innerText(".driver-table-scroll"), /Marta Lillo/, "sale de la lista activa")
assert.match((await filtro.locator("option").allTextContents()).join(" | "), /Dados de baja \(1\)/, "el filtro cuenta los de baja de lo buscado")
await filtro.selectOption("inactive")
await p.getByPlaceholder("Buscar conductor o RUT...").fill("")
await p.waitForTimeout(400)
const deBaja = await p.innerText(".driver-table-scroll")
assert.match(deBaja, /Marta Lillo/, "y aparece en «Dados de baja»")
assert.match(deBaja, /Luis Paredes/, "junto con el que ya estaba de baja")
await p.screenshot({ path: `${SALIDA}/1440-dados-de-baja.png` })
await p.getByRole("button", { name: "Ver licencia de Marta Lillo" }).click()
await dialogo.waitFor({ timeout: 5000 })
await dialogo.getByRole("button", { name: "Reactivar" }).click()
await dialogo.locator("footer").getByRole("button", { name: "Reactivar" }).click()
await p.waitForTimeout(1200)
assert.equal(api.conductores.find((c) => c.nombre === "Marta Lillo").activo, true, "reactivar manda activo: true")
console.log("  dar de baja y reactivar: con confirmación; el filtro «Dados de baja» los muestra")

await dialogo.getByRole("button", { name: "Eliminar definitivamente" }).click()
const confirmarEliminar = dialogo.locator("footer").getByRole("button", { name: "Eliminar definitivamente" })
assert.equal(await confirmarEliminar.isDisabled(), true, "sin escribir el nombre no se puede eliminar")
await dialogo.getByLabel("Nombre del conductor").fill("Marta")
assert.equal(await confirmarEliminar.isDisabled(), true, "con otro nombre tampoco")
await p.screenshot({ path: `${SALIDA}/1440-eliminar.png` })
await dialogo.getByLabel("Nombre del conductor").fill("  marta   LILLO ")
assert.equal(await confirmarEliminar.isDisabled(), false, "con el nombre (sin importar mayúsculas ni espacios) sí")
await confirmarEliminar.click()
await p.waitForTimeout(1200)
const eliminacion = api.pedidos.find((x) => x.ruta.endsWith("/eliminacion"))
assert.ok(eliminacion && !api.conductores.some((c) => c.nombre === "Marta Lillo"), "eliminar llega a la API")
assert.equal(await dialogo.count(), 0, "y la ventana se cierra")
assert.match(await p.innerText("main"), /Se eliminó el conductor/, "con un aviso")
await filtro.selectOption("all")
await p.waitForTimeout(300)
assert.doesNotMatch(await p.innerText(".driver-table-scroll"), /Marta Lillo/, "ya no está en ningún filtro")
console.log("  eliminar definitivamente: pide escribir el nombre, y se va de la lista")
await p.getByPlaceholder("Buscar conductor o RUT...").fill("")
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)

// ── anchos ─────────────────────────────────────────────────────────────
for (const [w, h, dpr] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 800], [1024, 768], [1093, 614], [911, 512], [390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(500)
  // Cortado = fuera de la CAJA de la tabla (que se desplaza por dentro), no
  // solo fuera de la ventana.
  const m = await p.evaluate(() => {
    const caja = document.querySelector(".driver-table-scroll")
    const c = caja.getBoundingClientRect()
    const botones = [...document.querySelectorAll(".driver-row-actions button")]
    return {
      desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      tablaSobra: caja.scrollWidth - caja.clientWidth,
      cortados: botones.filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > c.right + 1 || r.left < c.left - 1) }).length,
    }
  })
  await p.screenshot({ path: `${SALIDA}/${w}-lista.png` })
  if (w > 600) {
    assert.equal(m.cortados, 0, `${w}: ninguna acción cortada`)
    assert.ok(m.tablaSobra <= 0, `${w}: la tabla entra sin barra (${m.tablaSobra} px)`)
  }
  await p.screenshot({ path: `${SALIDA}/${w}-lista.png` })
  console.log(`  ${w}: desborde ${m.desborde} px, tabla sobra ${m.tablaSobra} px, acciones cortadas ${m.cortados}`)
}
await ctx.close()

// ── la direccion de la vista previa redirige a la pantalla ────────────
{
  const ctx1 = await nav.newContext({ viewport: { width: 1440, height: 900 } })
  await instalar(ctx1, null)
  const r = await ctx1.newPage()
  await r.goto(`${BASE}/app/company-001/conductores-previa`, { waitUntil: "networkidle" }).catch(() => {})
  await r.getByText("Licencias de conducir").first().waitFor({ timeout: 15000 })
  assert.match(new URL(r.url()).pathname, /\/app\/company-001\/conductores$/, `la vista previa redirige: ${r.url()}`)
  await ctx1.close()
  console.log("  /conductores-previa redirige a /conductores")
}

// ── quien solo ve, y quien edita pero no borra ────────────────────────
// Desde el reemplazo la ruta pide `drivers-view`, asi que ahora se puede
// medir lo que cada uno NO tiene que ver.
// Carla con una foto guardada, para que «Quitar foto» tenga donde estar.
api.archivos.set(9001, { mime: "image/jpeg", cuerpo: JPG })
api.conductores.find((c) => c.nombre === "Carla Soto").licencia.archivos =
  [{ id: 9001, tipo: "frente", nombre: "frente.jpg", mime: "image/jpeg", bytes: JPG.length }]
const PROHIBIDO = {
  "solo ver": { permisos: { "drivers-view": { view: true }, "drivers-manage": {} },
    nada: ["Agregar conductor", "Editar datos y fotos", "Renovar licencia", "Dar de baja", "Eliminar definitivamente", "Quitar foto: frente", "Reactivar"] },
  "edita sin borrar": { permisos: { "drivers-view": { view: true }, "drivers-manage": { view: true, create: true, edit: true } },
    nada: ["Dar de baja", "Eliminar definitivamente", "Reactivar"], si: ["Editar datos y fotos", "Quitar foto: frente"] },
}
for (const [quien, caso] of Object.entries(PROHIBIDO)) {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } })
  await instalar(c, caso.permisos)
  const v = await c.newPage()
  await v.goto(RUTA, { waitUntil: "networkidle" }).catch(() => v.goto(RUTA, { waitUntil: "networkidle" }))
  await v.getByText("Licencias de conducir").first().waitFor({ timeout: 15000 })
  await v.waitForTimeout(800)
  const lista = await v.innerText(".driver-table-scroll")
  assert.match(lista, /Carla Soto/, `${quien}: ve la lista`)
  if (quien === "solo ver")
    assert.equal(await v.locator(".driver-renew-button, .driver-export-control").count(), 0, `${quien}: ni renovar ni exportar en la lista`)
  await v.getByRole("button", { name: "Ver licencia de Carla Soto" }).click()
  const d = v.locator("dialog[open]")
  await d.waitFor({ timeout: 5000 })
  await v.waitForTimeout(400)
  const ofrecidos = []
  for (const nombre of caso.nada)
    if (await v.getByRole("button", { name: nombre, exact: true }).count()) ofrecidos.push(nombre)
  assert.deepEqual(ofrecidos, [], `${quien}: no se le ofrece ${ofrecidos.join(", ")}`)
  for (const nombre of caso.si || [])
    assert.ok(await d.getByRole("button", { name: nombre }).count(), `${quien}: sí ${nombre}`)
  console.log(`  ${quien}: ve la lista y la ficha, sin ${caso.nada.join(", ")}`)
  await c.close()
}
await nav.close()
console.log("OK conductores")
