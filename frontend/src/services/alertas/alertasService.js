import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * La bandeja de alertas, contra `/api/alertas`.
 *
 * LA ANTIGUEDAD LA CALCULA EL SERVIDOR (`antiguedadS`, contra el `now()`
 * de la base) y no se recalcula aca. El reloj del navegador no sirve de
 * referencia: basta que este corrido para que «hace 4 horas» diga otra
 * cosa, y es justo lo que esto viene a evitar. Es la misma razon por la
 * que la tarjeta de variables del mapa lo hace asi.
 */
const BASE = "/api/alertas"

const conEmpresa = (ruta, empresaId, extra = {}) => {
  const q = new URLSearchParams()
  const e = String(empresaId || "").trim()

  if (e) q.set("companyId", e)
  for (const [k, v] of Object.entries(extra)) {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v))
  }

  const texto = q.toString()
  return texto ? `${ruta}?${texto}` : ruta
}

/**
 * `equipo`, `desde` y `hasta` los usa el ITINERARIO, que necesita las
 * alertas de ese recorrido y no las ultimas de la empresa.
 *
 * `hasta` ES EXCLUSIVO, igual que en `/api/history`: se manda el
 * comienzo del dia siguiente para incluir el ultimo dia completo, que es
 * lo que hace `apiHistoryService.aIso` con su `finDeDia`. Dos convenios
 * distintos para el mismo rango son un dia de alertas que desaparece sin
 * que nadie lo note.
 */
export const traerAlertas = ({
  empresaId,
  estado,
  limite,
  equipo,
  desde,
  hasta,
  historicas,
  regla,
  dia,
  buscar,
  fechaDesde,
  fechaHasta,
  tipo,
} = {}) =>
  pedirAutenticado(
    conEmpresa(BASE, empresaId, {
      estado, limite, equipo, desde, hasta, historicas, regla, dia, buscar, fechaDesde, fechaHasta, tipo,
    }),
  )

/**
 * LA BANDEJA AGRUPADA: un vehículo, una regla, un día.
 *
 * Es el listado de la bandeja, y el plano (`traerAlertas`) queda para el
 * itinerario y para DESPLEGAR un grupo. El motivo está medido: la regla
 * de 100 km/h dejó 1.070 alertas pendientes en un día y medio, y son
 * 107 grupos. Mil setenta filas no se leen, y paginarlas tampoco
 * alcanza --el grupo de 68 se lleva una página y media-- así que el
 * servidor agrupa y la página son 50 GRUPOS.
 *
 * Devuelve `{ grupos, grupos_total, alertas_total, hayMas, pagina }`: la
 * bandeja tiene que poder decir cuántas hay en total, porque 50 filas
 * sin ese número se leen como «esto es todo lo que pasa».
 */
export const traerGruposDeAlertas = ({
  empresaId,
  estado,
  equipo,
  historicas,
  pagina,
  limite,
  buscar,
  periodo,
  fechaDesde,
  fechaHasta,
  tipo,
} = {}) =>
  pedirAutenticado(
    conEmpresa(`${BASE}/grupos`, empresaId, {
      estado, equipo, historicas, pagina, limite, buscar, periodo, fechaDesde, fechaHasta, tipo,
    }),
  )

/**
 * LAS ACCIONES DE ATENCION Y QUE LE DEJAN A LA ALERTA.
 *
 * La consecuencia la decide `reglas_evento.ESTADO_POR_ACCION` en el
 * servidor, así que viaja desde ahí: escrita en la pantalla serían dos
 * verdades, y el día que «la estoy viendo» cerrara la alerta la pantalla
 * seguiría prometiendo que la deja en curso.
 */
export const traerAccionesDeAtencion = () => pedirAutenticado(`${BASE}/acciones`)

/** Lo que necesita la campana del encabezado, en una consulta. */
export const traerResumenDeAlertas = (empresaId) =>
  pedirAutenticado(conEmpresa(`${BASE}/resumen`, empresaId))

/* El resumen CON EL FILTRO de la bandeja (16-12-2026): trae `conFiltro` con
 * Sin iniciar, En curso y Con atraso. La campana sigue usando el de arriba. */
export const traerResumenConFiltro = (empresaId, { buscar, equipo, fechaDesde, fechaHasta, tipo } = {}) =>
  pedirAutenticado(conEmpresa(`${BASE}/resumen`, empresaId, { buscar, equipo, fechaDesde, fechaHasta, tipo }))

/**
 * Registra UNA atencion. Nunca pisa la anterior.
 *
 * Un campo `atendida_por` guardaria la ULTIMA persona y perderia que
 * otra la habia visto antes, que es justo lo que se quiere saber cuando
 * algo salio mal.
 */
export const atenderAlerta = (id, { accion, nota }) =>
  pedirAutenticado(`${BASE}/${id}/atender`, {
    method: "POST",
    body: JSON.stringify({ accion, nota: nota || null }),
  })

/**
 * VARIAS DE UNA VEZ, con el MISMO historial.
 *
 * Una fila de `alerta_atenciones` por alerta, igual que atender de a
 * una: el historial es lo que contesta quién vio qué, y una sola fila
 * diciendo «atendió 1.070» dejaría 1.069 alertas sin poder explicarse.
 *
 * Dos formas, y las dos las acota el servidor con el MISMO filtro del
 * listado: `ids` --las que se marcaron-- o `todasDelFiltro`, que atiende
 * lo que la lista está mostrando. Las históricas quedan afuera siempre.
 */
export const atenderVarias = ({
  empresaId,
  ids,
  todasDelFiltro,
  estado,
  equipo,
  regla,
  dia,
  buscar,
  periodo,
  fechaDesde,
  fechaHasta,
  tipo,
  accion,
  nota,
}) =>
  pedirAutenticado(`${BASE}/atender`, {
    method: "POST",
    body: JSON.stringify({
      companyId: empresaId || undefined,
      ids: ids && ids.length ? ids.map((i) => Number(i)) : undefined,
      todasDelFiltro: !!todasDelFiltro,
      estado: estado || undefined,
      equipo: equipo || undefined,
      regla: regla ?? undefined,
      dia: dia || undefined,
      // La busqueda y el periodo de la bandeja (18-11-2026): «todas las del
      // filtro» con el MISMO filtro que la lista mostro.
      buscar: buscar || undefined,
      periodo: periodo || undefined,
      tipo: tipo || undefined,
      fechaDesde: fechaDesde || undefined,
      fechaHasta: fechaHasta || undefined,
      accion,
      nota: nota || null,
    }),
  })
