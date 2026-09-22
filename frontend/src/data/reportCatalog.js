/**
 * Catalogo del modulo de reportes: que se puede filtrar, que columnas
 * existen, que widgets se pueden poner, que reglas de evento hay y las
 * plantillas de fabrica del producto.
 *
 * Se llamaba `mockReportTemplates.js` y no tenia un solo dato inventado:
 * es configuracion del producto, igual que `reportTypeCatalog.js`. Las
 * plantillas marcadas `isDefault` son las que trae la plataforma y se
 * calculan sobre telemetria real; no son ejemplos de mentira.
 *
 * Lo que SI falta es endpoint: las plantillas que el usuario crea o edita
 * se guardan en el navegador. Ver composables/reports/README.md.
 */

export const REPORT_TEMPLATE_TYPES = {
  DEFAULT: "default",
  CUSTOM: "custom",
}

export const REPORT_TEMPLATE_STATUS = {
  ACTIVE: "active",
  INACTIVE: "inactive",
}

export const REQUIRED_REPORT_FILTER_IDS = ["dateRange"]
export const REQUIRED_REPORT_COLUMN_IDS = ["fecha"]

export const REPORT_CATEGORIES = [
  {
    id: "fleet",
    label: "Operación",
    description: "Reportes principales de operación de flota.",
  },
  {
    id: "assets",
    label: "Estado",
    description: "Reportes enfocados en el estado de los activos.",
  },
  {
    id: "itineraries",
    label: "Recorridos",
    description: "Reportes de rutas, detenciones y actividad diaria.",
  },
  {
    id: "geofences",
    label: "Geocercas",
    description: "Reportes de entradas, salidas y permanencia.",
  },
  {
    id: "telemetry",
    label: "Telemetría",
    description: "Reportes técnicos de señales y datos GPS.",
  },
]

export const REPORT_TYPE_OPTIONS = [
  {
    id: "mileage",
    label: "Kilometraje",
    description: "Distancia recorrida por activo, periodo y grupo.",
    category: "Operacion",
  },
  {
    id: "speed",
    label: "Velocidad",
    description: "Velocidad maxima, promedio y excesos por activo.",
    category: "Operacion",
  },
  {
    id: "route-history",
    label: "Reporte de viajes",
    description: "Viajes agrupados por origen, destino, kilometraje y eventos.",
    category: "Operacion",
  },
  {
    id: "stops",
    label: "Detenciones",
    description: "Tiempos detenidos, ubicaciones y permanencia.",
    category: "Operacion",
  },
  {
    id: "idle-time",
    label: "Ralenti",
    description: "Tiempo con motor encendido sin movimiento.",
    category: "Operacion",
  },
  {
    id: "geofences",
    label: "Geocercas",
    description: "Entradas, salidas y pasos por zonas configuradas.",
    category: "Control",
  },
  {
    id: "gps-signal",
    label: "Senal GPS",
    description: "Perdidas de senal, ultimo reporte y equipos sin datos.",
    category: "Control",
  },
  {
    id: "can",
    label: "CAN",
    description: "Datos CAN disponibles por activo y periodo.",
    category: "Telemetria",
  },
  {
    id: "fuel",
    label: "Combustible",
    description: "Consumo, variacion de estanque y rendimiento.",
    category: "Telemetria",
  },
  {
    id: "engine-hours",
    label: "Horas motor",
    description: "Horas de motor, ralenti y actividad operacional.",
    category: "Telemetria",
  },
  {
    id: "ignition",
    label: "Encendido",
    description: "Cambios de contacto, encendido y apagado.",
    category: "Telemetria",
  },
]

export const REPORT_AVAILABLE_FILTERS = [
  {
    id: "dateRange",
    label: "Fechas",
    type: "date-range",
    description: "Rango de fechas del reporte.",
  },
  {
    id: "asset",
    label: "Activo",
    type: "select",
    description: "Filtrar por un activo específico.",
  },
  {
    id: "assetStatus",
    label: "Estado",
    type: "multi-select",
    description: "Filtrar por movimiento, detenido o sin señal.",
  },
  {
    id: "driver",
    label: "Conductor",
    type: "select",
    description: "Filtrar por conductor asignado.",
  },
  {
    id: "geofence",
    label: "Geocerca",
    type: "select",
    description: "Filtrar por geocerca.",
  },
  {
    id: "eventType",
    label: "Evento",
    type: "multi-select",
    description: "Filtrar por tipo de evento.",
  },
]

export const REPORT_AVAILABLE_COLUMNS = [
  {
    id: "fecha",
    label: "Fecha",
    group: "Periodo",
  },
  {
    id: "patente",
    label: "Patente",
    group: "Identificación",
  },
  {
    id: "vehiculo",
    label: "Vehículo",
    group: "Identificación",
  },
  {
    id: "deviceId",
    label: "Dispositivo",
    group: "Identificacion",
  },
  {
    id: "empresa",
    label: "Empresa",
    group: "Identificación",
  },
  {
    id: "conductor",
    label: "Conductor",
    group: "Operación",
  },
  {
    id: "estado",
    label: "Estado",
    group: "Operación",
  },
  {
    id: "ignition",
    label: "Encendido",
    group: "Operacion",
  },
  {
    id: "ultimoDato",
    label: "Último dato",
    group: "Telemetría",
  },
  {
    id: "velocidad",
    label: "Velocidad",
    group: "Telemetría",
  },
  {
    id: "odometro",
    label: "Odómetro",
    group: "Telemetría",
  },
  {
    id: "horometro",
    label: "Horómetro",
    group: "Telemetría",
  },
  {
    id: "geocerca",
    label: "Geocerca",
    group: "Geocercas",
  },
  {
    id: "geofenceEntryTime",
    label: "Hora entrada",
    group: "Geocercas",
  },
  {
    id: "geofenceExitTime",
    label: "Hora salida",
    group: "Geocercas",
  },
  {
    id: "evento",
    label: "Evento",
    group: "Eventos",
  },
  {
    id: "duracion",
    label: "Duración",
    group: "Eventos",
  },
  {
    // Lo que efectivamente paso, en palabras: "Subio de 20% a 75%",
    // "El equipo dejo de reportar durante 45 min". En un reporte de
    // eventos es la columna que se lee primero.
    id: "detalle",
    label: "Detalle",
    group: "Eventos",
  },
  {
    id: "tripStart",
    label: "Inicio",
    group: "Viajes",
  },
  {
    id: "tripEnd",
    label: "Fin",
    group: "Viajes",
  },
  {
    id: "tripDuration",
    label: "Duracion",
    group: "Viajes",
  },
  {
    id: "tripOrigin",
    label: "Origen",
    group: "Viajes",
  },
  {
    id: "tripDestination",
    label: "Destino",
    group: "Viajes",
  },
  {
    id: "tripDistanceKm",
    label: "Km",
    group: "Viajes",
  },
  {
    id: "tripMaxSpeed",
    label: "Vel. max",
    group: "Viajes",
  },
  {
    id: "tripStops",
    label: "Paradas",
    group: "Viajes",
  },
  {
    id: "tripEvents",
    label: "Eventos",
    group: "Viajes",
  },
  {
    id: "combustible",
    label: "Combustible",
    group: "Telemetría",
  },
  {
    id: "gpsSatellites",
    label: "Satelites",
    group: "Telemetria",
  },
  {
    id: "gpsSignal",
    label: "Senal GPS",
    group: "Telemetria",
  },
  {
    id: "gpsFix",
    label: "Fix GPS",
    group: "Telemetria",
  },
  {
    id: "lat",
    label: "Latitud",
    group: "Telemetria",
  },
  {
    id: "lng",
    label: "Longitud",
    group: "Telemetria",
  },
  {
    id: "coordinates",
    label: "Coordenadas",
    group: "Telemetria",
  },
  {
    id: "address",
    label: "Direccion",
    group: "Telemetria",
  },
  {
    id: "horometroTotal",
    label: "Horometro total",
    group: "Telemetria",
  },
  {
    id: "horometroDiario",
    label: "Horometro diario",
    group: "Telemetria",
  },
  {
    id: "canRpm",
    label: "RPM",
    group: "CAN",
  },
  {
    id: "canEngineTemp",
    label: "Temp. motor",
    group: "CAN",
  },
  {
    id: "canBatteryVoltage",
    label: "Voltaje",
    group: "CAN",
  },
  {
    id: "canEngineLoad",
    label: "Carga motor",
    group: "CAN",
  },
  {
    id: "canSummary",
    label: "Resumen CAN",
    group: "CAN",
  },
  {
    id: "canThrottle",
    label: "Acelerador",
    group: "CAN",
  },
  {
    id: "canFuelRate",
    label: "Cons. L/h",
    group: "CAN",
  },
  {
    id: "canFuelUsed",
    // El contador del equipo en esa lectura, no el consumo del periodo:
    // en un reporte cada fila es una lectura y no un tramo.
    label: "Comb. acumulado",
    group: "CAN",
  },
  {
    id: "canOilPressure",
    label: "Presion aceite",
    group: "CAN",
  },
  {
    id: "canAdBlueLevel",
    label: "AdBlue",
    group: "CAN",
  },
  {
    id: "canDtcCount",
    label: "DTC",
    group: "CAN",
  },
  {
    id: "digitalInput1",
    label: "Entrada digital 1",
    group: "Digital",
  },
  {
    id: "digitalInput2",
    label: "Entrada digital 2",
    group: "Digital",
  },
  {
    id: "trackerModelLabel",
    label: "Modelo GPS",
    group: "Equipo",
  },
  {
    id: "imei",
    label: "IMEI",
    group: "Equipo",
  },
  {
    id: "protocol",
    label: "Protocolo",
    group: "Equipo",
  },
  {
    id: "fechaIngreso",
    label: "Ingreso",
    group: "Equipo",
  },
  {
    id: "alerta",
    label: "Alerta",
    group: "Eventos",
  },
]

export const REPORT_AVAILABLE_WIDGETS = [
  {
    id: "summaryCards",
    label: "Resumen",
    description: "Indicadores principales del reporte.",
  },
  {
    id: "table",
    label: "Tabla",
    description: "Detalle del reporte en formato tabla.",
  },
  {
    id: "charts",
    label: "Graficos",
    description: "Permite agregar graficos al ejecutar y exportar el reporte.",
  },
]

export const REPORT_EVENT_RULES = [
  {
    id: "movement",
    label: "Movimiento",
    description: "Incluye recorridos, kilometraje y actividad en ruta.",
  },
  {
    id: "stops",
    label: "Detenciones",
    description: "Incluye paradas y permanencias.",
  },
  {
    id: "idle",
    label: "Ralenti",
    description: "Incluye detenciones con actividad de motor.",
  },
  {
    id: "tripEnd",
    label: "Fin de viaje",
    description: "Cierra un viaje cuando se cumple la condicion configurada.",
  },
  {
    id: "speeding",
    label: "Exceso de velocidad",
    description: "Incluye eventos sobre el limite configurado.",
  },
  {
    id: "geofence",
    label: "Geocercas",
    description: "Incluye entradas, salidas y permanencia en zonas.",
  },
  {
    id: "alerts",
    label: "Alertas",
    description: "Incluye alertas operativas y eventos criticos.",
  },
  {
    id: "gpsSignal",
    label: "Senal GPS",
    description: "Incluye perdida, recuperacion y ultimo reporte.",
  },
  {
    id: "fuel",
    label: "Combustible",
    description: "Incluye nivel, consumo y variaciones.",
  },
  {
    id: "can",
    label: "Datos CAN",
    description: "Incluye informacion tecnica recibida por CAN.",
  },
  {
    id: "engine",
    label: "Motor",
    description: "Incluye horas motor y actividad asociada.",
  },
  {
    id: "ignition",
    label: "Encendido",
    description: "Incluye cambios de contacto.",
  },
]

export const defaultReportTemplates = [
  {
    id: "fleet-summary",
    reportTypeId: "mileage",
    eventRuleId: "movement",
    eventRuleIds: ["movement"],
    name: "Kilometraje por activo",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Distancia recorrida por patente, periodo y empresa.",
    filters: ["dateRange", "assetStatus"],
    columns: ["patente", "vehiculo", "empresa", "odometro", "ultimoDato"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    /*
     * Los dos informes de calidad de presentacion. Reusan la ejecucion
     * que ya existe para la vista previa -- misma clase de datos que
     * "Reporte de viajes" y "Kilometraje por activo" -- y solo cambian el
     * PDF, que tiene su propio armado de pagina.
     */
    id: "route-detail-report",
    reportTypeId: "route-history",
    eventRuleId: "movement",
    eventRuleIds: ["movement", "stops", "idle", "tripEnd"],
    pdfRenderer: "route-detail",
    name: "Informe de recorrido",
    category: "itineraries",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description:
      "Informe de un vehiculo: metricas, trazado en el mapa segun velocidad, rangos de velocidad, detenciones y bitacora GPS.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "patente", "vehiculo", "velocidad", "evento", "detalle"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-09-15T09:00:00.000Z",
    updatedAt: "2026-09-15T09:00:00.000Z",
  },
  {
    id: "daily-mileage-report",
    reportTypeId: "mileage",
    eventRuleId: "movement",
    eventRuleIds: ["movement"],
    pdfRenderer: "daily-mileage",
    name: "Kilometraje diario",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description:
      "Toda la flota: tendencia del periodo, ranking, horas y velocidades por vehiculo, y lo que requiere atencion.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "patente", "vehiculo", "odometro", "ultimoDato"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-09-15T09:00:00.000Z",
    updatedAt: "2026-09-15T09:00:00.000Z",
  },
  {
    id: "asset-detail",
    reportTypeId: "speed",
    eventRuleId: "speeding",
    eventRuleIds: ["speeding"],
    name: "Excesos de velocidad",
    category: "assets",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Eventos donde la velocidad supera el limite configurado o el umbral base.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: [
      "fecha",
      "timestamp",
      "patente",
      "vehiculo",
      "velocidad",
      "speedLimit",
      "speedingDelta",
      "evento",
    ],
    widgets: ["summaryCards", "table", "charts"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "daily-itinerary",
    reportTypeId: "route-history",
    eventRuleId: "movement",
    eventRuleIds: ["movement", "stops", "idle", "tripEnd"],
    name: "Reporte de viajes",
    category: "itineraries",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    presetVersion: 3,
    description: "Viajes agrupados por activo con origen, destino, kilometraje y eventos.",
    filters: ["dateRange", "asset", "driver"],
    columns: [
      "fecha",
      "patente",
      "vehiculo",
      "tripStart",
      "tripEnd",
      "tripDuration",
      "tripOrigin",
      "tripDestination",
      "tripDistanceKm",
      "tripMaxSpeed",
      "tripStops",
      "tripEvents",
    ],
    widgets: ["summaryCards", "table", "charts"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "geofence-events",
    reportTypeId: "geofences",
    eventRuleId: "geofence",
    eventRuleIds: ["geofence"],
    name: "Geocercas",
    category: "geofences",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    presetVersion: 2,
    description: "Entradas, salidas y permanencia en zonas.",
    filters: ["dateRange", "asset", "geofence", "eventType"],
    columns: [
      "fecha",
      "timestamp",
      "patente",
      "vehiculo",
      "geocerca",
      "geofenceEntryTime",
      "geofenceExitTime",
      "evento",
      "duracion",
      "address",
    ],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "telemetry-activity",
    reportTypeId: "can",
    eventRuleId: "can",
    eventRuleIds: ["can", "gpsSignal"],
    name: "Datos CAN",
    category: "telemetry",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Datos técnicos disponibles por activo.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: ["fecha", "patente", "vehiculo", "evento", "detalle"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "stops-report",
    reportTypeId: "stops",
    eventRuleId: "stops",
    eventRuleIds: ["stops", "idle"],
    name: "Detenciones",
    category: "itineraries",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Tiempos detenidos y permanencia por activo.",
    filters: ["dateRange", "asset", "driver", "assetStatus"],
    columns: ["fecha", "timestamp", "patente", "duracion", "address", "lat", "lng"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "idle-time-report",
    reportTypeId: "idle-time",
    eventRuleId: "idle",
    eventRuleIds: ["idle"],
    name: "Ralenti operativo",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Eventos con encendido true y velocidad menor o igual a 3 km/h.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: ["fecha", "timestamp", "patente", "duracion", "address"],
    widgets: ["summaryCards", "table", "charts"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "gps-signal-report",
    reportTypeId: "gps-signal",
    eventRuleId: "gpsSignal",
    eventRuleIds: ["gpsSignal"],
    name: "Señal GPS",
    category: "assets",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Equipos sin señal, último dato y estado de reporte.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: ["fecha", "patente", "vehiculo", "evento", "duracion", "detalle"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "fuel-report",
    reportTypeId: "fuel",
    eventRuleId: "fuel",
    eventRuleIds: ["fuel", "can"],
    name: "Combustible",
    category: "telemetry",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Consumo y variación de combustible.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: ["fecha", "patente", "vehiculo", "evento", "combustible", "detalle"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "engine-hours-report",
    reportTypeId: "engine-hours",
    eventRuleId: "engine",
    eventRuleIds: ["engine", "ignition", "can"],
    name: "Horas motor",
    category: "telemetry",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Horas de motor y actividad operacional.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: ["fecha", "patente", "vehiculo", "empresa", "horometro", "odometro"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "ignition-report",
    reportTypeId: "ignition",
    eventRuleId: "ignition",
    eventRuleIds: ["ignition", "engine"],
    name: "Encendido",
    category: "telemetry",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description: "Cambios de contacto y actividad reciente por activo.",
    filters: ["dateRange", "asset", "assetStatus"],
    columns: ["fecha", "patente", "vehiculo", "evento", "duracion", "detalle"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  },
]
