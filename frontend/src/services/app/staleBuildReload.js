import { paginaSaliendo } from "../../utils/red/pedidoCortado.js"
/**
 * Recuperarse de un despliegue con la pestana abierta.
 *
 * Cada compilacion nombra sus trozos con un hash. Cuando se despliega
 * una version nueva, los archivos de la anterior dejan de existir; una
 * pestana que quedo abierta sigue pidiendo los viejos y recibe el
 * index.html del 404. El navegador no dice "tu version es vieja": dice
 * que bloqueo un modulo por tipo MIME `text/html` -- y la aplicacion se
 * queda a medias sin que nadie entienda por que.
 *
 * Es la unica falla de carga que se arregla sola recargando, asi que se
 * recarga. Lo demas -- sin red, error dentro del modulo -- no se toca:
 * recargar no lo arreglaria y esconderia el error real.
 */

const MARCA = "sinergy-recarga-por-version"

/* El navegador no da un codigo para esto: hay que mirar el texto, y cada
 * uno lo escribe distinto. */
export const esTrozoQueYaNoExiste = (motivo) => {
  const texto = String(motivo?.message || motivo || "")

  return (
    texto.includes("Failed to fetch dynamically imported module") ||
    texto.includes("error loading dynamically imported module") ||
    texto.includes("Importing a module script failed") ||
    // Firefox y Safari cuando el 404 devuelve el index.html.
    (texto.includes("MIME") && texto.includes("text/html")) ||
    texto.includes("Load failed")
  )
}

/**
 * Recarga UNA vez.
 *
 * La marca vive en `sessionStorage` y se limpia en cuanto la aplicacion
 * monta entera: sin eso, una version realmente rota recargaria en bucle
 * y no habria forma de leer el error.
 */
const recargarUnaVez = () => {
  // Si la pagina ya se esta yendo (recarga o cambio de direccion), el trozo
  // no cargo porque se corto: no hay version nueva ni nada que avisar.
  if (paginaSaliendo()) return false
  try {
    if (window.sessionStorage.getItem(MARCA)) {
      console.error("[version] el trozo sigue sin cargar despues de recargar")

      return false
    }

    window.sessionStorage.setItem(MARCA, "1")
  } catch {
    // Sin sessionStorage no hay como evitar el bucle: mejor no recargar.
    return false
  }

  console.warn("[version] hay una version nueva desplegada; recargando")
  window.location.reload()

  return true
}

export const instalarRecargaPorVersion = () => {
  if (typeof window === "undefined") return

  // Vite avisa con su propio evento cuando falla la precarga de un trozo.
  window.addEventListener("vite:preloadError", (evento) => {
    evento.preventDefault()
    recargarUnaVez()
  })

  window.addEventListener("unhandledrejection", (evento) => {
    if (esTrozoQueYaNoExiste(evento.reason)) recargarUnaVez()
  })

  window.addEventListener("error", (evento) => {
    if (esTrozoQueYaNoExiste(evento.error || evento.message)) recargarUnaVez()
  })
}

/** Se llama cuando la aplicacion ya monto: la version actual sirve. */
export const limpiarMarcaDeRecarga = () => {
  try {
    window.sessionStorage.removeItem(MARCA)
  } catch {
    // Da igual: la marca solo evita el bucle.
  }
}

export const MARCA_DE_RECARGA = MARCA

/* ── LA VERSION NUEVA SIN QUE NADA FALLE (17-11-2026) ─────────────────
 *
 * Lo de arriba solo actua si un trozo FALTA. Pero los trozos se guardan
 * en la cache del navegador por un año (tienen hash): una pestaña abierta
 * antes del despliegue que ya habia visitado una pantalla la sigue
 * sacando de la cache, no falla nada, y muestra la version VIEJA. Paso al
 * reemplazar Sin reporte: el menu abria la pantalla anterior.
 *
 * Asi que al navegar se pregunta por `version.json` (sin cache, a lo sumo
 * cada `CADA_MS`) y, si la compilacion servida es otra, la navegacion se
 * hace como carga COMPLETA. Una sola vez por compilacion: si despues de
 * recargar sigue distinta, no se insiste (evita un bucle).
 */
const MARCA_VERSION = "sinergy-version-intentada"
const CADA_MS = 60 * 1000
// eslint-disable-next-line no-undef
export const BUILD_ACTUAL = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : ""
let ultimaConsulta = 0

/** Pura: hay que recargar si la servida es otra y no se intento ya. */
export const debeRecargar = (actual, servida, yaIntentada) =>
  Boolean(actual && servida && servida !== actual && servida !== yaIntentada)

export const versionServidaEsOtra = async ({ ahora = Date.now(), pedir = fetch } = {}) => {
  if (!BUILD_ACTUAL || ahora - ultimaConsulta < CADA_MS) return null
  ultimaConsulta = ahora
  try {
    const respuesta = await pedir("/version.json", { cache: "no-store" })
    if (!respuesta.ok) return null
    const { build } = await respuesta.json()
    let intentada = null
    try {
      intentada = window.sessionStorage.getItem(MARCA_VERSION)
    } catch {
      return null
    }
    if (!debeRecargar(BUILD_ACTUAL, build, intentada)) return null
    window.sessionStorage.setItem(MARCA_VERSION, build)
    return build
  } catch {
    // Sin red o sin archivo (desarrollo): se navega normal.
    return null
  }
}
