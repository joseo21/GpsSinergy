/*
 * LO PURO DE LAS ALERTAS DEL ITINERARIO: colores, el id del equipo y el
 * corte del tramo sobre el recorrido.
 *
 * VIVE APARTE DEL COMPOSABLE Y NO ADENTRO, y no es prolijidad: el
 * composable importa el servicio de alertas --que arrastra el adaptador
 * de sesion-- y la capa del mapa necesita estas funciones. Importando el
 * composable desde el mapa se arma un CICLO, y un ciclo de modulos no
 * falla al construir: falla en el navegador con «can't access lexical
 * declaration before initialization», que no dice nada sobre lo que pasa
 * y deja la pantalla a medio dibujar. Paso el 22-10-2026.
 */

/** Lo que la pantalla ofrece filtrar. Ver `NIVELES` del servidor. */
export const NIVELES_DE_ALERTA = [
  { id: "critica", rotulo: "Crítica", color: "#b91c1c" },
  { id: "advertencia", rotulo: "Advertencia", color: "#b45309" },
  { id: "informativa", rotulo: "Informativa", color: "#1d4ed8" },
]

export const colorDeNivel = (nivel) =>
  NIVELES_DE_ALERTA.find((n) => n.id === nivel)?.color || "#475569"

/**
 * EL ID QUE LA ALERTA USA ES EL DEL DISPOSITIVO (`device_id`).
 *
 * El del activo es `asset-<id>` y la API devuelve los dos: `id` y
 * `dbId`. Lo que NO sirve es `deviceId`, que en esta plataforma es el
 * IMEI --así lo arma `mapearPosicion`-- y pedir las alertas con un IMEI
 * no da error: da CERO alertas, que es la forma más silenciosa de que la
 * pantalla parezca vacía estando bien. Lo encontró `itinerario_alertas.mjs`
 * el 22-10-2026, y leer el código no lo mostraba: los dos campos se
 * llaman parecido y los dos traen un número.
 */
/*
 * SE MUDO A `utils/ids.js` el 28-10-2026, con el resto de la familia de
 * ids: acá no tenía nada que hacer --no es del itinerario ni de las
 * alertas-- y haber quedado escondida acá es parte de por qué el bug del
 * 27-10 fue «no usarla». Se REEXPORTA porque tres módulos ya la
 * importaban de este archivo, igual que se hizo con
 * `antiguedadEnPalabras`.
 */
export { idDeEquipo } from "../ids.js"

/**
 * EL TRAMO DEL RECORRIDO DONDE OCURRIO, sacado de los puntos que el
 * itinerario YA tiene.
 *
 * No se dibuja desde la posición guardada en la alerta mientras la
 * telemetría exista, y la razón es que serían DOS geometrías para el
 * mismo hecho: la del recorrido y la de la alerta. El día que difieran
 * --por un punto que llegó tarde, por ejemplo-- el tramo resaltado
 * quedaría al lado del camino y nadie sabría cuál de las dos miente.
 *
 * Devuelve `{ puntos, aproximado }`. `aproximado` es true cuando no hubo
 * puntos que cortar: ahí se cae a la posición guardada, que es para lo
 * que existe (la telemetría se archiva a los 90 días).
 */
export const tramoDeLaAlerta = (alerta, puntos = []) => {
  const desde = new Date(alerta?.inicio || 0).getTime()
  const hasta = new Date(alerta?.fin || 0).getTime()

  if (Number.isFinite(desde) && Number.isFinite(hasta) && puntos.length) {
    const dentro = puntos.filter((p) => {
      const t = new Date(p?.timestamp || 0).getTime()

      return Number.isFinite(t) && t >= desde && t <= hasta
    })

    // DOS PUNTOS COMO MINIMO para que haya una línea. Con uno solo el
    // tramo es un lugar, no un trazo, y se dibuja el marcador nada más.
    if (dentro.length >= 2) return { puntos: dentro, aproximado: false }
  }

  const ini = alerta?.posicion?.inicio
  const fin = alerta?.posicion?.fin

  if (ini && fin) return { puntos: [ini, fin], aproximado: true }
  if (ini) return { puntos: [ini], aproximado: true }

  return { puntos: [], aproximado: true }
}

/** Donde va el marcador: el inicio del tramo, o la posición guardada. */
export const inicioDeLaAlerta = (alerta, puntos = []) => {
  const { puntos: tramo } = tramoDeLaAlerta(alerta, puntos)

  return tramo[0] || null
}
