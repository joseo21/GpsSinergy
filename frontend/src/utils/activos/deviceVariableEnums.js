/**
 * Variables del equipo que son un CODIGO, no un numero.
 *
 * `data_mode: 5` o `gnss_status: 2` se mostraban tal cual. Son enteros
 * chicos, asi que la tabla los alinea a la derecha como si fueran una
 * medicion y el que lee intenta compararlos. No se comparan: son
 * etiquetas disfrazadas de numero, igual que "true" era una palabra
 * disfrazada de valor.
 *
 * COMO SE COMPROBO CADA UNO (contra la base, no de memoria)
 *
 * `gnss_status`, cruzado con `gps_valid` y la cantidad de satelites:
 *
 *     0 ->      6 filas,     0 con fix,  0,0 sats
 *     1 -> 42.393 filas, 42.302 con fix, 18,1 sats
 *     2 ->  1.958 filas,      4 con fix,  0,0 sats
 *     3 ->  4.698 filas,  4.554 con fix, 13,7 sats
 *
 * 1 es con senal y 2 sin senal, no al reves. 3 conserva el ultimo fix:
 * es reposo, no apagado.
 *
 * `data_mode`, cruzado con `movement`: los pares alternan quieto/en
 * movimiento sin excepcion (0 -> 7 de 2.528 en movimiento; 1 -> 30.814
 * de 31.097), y se agrupan de a dos: (0,1) casa, (2,3) roaming, (4,5)
 * desconocido.
 */

export const CODIGOS_DE_VARIABLE = {
  data_mode: {
    0: "En casa, detenido",
    1: "En casa, en movimiento",
    2: "Roaming, detenido",
    3: "Roaming, en movimiento",
    4: "Red desconocida, detenido",
    5: "Red desconocida, en movimiento",
  },
  gnss_status: {
    0: "GPS apagado",
    1: "Con señal",
    2: "Sin señal",
    3: "En reposo",
  },
  // De este solo se vio el 0 en la flota; el resto queda mapeado para
  // cuando aparezca, que es mejor que mostrar el numero pelado.
  sleep_mode: {
    0: "Activo",
    1: "GPS en reposo",
    2: "Reposo profundo",
    3: "Reposo profundo en línea",
    4: "Reposo ultra profundo",
  },
}

/**
 * La etiqueta de un codigo, o null si esa variable no es un codigo.
 *
 * Un valor fuera del mapa se devuelve como `Desconocido (7)`: inventar
 * una etiqueta seria peor, y esconderlo dejaria la celda vacia sin que
 * nadie note que aparecio un valor nuevo.
 */
export const etiquetaDeCodigo = (nombre, valor) => {
  const mapa = CODIGOS_DE_VARIABLE[nombre]

  if (!mapa) return null
  if (valor === null || valor === undefined || valor === "") return null

  const clave = Number(valor)

  if (!Number.isFinite(clave)) return null

  return mapa[clave] ?? `Desconocido (${clave})`
}
