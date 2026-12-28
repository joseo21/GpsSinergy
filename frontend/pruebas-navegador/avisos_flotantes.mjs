/*
 * LOS AVISOS FLOTANTES (28-12-2026, pendientes 0a38281d y 854e29a1), en cinco
 * tamaños:
 *
 *   - una direccion de una empresa sin acceso lleva a la de por defecto con el
 *     aviso FLOTANTE: no empuja la pagina (antes era una franja arriba), queda
 *     dentro de la pantalla y se cierra
 *   - guardar la vista confirma «Vista «…» guardada.»; si la API falla, lo dice
 *
 *     SPEC=avisos_flotantes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
const ok = (c, t) => { console.log(`   ${c ? "ok   " : "FALLA"} ${t}`); if (!c) fallas.push(t) }
for (const [nombre, w, h, dpr] of ANCHOS) {
  console.log(`  ${nombre}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  let falla = false
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    if (u.pathname === "/api/workspaces" && q.method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
    if (u.pathname.startsWith("/api/workspaces") && q.method() !== "GET") {
      if (falla) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "falla de prueba" }) })
      const cuerpo = JSON.parse(q.postData() || "{}")
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: 77, name: cuerpo.name || "Vista principal", ownedByCurrentUser: true, owner: { id: 1 }, state: cuerpo.state || {}, companyId: "company-001" }) })
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
  })
  // 1 · empresa sin acceso
  const go = (u) => p.goto(`${BASE}${u}`, { waitUntil: "networkidle" })
  await go("/app/company-001/activos").catch(() => go("/app/company-001/activos"))
  await p.waitForTimeout(1500)
  const arribaSinAviso = await p.evaluate(() => document.querySelector("main")?.firstElementChild?.getBoundingClientRect().top)
  await go("/app/company-999/activos").catch(() => {})
  await p.waitForTimeout(2000)
  const aviso = p.locator("[data-prueba='aviso-sin-acceso-empresa']")
  const m = (await aviso.count()) ? await aviso.evaluate((e) => {
    const r = e.getBoundingClientRect()
    return { pos: getComputedStyle(e).position, dentro: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, texto: e.innerText }
  }) : null
  const arribaConAviso = await p.evaluate(() => document.querySelector("main")?.firstElementChild?.getBoundingClientRect().top)
  ok(m && m.pos === "fixed" && m.dentro && /company-999/.test(m.texto), `empresa sin acceso: aviso flotante dentro de la pantalla («${m?.texto?.split("\n")[0]}»)`)
  ok(Math.abs((arribaConAviso ?? 0) - (arribaSinAviso ?? 0)) < 2, `no empuja la página (${arribaSinAviso} → ${arribaConAviso})`)
  ok(/\/app\/company-001\//.test(p.url()), "y lleva a la empresa por defecto")
  if (await aviso.count()) { await aviso.getByRole("button", { name: "Cerrar aviso" }).click(); await p.waitForTimeout(200) }
  ok(!(await aviso.count()), "se cierra")
  // 2 · guardar la vista
  const guardarVista = async () => {
    const abrir = p.locator("header button").filter({ hasText: /vista/i }).filter({ visible: true }).first()
    await abrir.click()
    await p.waitForTimeout(300)
    await p.getByRole("button", { name: "Guardar", exact: true }).filter({ visible: true }).first().click()
    await p.waitForTimeout(800)
    const a = p.locator("[data-prueba='aviso-vista-guardada']")
    return (await a.count()) ? { texto: await a.innerText(), tipo: await a.getAttribute("data-tipo") } : null
  }
  const bien = await guardarVista()
  ok(bien?.tipo === "exito" && /Vista «Vista principal» guardada/.test(bien.texto), `guardar confirma: «${bien?.texto?.split("\n")[0]}»`)
  await p.keyboard.press("Escape")
  falla = true
  await p.reload({ waitUntil: "networkidle" })
  await p.waitForTimeout(1500)
  const mal = await guardarVista()
  ok(mal?.tipo === "error" && /No se pudo guardar la vista/.test(mal.texto), `si falla, lo dice: «${mal?.texto?.split("\n")[0]}»`)
  await p.screenshot({ path: `/salida/aviso-${nombre}.png` })
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK avisos_flotantes")
