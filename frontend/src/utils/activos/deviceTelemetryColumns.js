/**
 * LAS COLUMNAS DEL EQUIPO, EN UN SOLO LUGAR.
 *
 * Estas veintiuna estaban escritas dos veces -- una en el catalogo de
 * Activos y otra en el de Itinerarios -- y ya se habian separado:
 * `canFuelUsed` decia "Comb. usado" en una tabla y "Comb. período" en la
 * otra, `lat` era "Lat." aca y "Latitud" alla, y la mitad tenia `numeric`
 * en un lado y no en el otro. Cada mejora habia que hacerla dos veces y
 * la segunda se olvidaba.
 *
 * Cada tabla agrega ENCIMA lo suyo, que es distinto de verdad: en Activos
 * una fila es un activo con su ultimo estado (patente, conductor, hace
 * cuanto reporto); en Itinerarios es un punto de un recorrido (hora,
 * kilometro acumulado, evento). Eso no se comparte porque no es lo mismo.
 *
 * `requiresVariable` se pregunta contra `io_extra` y `requiresField`
 * contra la fila ya resuelta. Hacen falta los dos porque el diccionario
 * PROMUEVE algunas variables a columna propia -- `gsm_signal`,
 * `can_fuel_level_pct` -- y entonces no quedan en `io_extra`:
 * preguntarle a `io_extra` por esas esconderia la columna para siempre,
 * incluso en un equipo que si las manda.
 *
 * `requiresPeriod` marca las que solo existen sobre un tramo: lo
 * consumido y el rendimiento se acumulan desde un inicio, y la tabla de
 * Activos no tiene inicio, muestra el estado de ahora.
 */

export const DEVICE_TELEMETRY_COLUMNS = [
  { key: "ignition", label: "Encendido", width: "104px", defaultVisible: false, telemetry: true },
  {
    key: "combustible",
    label: "Comb.",
    width: "86px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresField: "fuelPercent|combustibleNivel|combustible",
  },
  {
    key: "gpsSatellites",
    label: "Satelites",
    width: "90px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresField: "gpsSatellites|satellites|satelites",
  },
  { key: "lat", label: "Latitud", width: "110px", align: "right", defaultVisible: false },
  { key: "lng", label: "Longitud", width: "110px", align: "right", defaultVisible: false },
  {
    key: "canRpm",
    label: "RPM",
    width: "90px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_engine_rpm",
  },
  {
    key: "canEngineTemp",
    label: "Temp. motor",
    width: "105px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_engine_temp",
  },
  {
    key: "canBatteryVoltage",
    label: "Voltaje",
    width: "90px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_battery_voltage",
  },
  {
    key: "canEngineLoad",
    label: "Carga motor",
    width: "105px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_engine_load",
  },
  {
    key: "gpsSignal",
    label: "Senal GPS",
    width: "95px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresField: "gpsSignal|gpsSignalLabel",
  },
  {
    key: "horometroTotal",
    label: "Horometro",
    width: "105px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_engine_worktime",
  },
  {
    key: "odometro",
    label: "Odometro",
    width: "112px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
  },
  {
    key: "horometroDiario",
    label: "Hor. diario",
    width: "100px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_engine_worktime",
  },
  {
    key: "canThrottle",
    label: "Acelerador",
    width: "105px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_pedal_position",
  },
  {
    key: "canFuelRate",
    label: "Cons. L/h",
    width: "95px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_fuel_rate",
  },
  {
    key: "canFuelUsed",
    // Solo donde hay un periodo que acumular. La tabla de Activos muestra
    // el ahora de cada equipo, no un tramo: ofrecerla ahi seria ofrecer
    // una columna que nunca puede tener valor, que es justo lo que se
    // estaba corrigiendo.
    requiresPeriod: true,
    label: "Comb. período",
    width: "112px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_fuel_consumed|can_total_fuel_used",
  },
  {
    key: "fuelEfficiencyKmL",
    label: "Eficiencia",
    width: "112px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    requiresPeriod: true,
    requiresVariable: "can_fuel_consumed|can_total_fuel_used",
  },
  {
    key: "canOilPressure",
    label: "Pres. aceite",
    width: "108px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_oil_pressure",
  },
  {
    key: "canAdBlueLevel",
    label: "AdBlue",
    width: "88px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "can_adblue_level",
  },
  {
    key: "canDtcCount",
    label: "DTC",
    width: "76px",
    align: "right",
    numeric: true,
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "dtc_errors",
  },
  {
    key: "digitalInput1",
    label: "Entrada 1",
    width: "96px",
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "digital_input_1",
  },
  {
    key: "digitalInput2",
    label: "Entrada 2",
    width: "96px",
    defaultVisible: false,
    telemetry: true,
    requiresVariable: "digital_input_2",
  },
]
