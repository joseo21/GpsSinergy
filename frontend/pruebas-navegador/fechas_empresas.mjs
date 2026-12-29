/*
 * LAS FECHAS EN dd-mm-aaaa Y ELIMINAR UNA EMPRESA VACIA (17-12-2026).
 *
 *   FECHAS    con Firefox en INGLES y en ESPAÑOL, en 1.440, 1.024, zoom
 *             125/150 % y telefono: el campo dice «dd-mm-aaaa», un atajo lo
 *             llena en dd-mm-aaaa, escribir 05-12-2026 pide 2026-12-05, y el
 *             calendario (en castellano, de lunes a domingo) elige un dia.
 *             En la Bandeja, «Ejecutar informe» e Itinerarios.
 *   EMPRESAS  la cuenta de plataforma ve «Eliminar empresa»: deshabilitado con
 *             el motivo en una con datos, y en una vacia pide escribir el
 *             nombre antes de mandar el POST. Quien no es de plataforma no lo
 *             ve. (En el telefono la columna de acciones de su ficha no se
 *             muestra, como «Suspender»: su diseño.)
 *
 *     SPEC=fechas_empresas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIO, para } from "./datos.mjs"
// El periodo de la Bandeja es UN control desde el 29-12-2026 (alerts-0): se abre su panel.
const abrirFecha = async (pg) => { if (!(await pg.locator("[data-prueba='bandeja-fecha-panel']").isVisible())) await pg.locator("[data-prueba='bandeja-fecha-boton']").click() }


const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const IDIOMAS = ["en-US", "es-CL"].filter((l) => !process.env.IDIOMAS || process.env.IDIOMAS.split(",").includes(l))
const diaDeChile = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(d)
const cl = (iso) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`
const AYER = diaDeChile(new Date(Date.now() - 86400000))
const HOY = diaDeChile(new Date())
const DDMMAAAA = /^\d{2}-\d{2}-\d{4}$/
const noPlataforma = JSON.parse(JSON.stringify(USUARIO))
noPlataforma.isPlatformAdmin = false

const nav = await firefox.launch()
const fallas = []
for (const idioma of IDIOMAS) {
  for (const [ancho, w, h, dpr] of ANCHOS) {
    const falla = (t) => fallas.push(`${idioma} ${ancho}: ${t}`)
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: idioma })
    const p = await ctx.newPage()
    const errores = []
    p.on("pageerror", (e) => errores.push(String(e)))
    const pedidos = []
    let usuario = USUARIO
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
    await ctx.route("**/api/**", (r) => {
      const q = r.request(); const u = new URL(q.url())
      const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
      pedidos.push({ metodo: q.method(), ruta: u.pathname, query: Object.fromEntries(u.searchParams), cuerpo: q.postData() })
      if (/\/api\/auth\/(me|refresh|login)/.test(u.pathname)) return json(usuario)
      if (u.pathname === "/api/alertas/grupos") return json({ grupos: [], grupos_total: 0, alertas_total: 0, hayMas: false })
      if (u.pathname === "/api/alertas/resumen") return json({ sinAtender: 0, enCurso: 0, hoy: 0, masViejaS: 0, tarde: 0, reglasActivas: 1, porEquipo: [], conFiltro: null })
      if (u.pathname === "/api/companies" && q.method() === "GET") return json(EMPRESAS)
      const el = u.pathname.match(/^\/api\/companies\/(company-\d+)\/eliminacion$/)
      if (el && q.method() === "GET") return json(el[1] === "company-003" ? { puede: true, motivo: "", cuentas: {} }
        : { puede: false, motivo: "No se puede eliminar: tiene 3 activos y 2 usuarios. Muévelos o elimínalos primero.", cuentas: {} })
      if (el && q.method() === "POST") return json({ id: el[1], eliminada: true, filasDeAuditoriaConservadas: 2 })
      if (u.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
      if (q.method() !== "GET") return json({}, 201)
      return json(para(q.url(), q.postData()))
    })
    const ir = async (ruta) => { const go = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await go().catch(go); await p.waitForTimeout(1200) }
    const ultimo = (ruta) => pedidos.filter((x) => x.ruta === ruta).at(-1)

    // ── B · LA BANDEJA ──
    try {
      await ir("alertas")
      const desde = p.locator("[data-prueba='bandeja-desde']")
      const hasta = p.locator("[data-prueba='bandeja-hasta']")
      if ((await desde.getAttribute("placeholder")) !== "dd-mm-aaaa") falla(`Bandeja: el campo dice «${await desde.getAttribute("placeholder")}»`)
      await abrirFecha(p); await p.locator("[data-prueba='bandeja-fecha']").selectOption("ayer"); await p.waitForTimeout(500)
      if ((await desde.inputValue()) !== cl(AYER)) falla(`Bandeja: «Ayer» muestra «${await desde.inputValue()}»`)
      await abrirFecha(p); await desde.fill(""); await desde.type("05-12-2026"); await desde.press("Tab"); await p.waitForTimeout(700)
      if (ultimo("/api/alertas/grupos")?.query.fechaDesde !== "2026-12-05") falla(`Bandeja: escribir 05-12-2026 pidió ${JSON.stringify(ultimo("/api/alertas/grupos")?.query)}`)
      await hasta.click(); await p.waitForTimeout(300)
      const cal = p.locator("[data-prueba='calendario']")
      const mes = await cal.locator("[data-prueba='calendario-mes']").innerText()
      if (!/^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) \d{4}$/i.test(mes)) falla(`Bandeja: el calendario dice «${mes}»`)
      const dia = `${HOY.slice(0, 8)}10` < "2026-12-05" ? null : `${HOY.slice(0, 8)}10`
      if (dia && dia >= "2026-12-05") {
        await cal.locator(`[data-prueba='calendario-dia-${dia}']`).click(); await p.waitForTimeout(700)
        if ((await hasta.inputValue()) !== cl(dia) || ultimo("/api/alertas/grupos")?.query.fechaHasta !== dia)
          falla(`Bandeja: el calendario eligió «${await hasta.inputValue()}», pidió ${ultimo("/api/alertas/grupos")?.query.fechaHasta}`)
      }
      if (await cal.count()) falla("Bandeja: el calendario no se cerró al elegir")
    } catch (e) { falla(`Bandeja: ${String(e.message).split("\n")[0]}`) }

    // ── B · EJECUTAR INFORME ──
    try {
      await ir("informes")
      await p.locator("article, div").filter({ has: p.getByText("Kilometraje diario", { exact: true }) })
        .filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last().getByRole("button", { name: "Ejecutar" }).click()
      const desde = p.locator("[data-prueba='desde']").filter({ visible: true }).first()
      await desde.waitFor({ timeout: 15000 })
      const v = await desde.inputValue()
      if (!DDMMAAAA.test(v)) falla(`Ejecutar informe: Desde muestra «${v}»`)
      await desde.fill(""); await desde.type("01-12-2026"); await desde.press("Tab"); await p.waitForTimeout(300)
      if ((await desde.inputValue()) !== "01-12-2026") falla(`Ejecutar informe: queda «${await desde.inputValue()}»`)
      await p.keyboard.press("Escape")
    } catch (e) { falla(`Ejecutar informe: ${String(e.message).split("\n")[0]}`) }

    // ── B · ITINERARIOS ──
    try {
      await ir("activos")
      await p.locator("main button", { hasText: "Itinerarios" }).first().click(); await p.waitForTimeout(1200)
      // Las fechas a mano aparecen con el rango personalizado.
      await p.locator("button", { hasText: /^Fecha$/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(500)
      const campos = p.locator("input[data-campo-fecha]").filter({ visible: true })
      const n = await campos.count()
      const valores = await campos.evaluateAll((els) => els.map((e) => e.value))
      if (!n || !valores.every((x) => DDMMAAAA.test(x))) falla(`Itinerarios: ${n} campos con «${valores.join(", ")}»`)
    } catch (e) { falla(`Itinerarios: ${String(e.message).split("\n")[0]}`) }

    // ── A · ELIMINAR EMPRESA (una sola vez por ancho, en español) ──
    if (idioma === "es-CL" && ancho !== "telefono") {
      try {
        await ir("empresas")
        const abrirFicha = async (nombre) => {
          await p.locator("tr", { hasText: nombre }).getByRole("button", { name: "Configurar empresa" }).click()
          await p.getByText("Resumen operativo").waitFor({ timeout: 8000 }); await p.waitForTimeout(800)
        }
        await abrirFicha("Transportes San Pedro")
        const boton = p.locator("[data-prueba='empresa-eliminar']")
        const motivo = await p.locator("[data-prueba='empresa-eliminar-motivo']").innerText().catch(() => "")
        if (!(await boton.isDisabled()) || !/tiene 3 activos y 2 usuarios/.test(motivo)) falla(`Empresas: con datos el botón ${await boton.isDisabled() ? "apagado" : "ACTIVO"}, «${motivo}»`)
        await p.keyboard.press("Escape"); await ir("empresas")
        await abrirFicha("Forestal Los Robles")
        await boton.click()
        const confirmar = p.locator("[data-prueba='empresas-eliminar-confirmar']")
        const apagado = await confirmar.isDisabled()
        await p.locator("[data-prueba='empresas-eliminar-nombre']").fill("Forestal Los Robles")
        await confirmar.click(); await p.waitForTimeout(800)
        const post = pedidos.filter((x) => x.metodo === "POST" && x.ruta === "/api/companies/company-003/eliminacion").at(-1)
        if (!apagado || !post || JSON.parse(post.cuerpo).nombre !== "Forestal Los Robles") falla(`Empresas: confirmar ${apagado ? "apagado" : "ACTIVO"} sin nombre, POST ${post?.cuerpo}`)
        // Sin ser de plataforma, no se ofrece.
        usuario = noPlataforma
        await ir("empresas")
        const filas = await p.locator("tr", { hasText: "Forestal Los Robles" }).getByRole("button", { name: "Configurar empresa" }).count()
        if (filas) { await abrirFicha("Forestal Los Robles"); if (await boton.count()) falla("Empresas: sin ser de plataforma se ofrece eliminar") }
        usuario = USUARIO
        console.log(`  ${idioma} ${ancho.padEnd(9)} Empresas: con datos explica por qué, la vacía pide el nombre y manda el POST`)
      } catch (e) { falla(`Empresas: ${String(e.message).split("\n")[0]}`) }
    }
    if (errores.length) falla(errores.join(" | "))
    console.log(`  ${idioma} ${ancho.padEnd(9)} fechas: Bandeja, Ejecutar informe e Itinerarios en dd-mm-aaaa`)
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK fechas_empresas (${IDIOMAS.length} idiomas x ${ANCHOS.length} anchos)`)
