/*
 * LAS PANTALLAS DE SEBASTIÁN, con sus datos de ejemplo (son los únicos
 * que su frontend tiene). Entra por SU formulario como su administrador
 * de ejemplo. Corre contra `localhost` a propósito: su código usa
 * `crypto.randomUUID`, que el navegador solo da en un contexto seguro, y
 * servido como `http://web` la pantalla muestra un error que no es suyo.
 */

import { firefox } from "playwright"

import { capturar } from "/comparar/capturar.mjs"

const BASE = "http://localhost:8080"
const MOSAICOS = /basemaps\.cartocdn\.com|tile\.openstreetmap|arcgisonline/
const solo = (process.env.SOLO || "").split(",").filter(Boolean)

const { hechas, errores } = await capturar({
  firefox, base: BASE, lado: "suya", salida: "/salida/suya", solo,
  preparar: async (ctx) => {
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) =>
      MOSAICOS.test(r.request().url()) ? r.continue() : r.abort())
  },
  entrar: async (p) => {
    await p.goto(`${BASE}/login`)
    await p.fill('input[placeholder="usuario@empresa.cl"]', "admin")
    await p.fill('input[type="password"]', "admin1234")
    await p.click('button[type="submit"]')
    await p.waitForTimeout(2500)
  },
})
console.log(`suya: ${hechas.length} capturas`)
if (errores.length) console.log("errores de página:\n  " + [...new Set(errores)].join("\n  "))
