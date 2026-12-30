/*
 * LOS NOMBRES DE LOS GRUPOS DE GEOCERCAS (30-12-2026, pendientes 1df70d77 y
 * edb074e5): renombrar «prueba» a «PRUEBA» SE GUARDA (antes contaba como «sin
 * cambios») y «Sin grupo» no se puede usar al crear ni al renombrar. Cinco tamaños.
 *
 *     SPEC=geocercas_grupos_nombre.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const escrituras = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() !== "GET" && /geofence/.test(u.pathname)) { escrituras.push({ m: q.method(), ruta: u.pathname, cuerpo: q.postData() }); return json({ ok: true, name: JSON.parse(q.postData() || "{}").name }) }
    if (u.pathname === "/api/geofences") return json([{ id: "geofence-1", name: "Bodega", groupName: "prueba", groupIds: ["1"], type: "circle", active: true,
      companyId: "company-001", center: { lat: -33.44, lng: -70.65 }, radius: 300 }])
    if (u.pathname === "/api/geofence-groups") return json([{ id: "group-1", name: "prueba", companyId: "company-001", count: 1, color: "#3b82f6" }])
    return json(para(q.url(), q.postData()))
  })
  try {
    const go = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1500)
    await p.locator('[data-prueba="solapa-geocercas"]').click(); await p.waitForTimeout(600)
    await p.getByRole("button", { name: /^Grupos/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(500)
    // «Sin grupo» al crear
    const nuevo = p.getByPlaceholder("Nombre del grupo").filter({ visible: true }).first()
    await nuevo.fill("sin GRUPO")
    const crear = p.getByRole("button", { name: "Crear", exact: true }).filter({ visible: true }).first()
    if (!(await crear.isDisabled())) falla("«Sin grupo» se puede crear")
    if (!(await p.getByText("«Sin grupo» es la categoría automática").filter({ visible: true }).count())) falla("no dice por qué «Sin grupo» no")
    await nuevo.fill("")
    // Renombrar solo por mayusculas
    await p.getByRole("button", { name: "Renombrar" }).filter({ visible: true }).first().click()
    const campo = p.getByPlaceholder("Nuevo nombre").filter({ visible: true }).first()
    await campo.fill("Sin grupo")
    const guardar = p.getByRole("button", { name: "Guardar", exact: true }).filter({ visible: true }).first()
    if (!(await guardar.isDisabled())) falla("renombrar a «Sin grupo» se puede")
    await campo.fill("PRUEBA")
    if (await guardar.isDisabled()) falla("«prueba» → «PRUEBA» queda como sin cambios")
    await guardar.click(); await p.waitForTimeout(800)
    const patch = escrituras.find((e) => e.m === "PATCH")
    if (!patch || JSON.parse(patch.cuerpo).name !== "PRUEBA") falla(`renombrar mandó ${JSON.stringify(escrituras)}`)
    console.log(`  ${nombre.padEnd(9)} «Sin grupo» bloqueado al crear y renombrar · «PRUEBA» se guarda (${patch?.ruta})`)
  } catch (e) {
    await p.screenshot({ path: `/salida/grupos-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK geocercas_grupos_nombre")
