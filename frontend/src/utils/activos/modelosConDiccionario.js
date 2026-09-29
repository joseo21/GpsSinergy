/**
 * Que modelos de equipo se pueden ofrecer en el alta.
 *
 * El catalogo de `fleetAssetFormUtils` es una lista escrita a mano: hoy
 * ofrece cinco modelos y la base tiene diccionario para DOS. Dar de alta un
 * equipo con un modelo sin diccionario no rompe nada de forma visible --el
 * equipo conecta, reporta y aparece en el mapa-- pero ninguno de sus IO se
 * traduce: ignicion, movimiento, odometro, voltajes y CAN quedan en NULL y
 * los valores sobreviven solo como numero crudo en `io_extra`. Los reportes
 * de ese equipo salen vacios y nadie relaciona una cosa con la otra. Paso el
 * 22-09-2026 y tardo semanas en verse.
 *
 * Antes existia un comodin `'*'` que servia de red. Se saco a proposito: el
 * mismo AVL significa cosas distintas segun el modelo, y traducir mal en
 * silencio es peor que no traducir.
 *
 * Por eso la lista que se ofrece sale del DICCIONARIO, no del catalogo. El
 * catalogo solo aporta la etiqueta y la descripcion cuando las tiene: un
 * modelo con diccionario y sin entrada en el catalogo --como el FMC650, que
 * es el que mas definiciones tiene-- igual se puede dar de alta.
 */

import { normalizarModelo } from "../../services/activos/apiIoDefinitionsService.js"

/** Los modelos presentes en el diccionario, normalizados y sin repetir. */
export const modelosDelDiccionario = (definiciones = []) => {
  const vistos = new Set()

  for (const fila of definiciones) {
    const modelo = normalizarModelo(fila?.modelo ?? fila?.model)

    // El comodin no es un modelo que alguien pueda elegir.
    if (modelo && modelo !== "*") vistos.add(modelo)
  }

  return [...vistos].sort()
}

/**
 * Las opciones del selector: un modelo por cada diccionario disponible.
 *
 * `catalogo` aporta fabricante, etiqueta y descripcion. Un modelo que no
 * esta en el catalogo se ofrece igual, con su nombre desnudo: el
 * diccionario es la fuente de verdad de lo que se puede traducir, y el
 * catalogo es solo presentacion.
 */
export const opcionesDeModelo = ({ definiciones = [], catalogo = [] } = {}) => {
  const conDiccionario = modelosDelDiccionario(definiciones)
  const porModelo = new Map()

  for (const opcion of catalogo) {
    const clave = normalizarModelo(opcion?.value)

    if (clave) porModelo.set(clave, opcion)
  }

  return conDiccionario.map((modelo) => {
    const delCatalogo = porModelo.get(modelo)

    if (delCatalogo) return { ...delCatalogo, modeloNormalizado: modelo }

    return {
      value: modelo.toLowerCase(),
      manufacturer: "",
      label: modelo,
      description: "Tiene diccionario de variables en la plataforma.",
      modeloNormalizado: modelo,
    }
  })
}

/**
 * Los del catalogo que quedan AFUERA, para poder decir por que.
 *
 * Un selector que simplemente muestra menos opciones que ayer hace que
 * alguien piense que se rompio. Con esto la pantalla puede explicarlo.
 */
export const modelosSinDiccionario = ({ definiciones = [], catalogo = [] } = {}) => {
  const conDiccionario = new Set(modelosDelDiccionario(definiciones))

  return catalogo
    .filter((opcion) => !conDiccionario.has(normalizarModelo(opcion?.value)))
    .map((opcion) => opcion.label || opcion.value)
}

/**
 * El modelo YA GUARDADO de un equipo se sigue ofreciendo aunque su
 * diccionario ya no exista.
 *
 * Si no, editar un equipo viejo para cambiarle la patente le cambiaria el
 * modelo sin que nadie lo pida, solo porque el selector no lo encuentra.
 */
export const conModeloActual = (opciones, modeloActual) => {
  const actual = normalizarModelo(modeloActual)

  if (!actual) return opciones
  if (opciones.some((o) => normalizarModelo(o.value) === actual)) return opciones

  return [
    ...opciones,
    {
      value: modeloActual,
      manufacturer: "",
      label: `${actual} (sin diccionario)`,
      description: "Este equipo ya estaba dado de alta con este modelo. Sus variables no se traducen.",
      modeloNormalizado: actual,
      sinDiccionario: true,
    },
  ]
}
