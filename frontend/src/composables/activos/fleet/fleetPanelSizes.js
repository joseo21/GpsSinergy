/**
 * El ancho del panel izquierdo, en un solo lugar.
 *
 * Estaba escrito dos veces -- en `usePersistedFleetLayout` y en
 * `useActivosLayout` -- con el mismo valor por casualidad. Si una hubiera
 * cambiado, arrastrar habria permitido un ancho que al recargar se
 * corregia solo, sin que nadie entendiera por que el panel "saltaba".
 *
 * El minimo no es estetico: es el ancho al que el panel todavia se lee.
 * Por debajo de esto las pestanas pierden hasta el icono y las tarjetas
 * de metricas no entran ni en una columna. El contenido se reacomoda solo
 * gracias a las container queries de `.fleet-readable`, pero reacomodarse
 * tiene un piso.
 */

export const MIN_FLEET_PANEL_WIDTH = 320
export const MAX_FLEET_PANEL_WIDTH = 1600
export const DEFAULT_FLEET_PANEL_WIDTH = 380

/** Lo que tiene que quedarle al mapa: un mapa de 200 px no es un mapa. */
export const MIN_MAP_PANEL_WIDTH = 260
