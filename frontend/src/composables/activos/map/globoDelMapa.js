/*
 * EL GLOBO DEL VEHICULO ELEGIDO SE CIERRA (30-12-2026, pendiente 24e25951).
 *
 * El globo (nombre, estado, velocidad, ultimo reporte, direccion, GPS) es un
 * tooltip PERMANENTE del vehiculo elegido, y hasta esa fecha solo se iba
 * volviendo a apretar el icono. Ahora tambien con un clic en el fondo del mapa
 * o con Esc; elegir otro vehiculo lo vuelve a abrir. Con
 * el globo cerrado, pasar el cursor sobre el vehiculo lo muestra igual.
 */
import { ref } from "vue"

export const globoCerrado = ref(false)
export const cerrarGlobo = () => { globoCerrado.value = true }
export const abrirGlobo = () => { globoCerrado.value = false }
