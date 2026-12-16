/**
 * LIMITES Y CONSUMO: LO QUE SE ESCRIBIO Y TODAVIA NO SE GUARDO
 * (paquete 5, 11-11-2026).
 *
 * Hasta esa fecha cada campo se guardaba al salir de el, y si el
 * guardado fallaba el valor escrito se BORRABA: quien se equivocaba de
 * campo guardaba sin querer, y quien tenia un error perdia lo que
 * escribio. Ahora se escribe, se revisa y se guarda --o se descarta-- de
 * una vez, en las dos pestañas, y un error deja el borrador donde estaba
 * (pedido en CAMBIOS_PENDIENTES.md de Sebastian).
 *
 * Las reglas de validez son las de la API (`PUT /api/limites-velocidad`:
 * 10 a 200 km/h, vacio = el de la plataforma; `PUT /api/combustible`:
 * mas de 0 y hasta 100 L/h): una pantalla que acepta lo que el servidor
 * rechaza deja el error para despues de apretar Guardar.
 */

/* Los cortes de gravedad y el margen de salida, los de `api/excesos_velocidad.py`. */
export const MODERADO_DESDE = 10
export const GRAVE_DESDE = 20
export const MARGEN_SALIDA = 5

const vacio = (v) => v === null || v === undefined || String(v).trim() === ""

export const validarLimite = (valor) => {
  if (vacio(valor)) return ""
  const n = Number(valor)
  if (!Number.isFinite(n)) return "Tiene que ser un número"
  if (n < 10 || n > 200) return "Tiene que estar entre 10 y 200 km/h"
  return ""
}

export const validarConsumo = (valor) => {
  // Vacio es «el de la plataforma», igual que el limite (16-12-2026).
  if (vacio(valor)) return ""
  const n = Number(valor)
  if (!Number.isFinite(n)) return "Tiene que ser un número"
  if (n <= 0 || n > 100) return "Tiene que estar entre 0 y 100 L/h"
  return ""
}

/**
 * Los cambios de un borrador contra lo guardado. `borrador` es
 * `{ tipo: valorEscrito }` y solo tiene lo que se toco; `guardado` es
 * `{ tipo: valorGuardado }` (null = usa el de la plataforma). Volver a
 * escribir lo que ya estaba NO es un cambio.
 */
export const cambiosPendientes = (borrador = {}, guardado = {}) =>
  Object.entries(borrador)
    .map(([tipo, valor]) => ({
      tipo,
      antes: vacio(guardado[tipo]) ? null : Number(guardado[tipo]),
      despues: vacio(valor) ? null : Number(valor),
    }))
    .filter((c) => c.antes !== c.despues)

/** Las bandas que el informe de excesos usa con ESTE limite: no es ilustrativo. */
export const bandasDeGravedad = (limite) => {
  const l = Number(limite)
  if (!Number.isFinite(l)) return null
  return {
    limite: l,
    cierra: l - MARGEN_SALIDA,
    moderado: l + MODERADO_DESDE,
    grave: l + GRAVE_DESDE,
  }
}
