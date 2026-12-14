/*
 * MANTENCIONES DE SEBASTIAN CON NUESTROS DATOS (etapa 1, 20-11-2026).
 *
 * Su modulo guardaba todo en localStorage con esta forma (ver su
 * `useMaintenanceModule.readMaintenanceState`):
 *
 *   maintenanceTypes               nombres de los tipos, en el orden de la empresa
 *   maintenanceTypeReadingSources  nombre -> "Odometro" | "Horometro" | "Fecha/Hora"
 *   maintenanceTypeOrigins         nombre -> "factory" | "custom"
 *   manualMaintenancePlans         los planes
 *   extraWorkOrders                las OT
 *   extraCostRows                  los costos, uno por OT cerrada
 *   maintenancePlanOrderStates     plan -> "active" si tiene una OT abierta
 *
 * Aca esa forma se ARMA desde la API (`/api/maintenance-*`), que es la unica
 * fuente. Lo que la API no guarda no se inventa: queda vacio. Las funciones
 * de traduccion son puras y tienen su prueba (`estadoDeMantencionesApi.test.js`).
 */
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

const FUENTE = { odometro: "Odometro", horometro: "Horometro", fecha: "Fecha/Hora" }
const ESTADO_OT = {
  programada: "scheduled",
  "en-proceso": "in-progress",
  "en-espera": "waiting",
  finalizada: "finished",
  cancelada: "cancelled",
}
// Su diseño tiene tres prioridades; la nuestra «critica» se muestra como Alta.
const PRIORIDAD = { baja: "Baja", media: "Media", alta: "Alta", critica: "Alta" }
const ABIERTAS = new Set(["programada", "en-proceso", "en-espera"])

/*
 * DE DONDE SALE LA LECTURA DE UN PLAN (0069), dicho siempre. El horometro
 * por motor encendido llega hasta AYER: lo resume el calculo nocturno.
 */
export const FUENTE_EN_PALABRAS = {
  can: { Odometro: "del tablero (CAN)", Horometro: "horómetro CAN" },
  equipo: { Odometro: "del equipo" },
  encendido: { Horometro: "motor encendido, hasta ayer" },
}
export const fuenteEnPalabras = (origen, fuente) => FUENTE_EN_PALABRAS[origen]?.[fuente] || ""

const dia = (iso) => (iso ? String(iso).slice(0, 10) : "")
// «155.200 km», «5.062 h» o «28-11-2026»: como su pantalla nombra una lectura.
const lecturaEnPalabras = (criterio, valor) => {
  if (valor == null || valor === "") return "-"
  if (criterio === "fecha") {
    const [a, m, d] = String(valor).slice(0, 10).split("-")
    return d ? `${d}-${m}-${a}` : String(valor)
  }
  const n = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(Number(valor))
  return criterio === "horometro" ? `${n} h` : `${n} km`
}
const pesos = (n) => `$ ${new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(Number(n) || 0)}`
const sumarDias = (yyyyMmDd, dias) => {
  if (!yyyyMmDd || !Number.isFinite(Number(dias))) return null
  const d = new Date(`${yyyyMmDd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + Number(dias))
  return d.toISOString().slice(0, 10)
}

/** Un tipo de nuestra API, en sus tres diccionarios. */
export const tiposComoSuyos = (tipos = []) => {
  const ordenados = [...tipos].sort(
    (a, b) => (a.customOrder ?? 9999) - (b.customOrder ?? 9999) || String(a.name).localeCompare(b.name),
  )
  return {
    maintenanceTypes: ordenados.map((t) => t.name),
    maintenanceTypeReadingSources: Object.fromEntries(ordenados.map((t) => [t.name, FUENTE[t.criterion] || "Odometro"])),
    maintenanceTypeOrigins: Object.fromEntries(ordenados.map((t) => [t.name, t.system ? "factory" : "custom"])),
  }
}

/** Un plan de nuestra API, con los campos que su orquestador lee. */
export const planComoSuyo = (p, nombreDeTipo = new Map()) => {
  const fuente = FUENTE[p.criterion] || "Odometro"
  const esFecha = fuente === "Fecha/Hora"
  const base = esFecha ? dia(p.baseDate) : p.baseValue
  return {
    id: String(p.id),
    companyId: p.companyId || "",
    vehicleId: p.assetId,
    // El mismo titulo que el vehiculo: el nombre de Flota (ver getAssetPlate).
    plate: p.assetName || "",
    name: p.name,
    type: nombreDeTipo.get(p.typeId) || p.name,
    templateId: "",
    readingSourceLabel: fuente,
    intervalValue: p.interval,
    alertValue: p.warning,
    lastReading: base ?? "",
    startDate: dia(p.baseDate),
    referenceReadingAt: p.baseDate || null,
    nextDueDate: esFecha ? sumarDias(dia(p.baseDate), p.interval) : null,
    nextDueReading: !esFecha && p.baseValue != null ? Number(p.baseValue) + Number(p.interval) : null,
    manualReading: Boolean(p.baseManual),
    // La lectura del PLAN, en su fuente (`lectura_de_plan`). Su orquestador
    // la usa en vez de la del vehiculo; null es «no se puede saber».
    planReading: esFecha ? undefined : (p.planReading ?? null),
    readingOriginLabel: fuenteEnPalabras(p.readingOrigin, fuente),
    cycle: p.cycle ?? 1,
    version: p.version ?? 1,
    notes: p.notes || "",
    email: "",
    whatsapp: "",
    source: "manual",
  }
}

/** Una OT de nuestra API, con los campos que su orquestador lee. */
// Su historial dice la accion con sus palabras; la API guarda la clave.
const ACCION_OT = {
  creada: "OT creada",
  planificacion: "Planificacion actualizada",
  iniciada: "Trabajo iniciado",
  en_espera: "OT puesta en espera",
  reanudada: "Trabajo reanudado",
  inicio_deshecho: "Inicio deshecho",
  anulada: "OT anulada",
  eliminada: "OT eliminada",
  editada: "OT actualizada",
  finalizada: "OT cerrada",
}
// Los campos de la planificacion, como los nombra su pantalla.
const CAMPO_OT = {
  assignedTo: "responsable", workshop: "taller", priority: "prioridad", scheduledFor: "inicio planificado",
  dueDate: "fecha limite", scheduledTime: "hora", title: "titulo", description: "descripcion", notes: "observaciones",
}
const detalleDeAccion = (h) =>
  h.action === "planificacion" && h.detail
    ? `Cambio: ${h.detail.split(",").map((c) => CAMPO_OT[c.trim()] || c.trim()).join(", ")}.`
    : h.detail || ""
const montoOVacio = (n) => (n == null ? "" : pesos(n))

export const ordenComoSuya = (o, plan = null) => {
  const cierre = o.odometerClose ?? o.hourmeterClose
  const historial = o.history || []
  const anulada = [...historial].reverse().find((h) => h.action === "anulada")
  const estimados = [o.estimatedLabor, o.estimatedParts, o.estimatedOther]
  const conEstimado = estimados.some((n) => n != null)
  return {
    // Su pantalla MUESTRA el id de la OT: va el numero de la empresa, con su
    // forma «OT-12». El id de la base viaja aparte para las escrituras.
    id: `OT-${o.number}`,
    dbId: String(o.id),
    number: o.number,
    companyId: o.companyId || plan?.companyId || "",
    vehicleId: o.assetId,
    plate: o.assetName || "",
    maintenancePlanId: o.planId ? String(o.planId) : "",
    job: o.title,
    type: plan?.type || o.title,
    description: o.description || "",
    readingSourceLabel: plan?.readingSourceLabel || "",
    intervalLabel: "",
    status: ESTADO_OT[o.status] || "scheduled",
    priority: PRIORIDAD[o.priority] || "Media",
    owner: o.assignedTo || "",
    workshop: o.workshop || "",
    // En su modelo `scheduledDate` es la FECHA LIMITE (su columna «Fecha
    // limite de ejecucion», contra la que mide el cumplimiento) y
    // `plannedStartDate` la planificada. Sin limite guardado: vacia.
    scheduledDate: dia(o.dueDate),
    plannedStartDate: dia(o.scheduledFor),
    scheduledTime: o.scheduledTime || "",
    waitingReason: o.waitingReason || "",
    createdAt: o.createdAt || undefined,
    version: o.version ?? 1,
    startedAt: o.startedAt || undefined,
    closedAt: o.closedAt || undefined,
    closingReading: o.closingReading ?? cierre ?? undefined,
    // La lectura con que se INICIO la OT: el cierre no puede ser menor.
    openingReadingValue: plan?.readingSourceLabel === "Horometro" ? o.hourmeterOpen ?? null : o.odometerOpen ?? null,
    // ETAPA 5: lo que se registro al cerrar, y sus archivos en S3.
    closedBy: o.closedBy || undefined,
    workPerformed: o.workPerformed || undefined,
    evidence: (o.evidence || []).map((e) => ({ storageId: e.storageId, name: e.name, size: e.size, type: e.type })),
    // Lo que se escribio al crearla, o nada: su orquestador inventaba montos.
    estimatedCost: conEstimado ? pesos(estimados.reduce((t, n) => t + (Number(n) || 0), 0)) : "",
    estimatedLabor: montoOVacio(o.estimatedLabor),
    estimatedParts: montoOVacio(o.estimatedParts),
    estimatedOther: montoOVacio(o.estimatedOther),
    observations: o.notes || "",
    cancellationReason: o.cancellationReason || "",
    cancelledAt: o.status === "cancelada" ? o.closedAt || undefined : undefined,
    cancelledBy: anulada?.by || undefined,
    tasks: [],
    // EL HISTORIAL DE LA API (0071): una fila por accion, con quien y cuando.
    audit: historial.map((h) => ({ action: ACCION_OT[h.action] || h.action, at: h.at, detail: detalleDeAccion(h), user: h.by || "" })),
  }
}

/** Los ítems de una OT, como su fila de costos: mano de obra, repuestos y otros. */
export const costoComoSuyo = (orden, items = []) => {
  const suma = (pred) => items.filter(pred).reduce((n, i) => n + (Number(i.total) || 0), 0)
  const labor = suma((i) => i.type === "mano-obra")
  const parts = suma((i) => i.type === "repuesto")
  const other = suma((i) => i.type !== "mano-obra" && i.type !== "repuesto")
  return {
    id: `costo-${orden.id}`,
    orderId: `OT-${orden.number}`,
    vehicleId: orden.assetId,
    date: dia(orden.closedAt) || items.map((i) => i.date).filter(Boolean).sort().at(-1) || "Sin fecha",
    invoice: items.map((i) => i.document).filter(Boolean).join(", ") || "Sin factura",
    labor: pesos(labor),
    parts: pesos(parts),
    other: pesos(other),
    total: pesos(labor + parts + other),
    type: "Costo registrado",
    className: "",
    observations: "",
    workshop: orden.workshop || items.find((i) => i.supplier)?.supplier || "Sin taller",
  }
}

/** El estado completo en su forma, desde las respuestas de la API. */
export const estadoComoSuyo = ({ empresa = "", tipos = [], planes = [], ordenes = [], itemsPorOrden = new Map() }) => {
  const nombreDeTipo = new Map(tipos.map((t) => [t.id, t.name]))
  // La API no repite la empresa en cada fila: es la que se pidio.
  const susPlanes = planes.map((p) => planComoSuyo({ companyId: empresa, ...p }, nombreDeTipo))
  const planPorId = new Map(susPlanes.map((p) => [p.id, p]))
  const abiertasPorPlan = {}
  for (const o of ordenes) {
    if (o.planId && ABIERTAS.has(o.status)) abiertasPorPlan[String(o.planId)] = "active"
  }
  // LA RENOVACION PENDIENTE (etapa 5): un plan cuya OT se cerro sin
  // actualizar el ciclo. Su pantalla la muestra con el plan PROPUESTO --el
  // que arranca desde la lectura del cierre-- y «Renovar plan» lo confirma.
  for (const p of planes) {
    const x = p.lastExecution
    if (!p.renewalPendingSince || !x) continue
    const propuesto = planComoSuyo({
      companyId: empresa, ...p, cycle: (p.cycle ?? 1) + 1, baseDate: x.closedAt,
      baseValue: p.criterion === "fecha" ? p.baseValue : x.reading,
    }, nombreDeTipo)
    abiertasPorPlan[String(p.id)] = {
      status: "pending-renewal",
      completedAt: x.closedAt,
      orderId: `OT-${x.number}`,
      lastReading: lecturaEnPalabras(p.criterion, p.criterion === "fecha" ? dia(x.closedAt) : x.reading),
      proposedPlan: {
        ...propuesto,
        lastLabel: lecturaEnPalabras(p.criterion, propuesto.lastReading),
        nextLabel: lecturaEnPalabras(p.criterion, propuesto.nextDueDate ?? propuesto.nextDueReading),
      },
    }
  }
  return {
    ...tiposComoSuyos(tipos),
    manualMaintenancePlans: susPlanes,
    extraWorkOrders: ordenes.map((o) => ordenComoSuya({ companyId: empresa, ...o }, planPorId.get(String(o.planId)))),
    // Los costos de CUALQUIER OT: desde la etapa 5 se registran tambien en
    // una OT en proceso, no solo al cerrarla.
    extraCostRows: ordenes
      .filter((o) => (itemsPorOrden.get(String(o.id)) || []).length)
      .map((o) => costoComoSuyo(o, itemsPorOrden.get(String(o.id)))),
    maintenancePlanOrderStates: abiertasPorPlan,
    workOrderOverrides: {},
    seededExamples: {},
  }
}

// ── La carga, y el ultimo estado cargado ──────────────────────────────
let ultimo = { empresa: "", estado: {}, crudo: { tipos: [], planes: [], ordenes: [] } }

export const estadoCargado = () => ultimo.estado
/** La empresa y lo que la API dijo de cada tipo y plan (id, version, fabrica). */
export const datosCargados = () => ultimo

// `pedirAutenticado` ya devuelve el JSON y tira con el detalle de la API.
const json = async (url) => (await pedirAutenticado(url)) || []

export const cargarEstadoDeMantenciones = async (empresa) => {
  const q = `companyId=${encodeURIComponent(empresa)}`
  const [tipos, planes, ordenes] = await Promise.all([
    json(`/api/maintenance-plan-types?${q}`),
    json(`/api/maintenance-plans?${q}`),
    json(`/api/maintenance-work-orders?${q}`),
  ])
  const conCosto = (ordenes || []).filter((o) => o.itemCount > 0)
  const itemsPorOrden = new Map(
    await Promise.all(conCosto.map(async (o) => [String(o.id), await json(`/api/maintenance-work-orders/${o.id}/items`)])),
  )
  ultimo = {
    empresa,
    estado: estadoComoSuyo({ empresa, tipos, planes, ordenes, itemsPorOrden }),
    crudo: { tipos, planes, ordenes },
  }
  return ultimo.estado
}

/**
 * «CREAR COPIA PARA MI EMPRESA» (0070): una copia editable de un tipo de
 * fabrica, que para esta empresa lo reemplaza. Devuelve el estado nuevo.
 */
export const copiarTipoParaLaEmpresa = async (nombre) => {
  const { empresa, crudo } = ultimo
  const tipo = (crudo.tipos || []).find((t) => t.name === nombre)
  if (!tipo) throw new Error(`No se encontró el tipo ${nombre}. Recarga la página.`)
  await pedirAutenticado(`/api/maintenance-plan-types/${encodeURIComponent(tipo.id)}/copia`, {
    method: "POST",
    body: JSON.stringify({ companyId: empresa }),
  })
  return cargarEstadoDeMantenciones(empresa)
}

/*
 * LA LECTURA DE CIERRE LA PONE EL SISTEMA (14-12-2026): la que la API va a
 * guardar al cerrar, en la fuente del plan, para mostrarla en solo lectura
 * («Odómetro CAN: 78.540 km», o «Sin lectura disponible»). `dbId` es el id de
 * la OT en la base (la OT se muestra como «OT-<numero>»).
 */
export const lecturaDeCierreDeOT = async (dbId) =>
  pedirAutenticado(`/api/maintenance-work-orders/${encodeURIComponent(dbId)}/lectura-de-cierre`)
