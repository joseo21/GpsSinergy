/*
 * LA EMPRESA ELEGIDA SE MANTIENE AL NAVEGAR POR EL MENU (01-12-2026), con la
 * API simulada: el administrador de plataforma, tres empresas, y company-002
 * («Transportes San Pedro», que NO es la primera) abierta desde Empresas.
 * Recorre cada entrada del menu y anota la direccion y la empresa que dice la
 * cabecera; despues F5 en cada modulo y atras/adelante.
 *     SPEC=empresa_sidebar_local.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 *     SOLO=diagnostico  solo anota, sin exigir;  ESCALAS=todos  los cinco anchos
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, para } from "./datos.mjs"
import { recorrerElMenu } from "./recorridoDeEmpresa.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/empresa_sidebar"
mkdirSync(SALIDA, { recursive: true })
const ELEGIDA = "company-002"

// Un usuario de EMPRESA (no de plataforma) con dos empresas, como el
// verificador en produccion: solo ve. Es el caso que encontro el recorrido de
// produccion el 01-12-2026 (Flota y Sin reporte eran una entrada por empresa).
const VE = { "assets-view": { view: true }, "assets-itinerary": { view: true }, "geofences-view": { view: true },
  "reports-view": { view: true }, "maintenance-view": { view: true }, "drivers-view": { view: true } }
const acceso = (n) => ({
  id: `20${n}`, userId: "user-020", companyId: `company-00${n}`, applicationId: `app-00${n}`, tenantId: n,
  companyName: EMPRESAS[n - 1].name, role: "4", roleId: "4", roleName: "Visualizador", status: "active", alcance: "todos",
  modules: ["assets", "geofences", "reports", "maintenance", "drivers"].map((moduleId) => ({ moduleId, enabled: true })),
  functions: Object.entries(VE).map(([functionId, permissions]) => ({ functionId, enabled: true, permissions })),
  scope: { type: "all-assets", assetIds: [], assetTagIds: [] }, permissions: VE,
})
const DOS_EMPRESAS = { id: "user-020", dbId: 20, email: "mira2@sinergy.cl", username: "mira2@sinergy.cl", name: "Mira Dos",
  nombre: "Mira", apellido: "Dos", isPlatformAdmin: false, debeCambiarPassword: false, accesses: [acceso(1), acceso(2)] }
const NOMBRE = EMPRESAS.find((e) => e.id === ELEGIDA).name

const nav = await firefox.launch()
const fallas = []
const ANCHOS = process.env.ESCALAS === "todos"
  ? [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  : [["1440", 1440, 900, 1]]
for (const caso of ["plataforma", "dos-empresas"]) {
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  // Un error en el setup de la barra no es un «pageerror»: Vue lo atrapa y lo
  // deja en la consola, y el menu queda vacio sin que nada falle (01-12-2026).
  p.on("console", (m) => { if (m.type() === "error" && /setup function|lexical declaration|before initialization|^\[(acceso|sin reporte|version)\]/i.test(m.text())) errores.push(m.text().slice(0, 200)) })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const url = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (caso === "dos-empresas" && /\/api\/auth\/(me|refresh|login)/.test(url.pathname)) return json(DOS_EMPRESAS)
    if (url.pathname === "/api/companies") return json(caso === "dos-empresas" ? EMPRESAS.slice(0, 2) : EMPRESAS)
    if (url.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    return json(para(q.url(), q.postData()))
  })
  const r = await recorrerElMenu({ p, BASE, empresa: ELEGIDA, nombre: NOMBRE, salida: `${SALIDA}/${caso}-${nombre}`,
    elegir: caso === "plataforma" ? "empresas" : "url", sinPermiso: "company-099" })
  if (caso === "dos-empresas") {
    const global = await p.locator("button[aria-label='Todas las empresas'], button[aria-controls='menu-global']").count()
    if (global) r.fallas.push("un usuario de empresa ve «Todas las empresas»")
    r.lineas.push(`  ${global ? "FALLA" : "ok   "} sin la seccion «Todas las empresas»`)
  }
  console.log(`\n== ${caso} · ${nombre}`)
  for (const l of r.lineas) console.log(l)
  fallas.push(...r.fallas.map((f) => `${caso} ${nombre}: ${f}`))
  if (errores.length) fallas.push(`${caso} ${nombre}: errores de pagina ${errores.join(" | ")}`)
  await ctx.close()
}
}
await nav.close()
if (process.env.SOLO === "diagnostico") console.log(`\n${fallas.length} fallas (diagnostico, no se exige)`)
else assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK empresa_sidebar_local")
