/*
 * LA CABECERA ACOSTADA Y LA BIBLIOTECA DE INFORMES (paquete 3 del
 * rediseño, 10-11-2026).
 *
 * Con el telefono acostado la cabecera iba en tres filas y se comia
 * ~180 de 390 px. Ahora va en UNA (`acostado:` en `style.css`). Se mide
 * la GEOMETRIA: la clase puede estar escrita y no aplicarse.
 *
 * Exige:
 *   - acostado (667x375, 844x390, 932x430): cabecera de 72 px o menos,
 *     con la ubicacion y el buscador a la vista y sin desborde lateral;
 *   - parado (390x844) la cabecera NO cambia de forma: sigue con la
 *     ubicacion en su propia fila;
 *   - en el telefono la primera tarjeta de Informes se ve entera sin
 *     desplazar, y las tarjetas no llevan el rotulo «Eventos» vacio;
 *   - en escritorio, en la vista de lista, cada titulo de columna queda
 *     sobre SU celda: hasta el 10-11-2026 habia un titulo «Eventos» sin
 *     celda y Estado y Acciones caian una columna corridos.
 *
 *     SPEC=cabecera_informes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/cabecera-informes"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const errores = []

const abrir = async (ancho, alto, ruta) => {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } })
  const p = await ctx.newPage()
  p.on("pageerror", (e) => errores.push(`${ancho}x${alto}: ${e}`))
  await ctx.route("**/*", async (r) =>
    r.request().url().startsWith(BASE) ? r.continue() : r.abort())
  await ctx.route("**/api/**", async (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(para(r.request().url(), r.request().postData())),
    }))
  await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" })
  await p.waitForTimeout(1500)
  return { ctx, p }
}

const cabecera = (p) =>
  p.evaluate(() => {
    const caja = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height, visible: r.width > 0 && r.height > 0 }
    }
    const ubic = document.querySelector("[data-prueba='ubicacion-actual']")
    return {
      header: caja(ubic.closest("header") || ubic.parentElement.parentElement.parentElement),
      ubicacion: caja(ubic),
      buscador: caja(document.querySelector("header input[type='search'], header input")),
      ancho: document.documentElement.scrollWidth,
    }
  })

// 1 · ACOSTADO: una sola fila
for (const [ancho, alto] of [[667, 375], [844, 390], [932, 430]]) {
  for (const ruta of ["/app/company-001/activos", "/app/company-001/informes"]) {
    const { ctx, p } = await abrir(ancho, alto, ruta)
    const g = await cabecera(p)
    const nombre = `acostado-${ancho}x${alto}${ruta.split("/").pop() === "informes" ? "-informes" : ""}`
    await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
    console.log(`${nombre}: cabecera ${Math.round(g.header.h)} px, buscador ${Math.round(g.buscador.w)} px`)
    assert.ok(g.header.h <= 72, `${nombre}: la cabecera mide ${g.header.h} px (tope 72)`)
    assert.ok(g.ubicacion.visible, `${nombre}: la ubicacion se ve`)
    assert.ok(g.buscador.visible && g.buscador.w >= 120, `${nombre}: el buscador se ve (${g.buscador.w} px)`)
    assert.ok(g.ancho <= ancho + 1, `${nombre}: la pagina desborda a ${g.ancho} px`)
    await ctx.close()
  }
}

// 2 · PARADO: no cambia de forma, y la primera tarjeta se ve
{
  const { ctx, p } = await abrir(390, 844, "/app/company-001/informes")
  const g = await cabecera(p)
  assert.ok(!g.ubicacion.visible, "parado: la ubicacion de dos lineas sigue escondida")
  assert.ok(g.header.h > 100, `parado: la cabecera conserva sus filas (${g.header.h} px)`)
  await p.waitForSelector("article button:has-text('Ejecutar')")
  const t = await p.evaluate(() => {
    const a = document.querySelector("main article")
    const r = a.getBoundingClientRect()
    return {
      arriba: r.top,
      abajo: r.bottom,
      eventos: [...document.querySelectorAll("main article")].some((x) => /^\s*eventos\s*$/im.test(x.innerText)),
      ancho: document.documentElement.scrollWidth,
      // La tarjeta crecia con su descripcion de una linea y el boton
      // quedaba recortado fuera de la caja (10-11-2026): sin desborde de
      // la PAGINA, asi que hay que mirar el boton.
      ejecutar: a.querySelector("button:last-of-type").getBoundingClientRect().right,
    }
  })
  await p.screenshot({ path: `${SALIDA}/telefono-informes.png` })
  assert.ok(t.ejecutar <= 390 - 16, `telefono: «Ejecutar» se ve entero (termina en ${t.ejecutar})`)
  console.log(`telefono: primera tarjeta de ${Math.round(t.arriba)} a ${Math.round(t.abajo)} px`)
  assert.ok(t.abajo <= 844, `telefono: la primera tarjeta se ve entera (termina en ${t.abajo})`)
  assert.ok(!t.eventos, "ninguna tarjeta lleva el rotulo «Eventos»")
  assert.ok(t.ancho <= 391, `telefono: la pagina desborda a ${t.ancho} px`)
  await ctx.close()
}

// 3 · ESCRITORIO, vista de lista: cada titulo sobre su celda
{
  const { ctx, p } = await abrir(1440, 900, "/app/company-001/informes")
  await p.waitForSelector("article button:has-text('Ejecutar')")
  await p.click("button[aria-label='Vista en lista']")
  await p.waitForTimeout(400)
  const c = await p.evaluate(() => {
    const filas = [...document.querySelectorAll("main article")]
    const titulos = filas[0].parentElement.previousElementSibling
    const xs = (el) => [...el.children].map((h) => Math.round(h.getBoundingClientRect().left))
    return { titulos: xs(titulos), fila: xs(filas[0]), textos: [...titulos.children].map((h) => h.innerText.trim()) }
  })
  await p.screenshot({ path: `${SALIDA}/escritorio-lista.png` })
  console.log(`lista: ${c.textos.join(" | ")}`)
  assert.equal(c.titulos.length, c.fila.length, "tantos titulos como celdas")
  c.titulos.forEach((x, i) =>
    assert.ok(Math.abs(x - c.fila[i]) <= 2, `«${c.textos[i]}» queda sobre su celda (${x} contra ${c.fila[i]})`))
  await ctx.close()
}

await nav.close()
assert.deepEqual(errores, [], `sin errores de pagina: ${errores.join(" | ")}`)
console.log("\n  OK: acostada la cabecera va en una fila; en el telefono la primera tarjeta se ve; en la lista cada titulo esta sobre su celda")
