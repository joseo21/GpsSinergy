/**
 * El resumen diario, leido del servidor.
 *
 * La version anterior de este informe traia el historial completo al
 * navegador y lo recorria punto por punto. Un mes de 100 equipos son del
 * orden de cuatro millones de posiciones: minutos de espera, memoria del
 * navegador y el mismo calculo repetido cada vez que alguien abre el
 * informe. Ahora el servidor ya tiene una fila por vehiculo y dia.
 *
 * El dia EN CURSO lo calcula la API al vuelo y lo marca `parcial`: no
 * esta guardado porque a media mañana estaria incompleto, y una fila
 * guardada parece definitiva.
 */

import { conEquipos } from "../../utils/reports/vehiculosDelInforme.js"
import { empresaActiva } from "./empresaActiva.js"

const soloFecha = (valor) => {
  if (!valor) return ""
  if (valor instanceof Date) {
    // Fecha LOCAL y no `toISOString()`: en Chile, a las 21:00 del 01-10
    // el ISO en UTC ya dice 02-10 y el periodo se correria un dia.
    const p = (n) => String(n).padStart(2, "0")
    return `${valor.getFullYear()}-${p(valor.getMonth() + 1)}-${p(valor.getDate())}`
  }
  return String(valor).slice(0, 10)
}

/**
 * Trae las filas de resumen del periodo.
 *
 * Devuelve tambien `calculadoAlVuelo`: los dias que la API calculo en el
 * momento en vez de leerlos de la tabla. El informe lo dice, porque un
 * numero parcial presentado como cerrado es peor que no mostrarlo.
 */
export const traerResumenDiario = async ({ desde, hasta, empresa, equipos = [] } = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)

  if (!d1 || !d2) {
    throw new Error("El informe necesita un período con fecha de inicio y de fin")
  }

  const query = new URLSearchParams({ desde: d1, hasta: d2 })
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)
  conEquipos(query, equipos)

  /*
   * Import DINAMICO y no arriba del archivo. `apiAuthAdapter` arrastra Vue,
   * y el generador de reportes programados importa este modulo en Node,
   * donde Vue no esta instalado: un import estatico lo tiraba con
   * "Cannot find package 'vue'". El generador trae los datos por
   * `/internal/` y nunca llama a esta funcion, pero igual tenia que poder
   * cargar el modulo.
   */
  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")
  const respuesta = await pedirAutenticado(`/api/informes/resumen-diario?${query}`)

  return {
    desde: d1,
    hasta: d2,
    filas: Array.isArray(respuesta?.dias) ? respuesta.dias : [],
    vehiculosDelInforme: respuesta?.vehiculosDelInforme,
    sinDatos: Array.isArray(respuesta?.sinDatos) ? respuesta.sinDatos : [],
    calculadoAlVuelo: Array.isArray(respuesta?.calculado_al_vuelo)
      ? respuesta.calculado_al_vuelo
      : [],
  }
}
