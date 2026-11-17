/*
 * CONDUCTORES (paquete 8 del rediseño, 12-11-2026).
 *
 *   la lista    primero lo que pide atencion; los estados arriba filtran;
 *               busqueda por nombre y por RUT escrito de cualquier forma;
 *               clase; los dados de baja aparte; dos paginas
 *   el alta     valida ANTES de mandar (RUT, clases, vencimiento), manda
 *               el RUT en una forma y las clases en orden, ESPERA la
 *               respuesta: un 409 deja el editor abierto con el motivo
 *   editar      manda SOLO lo que cambio y NINGUN campo de la licencia
 *   renovar     no deja vencer antes que la actual; la anterior pasa al
 *               historial
 *   la baja     pregunta, y manda `activo: false`
 *   exportar    el Excel lleva lo que se ve; el PDF es un PDF
 *   permisos    quien solo ve no ve Nuevo, Renovar, Editar, Dar de baja
 *               ni exportar; quien puede exportar, exporta
 *   telefono    sin desborde horizontal
 *
 *     SPEC=conductores.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync, readFileSync } from "node:fs"
import { inflateRawSync } from "node:zlib"
import { firefox } from "playwright"

import { CONDUCTORES, conductorDePrueba, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/conductores"
mkdirSync(SALIDA, { recursive: true })

const leerDelZip = (buf, nombre) => {
  let fin = buf.length - 22
  while (fin >= 0 && buf.readUInt32LE(fin) !== 0x06054b50) fin -= 1
  let pos = buf.readUInt32LE(fin + 16)
  for (let i = 0; i < buf.readUInt16LE(fin + 10); i += 1) {
    const metodo = buf.readUInt16LE(pos + 10)
    const tam = buf.readUInt32LE(pos + 20)
    const largoNombre = buf.readUInt16LE(pos + 28)
    const extra = buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32)
    const local = buf.readUInt32LE(pos + 42)
    if (buf.toString("utf8", pos + 46, pos + 46 + largoNombre) === nombre) {
      const datos = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
      const crudo = buf.subarray(datos, datos + tam)
      return (metodo === 8 ? inflateRawSync(crudo) : crudo).toString("utf8")
    }
    pos += 46 + largoNombre + extra
  }
  throw new Error(`${nombre} no está en el zip`)
}

const nav = await firefox.launch()

/*
 * Una API de conductores EN MEMORIA, con la forma de la de verdad: las
 * escrituras devuelven el conductor como queda. `forzar` deja contestar
 * una vez otra cosa (el 409 del alta).
 */
const abrir = async ({ usuario = null, ancho = 1440, alto = 900 } = {}) => {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, acceptDownloads: true })
  const p = await ctx.newPage()
  const errores = []
  const escrituras = []
  const forzar = new Map()
  let lista = structuredClone(CONDUCTORES)
  p.on("pageerror", (e) => errores.push(String(e)))
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|409/.test(m.text())) errores.push(`consola: ${m.text()}`)
  })
  p.on("dialog", (d) => d.accept())
  const json = (r, cuerpo, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const url = new URL(q.url())
    const ruta = url.pathname
    if (usuario && /\/api\/auth\/(me|refresh|login)/.test(ruta)) return json(r, usuario)
    if (!ruta.startsWith("/api/conductores")) return json(r, para(q.url(), q.postData()))
    if (q.method() === "GET") {
      assert.equal(url.searchParams.get("companyId"), "company-001", "la lista va con la empresa, sin prefijo doble")
      return json(r, { conductores: lista, porVencerDias: 30 })
    }
    const cuerpo = JSON.parse(q.postData() || "{}")
    escrituras.push({ metodo: q.method(), ruta, cuerpo })
    const forzada = forzar.get(`${q.method()} ${ruta}`)
    if (forzada) {
      forzar.delete(`${q.method()} ${ruta}`)
      return json(r, forzada.cuerpo, forzada.status)
    }
    const id = Number(ruta.split("/")[3])
    if (q.method() === "POST" && ruta === "/api/conductores") {
      const nuevo = conductorDePrueba(100, cuerpo.nombre, cuerpo.rut, "vigente", 365, cuerpo.licencia.vence, cuerpo.licencia.clases,
                                      { telefono: cuerpo.telefono })
      lista = [...lista, nuevo]
      return json(r, nuevo, 201)
    }
    const c = lista.find((x) => x.id === id)
    if (q.method() === "PATCH") Object.assign(c, cuerpo)
    if (ruta.endsWith("/renovaciones")) {
      c.historial = [{ ...c.licencia, vigente: false }, ...c.historial]
      c.licencia = { ...c.licencia, ...cuerpo, id: 999, vigente: true, motivo: "renovacion", creadaEn: new Date().toISOString() }
      c.estado = "vigente"
      c.diasParaVencer = 2000
    }
    return json(r, c, ruta.endsWith("/renovaciones") ? 201 : 200)
  })
  await p.goto(`${BASE}/app/company-001/conductores`, { waitUntil: "networkidle" })
  await p.locator("[data-prueba='conductores-estados']").waitFor({ timeout: 15000 })
  await p.waitForTimeout(500)
  return { ctx, p, errores, escrituras, forzar }
}

// Su tabla (commit 8257b44): una fila `tr` por conductor, y la ficha se
// abre con «Ver licencia», no apretando la fila.
const filas = (p) => p.locator("tr[data-prueba^='conductor-']")
const mostrando = (p) => p.innerText("[data-prueba='conductores-mostrando']")

// ── LA LISTA ────────────────────────────────────────────────────────────
const a = await abrir()
const { p } = a
await p.click("button[aria-label='Abrir menú']")
assert.ok(await p.locator("[data-prueba='menu-conductores']").count() > 0, "el menú ofrece Conductores")
// El menú se cierra con el velo, que es como lo cierra una persona.
await p.locator(".menu-velo").click({ position: { x: 1300, y: 400 } })
await p.locator(".menu-velo").waitFor({ state: "detached" }).catch(() => {})
assert.match(await mostrando(p), /1 a 10 de 11 conductores/, "11 activos, el dado de baja aparte")
assert.match(await filas(p).first().innerText(), /Beto Díaz/, "primero la vencida")
assert.match(await filas(p).nth(1).innerText(), /Carla Soto/, "después la que está por vencer")
// Su filtro único «Vencimiento»: estados y plazos con su cuenta.
const estados = await p.textContent("[data-prueba='conductores-estados']")
assert.match(estados, /Todas las licencias \(11\)/)
assert.match(estados, /Requieren atención \(2\)/)
assert.match(estados, /Vigentes \(9\)/)
assert.match(estados, /Por vencer \(1\)/)
assert.match(estados, /Vencidas \(1\)/)
assert.match(estados, /Vencen en los próximos 30 días \(1\)/, "Carla, en 12 días")
assert.match(estados, /Dados de baja \(1\)/)
// Su aviso flotante: las que requieren atención, calculadas al cargar.
const aviso = await p.innerText("[data-prueba='conductores-aviso']")
assert.match(aviso, /2 licencias requieren atención/)
assert.match(aviso, /Beto Díaz: vencida/)
assert.match(aviso, /Carla Soto: vence en 12 días/)
await p.screenshot({ path: `${SALIDA}/lista.png` })
await p.click("[data-prueba='conductores-aviso-ver']")
assert.match(await mostrando(p), /de\s+2 conductores\b/, "el aviso lleva a las que requieren atención")
assert.equal(await p.locator("[data-prueba='conductores-aviso']").count(), 0, "y se cierra")

await p.selectOption("[data-prueba='conductores-estados']", "vencida")
assert.match(await mostrando(p), /de\s+1 conductor\b/, "el estado filtra")
await p.selectOption("[data-prueba='conductores-estados']", "")
await p.fill("[data-prueba='conductores-buscar']", "9876545k")
assert.match(await filas(p).first().innerText(), /Beto/, "el RUT escrito sin puntos ni guion")
await p.fill("[data-prueba='conductores-buscar']", "")
await p.selectOption("[data-prueba='conductores-clase']", "A3")
assert.match(await mostrando(p), /de\s+1 conductor\b/, "la clase filtra")
await p.selectOption("[data-prueba='conductores-clase']", "")
await p.selectOption("[data-prueba='conductores-estados']", "baja")
assert.match(await filas(p).first().innerText(), /Luis Paredes/, "los dados de baja, con su filtro")
await p.selectOption("[data-prueba='conductores-estados']", "")
await p.fill("[data-prueba='conductores-buscar']", "beto")
await p.click("[data-prueba='conductores-limpiar']")
assert.match(await mostrando(p), /de\s+11 conductores/, "limpiar vuelve a todos")
console.log("  lista: orden por atención, estados, RUT, clase y dados de baja")

// ── EL ALTA ─────────────────────────────────────────────────────────────
await p.click("[data-prueba='conductores-nuevo']")
await p.click("[data-prueba='conductor-guardar']")
const editor = () => p.innerText("[data-prueba='conductor-editor']")
assert.match(await editor(), /Falta el RUT/)
assert.match(await editor(), /Elegí al menos una clase/)
assert.equal(a.escrituras.length, 0, "sin datos no se manda nada")
await p.fill("[data-prueba='conductor-rut']", "12345678-6")
await p.fill("[data-prueba='conductor-nombre']", "  Marta Pino ")
await p.click("[data-prueba='clase-B']")
await p.click("[data-prueba='clase-A2']")
await p.fill("[data-prueba='conductor-vence']", "2031-03-01")
await p.click("[data-prueba='conductor-guardar']")
assert.match(await editor(), /dígito verificador/, "el RUT se valida en la pantalla")
assert.equal(a.escrituras.length, 0)
await p.fill("[data-prueba='conductor-rut']", "123456785")
await p.locator("[data-prueba='conductor-rut']").blur()
assert.equal(await p.inputValue("[data-prueba='conductor-rut']"), "12.345.678-5", "y se escribe en una forma")
a.forzar.set("POST /api/conductores", { status: 409, cuerpo: { detail: "Ya hay un conductor con el RUT 12.345.678-5 en esta empresa" } })
await p.click("[data-prueba='conductor-guardar']")
await p.locator("[data-prueba='conductor-error']").waitFor()
assert.match(await p.innerText("[data-prueba='conductor-error']"), /Ya hay un conductor/, "un 409 deja el editor abierto con el motivo")
await p.click("[data-prueba='conductor-guardar']")
await p.locator("[data-prueba='conductor-editor']").waitFor({ state: "detached" })
const alta = a.escrituras.at(-1)
assert.equal(alta.cuerpo.rut, "12.345.678-5")
assert.equal(alta.cuerpo.nombre, "Marta Pino")
assert.deepEqual(alta.cuerpo.licencia.clases, ["A2", "B"], "las clases en el orden de la tabla")
assert.equal(alta.cuerpo.companyId, "company-001")
assert.match(await p.innerText("[data-prueba='conductor-detalle']"), /Marta Pino/, "y abre su detalle")
await p.click("[data-prueba='conductor-detalle-cerrar']")
console.log("  alta: valida antes de mandar, espera la respuesta, el 409 se ve")

// ── EDITAR Y RENOVAR ────────────────────────────────────────────────────
await p.click("[data-prueba='conductor-ver-2']")
assert.match(await p.innerText("[data-prueba='conductor-detalle']"), /Vence en\s+12 días/)
await p.click("[data-prueba='conductor-seccion-historial']")
assert.equal((await p.innerText("[data-prueba='conductor-historial']")).match(/Vencía el/g)?.length, 1, "una licencia anterior")
// Las acciones viven en «Licencia actual», como en el diseño (13-11-2026).
await p.click("[data-prueba='conductor-seccion-actual']")
await p.click("[data-prueba='conductor-editar']")
assert.equal(await p.locator("[data-prueba='conductor-vence']").count(), 0, "editar no ofrece la licencia")
await p.fill("[data-prueba='conductor-telefono']", "+56 9 1111 2222")
await p.click("[data-prueba='conductor-guardar']")
await p.locator("[data-prueba='conductor-editor']").waitFor({ state: "detached" })
assert.deepEqual(a.escrituras.at(-1), { metodo: "PATCH", ruta: "/api/conductores/2", cuerpo: { telefono: "+56 9 1111 2222" } },
  "el PATCH lleva solo el teléfono")

await p.click("[data-prueba='conductor-renovar']")
const antes = a.escrituras.length
await p.fill("[data-prueba='conductor-vence']", "2026-11-20")
await p.click("[data-prueba='conductor-guardar']")
assert.match(await editor(), /después de la licencia actual/, "no vence antes que la actual")
assert.equal(a.escrituras.length, antes)
await p.click("[data-prueba='conductor-clases-abrir']")
await p.click("[data-prueba='clase-A4']")
await p.fill("[data-prueba='conductor-vence']", "2032-11-23")
await p.click("[data-prueba='conductor-guardar']")
await p.locator("[data-prueba='conductor-editor']").waitFor({ state: "detached" })
const renovacion = a.escrituras.at(-1)
assert.equal(renovacion.ruta, "/api/conductores/2/renovaciones")
assert.deepEqual(renovacion.cuerpo.clases, ["A2", "A4"], "arranca con las clases actuales y suma la nueva")
await p.click("[data-prueba='conductor-seccion-historial']")
assert.equal((await p.innerText("[data-prueba='conductor-historial']")).match(/Vencía el/g)?.length, 2, "la anterior pasó al historial")
await p.screenshot({ path: `${SALIDA}/detalle.png` })
console.log("  editar manda solo lo que cambió; renovar no acorta y deja historial")

// ── LA BAJA ─────────────────────────────────────────────────────────────
await p.click("[data-prueba='conductor-seccion-actual']")
await p.click("[data-prueba='conductor-baja']")
await p.waitForTimeout(300)
assert.deepEqual(a.escrituras.at(-1).cuerpo, { activo: false }, "dar de baja, con su pregunta")
await p.click("[data-prueba='conductor-detalle-cerrar']")

// ── EXPORTAR ────────────────────────────────────────────────────────────
// «Exportar» abre su menú con los dos formatos, como en el diseño (13-11-2026).
await p.click("[data-prueba='conductores-exportar']")
const [dx] = await Promise.all([p.waitForEvent("download"), p.click("[data-prueba='conductores-excel']")])
const rx = `${SALIDA}/${dx.suggestedFilename()}`
await dx.saveAs(rx)
const visibles = Number((await mostrando(p)).match(/de\s+(\d+)/)[1])
const filasXls = (leerDelZip(readFileSync(rx), "xl/worksheets/sheet1.xml").match(/<row /g) || []).length
assert.equal(filasXls - 1, visibles, `el Excel lleva lo que se ve (${filasXls - 1} de ${visibles})`)
await p.click("[data-prueba='conductores-exportar']")
const [dp] = await Promise.all([p.waitForEvent("download"), p.click("[data-prueba='conductores-pdf']")])
const rp = `${SALIDA}/${dp.suggestedFilename()}`
await dp.saveAs(rp)
assert.equal(readFileSync(rp).subarray(0, 4).toString(), "%PDF")
console.log("  Excel con lo que se ve, y un PDF")
assert.deepEqual(a.errores, [], `errores: ${a.errores.join(" | ")}`)
await a.ctx.close()

// ── PERMISOS ────────────────────────────────────────────────────────────
const conPermisos = (permissions, nombre) => ({
  id: "user-009", dbId: 9, email: "x@prueba.cl", username: "x@prueba.cl", name: nombre, nombre, apellido: "",
  isPlatformAdmin: false, debeCambiarPassword: false,
  accesses: [{
    id: "90", userId: "user-009", companyId: "company-001", applicationId: "app-001", tenantId: 1,
    companyName: "Sinergy Interno", role: "4", roleId: "4", roleName: nombre, status: "active", alcance: "todos",
    modules: [{ moduleId: "drivers", enabled: true }, { moduleId: "assets", enabled: true }],
    functions: Object.entries(permissions).map(([functionId, p]) => ({ functionId, enabled: true, permissions: p })),
    scope: { type: "todos", assetIds: [], assetTagIds: [] },
    permissions,
  }],
})
const b = await abrir({ usuario: conPermisos({ "drivers-view": { view: true }, "assets-view": { view: true } }, "Visualizador") })
for (const gancho of ["conductores-nuevo", "conductores-exportar", "conductores-excel", "conductores-pdf", "conductor-renovar-1"]) {
  assert.equal(await b.p.locator(`[data-prueba='${gancho}']`).count(), 0, `quien solo ve no ve ${gancho}`)
}
await b.p.click("[data-prueba='conductor-ver-1']")
for (const gancho of ["conductor-editar", "conductor-renovar", "conductor-baja"]) {
  assert.equal(await b.p.locator(`[data-prueba='${gancho}']`).count(), 0, `ni ${gancho} en el detalle`)
}
assert.deepEqual(b.escrituras, [])
assert.deepEqual(b.errores, [], `errores: ${b.errores.join(" | ")}`)
await b.ctx.close()
const c = await abrir({ usuario: conPermisos({ "drivers-view": { view: true, export: true }, "assets-view": { view: true } }, "Operador") })
assert.equal(await c.p.locator("[data-prueba='conductores-exportar']").count(), 1, "con permiso de exportar, exporta")
assert.equal(await c.p.locator("[data-prueba='conductores-nuevo']").count(), 0, "pero no crea")
await c.ctx.close()
console.log("  permisos: solo ver no muestra ninguna acción; exportar es su propio permiso")

// ── TELEFONO ────────────────────────────────────────────────────────────
const d = await abrir({ ancho: 390, alto: 844 })
const desborde = await d.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
assert.ok(desborde <= 0, `sin desborde horizontal: ${desborde}px`)
await d.p.screenshot({ path: `${SALIDA}/telefono.png`, fullPage: false })
await d.p.click("[data-prueba='conductor-ver-2']")
assert.equal(await d.p.locator("[data-prueba='conductor-detalle']").isVisible(), true)
assert.deepEqual(d.errores, [], `errores: ${d.errores.join(" | ")}`)
await d.ctx.close()
console.log("  teléfono: sin desborde, el detalle se abre")

await nav.close()
console.log("\n  OK: Conductores lista, da de alta, edita sin tocar la licencia, renueva con historial y respeta el permiso")
