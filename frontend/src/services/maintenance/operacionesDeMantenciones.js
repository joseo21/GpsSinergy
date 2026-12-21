/*
 * DE SU ESTADO A NUESTRAS OPERACIONES (etapa 3, 20-11-2026).
 *
 * Su orquestador hace cada accion en memoria y despues pide guardar
 * (`confirmMutation` -> `commitNow`). Aca se compara el estado CONFIRMADO
 * --lo ultimo que dijo la API-- con el que dejo la accion, y se devuelve la
 * lista de operaciones de la API que lo reproducen, en orden: primero los
 * tipos (un plan nuevo puede nombrar un tipo nuevo) y despues los planes.
 *
 * Es PURA y tiene su prueba (`operacionesDeMantenciones.test.js`): lo que se
 * puede equivocar en silencio es mandar de mas (un plan sin cambios que se
 * «edita») o de menos (un cambio que no llega).
 *
 * Lo que no tiene operacion --cambiar o borrar un costo ya registrado-- se
 * devuelve como `pendiente`, y quien guarda se niega con ese motivo en vez
 * de perderlo en silencio.
 *
 * EL CIERRE (etapa 5): una OT que pasa a «finished» es UN cierre, que lleva
 * lo que su «Cerrar OT» dejo en el estado: el trabajo, quien, la lectura,
 * los archivos, la fila de costo que agrego, y --si eligio actualizar el
 * ciclo-- el proximo vencimiento del plan que renovo en el acto. Un costo
 * nuevo en una OT que NO se cierra son items de esa OT. Y su «Renovar plan»
 * (el plan reemplazado por el propuesto, y su estado pendiente que se va) es
 * UNA renovacion con el ciclo que se vio.
 *
 * LAS ORDENES (etapa 4): una OT nueva es un alta; una que cambio de estado
 * o de planificacion es UN PATCH con su version, y la API decide que accion
 * fue por la transicion (iniciar, poner en espera, reanudar, deshacer el
 * inicio, anular). Eliminar es su «anular» con `deleteMode`, que deja como
 * ultima accion «OT eliminada»: va por DELETE. Las que se van junto con su
 * plan las elimina el borrado del plan (`conOrdenes`).
 */
import { idDesnudo } from "../../utils/ids.js"

const CRITERIO = { Odometro: "odometro", Horometro: "horometro", "Fecha/Hora": "fecha" }
const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const numero = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v))
const diasEntre = (desde, hasta) => {
  const a = Date.parse(`${desde}T00:00:00Z`)
  const b = Date.parse(`${hasta}T00:00:00Z`)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86400000) : null
}

/** Un plan suyo, en los campos de nuestra API. */
export const planComoNuestro = (plan, idDeTipo = () => null) => {
  const criterio = CRITERIO[plan.readingSourceLabel] || "odometro"
  const esFecha = criterio === "fecha"
  const ultima = esFecha ? null : numero(plan.lastReading)
  const intervalo = esFecha
    ? plan.nextDueDate
      ? diasEntre(plan.lastReading, plan.nextDueDate)
      : numero(plan.intervalValue)
    : plan.nextDueReading != null && ultima != null
      ? numero(plan.nextDueReading) - ultima
      : numero(plan.intervalValue)
  const fechaBase = esFecha ? plan.lastReading : plan.startDate
  return {
    // EL ID QUE VIAJA A LA API VA DESNUDO (regla de la plataforma): el
    // vehiculo de su pantalla es «asset-6» y al cuerpo va «6».
    assetId: idDesnudo(plan.vehicleId),
    typeId: idDeTipo(plan.type),
    name: String(plan.name || plan.type || "").trim(),
    criterion: criterio,
    interval: intervalo,
    warning: numero(plan.alertValue) ?? 0,
    baseValue: ultima,
    // El dia, al mediodia de Chile: asi ningun huso lo corre al dia de al lado.
    baseDate: /^\d{4}-\d{2}-\d{2}$/.test(String(fechaBase || "")) ? `${fechaBase}T12:00:00-03:00` : null,
    notes: String(plan.notes || "").trim(),
  }
}

// ── LAS ORDENES ─────────────────────────────────────────────────────
const ESTADO = { scheduled: "programada", "in-progress": "en-proceso", waiting: "en-espera", finished: "finalizada", cancelled: "cancelada" }
const PRIORIDAD = { Alta: "alta", Media: "media", Baja: "baja" }
// Su alta formatea un monto vacio como «$ 0»: un estimado en cero no dice
// nada, asi que viaja vacio.
// EL SIGNO VIAJA (tanda 5): antes «-5000» se mandaba como 5.000. La pantalla
// ya no deja enviarlo (utils/maintenance/costoValido.js) y, si llegara, la API
// lo rechaza con su mensaje.
const pesos = (v) => {
  const s = String(v ?? "")
  const t = s.replace(/[^\d]/g, "")
  if (!t) return null
  if (s.includes("-")) return -Number(t)
  return Number(t) > 0 ? Number(t) : null
}
const texto = (v) => String(v ?? "").trim()
const fechaOVacio = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null)

/** La planificacion de una OT suya, en los campos de nuestra API. */
const planificacionDeOrden = (o) => ({
  title: texto(o.job),
  description: texto(o.description),
  priority: PRIORIDAD[o.priority] || "media",
  assignedTo: texto(o.owner),
  workshop: texto(o.workshop),
  scheduledFor: fechaOVacio(o.plannedStartDate),
  dueDate: fechaOVacio(o.scheduledDate),
  scheduledTime: texto(o.scheduledTime) || null,
  notes: texto(o.observations),
})

/** Una OT nueva de su asistente, como alta de nuestra API. */
export const ordenComoNuestra = (o, empresa = "") => ({
  companyId: empresa,
  assetId: idDesnudo(o.vehicleId),
  planId: o.maintenancePlanId ? idDesnudo(o.maintenancePlanId) : null,
  ...planificacionDeOrden(o),
  estimatedLabor: pesos(o.estimatedLabor),
  estimatedParts: pesos(o.estimatedParts),
  estimatedOther: pesos(o.estimatedOther),
  // Su id de alta («OT-901») se repite entre sesiones: la clave lleva ademas
  // el instante en que la creo. Un reintento de la MISMA alta no duplica.
  clientKey: `${o.id}-${o.createdAt || ""}`.slice(0, 120),
})

const ultimaAccion = (o) => String((o.audit || []).at(-1)?.action || "")
// «155.200» es ciento cincuenta y cinco mil doscientos: los puntos de miles
// se van, y la coma decimal pasa a punto, antes de que la API la lea.
const lecturaNumerica = (v) => {
  const t = texto(v).replace(/\s|km|h/gi, "")
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return t.replace(/\./g, "").replace(",", ".")
  return t.replace(",", ".")
}
const factura = (v) => (texto(v) && texto(v) !== "Sin factura" ? texto(v) : "")
const pendienteDeRenovar = (estado) => estado?.status === "pending-renewal"

/**
 * Los cierres, las renovaciones y los costos nuevos. Devuelve tambien los
 * planes y las filas de costo que ya quedaron explicadas, para que no
 * salgan ademas como una edicion.
 */
const cierresYRenovaciones = (antes, despues, ops) => {
  const planesA = new Map((antes.manualMaintenancePlans || []).map((p) => [String(p.id), p]))
  const planesB = new Map((despues.manualMaintenancePlans || []).map((p) => [String(p.id), p]))
  const ordenesA = new Map((antes.extraWorkOrders || []).map((o) => [String(o.id), o]))
  const costosA = new Set((antes.extraCostRows || []).map((c) => String(c.id)))
  const costosNuevos = (despues.extraCostRows || []).filter((c) => !costosA.has(String(c.id)) && !c.deletedAt)
  const estadosA = antes.maintenancePlanOrderStates || {}
  const estadosB = despues.maintenancePlanOrderStates || {}
  const planes = new Set()
  const costos = new Set()
  const cierres = new Set()

  for (const o of despues.extraWorkOrders || []) {
    const previa = ordenesA.get(String(o.id))
    if (!previa || o.status !== "finished" || previa.status === "finished") continue
    const costo = costosNuevos.find((c) => String(c.orderId) === String(o.id))
    if (costo) costos.add(String(costo.id))
    const planId = String(o.maintenancePlanId || "")
    const planB = planesB.get(planId)
    // Renovado EN EL ACTO: el plan cambio y no quedo pendiente.
    let nextDue = null
    if (planId && planB && !iguales(planesA.get(planId), planB) && !pendienteDeRenovar(estadosB[planId])) {
      nextDue = planB.nextDueDate || (planB.nextDueReading != null ? String(planB.nextDueReading) : null)
      planes.add(planId)
    }
    const trabajo = texto(o.workPerformed)
    const descripcion = texto(o.description)
    cierres.add(String(o.id))
    ops.push({ tipo: "orden-cerrar", id: o.dbId, nombre: o.id, cuerpo: {
      version: o.version,
      workPerformed: trabajo,
      closedBy: texto(o.closedBy),
      closingReading: lecturaNumerica(o.closingReading),
      // Su cierre escribe «trabajo. observaciones» en la descripcion.
      observations: descripcion.startsWith(`${trabajo}. `) ? descripcion.slice(trabajo.length + 2).trim() : "",
      invoice: factura(costo?.invoice),
      laborCost: texto(costo?.labor), partsCost: texto(costo?.parts), otherCost: texto(costo?.other),
      evidence: (o.evidence || []).map((e) => e.storageId).filter(Boolean),
      nextDue,
    } })
  }

  // Su «Renovar plan»: estaba pendiente, ya no, y el plan es el propuesto.
  for (const [id, estado] of Object.entries(estadosA)) {
    if (!pendienteDeRenovar(estado) || pendienteDeRenovar(estadosB[id]) || !planesB.has(id)) continue
    if (iguales(planesA.get(id), planesB.get(id))) continue
    planes.add(id)
    ops.push({ tipo: "plan-renovar", id, cuerpo: { cycle: planesA.get(id)?.cycle ?? 1 }, nombre: planesB.get(id).name })
  }

  // Un costo nuevo en una OT que no se cierra: sus items.
  const porId = new Map((despues.extraWorkOrders || []).map((o) => [String(o.id), o]))
  for (const c of costosNuevos) {
    if (costos.has(String(c.id))) continue
    const orden = porId.get(String(c.orderId))
    costos.add(String(c.id))
    const items = [["mano-obra", "Mano de obra", c.labor], ["repuesto", "Repuestos", c.parts], ["otro", "Otros costos", c.other]]
      .map(([tipo, descripcion, v]) => ({ tipo, descripcion, cantidad: 1, precioUnitario: pesos(v),
        documento: factura(c.invoice) || null, fecha: fechaOVacio(c.date), proveedor: texto(c.workshop) && texto(c.workshop) !== "Sin taller" ? texto(c.workshop) : null }))
      .filter((i) => i.precioUnitario)
    ops.push({ tipo: "costo-crear", id: orden?.dbId, nombre: c.orderId, items })
  }
  return { planes, costos, cierres }
}

const operacionesDeOrdenes = (antes, despues, empresa, ops, pendiente, cierres = new Set()) => {
  const A = new Map((antes.extraWorkOrders || []).map((o) => [String(o.id), o]))
  for (const o of despues.extraWorkOrders || []) {
    const previa = A.get(String(o.id))
    if (!previa) {
      ops.push({ tipo: "orden-crear", cuerpo: ordenComoNuestra(o, empresa), nombre: o.job })
      continue
    }
    // Se van con su plan: las elimina el borrado del plan.
    if (o.deletedWithPlanId && !previa.deletedWithPlanId) continue
    if (cierres.has(String(o.id))) continue
    if (o.deletedAt && !previa.deletedAt && /eliminada/i.test(ultimaAccion(o))) {
      ops.push({ tipo: "orden-borrar", id: o.dbId, version: o.version, nombre: o.id })
      continue
    }
    const cambios = {}
    const estado = ESTADO[o.status]
    if (o.status !== previa.status) {
      if (estado === "finalizada") {
        // Finalizar sin pasar por su cierre no existe en su pantalla.
        pendiente.push("cierre")
        continue
      }
      cambios.status = estado
      if (estado === "en-espera") cambios.waitingReason = texto(o.waitingReason)
      if (estado === "cancelada") cambios.cancellationReason = texto(o.cancellationReason)
    }
    const a = planificacionDeOrden(previa)
    const b = planificacionDeOrden(o)
    for (const campo of Object.keys(b)) if (!iguales(a[campo], b[campo])) cambios[campo] = b[campo]
    if (Object.keys(cambios).length) {
      ops.push({ tipo: "orden-editar", id: o.dbId, cambios: { ...cambios, version: o.version }, nombre: o.id })
    }
  }
}

const CAMPOS_EDITABLES = ["typeId", "name", "criterion", "interval", "warning", "baseValue", "baseDate", "notes"]

/**
 * Las operaciones, en orden. `crudo` trae lo que la API dijo de cada tipo y
 * plan (id, version, si es de fabrica) y `empresa` la de la pantalla.
 */
export const operacionesDeMantenciones = (antes, despues, { empresa = "", crudo = {} } = {}) => {
  const ops = []
  const pendiente = []
  const tiposCrudos = crudo.tipos || []
  const tipoPorNombre = new Map(tiposCrudos.map((t) => [t.name, t]))

  // ── LO QUE TODAVIA NO SE CONECTA ──────────────────────────────────
  if (!iguales(antes.workOrderOverrides ?? null, despues.workOrderOverrides ?? null)) pendiente.push("workOrderOverrides")
  // El estado de cada plan respecto de sus OT («active», «pending-renewal»)
  // lo deriva la API: no se escribe, se explica con las OT y las renovaciones.
  const explicado = cierresYRenovaciones(antes, despues, ops)
  // Un costo YA registrado que cambia o se borra no tiene operacion; los que
  // se van con su plan los elimina el borrado del plan.
  const costosB = new Map((despues.extraCostRows || []).map((c) => [String(c.id), c]))
  for (const c of antes.extraCostRows || []) {
    const b = costosB.get(String(c.id))
    if (b?.deletedWithPlanId) continue
    if (!iguales(c, b ?? null)) pendiente.push("extraCostRows")
  }

  // ── LOS TIPOS ─────────────────────────────────────────────────────
  const A = antes.maintenanceTypes || []
  const B = despues.maintenanceTypes || []
  const fuenteA = antes.maintenanceTypeReadingSources || {}
  const fuenteB = despues.maintenanceTypeReadingSources || {}
  const renombrados = new Map()
  // Su «editar tipo» reemplaza el nombre EN SU LUGAR: misma posicion, otro
  // nombre, y ninguno de los dos esta del otro lado.
  if (A.length === B.length) {
    A.forEach((nombre, i) => {
      if (B[i] !== nombre && !B.includes(nombre) && !A.includes(B[i])) renombrados.set(nombre, B[i])
    })
  }
  for (const [viejo, nuevo] of renombrados) {
    const t = tipoPorNombre.get(viejo)
    const cambios = { name: nuevo }
    if (fuenteA[viejo] !== fuenteB[nuevo]) cambios.criterion = CRITERIO[fuenteB[nuevo]]
    ops.push({ tipo: "tipo-editar", id: t?.id, version: t?.version, cambios, nombre: nuevo })
  }
  for (const nombre of B) {
    if (A.includes(nombre) || [...renombrados.values()].includes(nombre)) continue
    ops.push({ tipo: "tipo-crear", cuerpo: { companyId: empresa, name: nombre, criterion: CRITERIO[fuenteB[nombre]] || "odometro" }, nombre })
  }
  for (const nombre of A) {
    if (B.includes(nombre) || renombrados.has(nombre)) continue
    const t = tipoPorNombre.get(nombre)
    ops.push({ tipo: "tipo-borrar", id: t?.id, nombre })
  }
  for (const nombre of B) {
    if (!A.includes(nombre) || renombrados.has(nombre)) continue
    if (fuenteA[nombre] !== fuenteB[nombre]) {
      const t = tipoPorNombre.get(nombre)
      ops.push({ tipo: "tipo-editar", id: t?.id, version: t?.version, cambios: { criterion: CRITERIO[fuenteB[nombre]] }, nombre })
    }
  }

  // ── LOS PLANES ────────────────────────────────────────────────────
  const planesA = new Map((antes.manualMaintenancePlans || []).map((p) => [String(p.id), p]))
  const planesB = new Map((despues.manualMaintenancePlans || []).map((p) => [String(p.id), p]))
  const versionDe = new Map((crudo.planes || []).map((p) => [String(p.id), p.version]))
  // El tipo se resuelve al EJECUTAR: un tipo recien creado todavia no tiene id.
  const idDeTipo = (nombre) => ({ porNombre: nombre })
  for (const [id, plan] of planesB) {
    if (explicado.planes.has(id)) continue
    const nuestro = planComoNuestro(plan, idDeTipo)
    if (!planesA.has(id)) {
      ops.push({ tipo: "plan-crear", cuerpo: { companyId: empresa, ...nuestro, clientKey: id }, nombre: nuestro.name })
      continue
    }
    const previo = planComoNuestro(planesA.get(id), idDeTipo)
    const cambios = {}
    for (const campo of CAMPOS_EDITABLES) {
      if (!iguales(previo[campo], nuestro[campo])) cambios[campo] = nuestro[campo]
    }
    if (Object.keys(cambios).length) {
      ops.push({ tipo: "plan-editar", id, cambios: { ...cambios, version: versionDe.get(id) }, nombre: nuestro.name })
    }
  }
  for (const [id, plan] of planesA) {
    if (planesB.has(id)) continue
    const conOrdenes = (despues.extraWorkOrders || []).some((o) => String(o.deletedWithPlanId || "") === id)
    ops.push({ tipo: "plan-borrar", id, nombre: plan.name, conOrdenes })
  }

  // Las OT van DESPUES de los planes: una OT nueva puede ser de un plan nuevo.
  operacionesDeOrdenes(antes, despues, empresa, ops, pendiente, explicado.cierres)

  return { ops, pendiente: [...new Set(pendiente)] }
}
