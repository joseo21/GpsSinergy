/*
 * NUESTRAS PANTALLAS PARA COMPARAR CON EL DISEÑO DE SEBASTIÁN (paquete 0).
 * No es una prueba: saca las fotos que `comparar/correr.sh` pone al lado
 * de las suyas. Corre sobre el bundle construido y la API simulada de
 * `datos.mjs`, igual que el resto de este directorio; esos datos son del
 * arnés y no entran al bundle.
 *
 *     ./pruebas-navegador/comparar/correr.sh
 */
import { firefox } from "playwright"

import { capturar } from "/prueba/comparar/capturar.mjs"
import { CATALOGO_ADMINISTRACION, CONDUCTORES, EMPRESAS, SIN_REPORTE, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const solo = (process.env.SOLO || "").split(",").filter(Boolean)

const { hechas, errores } = await capturar({
  firefox, base: BASE, lado: "nuestra", salida: "/salida/nuestra", solo,
  preparar: async (ctx, conSesion) => {
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
    await ctx.route("**/api/**", (r) => {
      const url = r.request().url()
      if (!conSesion && /\/api\/auth\//.test(url)) {
        return r.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"sin sesion"}' })
      }
      // Administracion se compara con sus tres empresas y sus usuarios,
      // que el resto de las pruebas no ve (ver datos.mjs).
      const ruta = new URL(url).pathname
      // Sin reporte, con sus catorce equipos (paquete 7).
      const admin = { "/api/companies": EMPRESAS, "/api/catalog": CATALOGO_ADMINISTRACION, "/api/users": USUARIOS,
                      "/api/offline": SIN_REPORTE(url), "/api/offline/historial": SIN_REPORTE(url),
                      "/api/conductores": { conductores: CONDUCTORES, porVencerDias: 30 } }[ruta]
      return r.fulfill({ status: 200, contentType: "application/json",
                         body: JSON.stringify(admin || para(url, r.request().postData())) })
    })
  },
})
console.log(`nuestra: ${hechas.length} capturas`)
if (errores.length) console.log("errores de página:\n  " + [...new Set(errores)].join("\n  "))
