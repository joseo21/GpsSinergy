/*
 * «VARIABLES DISPONIBLES» PARA LOS VEHICULOS ELEGIDOS (tanda 6, 22-12-2026).
 *
 * El panel miraba UN vehiculo, y al editar una variable arrancaba en el
 * primero de su lista. En produccion ese primero no reporta desde el 07-10, asi
 * que el panel salia vacio con 98 vehiculos elegidos que si reportan. Ahora,
 * con varios elegidos, el panel muestra la UNION de lo que mandan --del
 * catalogo de la flota, que ya trae las señales de cada equipo-- y dice en
 * cuantos esta cada una: «en 3 de 5 vehiculos». No se muestran solo las
 * comunes: con modelos distintos o con y sin CAN, la interseccion suele quedar
 * vacia y eso es justamente lo que se veia.
 */
export const OPCION_ELEGIDOS = "__elegidos"

const CLAVE = /^[a-z][a-z0-9_]{0,63}$/

export const senalesDeElegidos = (equipos = [], elegidos = [], meta = {}, grupos = []) => {
  const ids = new Set(elegidos.map((id) => String(id)))
  const deLosElegidos = equipos.filter((e) => ids.has(String(e.deviceId)))
  const cuantos = new Map()
  for (const e of deLosElegidos) {
    for (const nombre of new Set(e.senales || [])) {
      if (CLAVE.test(nombre)) cuantos.set(nombre, (cuantos.get(nombre) || 0) + 1)
    }
  }
  const total = deLosElegidos.length
  const senales = [...cuantos].map(([nombre, n]) => ({
    nombre,
    etiqueta: meta[nombre]?.etiqueta || nombre,
    grupo: meta[nombre]?.grupo || "otras",
    cuantos: n,
    total,
    enTodos: n === total,
  }))
  const orden = grupos.length ? grupos : [{ id: "otras", nombre: "Otras" }]
  const porGrupo = orden
    .map((g) => ({
      id: g.id,
      nombre: g.nombre,
      senales: senales
        .filter((s) => s.grupo === g.id || (!orden.some((o) => o.id === s.grupo) && g.id === "otras"))
        .sort((a, b) => b.cuantos - a.cuantos || a.etiqueta.localeCompare(b.etiqueta, "es")),
    }))
    .filter((g) => g.senales.length)

  return {
    total,
    sinLecturas: deLosElegidos.filter((e) => !e.lecturas).length,
    grupos: porGrupo,
    cantidad: senales.length,
  }
}

export const enCuantos = (s) =>
  s.enTodos ? `en los ${s.total}` : `disponible en ${s.cuantos} de ${s.total} vehículos`
