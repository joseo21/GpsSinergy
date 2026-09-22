export const HEAVY_ITINERARY_ROWS_THRESHOLD = 5000

export const itineraryTablePageSizeOptions = [25, 50, 100, 200]

export const itineraryStatusOrder = {
  moving: 1,
  stopped: 2,
  idle: 3,
  offline: 4,
}

export const itineraryStatusLabels = {
  moving: "Movimiento",
  stopped: "Detenido",
  idle: "Espera",
  offline: "Offline",
}

/*
 * `requiresVariable` dice de que variable del equipo depende la columna,
 * y `requiresField` de que campo ya resuelto de la fila.
 *
 * Hacen falta los dos porque el diccionario PROMUEVE algunas variables a
 * columna propia -- `gsm_signal`, `can_fuel_level_pct` -- y entonces no
 * quedan en `io_extra`. Preguntarle a `io_extra` por esas esconderia la
 * columna para siempre, incluso en un equipo que si las manda.
 *
 * El selector ofrecia las treinta y una a cualquier equipo, incluidas las
 * del CAN en dispositivos sin CAN: el usuario las encendia y le quedaban
 * columnas vacias sin entender por que. Ahora se ofrecen solo las que ese
 * equipo reporta EN EL PERIODO consultado.
 *
 * Varias separadas por "|" significa "cualquiera de estas": la eficiencia
 * necesita consumo, y el consumo puede venir de dos variables distintas.
 *
 * Sin `requiresVariable` la columna es base y se ofrece siempre: hora,
 * estado, velocidad, direccion, odometro y el kilometraje acumulado, que
 * sale de las coordenadas y existe aunque el equipo no tenga CAN.
 */
export const itineraryTableColumns = [
  {
    key: "timestamp",
    label: "Hora",
    width: "104px",
    locked: true,
  },
  {
    key: "status",
    label: "Estado",
    width: "118px",
  },
  {
    key: "ignition",
    label: "Encendido",
    width: "104px",
    telemetry: true,
  },
  {
    key: "speed",
    label: "Vel.",
    width: "92px",
    align: "right",
  },
  {
    key: "address",
    label: "Direccion",
    width: "260px",
    // Se queda con el espacio que sobra: es la unica con texto largo.
    grow: true,
    minWidth: "200px",
  },
  {
    key: "accumulatedDistanceKm",
    label: "Km acum.",
    width: "110px",
    align: "right",
  },
  {
    key: "combustible",
    requiresField: "fuelPercent|combustibleNivel|combustible",
    label: "Comb.",
    width: "86px",
    align: "right",
    telemetry: true,
    numeric: true,
  },
  {
    key: "gpsSatellites",
    requiresField: "gpsSatellites|satellites|satelites",
    label: "Satelites",
    width: "90px",
    align: "right",
    telemetry: true,
    numeric: true,
  },
  {
    key: "canRpm",
    requiresVariable: "can_engine_rpm",
    label: "RPM",
    width: "90px",
    align: "right",
    telemetry: true,
    numeric: true,
  },
  {
    key: "canEngineTemp",
    requiresVariable: "can_engine_temp",
    label: "Temp. motor",
    width: "105px",
    align: "right",
    telemetry: true,
    numeric: true,
  },
  {
    key: "canBatteryVoltage",
    requiresVariable: "can_battery_voltage",
    label: "Voltaje",
    width: "90px",
    align: "right",
    telemetry: true,
    numeric: true,
  },
  {
    key: "canEngineLoad",
    requiresVariable: "can_engine_load",
    label: "Carga motor",
    width: "105px",
    align: "right",
    telemetry: true,
    numeric: true,
  },
  {
    key: "gpsSignal",
    requiresField: "gpsSignal|gpsSignalLabel",
    label: "Senal GPS",
    width: "95px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "odometro",
    label: "Odometro",
    width: "112px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "horometroTotal",
    requiresVariable: "can_engine_worktime",
    label: "Horometro",
    width: "105px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "horometroDiario",
    requiresVariable: "can_engine_worktime",
    label: "Hor. diario",
    width: "100px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "canThrottle",
    requiresVariable: "can_pedal_position",
    label: "Acelerador",
    width: "105px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "canFuelRate",
    requiresVariable: "can_fuel_rate",
    label: "Cons. L/h",
    width: "95px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "canFuelUsed",
    requiresVariable: "can_fuel_consumed|can_total_fuel_used",
    // "usado en el periodo", para que no se lea como el contador total.
    label: "Comb. período",
    width: "112px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "fuelEfficiencyKmL",
    requiresVariable: "can_fuel_consumed|can_total_fuel_used",
    label: "Eficiencia",
    width: "104px",
    align: "right",
    defaultVisible: false,
    numeric: true,
  },
  {
    key: "canOilPressure",
    requiresVariable: "can_oil_pressure",
    label: "Pres. aceite",
    width: "108px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "canAdBlueLevel",
    requiresVariable: "can_adblue_level",
    label: "AdBlue",
    width: "88px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "canDtcCount",
    requiresVariable: "dtc_errors",
    label: "DTC",
    width: "76px",
    align: "right",
    defaultVisible: false,
    telemetry: true,
    numeric: true,
  },
  {
    key: "digitalInput1",
    requiresVariable: "digital_input_1",
    label: "Entrada 1",
    width: "96px",
    defaultVisible: false,
    telemetry: true,
  },
  {
    key: "digitalInput2",
    requiresVariable: "digital_input_2",
    label: "Entrada 2",
    width: "96px",
    defaultVisible: false,
    telemetry: true,
  },
  {
    key: "assetDisplayName",
    label: "Activo",
    width: "150px",
    defaultVisible: false,
  },
  {
    key: "assetPatente",
    label: "Patente",
    width: "115px",
    defaultVisible: false,
  },
  {
    key: "assetDeviceId",
    label: "Dispositivo",
    width: "130px",
    defaultVisible: false,
  },
  {
    key: "dateLabel",
    label: "Fecha",
    width: "115px",
    defaultVisible: false,
  },
  {
    key: "event",
    label: "Evento",
    width: "150px",
    defaultVisible: false,
  },
  {
    key: "lat",
    label: "Latitud",
    width: "110px",
    align: "right",
    defaultVisible: false,
  },
  {
    key: "lng",
    label: "Longitud",
    width: "110px",
    align: "right",
    defaultVisible: false,
  },
]

export const normalizeItineraryTableText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}
