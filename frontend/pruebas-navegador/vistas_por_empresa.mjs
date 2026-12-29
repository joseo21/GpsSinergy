/*
 * LAS VISTAS GUARDADAS SON POR EMPRESA (29-12-2026, pendiente 8780bbf5).
 * Una persona con vistas en dos empresas: en cada empresa la cabecera abre
 * una vista DE ESA empresa y la lista no muestra las de la otra. La
 * preferencia vieja (una por persona) apunta a la vista de la empresa 2: en
 * la empresa 1 no se usa. Entrar no escribe nada. Cinco tamaños.
 *
 *     SPEC=vistas_por_empresa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const espacio = (id, companyId, name) => ({ id, userId: "user-001", ownerName: "Prueba", companyId, name,
  state: { routePath: `/app/${companyId}/activos`, routeName: "Activos", viewSettings: {} },
  isDefault: false, sharedWithUserIds: [], ownedByCurrentUser: true, updatedAt: "2026-12-20T10:00:00Z" })
const ESPACIOS = [espacio("3", "company-001", "Vista Norte"), espacio("34", "company-002", "Vista Sur")]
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
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (/workspaces|preferences/.test(u.pathname) && q.method() !== "GET") escrituras.push(`${q.method()} ${u.pathname}`)
    if (u.pathname === "/api/companies") return json(EMPRESAS)
    if (u.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    if (u.pathname === "/api/workspaces") return json(ESPACIOS)
    if (u.pathname === "/api/me/preferences" && q.method() === "GET") return json({ "espacios.activo": "34" })
    return json(para(q.url(), q.postData()))
  })
  const vistaDe = async (empresa) => {
    const go = () => p.goto(`${BASE}/app/${empresa}/activos`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1500)
    if (!p.url().includes(`/app/${empresa}/`)) falla(`no quedó en ${empresa}: ${p.url()}`)
    return p.evaluate(() => [...document.querySelectorAll("[aria-label]")]
      .map((e) => e.getAttribute("aria-label")).filter((t) => /^Vista /.test(t)))
  }
  try {
    const en1 = await vistaDe("company-001")
    if (!en1.includes("Vista Norte") || en1.includes("Vista Sur")) falla(`empresa 1 muestra ${JSON.stringify(en1)}`)
    const en2 = await vistaDe("company-002")
    if (!en2.includes("Vista Sur") || en2.includes("Vista Norte")) falla(`empresa 2 muestra ${JSON.stringify(en2)}`)
    if (escrituras.length) falla(`entrar escribió ${escrituras.join(", ")}`)
    console.log(`  ${nombre.padEnd(9)} empresa 1 «${en1.join(", ")}» · empresa 2 «${en2.join(", ")}» · escrituras ${escrituras.length}`)
  } catch (e) {
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK vistas_por_empresa")
