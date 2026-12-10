/*
 * LA COLUMNA «LUGAR» Y LAS HORAS EN 24 H (10-12-2026).
 *
 * 1 · LUGAR. La API manda en `direccion` el texto «Ultima ubicacion
 *     registrada de …» cuando no tiene la direccion, y la tabla de vehiculos
 *     de Informes lo mostraba en todas las filas. Aca la API simulada manda
 *     ese texto en los cinco y el geocodificador (/api/geocode/lookup)
 *     contesta solo dos: esos dos dicen su direccion y los otros «—»; el
 *     texto no aparece NUNCA. En «Ejecutar» y en «Programar», en el
 *     computador (la tabla) y en el celular («Elegir vehículos»).
 *
 * 2 · HORAS. Con Firefox en ESPAÑOL y en INGLES, la hora de Programar y la
 *     hora limite de una OT de Mantenciones son las listas de 24 h: ningun
 *     `<input type="time">`, y ni «AM» ni «PM» en lo que se ve. El horario de
 *     una regla lo mide `pruebas-alertas/reglas_asistente.mjs`, contra la API
 *     de verdad.
 *
 *     SPEC=lugar_y_horas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"
import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const TEXTO = /[UÚ]ltima ubicaci[oó]n registrada/i
const CINCO = [1, 2, 3, 4, 5].map((i) => ({
  id: String(i), dbId: i, imei: `86512407200000${i}`, nombre: `Camión ${i}`, name: `Camión ${i}`, vehiculo: `Camión ${i}`,
  companyId: "company-001", tenantId: 1, assetType: "truck", activo: true, estado: "detenido",
  lat: -33.4 - i * 0.01, lng: -70.6 - i * 0.01, direccion: `Ultima ubicacion registrada de Camión ${i}`,
  metadata: {}, tags: [], assetTagIds: [],
}))
const clave = (a) => `${Math.round(a.lat * 1e4)},${Math.round(a.lng * 1e4)}`
const DIRECCIONES = { [clave(CINCO[0])]: "Av. Uno 101, Maipú", [clave(CINCO[1])]: "Calle Dos 202, Pudahuel" }

const nav = await firefox.launch()
const fallas = []
const instalar = async (ctx, { lugar = true } = {}) => {
  // Mantenciones PRIMERO: en Playwright gana la ULTIMA ruta registrada, y la
  // suya contesta todo /api/ con los datos de siempre (dos vehiculos).
  // El orden importa: gana la ULTIMA ruta. Primero lo externo (se corta),
  // despues Mantenciones, y arriba de todo --con «lugar»-- la de esta prueba.
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await instalarApiDeMantenciones(ctx, BASE)
  if (!lugar) return
  await ctx.route("**/api/**", (r) => {
    const url = new URL(r.request().url())
    let cuerpo
    if (/\/api\/geocode\/lookup/.test(url.pathname)) cuerpo = DIRECCIONES
    else if (lugar && /^\/api\/(devices|activos|assets)$/.test(url.pathname)) cuerpo = CINCO
    else if (/\/api\/informes\/(viajes|eventos-reglas|visitas-geocercas)\/opciones/.test(url.pathname)) {
      cuerpo = { ...para(r.request().url()), vehiculos: CINCO.map((c) => ({ deviceId: c.dbId, vehiculo: c.nombre })) }
    } else if (/\/api\/maintenance/.test(url.pathname)) cuerpo = undefined
    else cuerpo = para(r.request().url(), r.request().postData())
    if (cuerpo === undefined) return r.fallback()
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
}
const abrir = async (p, nombre, boton) => {
  const go = () => p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) })
    .filter({ has: p.getByRole("button", { name: boton }) }).last().getByRole("button", { name: boton }).click()
}

// ── 1 · LUGAR ─────────────────────────────────────────────────────────
for (const [ancho, w, h, dpr] of [["1440", 1440, 900, 1], ["telefono", 390, 844, 3]]) {
  const movil = ancho === "telefono"
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await instalar(ctx)
  const p = await ctx.newPage()
  for (const [cuadro, boton, nombre] of [["Ejecutar", "Ejecutar", "Kilometraje diario"], ["Programar", "Programar", "Viajes y detenciones"]]) {
    await abrir(p, nombre, boton)
    await p.waitForTimeout(1200)
    if (movil) await p.locator('[data-prueba="tarjeta-vehiculos"]').click()
    // Las direcciones llegan con un respiro (las filas visibles, y el lote).
    await p.waitForFunction(() => [...document.querySelectorAll('[data-prueba="lugar-vehiculo"]')]
      .some((c) => /Maipú/.test(c.innerText)), null, { timeout: 15000 }).catch(() => {})
    const lugares = await p.locator('[data-prueba="lugar-vehiculo"]').allInnerTexts()
    const texto = await p.evaluate(() => document.body.innerText)
    const conDireccion = lugares.filter((l) => /Maipú|Pudahuel/.test(l)).length
    const sinLugar = lugares.filter((l) => /^—/.test(l.trim())).length
    console.log(`  ${ancho.padEnd(8)} ${cuadro}: ${lugares.length} filas · ${conDireccion} con direccion · ${sinLugar} con «—»`)
    if (TEXTO.test(texto)) fallas.push(`${ancho} · ${cuadro}: aparece «Ultima ubicacion registrada»`)
    if (conDireccion !== 2) fallas.push(`${ancho} · ${cuadro}: ${conDireccion} filas con su direccion y eran 2`)
    if (sinLugar !== 3) fallas.push(`${ancho} · ${cuadro}: ${sinLugar} filas con «—» y eran 3`)
  }
  await ctx.close()
}

// ── 2 · HORAS EN 24 H, EN ESPAÑOL Y EN INGLES ─────────────────────────
const sinAmPm = (t) => !/\b(AM|PM)\b|[ap]\.\s?m\./i.test(t)
for (const idioma of ["es-CL", "en-US"]) {
  // Programar con la API de Informes; la OT, en otro contexto, con la de
  // Mantenciones (sus OT son de sus vehiculos).
  let ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, locale: idioma })
  await instalar(ctx)
  let p = await ctx.newPage()
  const medir = async (donde) => {
    const m = await p.evaluate(() => {
      const campos = [...document.querySelectorAll('[data-prueba="campo-hora"]')].filter((c) => c.offsetParent !== null)
      return { campos: campos.length, deNavegador: document.querySelectorAll('input[type="time"]').length,
        texto: campos.map((c) => [...c.querySelectorAll("select")].map((s) => s.selectedOptions[0]?.text || "").join(":")).join(" · "),
        opciones: campos.flatMap((c) => [...c.querySelectorAll("option")].map((o) => o.text)).join(" ") }
    })
    console.log(`  ${idioma} · ${donde}: ${m.campos} campo(s) de hora «${m.texto}», del navegador ${m.deNavegador}`)
    if (!m.campos) fallas.push(`${idioma} · ${donde}: no esta el campo de 24 h`)
    if (m.deNavegador) fallas.push(`${idioma} · ${donde}: hay ${m.deNavegador} campo(s) de hora del navegador`)
    if (!sinAmPm(`${m.texto} ${m.opciones}`)) fallas.push(`${idioma} · ${donde}: muestra AM o PM («${m.texto}»)`)
    return m
  }
  // Programar: la hora del envio, a las 20.
  await abrir(p, "Kilometraje diario", "Programar")
  await p.locator('[data-prueba="dialogo-programar"]').waitFor({ timeout: 20000 })
  await p.locator('[data-prueba="campo-hora"] [data-prueba="hora"]').first().selectOption("20")
  const prog = await medir("Programar")
  if (!/20:00/.test(prog.texto)) fallas.push(`${idioma} · Programar: elegida las 20, dice «${prog.texto}»`)
  // Mantenciones: la hora limite de una OT (Editar planificacion).
  await ctx.close()
  ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, locale: idioma })
  await instalar(ctx, { lugar: false })
  p = await ctx.newPage()
  const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.locator("main").getByRole("button", { name: /^Ordenes$/ }).first().click()
  await p.waitForTimeout(800)
  await p.locator("main").getByRole("button", { name: "Ver OT" }).first().click()
  await p.waitForTimeout(800)
  await p.getByRole("button", { name: "Editar planificacion", exact: true }).click()
  await p.waitForTimeout(800)
  await medir("Mantenciones · Hora limite")
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK lugar_y_horas")
