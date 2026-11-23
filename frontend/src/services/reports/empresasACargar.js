/*
 * DE QUE EMPRESAS SE PIDEN LOS CATALOGOS (23-11-2026).
 *
 * Las etiquetas, las geocercas y sus grupos, y las plantillas,
 * programaciones y corridas de informes se pedian para TODAS las empresas
 * de la cuenta al iniciar sesion: un administrador con 4 empresas hacia ~25
 * pedidos al abrir Flota, para mostrar una sola. Ahora se pide la empresa de
 * la DIRECCION (`/app/<empresa>/...`), y se vuelve a pedir al cambiar de
 * empresa (App.vue). Fuera de una pagina de empresa --el ingreso, una pagina
 * de plataforma-- se piden todas, como antes.
 *
 * Es la misma regla que la flota (19-11-2026): «un pedido que no dice de
 * que empresa es, contesta otra».
 */
import { empresaActiva } from "./empresaActiva.js"

export const empresasACargar = (accesos = []) => {
  const todas = [...new Set((accesos || []).map((a) => String(a?.companyId ?? "")).filter(Boolean))]
  const activa = empresaActiva()
  return activa && todas.includes(activa) ? [activa] : todas
}

// DE QUE EMPRESA SON LOS CATALOGOS YA PEDIDOS: la sesion los pide al cargar
// la pagina y App.vue al cambiar de empresa; sin esto, entrar directo a una
// direccion de empresa los pedia dos veces.
let catalogosDe = ""
export const marcarCatalogosDe = (empresa) => { catalogosDe = String(empresa || "") }
export const catalogosSonDe = (empresa) => Boolean(empresa) && catalogosDe === String(empresa)
