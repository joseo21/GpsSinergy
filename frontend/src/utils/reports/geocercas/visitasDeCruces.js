/**
 * LAS VISITAS Y LAS EXCURSIONES, a partir de los cruces de `geofence_events`.
 *
 * UN SOLO EMPAREJADO para los dos informes que lo necesitan --eventos de
 * reglas y visitas a geocercas--: dos copias se separan solas, y lo que se
 * separaria es cuanto estuvo un vehiculo adentro de un lugar.
 */

const instante = (iso) => {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

/* ── Las visitas y las excursiones ────────────────────────────────── */

/**
 * Los cruces de un vehículo en una geocerca, emparejados.
 *
 * DE UN ÁREA SE ENTRA Y SE SALE; DE UNA RUTA SE SALE Y SE VUELVE. Es la
 * misma cuenta con las dos puntas cambiadas de papel, y las palabras son
 * otras porque el hecho es otro: «visita» de un área, «excursión» fuera
 * de un corredor.
 *
 * Lo raro no se esconde ni se inventa:
 *   - la que empezó ANTES del período lleva su abridor con `antes`, y se
 *     dice «ya estaba dentro al inicio»;
 *   - un cierre sin abridor --no hay cruce anterior en 60 días-- es «salida
 *     sin entrada registrada», y no se le inventa la entrada;
 *   - dos aperturas seguidas dejan la primera como «sin salida registrada»;
 *   - lo que sigue abierto al cierre se mide hasta el cierre.
 */
export const emparejarCruces = (cruces, { ruta, desdeTs, hastaTs }) => {
  const abre = ruta ? "salida" : "entrada"
  const piso = instante(desdeTs)
  const techo = instante(hastaTs)
  const salida = []
  let abierta = null

  const cerrar = (cierre, estado) => {
    const ini = abierta ? instante(abierta.inicio) : null
    const fin = cierre ? instante(cierre.inicio) : null
    const desde = ini === null ? null : Math.max(ini, piso ?? ini)
    const hasta = fin === null ? techo : fin
    salida.push({
      apertura: abierta,
      cierre,
      estado,
      // DENTRO DEL PERIODO y no entera: una visita que empezó hace dos
      // semanas no le suma dos semanas a este informe.
      segundosEnPeriodo: desde === null || hasta === null ? null
        : Math.max(0, Math.round((hasta - desde) / 1000)),
      segundos: ini !== null && fin !== null ? Math.round((fin - ini) / 1000) : null,
    })
    abierta = null
  }

  for (const c of cruces) {
    if (c.cruce === abre) {
      if (abierta) cerrar(null, "sinCierre")
      abierta = c
    } else if (abierta) {
      cerrar(c, abierta.antes ? "antesDelInicio" : "completa")
    } else if (!c.antes) {
      salida.push({ apertura: null, cierre: c, estado: "sinApertura",
                    segundosEnPeriodo: null, segundos: null })
    }
  }
  if (abierta && !abierta.antes) cerrar(null, "abierta")
  else if (abierta?.antes) cerrar(null, "antesYAbierta")
  return salida
}

export const ESTADO_DE_VISITA = {
  completa: (r) => (r ? "Excursión: se salió y volvió" : "Visita: entró y salió"),
  antesDelInicio: (r) => (r ? "Ya estaba fuera al inicio" : "Ya estaba dentro al inicio"),
  abierta: (r) => (r ? "Sigue fuera al cierre" : "Visita abierta al cierre"),
  antesYAbierta: (r) => (r ? "Fuera todo el período" : "Dentro todo el período"),
  sinCierre: (r) => (r ? "Salida sin vuelta registrada" : "Entrada sin salida registrada"),
  sinApertura: (r) => (r ? "Vuelta sin salida registrada" : "Salida sin entrada registrada"),
}

export const SIGUEN_ABIERTAS = new Set(["abierta", "antesYAbierta"])

/** «a 1.240 m del eje», o «a más de 5 km» si tocó el tope de la medición. */
export const distanciaEnPalabras = (m, topeM = 5000) => {
  if (m === null || m === undefined) return ""
  if (Number(m) >= topeM) return `a más de ${Math.round(topeM / 1000)} km del eje`
  return `a ${Math.round(Number(m)).toLocaleString("es-CL")} m del eje`
}
