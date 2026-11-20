/*
 * DE NUESTRO GRUPO A SU FILA (vista previa de la bandeja, 18-11-2026).
 *
 * Su bandeja (diseño de Sebastián) recibe «alarmas» con su forma --title,
 * assetPlate, severityLabel, episodeDisplay...-- que en su repo armaba un
 * mock en el navegador. Aca la fuente es la NUESTRA: los grupos que arma el
 * servidor (`/api/alertas/grupos`: un vehiculo, una regla, un dia) y, para un
 * grupo de una sola alerta, esa alerta. Esta funcion es el unico lugar que
 * traduce, y las FRASES no se escriben aca: salen de `alertaTextos.js`, las
 * mismas de la bandeja actual.
 *
 * Lo que NO hace: decidir nada. El estado, el nivel, la duracion y el motivo
 * del atraso vienen del servidor; aca solo se nombran.
 */
import { formatearFechaHoraCorta } from "../formatoHora.js"
import { detalleEnPalabras, duracion, nombreDeEquipo, resumenDeGrupo, rotuloDeNivel } from "../alertas/alertaTextos.js"

// Nuestro tipo de regla -> el tipo de su diseño, que decide el icono y el tono.
const TIPO_DE_SU_DISENO = {
  exceso_velocidad: "speeding",
  sin_reportar: "no_signal",
  geocerca: "geofence",
  combustible: "fuel",
  ralenti: "stop_time",
  senal_umbral: "signal",
  combinada: "signal",
}

// Nuestro nivel -> su severidad, que decide el COLOR del rotulo (su lista
// pinta de rojo «critical» y «high»). Solo la critica va en rojo: en nuestra
// plataforma la advertencia es ambar, y en rojo se leeria como critica.
const SEVERIDAD = { critica: "critical", advertencia: "medium", informativa: "low" }

const NIVEL_POR_NUMERO = { 3: "critica", 2: "advertencia", 1: "informativa" }

// El estado de atencion en sus tres palabras, desde el nuestro.
const ESTADO = { sin_atender: "unattended", en_curso: "in-progress", cerrada: "attended" }
const ROTULO_DE_ESTADO = { unattended: "Sin iniciar", "in-progress": "En curso", attended: "Atendida" }

export const claveDeGrupo = (g) => String(g?.clave || `${g?.equipoId}|${g?.reglaId}|${g?.dia}`)

/**
 * La frase de deteccion: cuando se supo, y si llego tarde, por que. El motivo
 * lo decide el servidor (`motivoDelAtraso`); aca solo se dice la demora.
 */
const deteccionDe = (alerta) => {
  if (!alerta) return ""
  const s = Number(alerta.deteccionS)
  if (!Number.isFinite(s) || s < 0) return ""
  if (s < 120) return "Detectada al cerrar"
  return `Supo ${duracion(s)} después`
}

/**
 * El estado de un grupo. Un grupo filtrado por estado es todo de ese estado;
 * en «Todas» puede venir mezclado, y eso se dice con las dos cuentas.
 */
export const estadoDeGrupo = (g, alerta, filtroDeEstado) => {
  if (alerta) return ESTADO[alerta.estado] || "unattended"
  if (filtroDeEstado && ESTADO[filtroDeEstado]) return ESTADO[filtroDeEstado]
  const pendientes = Number(g?.pendientes) || 0
  const cuantas = Number(g?.cuantas) || 0
  if (pendientes === 0) return "attended"
  if (pendientes === cuantas) return "unattended"
  return "mixed"
}

export const rotuloDeEstado = (estado, g) => {
  if (estado !== "mixed") return ROTULO_DE_ESTADO[estado] || ""
  const pendientes = Number(g?.pendientes) || 0
  const atendidas = (Number(g?.cuantas) || 0) - pendientes
  return `${pendientes} ${pendientes === 1 ? "pendiente" : "pendientes"} · ${atendidas} ${atendidas === 1 ? "atendida" : "atendidas"}`
}

/** Una fila de su lista, desde nuestro grupo. */
export const grupoComoAlarma = (g, { empresa = "", direcciones = new Map(), filtroDeEstado = "" } = {}) => {
  const alerta = Number(g?.cuantas) === 1 ? g.alerta || null : null
  const nivel = alerta?.nivel || g?.nivel || NIVEL_POR_NUMERO[g?.peorNivel] || "informativa"
  const estado = estadoDeGrupo(g, alerta, filtroDeEstado)
  const clave = claveDeGrupo(g)
  const posicion = alerta?.posicion?.inicio || alerta?.posicion || null
  const claveDePosicion = posicion && Number.isFinite(posicion.lat)
    ? `${Math.round(posicion.lat * 10000)},${Math.round(posicion.lng * 10000)}` : ""

  return {
    id: clave,
    groupKey: clave,
    grupo: g,
    alerta,
    title: g?.reglaNombre || alerta?.reglaNombre || "Alerta",
    // El vehiculo como en Flota (`equipo` = su nombre), con la patente
    // debajo SOLO si esta cargada (20-11-2026, pedido del usuario).
    assetPlate: g?.equipo || alerta?.equipo || nombreDeEquipo(g) || nombreDeEquipo(alerta),
    assetName: g?.patente && g?.equipo && g.equipo !== g.patente ? g.patente : "",
    type: TIPO_DE_SU_DISENO[g?.tipo || alerta?.tipo] || "other",
    nivel,
    severity: SEVERIDAD[nivel] || "medium",
    severityLabel: rotuloDeNivel(nivel),
    attentionState: estado,
    attentionLabel: rotuloDeEstado(estado, g),
    companyName: empresa,
    // UBICACION: la direccion del inicio, del cache compartido de la
    // plataforma. Un grupo de varias no tiene UN lugar, y se dice.
    location: alerta
      ? direcciones.get(claveDePosicion) || (claveDePosicion ? "Buscando dirección…" : "Sin posición")
      : "Varios lugares",
    posicion: claveDePosicion ? { lat: posicion.lat, lng: posicion.lng } : null,
    createdAt: alerta?.inicio || g?.ultima || g?.primera || "",
    fechaTexto: formatearFechaHoraCorta(new Date(alerta?.inicio || g?.ultima || g?.primera || "")),
    cuantas: Number(g?.cuantas) || 1,
    pendientes: Number(g?.pendientes) || 0,
    episodeDisplay: {
      measurement: alerta ? detalleEnPalabras(alerta) || alerta.reglaNombre : resumenDeGrupo(g),
      duration: alerta ? duracion(alerta.duracionS) : g?.duracionTotalS ? `${duracion(g.duracionTotalS)} en total` : "",
      detection: deteccionDe(alerta),
    },
  }
}
