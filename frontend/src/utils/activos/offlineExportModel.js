import { formatLastReportTitle } from "./lastReportLabel.js"
import { formatOfflineDuration } from "./offlineDuration.js"

/**
 * Las filas de la exportacion.
 *
 * FECHAS ABSOLUTAS, como quedo definido para todos los informes: en un
 * archivo que alguien abre el jueves, "hace 3 días" no se sabe desde
 * cuando. El tiempo mudo va IGUAL, porque es lo que se esta reportando,
 * pero al lado de la fecha exacta que lo hace verificable.
 */
export const COLUMNAS_EXPORTACION_OFFLINE = [
  { key: "estado", label: "Estado" },
  { key: "nombre", label: "Equipo" },
  { key: "patente", label: "Patente" },
  { key: "imei", label: "IMEI" },
  { key: "ultimoReporte", label: "Último reporte" },
  { key: "tiempoMudo", label: "Tiempo sin reportar" },
  { key: "estadoAlCortarse", label: "Estado al cortarse" },
  { key: "alimentacion", label: "Alimentación externa" },
  { key: "bateria", label: "Batería interna" },
  { key: "bateriaHabitual", label: "Batería habitual" },
  { key: "direccion", label: "Última dirección" },
  { key: "lat", label: "Latitud" },
  { key: "lng", label: "Longitud" },
  { key: "alta", label: "Fecha de alta" },
]

const volts = (v) =>
  v === null || v === undefined
    ? "Sin dato"
    : `${Number(v).toLocaleString("es-CL", { minimumFractionDigits: 2 })} V`

export const buildOfflineExportRows = (equipos = []) => {
  return equipos.map((e) => ({
    estado: e.etiqueta,
    nombre: e.nombre,
    patente: e.patente || "-",
    imei: e.imei,
    ultimoReporte: e.ultimoReporte ? formatLastReportTitle(e.ultimoReporte) : "Nunca",
    tiempoMudo: formatOfflineDuration(e.segundosMudo, { fallback: "Nunca reportó" }),
    estadoAlCortarse: e.estadoAlCortarse || "-",
    alimentacion: volts(e.voltajeExterno),
    bateria: volts(e.voltajeBateria),
    bateriaHabitual: volts(e.voltajeBateriaHabitual),
    direccion: e.direccion || "Sin dirección resuelta",
    lat: e.lat ?? "",
    lng: e.lng ?? "",
    alta: e.altaEn ? formatLastReportTitle(e.altaEn) : "-",
  }))
}
