/*
 * «ABRIR EMPRESA» LLEVA A LA FLOTA DE ESA EMPRESA (19-11-2026).
 *
 * El defecto que encontro el usuario: desde Empresas, «Abrir empresa» de
 * Sinergy Interno iba a `/app/company-001/activos` --la direccion era la
 * buena-- y Flota decia «No se encontraron activos». Flota pedia
 * `/api/assets` SIN empresa, y la API sin `companyId` contesta la del
 * PRIMER acceso del usuario: para la cuenta de plataforma, la primera por
 * nombre («Empresa de prueba Sinergy», sin vehiculos). El vivo, igual, iba
 * siempre con `tenant_id=1`.
 *
 * La API simulada hace LO MISMO que la real: sin `companyId` contesta una
 * empresa vacia, y con `companyId` la flota de esa. Asi la prueba falla con
 * el codigo viejo y pasa con el arreglo. Para CADA empresa, por los dos
 * botones (el de la tarjeta del catalogo y el de la ficha), y contra la
 * Flota que se abre directo por la direccion --la del menu--:
 *
 *   la direccion   `/app/<company-NNN>/activos`, sin prefijo doble
 *   los pedidos    `/api/assets?companyId=<la misma>` y el vivo con su numero
 *   la lista       la flota de ESA empresa, igual que abriendola directo
 *
 *     SPEC=abrir_empresa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, EQUIPOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/abrir_empresa"
mkdirSync(SALIDA, { recursive: true })

// La flota de cada empresa activa: la 001 con los dos camiones de siempre,
// la 002 con uno propio. La 003 esta inactiva y no se abre.
const FLOTA = {
  "company-001": EQUIPOS,
  "company-002": [{ ...EQUIPOS[0], id: "31", imei: "865124072000031", nombre: "Tolva Maipú", name: "Tolva Maipú",
    patente: "SPTR31", plate: "SPTR31", companyId: "company-002", tenantId: 2 }],
}
const ACTIVAS = EMPRESAS.filter((e) => e.status === "active").map((e) => e.id)

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
const pedidos = []
p.on("pageerror", (e) => errores.push(String(e)))
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const url = new URL(q.url())
  const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
  pedidos.push(url.pathname + url.search)
  if (url.pathname === "/api/companies") return json(EMPRESAS)
  if (url.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
  // Como la API real: sin empresa, la del primer acceso por nombre, que es
  // una empresa SIN vehiculos.
  if (url.pathname === "/api/assets" && q.method() === "GET")
    return json(FLOTA[url.searchParams.get("companyId")] || [])
  if (url.pathname === "/api/live") {
    const tenant = url.searchParams.get("tenant_id")
    return json(tenant ? (FLOTA[`company-${String(tenant).padStart(3, "0")}`] || []) : [])
  }
  return json(para(q.url(), q.postData()))
})

const cuentaDeFlota = async () => {
  await p.locator("text=/de \\d+ activos?/").first().waitFor({ timeout: 15000 }).catch(() => {})
  const texto = await p.innerText("main")
  const m = /(\d+)\s*[-–]\s*(\d+)\s*de\s*(\d+)\s*activos?/.exec(texto)
  return m ? Number(m[3]) : (/No se encontraron activos/.test(texto) ? 0 : -1)
}

const irAEmpresas = async () => {
  const ir = () => p.goto(`${BASE}/app/company-001/empresas`, { waitUntil: "networkidle" })
  await ir().catch(ir)
  await p.locator("main tr", { hasText: "Sinergy Interno" }).first().waitFor({ timeout: 15000 })
}

for (const id of ACTIVAS) {
  const empresa = EMPRESAS.find((e) => e.id === id)
  const esperada = (FLOTA[id] || []).length

  // La referencia: la Flota abierta directo por su direccion, como el menu.
  // Un `goto` justo despues de una navegacion interna lo aborta Firefox
  // (NS_BINDING_ABORTED): se reintenta, como en las demas pruebas.
  const directo = () => p.goto(`${BASE}/app/${id}/activos`, { waitUntil: "networkidle" })
  await directo().catch(directo)
  const directa = await cuentaDeFlota()
  assert.equal(directa, esperada, `${empresa.name}: abierta directo muestra su flota (${directa})`)

  for (const camino of ["ficha", "catalogo"]) {
    await irAEmpresas()
    pedidos.length = 0
    if (camino === "ficha") {
      await p.locator("main tr", { hasText: empresa.name }).getByRole("button", { name: "Configurar empresa" }).click()
      await p.getByRole("button", { name: "Abrir empresa" }).first().click()
    } else {
      await p.getByRole("button", { name: "Vista cuadrícula" }).click()
      await p.locator("main article", { hasText: empresa.name }).getByRole("button", { name: "Abrir empresa" }).click()
    }
    await p.waitForURL((u) => u.pathname.endsWith("/activos"), { timeout: 15000 })
    const ruta = new URL(p.url()).pathname
    assert.equal(ruta, `/app/${id}/activos`, `${empresa.name} (${camino}): la direccion es la de su Flota`)
    const cuenta = await cuentaDeFlota()
    assert.equal(cuenta, directa, `${empresa.name} (${camino}): la misma flota que desde el menu (${cuenta} contra ${directa})`)
    const deActivos = pedidos.filter((u) => u.startsWith("/api/assets?") || u === "/api/assets")
    assert.ok(deActivos.every((u) => u === `/api/assets?companyId=${id}`),
      `${empresa.name} (${camino}): la flota se pide con SU empresa: ${deActivos.join(", ")}`)
    const vivos = pedidos.filter((u) => u.startsWith("/api/live"))
    assert.ok(vivos.every((u) => u === `/api/live?tenant_id=${Number(id.replace(/\D/g, ""))}`),
      `${empresa.name} (${camino}): el vivo con SU empresa: ${vivos.join(", ")}`)
    await p.screenshot({ path: `${SALIDA}/${id}-${camino}.png` })
    console.log(`  ${empresa.name} por la ${camino}: ${ruta}, ${cuenta} activos (directo ${directa})`)
  }
}

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK abrir_empresa")
