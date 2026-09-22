/**
 * El ancho de una tabla del panel izquierdo.
 *
 * Con `table-layout: fixed` los anchos salen del `colgroup` y el navegador
 * ya no mira el contenido. Eso es lo que hace previsible el reparto -- el
 * sobrante va entero a la columna `grow` en vez de estirar Estado y Vel.,
 * que no tienen nada que mostrar -- pero deja una cuenta a cargo nuestro:
 * cuanto mide la tabla como minimo.
 *
 * Sin ese minimo, `width: 100%` comprimiria las columnas hasta volverlas
 * ilegibles cuando el panel se achica, en vez de aparecer el
 * desplazamiento horizontal.
 */

const ANCHO_POR_DEFECTO = 110

/** "240px" -> 240. Cualquier cosa rara cae al ancho por defecto. */
export const anchoEnPixeles = (valor, porDefecto = ANCHO_POR_DEFECTO) => {
  const numero = Number.parseFloat(String(valor ?? ""))

  return Number.isFinite(numero) && numero > 0 ? numero : porDefecto
}

/**
 * Lo que mide la tabla cuando ya no se puede comprimir mas.
 *
 * La columna que crece aporta su `minWidth` -- el piso con el que todavia
 * se lee algo de la direccion -- y no su ancho declarado, que es solo su
 * punto de partida cuando hay lugar.
 */
export const minimumTableWidth = (columns = []) => {
  const total = columns.reduce((suma, columna) => {
    const ancho = columna?.grow
      ? anchoEnPixeles(columna.minWidth, anchoEnPixeles(columna.width))
      : anchoEnPixeles(columna?.width)

    return suma + ancho
  }, 0)

  return total ? `${Math.round(total)}px` : "0px"
}

/**
 * El ancho que va en cada `<col>`.
 *
 * `auto` en la que crece: con todas las demas fijas, se queda con todo lo
 * que sobra y la tabla llega al borde del panel.
 */
export const columnWidthStyle = (columna = {}) => {
  return { width: columna.grow ? "auto" : columna.width || `${ANCHO_POR_DEFECTO}px` }
}
