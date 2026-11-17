/*
 * NUESTRA PLATAFORMA CON LOS DATOS DE VERDAD, para el lado a lado
 * (13-11-2026): el bundle sin desplegar, servido en `localhost:8081` con
 * /api/ reenviado a produccion, y el usuario de solo lectura
 * «verificador» entrando por el formulario.
 *
 * SOLO LEE, igual que `produccion/verificar.mjs`: toda peticion a /api/
 * que no sea GET se aborta, salvo el login y la renovacion de la sesion,
 * y se cuenta. La clave llega por el entorno y no se imprime.
 */
import { firefox } from "playwright"

import { capturar } from "/comparar/capturar.mjs"

const BASE = "http://localhost:8081"
const USUARIO = process.env.VERIFICADOR_USUARIO
const CLAVE = process.env.VERIFICADOR_CLAVE
if (!USUARIO || !CLAVE) throw new Error("faltan las credenciales del verificador")
const PERMITIDAS = /\/api\/auth\/(login|refresh|logout)/
const solo = (process.env.SOLO || "").split(",").filter(Boolean)
const bloqueadas = []

const { hechas, errores } = await capturar({
  firefox, base: BASE, lado: "nuestra", salida: "/salida/nuestra", solo,
  preparar: async (ctx) => {
    await ctx.route("**/api/**", (r) => {
      const req = r.request()
      if (req.method() !== "GET" && !PERMITIDAS.test(req.url())) {
        bloqueadas.push(`${req.method()} ${new URL(req.url()).pathname}`)
        return r.abort()
      }
      return r.continue()
    })
  },
  entrar: async (p) => {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
    await p.fill("input[autocomplete='username']", USUARIO)
    await p.fill("input[autocomplete='current-password']", CLAVE)
    await Promise.all([
      p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }),
      p.click("button[type='submit']"),
    ])
    await p.waitForTimeout(2500)
  },
})
console.log(`nuestra (datos reales): ${hechas.length} capturas`)
if (bloqueadas.length) console.log(`escrituras bloqueadas: ${[...new Set(bloqueadas)].join(" · ")}`)
if (errores.length) console.log("errores:\n  " + [...new Set(errores)].join("\n  "))
