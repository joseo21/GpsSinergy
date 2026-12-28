/*
 * EL CALENDARIO DE «REGISTRAR RENOVACION» (tanda 9, 23-12-2026, pendiente
 * 9854b603): elegir un dia en el calendario COMPLETA el campo, en los dos
 * campos de fecha, en cinco tamaños.
 *
 *     SPEC=calendario_renovacion.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CONDUCTORES, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/calendario_renovacion"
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
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1152, 720, 1.25], ["zoom150", 960, 600, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await instalar(ctx, null)
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const ir = () => p.goto(RUTA, { waitUntil: "networkidle" })
  await ir().catch(ir)
  await p.getByText("Licencias de conducir").first().waitFor({ timeout: 15000 })
  await p.waitForTimeout(800)
  const dialogo = p.locator("dialog[open]")
  await p.getByRole("button", { name: "Ver licencia de Beto Díaz" }).first().click()
  await dialogo.waitFor({ timeout: 5000 })
  await dialogo.getByRole("button", { name: "Renovar licencia" }).click()
  await p.waitForTimeout(400)
  for (const [n, campo] of [[0, "Fecha de renovacion"], [1, "Nueva fecha de vencimiento"]]) {
    const input = dialogo.locator("input[data-campo-fecha]").nth(n)
    await input.scrollIntoViewIfNeeded()
    await input.click()
    await p.waitForTimeout(400)
    const cal = p.locator('[data-prueba="calendario"]')
    const visible = await cal.isVisible().catch(() => false)
    // Un dia habilitado: el ultimo del mes visible que se pueda elegir.
    if (n === 1) { await p.locator(`[data-prueba="calendario-siguiente"]`).click({ timeout: 4000 }).catch(() => fallas.push(`${ancho}: «Mes siguiente» no recibe el clic`)); await p.waitForTimeout(200) }
    const dias = p.locator('[data-prueba^="calendario-dia-"]:not([disabled])')
    const cuantos = await dias.count()
    let elegido = ""
    // UN DIA DISTINTO DEL QUE YA TIENE EL CAMPO: «Fecha de renovacion» nace
    // con hoy, y elegir hoy pasaba aunque el clic no llegara.
    const antes = await input.inputValue()
    const todos = await dias.evaluateAll((xs) => xs.map((x) => x.dataset.prueba.replace("calendario-dia-", "")))
    const aIso = (v) => (/^\d{2}-\d{2}-\d{4}$/.test(v) ? `${v.slice(6)}-${v.slice(3, 5)}-${v.slice(0, 2)}` : v)
    const candidatos = todos.filter((d) => d !== aIso(antes))
    if (visible && candidatos.length) {
      elegido = n === 0 ? candidatos[0] : candidatos[Math.floor(candidatos.length / 2)]
      const d = p.locator(`[data-prueba="calendario-dia-${elegido}"]`)
      await d.click({ timeout: 4000 }).catch((e) => fallas.push(`${ancho}: ${campo}: el clic en el día no llega (${String(e.message).split("\n")[0]})`))
      await p.waitForTimeout(400)
    }
    const valor = await input.inputValue()
    const esperado = elegido ? `${elegido.slice(8, 10)}-${elegido.slice(5, 7)}-${elegido.slice(0, 4)}` : "(ninguno)"
    const sigueAbierto = await dialogo.count()
    const ok = visible && candidatos.length && valor === esperado && sigueAbierto
    console.log(`  ${ancho.padEnd(9)} ${campo}: calendario ${visible ? "abierto" : "NO ABRE"}, ${cuantos} días, elegido ${esperado}, el campo dice «${valor}»${sigueAbierto ? "" : ", EL DIÁLOGO SE CERRÓ"}`)
    if (!ok) fallas.push(`${ancho}: ${campo}: el campo dice «${valor}» y se eligió ${esperado}`)
  }
  await p.screenshot({ path: `${SALIDA}/${ancho}.png` })
  if (errores.length) fallas.push(`${ancho}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK calendario_renovacion")
