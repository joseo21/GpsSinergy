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

import { DEVICE_TELEMETRY_COLUMNS } from "./deviceTelemetryColumns.js"
export const itineraryTableColumns = [
  /*
   * Las del equipo salen del catalogo compartido. Lo de abajo es lo propio
   * de esta tabla, donde cada fila es un punto de un recorrido.
   */
  ...DEVICE_TELEMETRY_COLUMNS,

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
    key: "fuelEfficiencyKmL",
    requiresVariable: "can_fuel_consumed|can_total_fuel_used",
    label: "Eficiencia",
    width: "104px",
    align: "right",
    defaultVisible: false,
    numeric: true,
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
]

export const normalizeItineraryTableText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}
