/* Captura el panel de filtros de CADA informe, para mirarlo. */
import { mkdirSync, writeFileSync } from "node:fs"
import { firefox } from "playwright"
import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const INFORMES = [
  ["km-basico", "Kilometraje diario"],
  ["km-pro", "Kilometraje diario — informe profesional"],
  ["exc-basico", "Excesos de velocidad"],
  ["exc-pro", "Excesos de velocidad — informe profesional"],
  ["motor-basico", "Horas de motor y ralentí"],
  ["motor-pro", "Horas de motor y ralentí — informe profesional"],
]

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 1000 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url())) }))

await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
await p.getByRole("button", { name: "Ejecutar" }).first().waitFor({ timeout: 30000 })

mkdirSync("/salida/filtros", { recursive: true })
const medidas = []

for (const [slug, nombre] of INFORMES) {
  const tarjeta = p.locator("article, div")
    .filter({ has: p.getByText(nombre, { exact: true }) })
    .filter({ has: p.getByRole("button", { name: "Ejecutar" }) })
    .last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
  await p.waitForTimeout(600)

  /* La medida que importa: la altura Y de cada input del panel. Si no
   * coinciden, la grilla esta desalineada -- que es el defecto reportado. */
  const campos = await p.evaluate(() => {
    /* Por marca y no por clase: el nombre de la clase cambia con el
     * diseño y la sonda dejaria de encontrar el panel en silencio. */
    const panel = document.querySelector('[data-prueba="filtros"]')
    if (!panel) return null

    const campos = [...panel.querySelectorAll("input, select")].map((el) => {
      const r = el.getBoundingClientRect()
      const lab = el.closest("label")?.querySelector("span")?.textContent?.trim() || "?"
      return { campo: lab, top: Math.round(r.top), alto: Math.round(r.height),
               ancho: Math.round(r.width), izq: Math.round(r.left) }
    })

    const bot = [...document.querySelectorAll("button")]
      .find((b) => /^Generar/i.test((b.textContent || "").trim()))
    const rb = bot?.getBoundingClientRect()
    const rp = panel.getBoundingClientRect()

    return {
      campos,
      boton: rb ? { top: Math.round(rb.top), alto: Math.round(rb.height),
                    derecha: Math.round(rb.right), debajo: rb.top > rp.bottom - 4,
                    pegadoDerecha: Math.abs(rb.right - rp.right) < 40 } : null,
    }
  })

  medidas.push({ informe: nombre, ...campos })
  await p.locator("section").first().screenshot({ path: `/salida/filtros/${slug}.png` })
  await p.getByRole("button", { name: "Cerrar", exact: true }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ state: "hidden", timeout: 15000 })
}

await nav.close()
writeFileSync("/salida/filtros/medidas.json", JSON.stringify({ medidas, errores }, null, 2))

let mal = 0
for (const m of medidas) {
  const c = m.campos || []
  /*
   * Alineacion POR FILA y no sobre todos los campos: con seis campos en
   * cinco columnas el sexto baja a una segunda fila, y ahi estar mas
   * abajo es lo correcto. Lo que no puede pasar es que dos campos de la
   * MISMA fila esten a distinta altura -- ese era el defecto.
   */
  const filas = new Map()
  for (const x of c) {
    const fila = [...filas.keys()].find((t) => Math.abs(t - x.top) < 24) ?? x.top
    filas.set(fila, [...(filas.get(fila) || []), x])
  }
  const desalineadas = [...filas.values()].filter(
    (g) => new Set(g.map((x) => x.top)).size > 1,
  )
  const tops = desalineadas.length ? desalineadas[0].map((x) => x.top) : [0]
  const altos = [...new Set(c.map((x) => x.alto))]
  const anchoFecha = [...new Set(c.filter((x) => /Desde$|Hasta/.test(x.campo)).map((x) => x.ancho))]

  const ok = desalineadas.length === 0 && altos.length === 1 && anchoFecha.length === 1
    && m.boton?.debajo && m.boton?.pegadoDerecha
  if (!ok) mal += 1

  console.log(`\n  ${m.informe}`)
  console.log(`    campos: ${c.map((x) => x.campo).join(" | ")}`)
  console.log(`    ${filas.size} fila(s); alineadas dentro de cada una: ${desalineadas.length === 0 ? "sí" : `NO ${tops}`}`)
  console.log(`    mismo alto     : ${altos.length === 1 ? `sí (${altos[0]}px)` : `NO ${altos}`}`)
  console.log(`    DESDE y HASTA del mismo ancho: ${anchoFecha.length === 1 ? `sí (${anchoFecha[0]}px)` : `NO ${anchoFecha}`}`)
  console.log(`    GENERAR al final y a la derecha: ${m.boton?.debajo && m.boton?.pegadoDerecha ? "sí" : `NO ${JSON.stringify(m.boton)}`}`)
}
console.log(`\n  ${mal === 0 ? "OK: los seis paneles alineados" : `${mal} panel(es) MAL`}`)
if (errores.length) console.log("\n  ERRORES:", errores)
