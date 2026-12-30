/*
 * LOS INFORMES LARGOS EN SEGUNDO PLANO (30-12-2026), en los cinco tamaños:
 * «Ejecutar» con un periodo de 28 dias o mas ofrece «En segundo plano», que abre
 * «Programar» con «Una vez, ahora (en segundo plano)» y las fechas; el boton dice
 * «Generar en segundo plano» y manda POST /api/informes/en-segundo-plano con el
 * periodo, los vehiculos y los parametros del informe; avisa «Lo estamos
 * generando» y, cuando la corrida aparece, «está listo en Generados».
 * Con un periodo corto el boton no aparece.
 *
 *     SPEC=segundo_plano.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const INFORME = "Kilometraje diario"
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const encargos = []
  let listo = false
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/informes/en-segundo-plano") {
      encargos.push(JSON.parse(q.postData())); return json({ scheduleId: "bg-1", name: encargos.at(-1).name }, 201)
    }
    if (u.pathname === "/api/report-runs" && q.method() === "GET" && listo)
      return json([{ id: "77", scheduleId: "bg-1", name: encargos.at(-1)?.name, status: "listo", totalRows: 30 }])
    return json(para(q.url(), q.postData()))
  })
  try {
    const g = () => p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(1500)
    await p.locator("article, div").filter({ has: p.getByText(INFORME, { exact: true }) })
      .filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last().getByRole("button", { name: "Ejecutar" }).click()
    await p.waitForTimeout(800)
    const desde = p.locator('[data-prueba="desde"]').filter({ visible: true }).first()
    const hasta = p.locator('[data-prueba="hasta"]').filter({ visible: true }).first()
    await desde.fill("01-11-2026"); await desde.press("Tab")
    await hasta.fill("05-11-2026"); await hasta.press("Tab"); await p.waitForTimeout(300)
    if (await p.locator('[data-prueba="segundo-plano"]').filter({ visible: true }).count()) falla("con 5 días ofrece segundo plano")
    await hasta.fill("30-11-2026"); await hasta.press("Tab"); await p.waitForTimeout(300)
    const boton = p.locator('[data-prueba="segundo-plano"]').filter({ visible: true }).first()
    if (!(await boton.count())) throw new Error("con 30 días no ofrece «En segundo plano»")
    await boton.click(); await p.waitForTimeout(1200)
    const fechas = p.locator('[data-prueba="una-vez-fechas"]').filter({ visible: true }).first()
    if (!(await fechas.count())) throw new Error("Programar no abrió en «Una vez»")
    const valores = await fechas.locator("input").evaluateAll((xs) => xs.map((x) => x.value))
    if (valores.join("|") !== "01-11-2026|30-11-2026") falla(`las fechas: ${valores.join("|")}`)
    const guardar = p.locator('[data-prueba="guardar-programacion"]').filter({ visible: true }).first()
    const rotulo = (await guardar.innerText()).trim()
    if (rotulo !== "Generar en segundo plano") falla(`el botón dice «${rotulo}»`)
    await guardar.click(); await p.waitForTimeout(1200)
    const e = encargos.at(-1)
    if (!e || e.desde !== "2026-11-01" || e.hasta !== "2026-11-30" || !/^daily-km/.test(e.templateId) || !/\(01-11-2026 a 30-11-2026\)/.test(e.name)) falla(`mandó ${JSON.stringify(e)}`)
    const aviso = await p.locator('[data-prueba="aviso-encargado"]').innerText().catch(() => "")
    if (!/Lo estamos generando/.test(aviso)) falla(`no avisó el encargo: «${aviso}»`)
    listo = true
    await p.locator('[data-prueba="aviso-segundo-plano"]').waitFor({ timeout: 40000 })
    const final = await p.locator('[data-prueba="aviso-segundo-plano"]').innerText()
    if (!/está listo en «Generados»/.test(final)) falla(`el aviso final: «${final}»`)
    console.log(`  ${nombre.padEnd(9)} 5 días sin botón · 30 días → Programar «Una vez» ${valores.join("…")} · «${rotulo}» · encargo ${e?.desde}..${e?.hasta} · avisos ok`)
  } catch (err) {
    await p.screenshot({ path: `/salida/segundo-plano-${nombre}.png` }).catch(() => {})
    falla(String(err.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK segundo_plano")
