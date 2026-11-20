export const MAINTENANCE_TABS = [
  { id: "overview", label: "Flota" },
  { id: "orders", label: "Ordenes" },
  { id: "costs", label: "Analisis" },
]

export const DEFAULT_MAINTENANCE_TYPES = [
  "Revision tecnica",
  "Permiso de circulacion",
  "Cambio de aceite y filtros",
  "Filtro de combustible",
  "Revision de frenos",
]

export const MAINTENANCE_READING_SOURCES = ["Odometro", "Horometro", "Fecha/Hora"]

export const DEFAULT_MAINTENANCE_TYPE_READING_SOURCES = {
  "Cambio de aceite y filtros": "Odometro",
  "Filtro de combustible": "Horometro",
  "Permiso de circulacion": "Fecha/Hora",
  "Revision de frenos": "Odometro",
  "Revision tecnica": "Fecha/Hora",
}

export const MAINTENANCE_TYPE_CRITERION_OPTIONS = [
  {
    description: "Se activa segun kilometraje recorrido.",
    label: "Por odometro",
    value: "Odometro",
  },
  {
    description: "Se activa segun horas de uso del motor o equipo.",
    label: "Por horometro",
    value: "Horometro",
  },
  {
    description: "Se activa por fecha, vencimiento o frecuencia calendario.",
    label: "Por tiempo",
    value: "Fecha/Hora",
  },
]

export const MAINTENANCE_TEMPLATES = [
  {
    id: "revision-tecnica",
    description: "Control documental y tecnico segun normativa vigente.",
    interval: 365,
    name: "Revision tecnica",
    sourceLabel: "Fecha/Hora",
    warning: 30,
  },
  {
    id: "permiso-circulacion",
    description: "Control anual de permiso de circulacion y vencimiento.",
    interval: 365,
    name: "Permiso de circulacion",
    sourceLabel: "Fecha/Hora",
    warning: 30,
  },
  {
    id: "cambio-aceite",
    description: "Cambio de aceite, filtro y revision general de motor.",
    interval: 10000,
    name: "Cambio de aceite y filtros",
    sourceLabel: "Odometro",
    warning: 1000,
  },
  {
    id: "filtro-combustible",
    description: "Reemplazo de filtro y control de sistema de combustible.",
    interval: 450,
    name: "Filtro de combustible",
    sourceLabel: "Horometro",
    warning: 50,
  },
  {
    id: "revision-frenos",
    description: "Inspeccion de frenos, pastillas, liquidos y respuesta de frenado.",
    interval: 15000,
    name: "Revision de frenos",
    sourceLabel: "Odometro",
    warning: 1500,
  },
]

export const MAINTENANCE_STATUS_FILTERS = [
  { value: "no-reading", label: "Sin lectura", dotClass: "bg-slate-400" },
  { value: "renewal-pending", label: "Sin renovar", dotClass: "bg-violet-500" },
  { value: "current", label: "Al dia", dotClass: "bg-emerald-500" },
  { value: "due", label: "Proximas", dotClass: "bg-amber-500" },
  { value: "overdue", label: "Vencidas", dotClass: "bg-rose-500" },
  { value: "unconfigured", label: "Sin configurar", dotClass: "bg-slate-400" },
]

export const WORK_ORDER_STATUS_FILTERS = [
  { value: "scheduled", label: "Programadas" },
  { value: "in-progress", label: "En proceso" },
  { value: "waiting", label: "En espera" },
  { value: "finished", label: "Finalizadas" },
]

export const WORK_ORDER_PRIORITY_OPTIONS = ["Alta", "Media", "Baja"]


export const MAINTENANCE_MODAL_COPY_BY_TYPE = {
  maintenance: {
    action: "Crear plan",
    description:
      "Configura una regla recurrente para el vehículo. La OT se crea aparte cuando corresponda ejecutar el trabajo.",
    kicker: "Plan de mantención",
    title: "Nuevo plan de mantención",
  },
  "maintenance-type": {
    action: "Crear tipo",
    description: "Define el nombre del tipo y si se controlara por odometro, horometro o tiempo.",
    kicker: "Catalogo de mantenciones",
    title: "Nuevo tipo de mantencion",
  },
  "edit-maintenance": {
    action: "Guardar cambios",
    description: "Actualiza la configuracion de esta mantencion sin crear una OT automaticamente.",
    kicker: "Plan de mantencion",
    title: "Editar mantencion",
  },
  "delete-maintenance": {
    action: "Eliminar mantencion",
    description:
      "Elimina el plan y sus OT vinculadas despues de confirmar los registros afectados.",
    kicker: "Plan de mantencion",
    title: "Eliminar mantencion",
  },
  "renew-maintenance": {
    action: "Renovar mantencion",
    description:
      "Confirma el nuevo ciclo del plan o edita sus parametros antes de calcular el proximo vencimiento.",
    kicker: "Continuidad del plan",
    title: "Renovar mantencion",
  },
  "maintenance-detail": {
    action: "Ir a ordenes",
    description:
      "Revisa las mantenciones configuradas del vehiculo y genera una OT cuando requieran ejecucion.",
    kicker: "Mantenciones del vehiculo",
    title: "Detalle de mantenciones",
  },
  "edit-order": {
    action: "Guardar cambios",
    description: "Actualiza los datos principales de la orden seleccionada.",
    kicker: "Editar OT",
    title: "Modificar orden",
  },
  "create-order": {
    action: "Crear OT",
    description: "Crea una ejecución concreta para un plan de mantención del vehículo.",
    kicker: "Nueva OT",
    title: "Nueva orden de trabajo",
  },
  "order-detail": {
    action: "Cerrar",
    description: "Consulta la informacion y trazabilidad de la orden de trabajo.",
    kicker: "Orden de trabajo",
    title: "Detalle de la OT",
  },
  "reprogram-order": {
    action: "Guardar planificacion",
    description: "",
    kicker: "Orden de trabajo",
    title: "Editar planificacion",
  },
  "assign-order": {
    action: "Asignar",
    description: "Cambia responsable, taller, prioridad o estado operativo de la OT.",
    kicker: "Asignacion",
    title: "Asignar orden",
  },
  "cancel-order": {
    action: "Cancelar OT",
    description: "Marca la orden como cancelada y deja un motivo visible en el detalle.",
    kicker: "Cancelacion",
    title: "Cancelar orden",
  },
  "close-order": {
    action: "Cerrar OT",
    description: "Registra el trabajo realizado, costo, factura y proximo ciclo de mantencion.",
    kicker: "Cierre",
    title: "Registrar cierre",
  },
  cost: {
    action: "Guardar costo",
    description: "Agrega un costo documental al historial financiero del vehiculo seleccionado.",
    kicker: "Costos",
    title: "Registrar costo",
  },
}
