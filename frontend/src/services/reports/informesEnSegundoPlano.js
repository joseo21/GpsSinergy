/*
 * LOS INFORMES LARGOS EN SEGUNDO PLANO (30-12-2026, funcion pedida por José).
 *
 * Se encargan al generador de los programados (`POST /api/informes/en-segundo-
 * plano`), que corre en su proxima vuelta (cada 5 minutos) y deja la corrida en
 * «Generados». Mientras la pagina esta abierta se mira cada 30 s si ya esta y
 * entonces se avisa, con «Ver» que abre la corrida. Los encargos pendientes se
 * recuerdan en el navegador (por persona) solo para seguir avisando despues de
 * recargar: el informe queda en «Generados» de todas formas.
 */
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { avisar } from "../../composables/ui/avisoFlotante.js"
import { recargarReportes } from "./apiReportsAdapter.js"

const CLAVE = "sinergy.informes.segundoPlano"
const CADA_MS = 30000
const MAX_HORAS = 6
let temporizador = null

const leer = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE) || "[]") } catch { return [] }
}
const escribir = (lista) => {
  try { localStorage.setItem(CLAVE, JSON.stringify(lista)) } catch { /* sin almacenamiento: avisa igual en esta pagina */ }
}
let pendientes = leer()

const revisar = async () => {
  const vigentes = pendientes.filter((p) => Date.now() - p.desde < MAX_HORAS * 3600000)
  if (!vigentes.length) { pendientes = []; escribir([]); detener(); return }
  for (const empresa of [...new Set(vigentes.map((p) => p.companyId))]) {
    let corridas
    try {
      corridas = (await pedirAutenticado(`/api/report-runs?companyId=${encodeURIComponent(empresa)}&limite=50`)) || []
    } catch { continue }
    for (const p of vigentes.filter((x) => x.companyId === empresa)) {
      const corrida = corridas.find((c) => String(c.scheduleId) === p.scheduleId)
      if (!corrida) continue
      pendientes = pendientes.filter((x) => x.scheduleId !== p.scheduleId)
      escribir(pendientes)
      recargarReportes().catch(() => {})
      if (corrida.error) {
        avisar(`No se pudo generar «${p.nombre}»: ${corrida.error}`, { tipo: "error", ms: 20000, prueba: "aviso-segundo-plano" })
      } else {
        avisar(`Tu informe «${p.nombre}» está listo en «Generados».`, {
          tipo: "exito", ms: 30000, prueba: "aviso-segundo-plano",
          accion: { texto: "Ver", alHacer: () => import("../../router/index.js").then(({ default: r }) => r.push(`/app/${empresa}/informes?corrida=${corrida.id}`)) },
        })
      }
    }
  }
  if (!pendientes.length) detener()
}

const detener = () => { clearInterval(temporizador); temporizador = null }
const vigilar = () => { if (!temporizador && pendientes.length) temporizador = setInterval(revisar, CADA_MS) }

/** Encarga el informe; devuelve el encargo o tira el error de la API. */
export const encargarInforme = async ({ companyId, templateId, nombre, desde, hasta, assetIds = [], parametros = {} }) => {
  const r = await pedirAutenticado("/api/informes/en-segundo-plano", {
    method: "POST",
    body: JSON.stringify({ companyId, templateId, name: nombre, desde, hasta, assetIds, parametros }),
  })
  pendientes = [...pendientes, { scheduleId: r.scheduleId, companyId, nombre: r.name || nombre, desde: Date.now() }]
  escribir(pendientes)
  vigilar()
  return r
}

/** Al entrar: si quedaron encargos de antes de recargar, se sigue mirando. */
export const retomarEncargos = () => vigilar()

/** Para las pruebas: mirar ya, sin esperar los 30 s. */
export const revisarEncargosAhora = () => revisar()
