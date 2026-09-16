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
