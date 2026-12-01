/*
 * «TODAS LAS EMPRESAS» MUESTRA DATOS DE TODAS (01-12-2026).
 *
 * La cuenta de plataforma, tres empresas activas con equipos sin reportar
 * (14, 3 y 2 en la API simulada), a 1.440, 1.024, zoom 125/150 % y telefono:
 *
 *   Sin reporte global   el total es la SUMA de lo que muestra Sin reporte
 *                        en cada empresa, la columna dice la empresa de cada
 *                        equipo, y el filtro Empresa deja elegir una sola
 *                        (y entonces cuenta lo de esa)
 *   Historial global     trae desconexiones de mas de una empresa
 *   Informes, Auditoria  traen datos, y la auditoria de mas de una empresa
 *   y Usuarios
 *
 * Hasta esa fecha la vista global pedia la PRIMERA empresa de la lista
 * (en produccion, «Empresa de prueba Sinergy», sin vehiculos) y decia cero.
 *
 *     SPEC=todas_las_empresas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, SIN_REPORTE, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const TRES = [EMPRESAS[0], EMPRESAS[1], { ...EMPRESAS[1], id: "company-004", tenantId: 4, name: "Áridos del Maule", applicationId: "app-004" }]
const CATALOGO = {
  ...CATALOGO_ADMINISTRACION,
  companies: TRES.map(({ id, tenantId, name, applicationId }) => ({ id, tenantId, name, status: "active", applicationId })),
  applications: TRES.map((e) => ({ id: e.applicationId, companyId: e.id, tenantId: e.tenantId, shortName: "APP", type: "Empresa cliente" })),
}
// Cuantos equipos sin reportar tiene cada empresa en la API simulada.
const CUANTOS = { "company-001": Infinity, "company-002": 3, "company-004": 2 }
const deEmpresa = (empresa, lista, campo) => (lista || []).slice(0, CUANTOS[empresa]).map((e, i) => {
  if (empresa === "company-001") return e
  const n = Number(empresa.slice(-3)) * 1000 + i
  return { ...e, id: `asset-${n}`, dbId: n, imei: `86900000${String(n).padStart(7, "0")}`, [campo]: `${e[campo] || "Equipo"} ${empresa.slice(-3)}` }
})

const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const url = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    const empresa = url.searchParams.get("companyId") || "company-001"
    if (url.pathname === "/api/companies") return json(TRES)
    if (url.pathname === "/api/catalog") return json(CATALOGO)
    if (url.pathname === "/api/users") return json(USUARIOS)
    if (url.pathname === "/api/audit") {
      // Como la API desde el 01-12: sin empresa (plataforma) todas, con su empresa.
      const filas = para(q.url())
      const todas = TRES.flatMap((e, i) => filas.slice(0, 3).map((f) => ({ ...f, timestamp: f.timestamp.replace(/:0\dZ$/, `:0${i}Z`), companyId: e.id })))
      return json(url.searchParams.get("companyId") ? todas.filter((f) => f.companyId === empresa) : todas)
    }
    if (url.pathname.startsWith("/api/offline")) {
      const base = SIN_REPORTE(q.url())
      if (url.pathname === "/api/offline") return json({ ...base, equipos: deEmpresa(empresa, base.equipos, "nombre") })
      if (url.pathname === "/api/offline/historial") return json({ ...base, episodios: deEmpresa(empresa, base.episodios, "nombre") })
      return json(base)
    }
    return json(para(q.url(), q.postData()))
  })
  const ir = async (ruta) => {
    const go = () => p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1500)
  }
  const cuenta = async () => {
    const t = await p.innerText(".unreported-workspace").catch(() => "")
    const m = t.match(/de (\d+) equipos?/i) || t.match(/(\d+) equipos?/i)
    return m ? Number(m[1]) : (/No se encontraron equipos/i.test(t) ? 0 : -1)
  }

  // Cada empresa por separado, como la ve su Sin reporte.
  const porEmpresa = {}
  for (const e of TRES) {
    await ir(`/app/${e.id}/offline`)
    porEmpresa[e.id] = await cuenta()
  }
  const suma = Object.values(porEmpresa).reduce((a, b) => a + b, 0)

  // La vista global.
  await ir("/offline")
  const global = await cuenta()
  const texto = await p.innerText(".unreported-workspace").catch(() => "")
  const conNombre = TRES.filter((e) => texto.includes(e.name)).map((e) => e.name)
  // El filtro Empresa: elegir una cuenta lo de esa.
  const filtro = p.locator(".unreported-workspace select").filter({ has: p.locator("option", { hasText: "Todas las empresas" }) }).first()
  let deUna = -1
  if (await filtro.count()) {
    if (!(await filtro.isVisible())) await p.getByRole("button", { name: /^Filtros/ }).first().click().catch(() => {})
    await filtro.selectOption({ label: TRES[1].name }).catch(() => {})
    await p.waitForTimeout(600)
    deUna = await cuenta()
  }
  // El historial global, con el filtro de vuelta en «Todas las empresas».
  if (await filtro.count()) await filtro.selectOption("all").catch(() => {})
  await p.waitForTimeout(400)
  await p.getByRole("button", { name: /Historial de desconexiones/ }).first().click().catch(() => {})
  await p.waitForTimeout(1500)
  const historial = await p.innerText(".unreported-workspace").catch(() => "")
  const historialEmpresas = TRES.filter((e) => historial.includes(e.name)).length

  // Informes, Auditoria y Usuarios globales.
  await ir("/informes")
  const informes = await p.locator("main article").count()
  await ir("/auditoria")
  const auditoria = await p.innerText("main").catch(() => "")
  const auditoriaEmpresas = TRES.filter((e) => auditoria.includes(e.name)).length
  // En el telefono la lista de auditoria no muestra la empresa (va en el
  // detalle): ahi se exige que haya filas.
  const auditoriaFilas = (auditoria.match(/Prueba Firefox|Marta Rojas|Sin sesión/g) || []).length
  await ir("/usuarios")
  const usuarios = await p.innerText("main").catch(() => "")
  const conUsuarios = USUARIOS.filter((u) => usuarios.includes(u.name)).length

  const linea = `${ancho.padEnd(9)} por empresa ${JSON.stringify(porEmpresa)} suma ${suma} · global ${global} · empresas en la lista ${conNombre.length} · filtro «${TRES[1].name}» ${deUna} · historial ${historialEmpresas} empresas · informes ${informes} · auditoria ${auditoriaEmpresas} empresas/${auditoriaFilas} filas · usuarios ${conUsuarios}`
  console.log(`  ${linea}`)
  if (global !== suma || global <= 0) fallas.push(`${ancho}: global ${global} y suma ${suma}`)
  if (conNombre.length < 2) fallas.push(`${ancho}: la lista no dice la empresa de cada equipo (${conNombre})`)
  if (deUna !== porEmpresa[TRES[1].id]) fallas.push(`${ancho}: filtrando una empresa cuenta ${deUna} y esa empresa muestra ${porEmpresa[TRES[1].id]}`)
  if (historialEmpresas < 2) fallas.push(`${ancho}: el historial global trae ${historialEmpresas} empresa(s)`)
  if (!informes) fallas.push(`${ancho}: Informes global vacio`)
  if (ancho === "telefono" ? auditoriaFilas < 3 : auditoriaEmpresas < 2) fallas.push(`${ancho}: la auditoria global trae ${auditoriaEmpresas} empresa(s), ${auditoriaFilas} filas`)
  if (!conUsuarios) fallas.push(`${ancho}: Usuarios global vacio`)
  if (errores.length) fallas.push(`${ancho}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK todas_las_empresas")
