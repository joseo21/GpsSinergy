/*
 * LAS PREFERENCIAS DE PANTALLA SON DE CADA PERSONA (17-12-2026, pendiente de
 * Sebastián «que los cambios de una vista personal no se apliquen a todos»).
 * El ancho del panel de Flota, la barra compacta, las filas por página de la
 * Bandeja y la dirección por geocerca se guardaban en el navegador SIN decir
 * de quién: en un computador compartido, lo que acomodaba una persona le
 * aparecía a la siguiente. Ahora la clave lleva el usuario.
 */
import { usuarioActual } from "../auth/apiAuthAdapter.js"

export const claveDePersona = (clave) => {
  const u = usuarioActual()
  const id = u?.dbId ?? u?.id
  return id === undefined || id === null || id === "" ? clave : `${clave}::${id}`
}
