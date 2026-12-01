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
const NOMBRE = EMPRESAS.find((e) => e.id === ELEGIDA).name

const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of (process.env.ESCALAS === "todos"
  ? [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  : [["1440", 1440, 900, 1]])) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const url = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (url.pathname === "/api/companies") return json(EMPRESAS)
    if (url.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    return json(para(q.url(), q.postData()))
  })
  const r = await recorrerElMenu({ p, BASE, empresa: ELEGIDA, nombre: NOMBRE, salida: `${SALIDA}/${nombre}`, elegir: "empresas", sinPermiso: "company-099" })
  console.log(`\n== ${nombre}`)
  for (const l of r.lineas) console.log(l)
  fallas.push(...r.fallas.map((f) => `${nombre}: ${f}`))
  if (errores.length) fallas.push(`${nombre}: errores de pagina ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
if (process.env.SOLO === "diagnostico") console.log(`\n${fallas.length} fallas (diagnostico, no se exige)`)
else assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK empresa_sidebar_local")
