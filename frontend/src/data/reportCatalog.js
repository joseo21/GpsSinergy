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
    description: "Informes principales de operación de flota.",
  },
  {
    id: "assets",
    label: "Estado",
    description: "Informes enfocados en el estado de los activos.",
  },
  {
    id: "itineraries",
    label: "Recorridos",
    description: "Informes de rutas, detenciones y actividad diaria.",
  },
  {
    id: "geofences",
    label: "Geocercas",
    description: "Informes de entradas, salidas y permanencia.",
  },
  {
    id: "telemetry",
    label: "Telemetría",
    description: "Informes técnicos de señales y datos GPS.",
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
    id: "engine",
    label: "Motor y ralentí",
    description: "Horas de motor encendido, en marcha y en ralenti por activo.",
    category: "Operacion",
  },
  {
    id: "route-history",
    label: "Informe de viajes",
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
    id: "temperature",
    label: "Temperatura",
    description: "Temperatura de la carga por sonda, con su rango y sus excursiones.",
    category: "Telemetria",
  },
  {
    id: "rule-events",
    label: "Eventos de reglas",
    description: "Lo que dispararon las reglas de alerta, con su atención, activas o no.",
    category: "Control",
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
    description: "Rango de fechas del informe.",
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
    description: "Indicadores principales del informe.",
  },
  {
    id: "table",
    label: "Tabla",
    description: "Detalle del informe en formato tabla.",
  },
  {
    id: "charts",
    label: "Graficos",
    description: "Permite agregar graficos al ejecutar y exportar el informe.",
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
    parametros: ["vehiculosDelInforme"],
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
  {
    id: "daily-km-pro",
    reportTypeId: "mileage",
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
    parametros: ["vehiculosDelInforme"],
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
  {
    id: "speeding-basic",
    reportTypeId: "speed",
    pdfRenderer: "speeding-basic",
    name: "Excesos de velocidad",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    // El limite y la duracion minima los elige el cliente al pedirlo.
    parametros: ["limiteVelocidad", "duracionMinima", "vehiculosDelInforme"],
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
    pdfRenderer: "speeding-pro",
    name: "Excesos de velocidad — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["limiteVelocidad", "duracionMinima", "vehiculosDelInforme"],
    description:
      "Indicadores por gravedad, excesos por día y distribución horaria, ranking de vehículos " +
      "ordenado por gravedad, detalle completo y observaciones.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo", "patente"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-02T09:00:00.000Z",
    updatedAt: "2026-10-02T09:00:00.000Z",
  },
  {
    id: "engine-hours-basic",
    reportTypeId: "engine",
    pdfRenderer: "engine-hours-basic",
    name: "Horas de motor y ralentí",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["umbralRalenti", "vehiculosDelInforme"],
    description:
      "Por día y vehículo: motor encendido, motor en marcha, ralentí y qué proporción " +
      "del tiempo de motor fue ralentí. Agrupado por vehículo con subtotales y total.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-06T09:00:00.000Z",
    updatedAt: "2026-10-06T09:00:00.000Z",
  },
  {
    id: "engine-hours-pro",
    reportTypeId: "engine",
    pdfRenderer: "engine-hours-pro",
    name: "Horas de motor y ralentí — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["umbralRalenti", "vehiculosDelInforme"],
    description:
      "Indicadores de la flota, ralentí por día, ranking por horas y por proporción, " +
      "calendario y observaciones. La ignición pegada, los días sin motor y el tiempo " +
      "sin reporte van aparte y no cuentan en el ralentí de la flota.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-06T09:00:00.000Z",
    updatedAt: "2026-10-06T09:00:00.000Z",
  },
  {
    id: "fuel-basic",
    reportTypeId: "fuel",
    pdfRenderer: "fuel-basic",
    name: "Consumo de combustible",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["precioLitro", "vehiculosDelInforme"],
    description:
      "Una fila por vehículo y día: hora de la última lectura, kilometraje, litros, " +
      "rendimiento en km/L y el último nivel del estanque. Agrupado por vehículo con " +
      "subtotales y total. Solo los vehículos que miden combustible por CAN.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-07T09:00:00.000Z",
    updatedAt: "2026-10-07T09:00:00.000Z",
  },
  {
    id: "fuel-pro",
    reportTypeId: "fuel",
    pdfRenderer: "fuel-pro",
    name: "Consumo de combustible — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["precioLitro", "vehiculosDelInforme"],
    description:
      "Indicadores de la flota, consumo por día, ranking por rendimiento, comparación " +
      "con el período anterior, hallazgos, y las cargas de combustible y las caídas " +
      "bruscas de nivel con el vehículo detenido. Los que consumen sin moverse van " +
      "aparte, fuera del ranking y del promedio.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-07T09:00:00.000Z",
    updatedAt: "2026-10-07T09:00:00.000Z",
  },
  {
    id: "temperature-basic",
    reportTypeId: "temperature",
    pdfRenderer: "temperature-basic",
    name: "Temperatura de carga",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["rangoTemperatura", "pisoExcursion", "intervaloRegistro", "vehiculosDelInforme"],
    description:
      "Control y trazabilidad de temperatura: resumen, un gráfico por vehículo con " +
      "una línea por sonda y eje de tiempo proporcional, y el registro con una fila " +
      "por intervalo fijo --5, 15, 30 o 60 minutos-- con la mínima y la máxima de " +
      "cada sonda. Solo los vehículos con sonda de temperatura de carga.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-08T09:00:00.000Z",
    updatedAt: "2026-10-08T09:00:00.000Z",
  },
  {
    id: "temperature-pro",
    reportTypeId: "temperature",
    pdfRenderer: "temperature-pro",
    name: "Temperatura de carga — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    /*
     * El intervalo tambien lo pide el profesional: su gráfico usa la
     * MISMA grilla que el registro del básico. Las dos versiones piden
     * los mismos parámetros porque son dos salidas del mismo cálculo.
     */
    parametros: ["rangoTemperatura", "pisoExcursion", "intervaloRegistro", "vehiculosDelInforme"],
    description:
      "Indicadores, un gráfico de temperatura en el tiempo por vehículo con la banda " +
      "del rango, el tiempo dentro y fuera de rango por sonda, cada excursión con su " +
      "inicio, duración y temperatura alcanzada --y si la puerta se abrió-- y " +
      "hallazgos automáticos.",
    filters: ["dateRange", "assetStatus"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-08T09:00:00.000Z",
    updatedAt: "2026-10-08T09:00:00.000Z",
  },
  {
    id: "temperature-log",
    reportTypeId: "temperature",
    pdfRenderer: "temperature-log",
    name: "Registro de temperatura",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    /*
     * NO es una tercera versión del informe de temperatura: es otro
     * informe. Los otros dos resumen --en intervalos o en excursiones--
     * y éste no resume nada, así que pide sus propios parámetros: los
     * vehículos, que es el primero en elegirlos, y el rango para marcar
     * lo que se salió.
     */
    parametros: ["rangoTemperatura", "vehiculos"],
    description:
      "Las lecturas tal como las registró cada sonda, una por fila: Vehículo, " +
      "Fecha/Hora y una columna por sonda. Con resumen y un gráfico por vehículo. " +
      "Se elige uno o varios vehículos y el período.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-09T09:00:00.000Z",
    updatedAt: "2026-10-09T09:00:00.000Z",
  },
  /*
   * EVENTOS DE REGLAS: lo que dispararon una o varias reglas, ACTIVAS O
   * NO. Lo que se avisó manda --las filas «Alerta» son la bandeja tal
   * cual-- y el motor completa los días que ninguna pasada con la regla
   * activa cubrió, marcados «Calculada». Las dos versiones piden lo
   * mismo: las reglas y los vehículos.
   */
  {
    id: "rule-events-basic",
    reportTypeId: "rule-events",
    pdfRenderer: "rule-events-basic",
    name: "Eventos de reglas",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["reglasDeEvento", "vehiculosDeEventos"],
    description:
      "Lo que dispararon una o varias reglas en el período, agrupado por vehículo: " +
      "inicio, fin, duración, lugar, el detalle propio de cada tipo y quién atendió " +
      "la alerta. Las geocercas se leen como visitas. Funciona con reglas inactivas: " +
      "esos días los calcula el motor y la fila lo dice.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-29T09:00:00.000Z",
    updatedAt: "2026-10-29T09:00:00.000Z",
  },
  {
    id: "rule-events-pro",
    reportTypeId: "rule-events",
    pdfRenderer: "rule-events-pro",
    name: "Eventos de reglas — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["reglasDeEvento", "vehiculosDeEventos"],
    description:
      "Indicadores de atención, eventos por día, los vehículos con más eventos, un " +
      "mapa esquemático de dónde ocurrieron con las geocercas dibujadas, el tiempo en " +
      "cada geocerca y hallazgos automáticos; después, la tabla del básico.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-29T09:00:00.000Z",
    updatedAt: "2026-10-29T09:00:00.000Z",
  },
  /*
   * VISITAS A GEOCERCAS (30-10-2026): cuánto estuvo cada vehículo en cada
   * geocerca, vigile o no una regla. Los cruces salen del cálculo nocturno
   * (`geofence_events`); lo que el nocturno no cubrió lo calcula el
   * informe con la misma función, y la fila lo dice.
   */
  {
    id: "geofence-visits-basic",
    reportTypeId: "geofences",
    pdfRenderer: "geofence-visits-basic",
    name: "Visitas a geocercas",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["geocercasDeVisitas", "vehiculosDeVisitas"],
    description:
      "Cuándo llegó y cuándo salió cada vehículo de cada geocerca, cuánto estuvo dentro " +
      "y las visitas que siguen abiertas, agrupado por vehículo, con el resumen por " +
      "geocerca. Las rutas se leen como recorridos: entró al corredor y salió.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-30T09:00:00.000Z",
    updatedAt: "2026-10-30T09:00:00.000Z",
  },
  {
    id: "geofence-visits-pro",
    reportTypeId: "geofences",
    pdfRenderer: "geofence-visits-pro",
    name: "Visitas a geocercas — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["geocercasDeVisitas", "vehiculosDeVisitas"],
    description:
      "Indicadores, visitas por día, los vehículos con más tiempo dentro, un mapa " +
      "esquemático con las geocercas dibujadas, el tiempo en cada geocerca y hallazgos " +
      "automáticos; después, la tabla del básico.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-30T09:00:00.000Z",
    updatedAt: "2026-10-30T09:00:00.000Z",
  },
  /*
   * VIAJES Y DETENCIONES (30-10-2026): los MISMOS que muestra el
   * itinerario del mismo vehículo y día --los dos los piden a la misma
   * puerta del servidor, `api/viajes.py`--.
   */
  {
    id: "trips-stops-basic",
    reportTypeId: "route-history",
    pdfRenderer: "trips-stops-basic",
    name: "Viajes y detenciones",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["vehiculosDeViajes"],
    description:
      "Por vehículo, la secuencia de detenciones y viajes: hora, duración, lugar, " +
      "kilómetros y minutos con el motor encendido. Los mismos que muestra el itinerario; " +
      "una detención deducida de un hueco del equipo se marca «equipo sin reportar».",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-30T09:00:00.000Z",
    updatedAt: "2026-10-30T09:00:00.000Z",
  },
  {
    id: "trips-stops-pro",
    reportTypeId: "route-history",
    pdfRenderer: "trips-stops-pro",
    name: "Viajes y detenciones — informe profesional",
    category: "fleet",
    module: "assets",
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: true,
    parametros: ["vehiculosDeViajes"],
    description:
      "Indicadores, viajes por día, los vehículos con más kilómetros, un mapa esquemático " +
      "de dónde se detienen, los lugares con más tiempo detenido y hallazgos automáticos; " +
      "después, la tabla del básico.",
    filters: ["dateRange", "asset"],
    columns: ["fecha", "vehiculo"],
    widgets: ["summaryCards", "table"],
    createdAt: "2026-10-30T09:00:00.000Z",
    updatedAt: "2026-10-30T09:00:00.000Z",
  },
]

