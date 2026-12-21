import { idDeGrupoDeGeocercas } from "../ids.js"

/*
 * LA EDICION DE UNA GEOCERCA (tanda 5, 21-12-2026).
 *
 * 1 · EL GRUPO ELEGIDO NO SE PERDIA EN SILENCIO SOLO POR SUERTE. El borrador
 *     viaja con `groupIds` (los grupos de verdad) y el selector cambiaba solo
 *     `groupName`, el espejo del primero. La API toma `groupIds` si viene, asi
 *     que elegir otro grupo NO CAMBIABA NADA y la pantalla decia guardado.
 *     Ahora elegir en el selector reemplaza ESE grupo (el que el selector
 *     mostraba) y deja los demas; «Sin grupo» los quita todos. Un grupo que la
 *     pantalla solo conoce por nombre (`derived-…`) va por nombre y la API lo
 *     resuelve.
 *
 * 2 · EL ERROR DE LA API SE MUESTRA JUNTO AL CAMPO: `errorDeEdicionDeGeocerca`
 *     lee el mensaje y dice a que campo corresponde.
 */
const clave = (v) => String(v ?? "").trim().toLowerCase()
const esReal = (grupo) => grupo && !String(grupo.id ?? "").startsWith("derived-")

export const gruposAlElegir = (borrador = {}, nombreElegido = "", grupos = []) => {
  const nombre = String(nombreElegido ?? "").trim()
  if (!nombre) return { groupName: "", groupIds: [] }

  const elegido = grupos.find((g) => clave(g.name) === clave(nombre))
  const anterior = grupos.find((g) => clave(g.name) === clave(borrador.groupName))
  let ids = (Array.isArray(borrador.groupIds) ? borrador.groupIds : [])
    .map((id) => Number(idDeGrupoDeGeocercas(id)))
    .filter((id) => Number.isFinite(id) && id > 0)

  if (esReal(anterior)) {
    const idAnterior = Number(idDeGrupoDeGeocercas(anterior))
    ids = ids.filter((id) => id !== idAnterior)
  } else if (borrador.groupName) {
    // El que se mostraba no tiene id conocido: se reemplaza todo.
    ids = []
  }

  if (!esReal(elegido)) {
    // Solo por nombre: `groupIds` no viaja y la API resuelve el nombre.
    return { groupName: elegido?.name || nombre, groupIds: undefined }
  }

  const idElegido = Number(idDeGrupoDeGeocercas(elegido))
  return { groupName: elegido.name, groupIds: [idElegido, ...ids.filter((id) => id !== idElegido)] }
}

const CAMPOS = [
  { campo: "nombre", patron: /nombre/i },
  { campo: "grupo", patron: /grupo/i },
  { campo: "tolerancia", patron: /toleran|ancho|corredor/i },
  { campo: "color", patron: /color/i },
  { campo: "forma", patron: /radio|centro|punto|marca|tipo|geometr|forma|ruta/i },
]

export const errorDeEdicionDeGeocerca = (error) => {
  const mensaje = String(error?.message || error || "").trim() ||
    "No se pudo guardar la geocerca. Revisa los datos e inténtalo de nuevo."
  const encontrado = CAMPOS.find(({ patron }) => patron.test(mensaje))

  return { mensaje, campo: encontrado?.campo || "" }
}
