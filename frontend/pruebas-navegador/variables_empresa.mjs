/*
 * VARIABLES CALCULADAS: LA FLOTA DE LA EMPRESA DE LA DIRECCION (30-12-2026,
 * pendiente e979de0a). La API simulada contesta como la real: SIN companyId,
 * la flota de una empresa de prueba con un solo vehiculo («asupero»); CON el,
 * la de esa empresa. Una definicion alcanza 3 equipos: 2 de esta empresa y 1 de
 * otra, que tiene que aparecer NOMBRADO y no como un numero. Cinco tamaños.
 *
 *     SPEC=variables_empresa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const eq = (deviceId, vehiculo) => ({ deviceId, vehiculo, modelo: "FMC130", lecturas: 100, senales: ["speed", "ignition"],
  sensores: { can: false, sondas: 0, entradas: 0, nivel: false } })
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const pedidos = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/variables-calculadas" && q.method() === "GET") {
      pedidos.push(u.search)
      const empresa = u.searchParams.get("companyId")
      return json({
        variables: [{ id: 7, clave: "estado_vehiculo", etiqueta: "Estado del vehículo", unidad: "", formula: 'out["estado_vehiculo"] = 1',
          tabla: null, destino: "informe", activa: true, alcance: "equipos", modelos: [], equipos: [85, 86, 900], versiones: 1, mostrarEnDetalle: true }],
        equipos: empresa === "company-001" ? [eq(85, "SCLK84 CAN"), eq(86, "RHDR12 CAN"), eq(87, "JH3343")] : [eq(900, "asupero")],
        equiposElegidos: { 85: { nombre: "SCLK84 CAN", companyId: "company-001", empresa: "Sinergy Interno" },
          86: { nombre: "RHDR12 CAN", companyId: "company-001", empresa: "Sinergy Interno" },
          900: { nombre: "asupero", companyId: "company-035", empresa: "Empresa de prueba Sinergy" } },
        modelos: ["FMC130"], senales: {}, grupos: [], reservados: [], funciones: [], ficha: [], exponente: [-8, 8], plantillas: [], topes: {},
      })
    }
    return json(para(q.url(), q.postData()))
  })
  try {
    const go = () => p.goto(`${BASE}/app/company-001/configuracion/variables`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1500)
    if (!pedidos.some((s) => s.includes("companyId=company-001"))) falla(`pidió ${JSON.stringify(pedidos)}`)
    await p.getByRole("button", { name: "Editar estado_vehiculo" }).filter({ visible: true }).first().click(); await p.waitForTimeout(800)
    await p.getByRole("button", { name: /Vehículos|A qué vehículos/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(600)
    // El filtro «Compatibles» depende de correr el script (la API simulada no lo corre): se apaga.
    const compat = p.getByRole("button", { name: /Compatibles con este script/ }).filter({ visible: true }).first()
    if (await compat.isEnabled().catch(() => false)) { await compat.click(); await p.waitForTimeout(400) }
    const lista = await p.locator("body").innerText()
    if (!/SCLK84 CAN/.test(lista) || !/JH3343/.test(lista)) falla("la lista no tiene los vehículos de la empresa: " + (lista.match(/vehículos elegidos[\s\S]{0,400}/) || [""])[0].replace(/\n/g, " / "))
    if (!/3 vehículos elegidos/.test(lista)) falla("no dice 3 elegidos")
    const fuera = p.locator('[data-prueba="variables-elegidos-fuera"]').filter({ visible: true })
    const texto = (await fuera.count()) ? await fuera.innerText() : ""
    if (!/1 de Empresa de prueba Sinergy: asupero/.test(texto)) falla(`los de otra empresa: «${texto}»`)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (desborde > 1) falla(`desborde ${desborde} px`)
    console.log(`  ${nombre.padEnd(9)} pide ${pedidos[0]} · lista de la empresa · «${texto.trim()}»`)
  } catch (e) {
    await p.screenshot({ path: `/salida/variables-empresa-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK variables_empresa")
