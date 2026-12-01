/*
 * UN PEDIDO CORTADO NO ES UN ERROR (01-12-2026).
 *
 * Si la persona recarga o se va de la pagina con un pedido en vuelo, el
 * navegador lo corta (Firefox: «NetworkError when attempting to fetch
 * resource», NS_BINDING_ABORTED) y la promesa falla. Eso es normal y no se
 * escribe en la consola: ensuciaria justo la consola que las pruebas de
 * produccion revisan. Un pedido cancelado a proposito (AbortController) da
 * AbortError y tampoco es un error.
 *
 * Lo que SI se escribe va con su causa: el codigo HTTP y el mensaje de la
 * API, o el de la red, y la ruta. «Error» a secas no le dice nada a nadie.
 */
let saliendo = false

if (typeof window !== "undefined") {
  const marcar = () => { saliendo = true }
  window.addEventListener("beforeunload", marcar)
  window.addEventListener("pagehide", marcar)
  window.addEventListener("pageshow", () => { saliendo = false })
}

/** La pagina se esta yendo (recarga o cambio de direccion completo). */
export const paginaSaliendo = () => saliendo

const ES_DE_RED = /NetworkError|Failed to fetch|Load failed|NS_BINDING_ABORTED|network error/i

/** El pedido fallo porque se corto (navegacion, recarga o cancelacion), no por la API. */
export const esPedidoCortado = (e) => {
  if (!e) return false
  if (e.name === "AbortError") return true
  return saliendo && (e.name === "TypeError" || ES_DE_RED.test(String(e.message || e)))
}

/** «HTTP 403 en /api/offline: Sin acceso a esa empresa», o el motivo de red. */
export const causaDeError = (e) => {
  if (!e) return "sin detalle"
  const donde = e.ruta ? ` en ${e.ruta}` : ""
  if (e.status) return `HTTP ${e.status}${donde}: ${e.message || "sin mensaje"}`
  const nombre = e.name && e.name !== "Error" ? `${e.name}: ` : ""
  return `${nombre}${e.message || String(e)}${donde}`
}

/**
 * El aviso de un pedido que fallo: nada si se corto, y con su causa si no.
 * `nivel` es "error" o "warn", como el aviso que reemplaza.
 */
export const avisarPedido = (prefijo, e, nivel = "error") => {
  if (esPedidoCortado(e)) return
  const texto = `${String(prefijo).replace(/:\s*$/, "")}: ${causaDeError(e)}`
  if (nivel === "warn") console.warn(texto)
  else console.error(texto)
}
