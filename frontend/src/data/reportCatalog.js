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

/*
 * LAS PLANTILLAS DE FABRICA.
 *
 * Las trece anteriores se sacaron el 02-10-2026: calculaban en el
 * navegador trayendo el historial completo --un mes de 100 equipos son
 * del orden de cuatro millones de posiciones por cada vez que alguien
 * abria el informe-- y ninguna tenia programacion ni plantilla guardada
 * que dependiera de ellas. Quedan en la historia de git.
 *
 * Los informes nuevos se arman de a uno sobre `resumen_diario`, que el
 * servidor calcula una vez por noche. Este es el primero.
 */
export const defaultReportTemplates = [
  {
    id: "daily-km-basic",
    reportTypeId: "mileage",
    eventRuleId: "movement",
    eventRuleIds: ["movement"],
    pdfRenderer: "daily-km-basic",
    name: "Kilometraje diario",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description:
      "Listado por día y vehículo: fecha, dirección de inicio y de fin, y kilómetros. " +
      "Agrupado por vehículo, con subtotales y total general.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
  {
    id: "daily-km-pro",
    reportTypeId: "mileage",
    eventRuleId: "movement",
    eventRuleIds: ["movement"],
    pdfRenderer: "daily-km-pro",
    name: "Kilometraje diario — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    description:
      "El informe de cliente: indicadores, kilómetros por día de la flota, ranking de " +
      "vehículos, calendario de actividad, resumen por vehículo, detalle diario y hallazgos.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
  {
    id: "speeding-basic",
    reportTypeId: "speed",
    eventRuleId: "movement",
    eventRuleIds: ["movement"],
    pdfRenderer: "speeding-basic",
    name: "Excesos de velocidad",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    // El limite y la duracion minima los elige el cliente al pedirlo.
    parametros: ["limiteVelocidad", "duracionMinima"],
    description:
      "Listado de excesos con su gravedad, duración, dónde empezó y cuánto superó el límite. " +
      "Los graves primero.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
  {
    id: "speeding-pro",
    reportTypeId: "speed",
    eventRuleId: "movement",
    eventRuleIds: ["movement"],
    pdfRenderer: "speeding-pro",
    name: "Excesos de velocidad — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["limiteVelocidad", "duracionMinima"],
    description:
      "Indicadores por gravedad, excesos por día y distribución horaria, ranking de vehículos " +
      "ordenado por gravedad, detalle completo y observaciones.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
]

