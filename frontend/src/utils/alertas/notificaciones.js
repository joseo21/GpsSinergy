/*
 * LA CAMPANA COMO PANEL DE NOTIFICACIONES (30-12-2026, funcion a454695b,
 * pedida por José «como el de Freshdesk»). Lo que se puede equivocar en
 * silencio vive aca, sin Vue:
 *
 *   - que es una notificacion: una alerta emitida (no historica) con su tipo,
 *     su titulo (la regla), el vehiculo y hace cuanto se supo;
 *   - cual esta NO LEIDA: emitida despues de «leidas hasta», que es una
 *     preferencia de la persona en el servidor (`user_preferences`,
 *     clave `notificaciones-leidas`), asi vale en el telefono y el computador;
 *   - a donde lleva: la Bandeja con ese vehiculo, el grupo de esa alerta
 *     (vehiculo|regla|dia de Chile) abierto y la pestaña de su estado.
 */
import { diaDeChile } from "../diaDeChile.js"

export const CLAVE_LEIDAS = "notificaciones-leidas"
export const CUANTAS = 15

const ROTULO_DE_TIPO = {
  exceso_velocidad: "Exceso de velocidad",
  sin_reportar: "Sin reportar",
  geocerca: "Geocerca",
  combustible: "Combustible",
  ralenti: "Ralentí",
  senal_umbral: "Señal",
  combinada: "Condición combinada",
}

const PESTANA_DE_ESTADO = { sin_atender: "unattended", en_curso: "in-progress", cerrada: "attended" }

const ms = (v) => {
  const t = Date.parse(v || "")
  return Number.isNaN(t) ? null : t
}

export const rotuloDeTipo = (tipo) => ROTULO_DE_TIPO[tipo] || "Alerta"

/** ¿Se emitio despues de lo leido? Sin marca de leido, todas estan sin leer. */
export const noLeida = (alerta, leidasHasta) => {
  const emitida = ms(alerta?.emitida)
  const leidas = ms(leidasHasta)
  if (emitida === null) return false
  return leidas === null || emitida > leidas
}

/** A donde lleva una notificacion. */
export const destinoDeAlerta = (alerta, empresa) => {
  const equipo = String(alerta?.equipoId ?? "").replace(/^asset-/, "")
  const dia = diaDeChile(alerta?.inicio)
  const query = { equipo, grupo: `${equipo}|${alerta?.reglaId}|${dia}` }
  const pestana = PESTANA_DE_ESTADO[alerta?.estado]
  if (pestana) query.pestana = pestana
  return { path: `/app/${empresa}/alertas`, query }
}

/** La fila del panel. */
export const notificacionDeAlerta = (alerta, { leidasHasta = null, empresa = "", ahora = Date.now() } = {}) => {
  const emitida = ms(alerta?.emitida)
  const haceS = Number.isFinite(Number(alerta?.antiguedadS))
    ? Number(alerta.antiguedadS)
    : emitida === null ? null : Math.max(0, Math.round((ahora - emitida) / 1000))
  const activo = [alerta?.equipo, alerta?.patente && alerta.patente !== alerta?.equipo ? alerta.patente : ""].filter(Boolean).join(" · ")
  return {
    id: String(alerta?.id ?? ""),
    tipo: rotuloDeTipo(alerta?.tipo),
    titulo: alerta?.reglaNombre || "Alerta",
    activo: activo || "Vehículo sin nombre",
    nivel: alerta?.nivel || "informativa",
    haceS,
    noLeida: noLeida(alerta, leidasHasta),
    destino: destinoDeAlerta(alerta, empresa),
  }
}

/** Las notificaciones del panel, de la mas nueva a la mas vieja, sin historicas. */
export const notificacionesDe = (alertas, opciones = {}) =>
  (Array.isArray(alertas) ? alertas : [])
    .filter((a) => !a?.historica)
    .sort((a, b) => (ms(b?.emitida) || 0) - (ms(a?.emitida) || 0))
    .slice(0, CUANTAS)
    .map((a) => notificacionDeAlerta(a, opciones))

/** «Marcar como leido» guarda el instante de la mas nueva (o ahora, si no hay). */
export const leidasHastaAhora = (alertas, ahora = new Date()) => {
  const mas = Math.max(0, ...(Array.isArray(alertas) ? alertas : []).map((a) => ms(a?.emitida) || 0))
  return new Date(Math.max(mas, ahora.getTime())).toISOString()
}
