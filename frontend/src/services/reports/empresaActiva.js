/**
 * La empresa activa, leida de la URL.
 *
 * Los composables de reportes son modulos compartidos, no componentes:
 * no pueden usar `useRoute()`. Y la empresa activa es exactamente el
 * parametro `empresaId` de la ruta, asi que se lee de ahi en vez de
 * atravesar media docena de componentes con una prop.
 *
 * Devuelve "" fuera del navegador o si la URL no corresponde a una
 * empresa; los adaptadores lo tratan como "sin empresa" y no piden nada.
 */
export const empresaActiva = () => {
  if (typeof window === "undefined") return ""

  const partes = String(window.location?.pathname || "").split("/")
  const indice = partes.indexOf("app")

  return indice >= 0 ? partes[indice + 1] || "" : ""
}
