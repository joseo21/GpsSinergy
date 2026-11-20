/*
 * FLOTA EN PRODUCCION, CON SESION REAL (19-11-2026): cuantos activos dibuja
 * y con que empresa se pidieron. Solo lee: aborta todo lo que no sea GET a
 * /api/ salvo la sesion. La clave entra por --env-file y no se imprime.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const USUARIO = process.env.VERIFICADOR_USUARIO || process.env.PRUEBA_EMAIL
const CLAVE = process.env.VERIFICADOR_CLAVE || process.env.PRUEBA_PASSWORD
const EMPRESA = process.env.EMPRESA || "company-001"
const nav = await firefox.launch()
const p = await (await nav.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const pedidos = []
const abortadas = []
await p.route("**/api/**", (r) => {
  const q = r.request(); const u = new URL(q.url())
  if (u.pathname.startsWith("/api/assets") || u.pathname.startsWith("/api/live")) pedidos.push(u.pathname + u.search)
  if (q.method() === "GET" || u.pathname.startsWith("/api/auth/")) return r.continue()
  abortadas.push(`${q.method()} ${u.pathname}`)
  return r.abort()
})
await p.goto(`${BASE}/login`, { waitUntil: "networkidle" })
await p.locator("input[autocomplete=username]").fill(USUARIO)
await p.locator("input[autocomplete=current-password]").fill(CLAVE)
await p.locator("button[type=submit]").click()
await p.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 })
const ir = () => p.goto(`${BASE}/app/${EMPRESA}/activos`, { waitUntil: "networkidle" })
await ir().catch(ir)
await p.locator("text=/de \\d+ activos?/").first().waitFor({ timeout: 30000 })
const m = /(\d+)\s*[-–]\s*(\d+)\s*de\s*(\d+)\s*activos?/.exec(await p.innerText("main"))
console.log(`   ${EMPRESA}: Flota dibuja ${m?.[3]} activos`)
console.log(`   pedidos: ${[...new Set(pedidos)].join("  ")}`)
await p.screenshot({ path: `/salida/flota_${EMPRESA}.png` })
await nav.close()
assert.deepEqual(abortadas, [], `intento escribir: ${abortadas.join(", ")}`)
console.log("OK flota")
