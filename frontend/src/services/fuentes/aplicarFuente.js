/*
 * APLICA LA FUENTE ELEGIDA (30-12-2026). Carga SOLO sus archivos (un import()
 * por fuente: el build los deja en el bundle y los sirve nuestro nginx) y pone
 * su pila en `--fuente-plataforma`, que usa `html` (style.css).
 */
import { fuenteValida, pilaDe } from "../../utils/fuentes.js"

const CARGAR = {
  inter: () => import("@fontsource-variable/inter/index.css"),
  roboto: () => import("@fontsource-variable/roboto/index.css"),
  "open-sans": () => import("@fontsource-variable/open-sans/index.css"),
  lato: () => Promise.all([
    import("@fontsource/lato/400.css"),
    import("@fontsource/lato/700.css"),
    import("@fontsource/lato/900.css"),
  ]),
}

/** Solo carga sus archivos (sin aplicarla): para mostrarla en Preferencias. */
export const cargarFuente = async (id) => {
  try {
    await CARGAR[fuenteValida(id)]?.()
  } catch {
    // Sin el archivo, la pila cae en Segoe UI / la del sistema: se ve igual de bien.
  }
}

export const aplicarFuente = async (id) => {
  const fuente = fuenteValida(id)
  await cargarFuente(fuente)
  const raiz = document.documentElement
  raiz.style.setProperty("--fuente-plataforma", pilaDe(fuente))
  raiz.dataset.fuente = fuente
  return fuente
}
