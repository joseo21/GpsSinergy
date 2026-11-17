/*
 * LA FUENTE DE DATOS DE SIN REPORTE, CON LA FORMA DEL DISEÑO (17-11-2026).
 *
 * Su vista (`views/UnreportedView.vue`) y sus componentes se copiaron TAL
 * CUAL del repo de Sebastián. Lo unico que cambia es este archivo: en su
 * repo el store guardaba en localStorage lo que el navegador iba
 * observando --cuando un equipo se callaba, cuando volvia, las consultas--
 * y aca sale de la API:
 *
 *     /api/offline            los equipos callados ahora, con su ultimo
 *                             reporte y la ultima lectura (voltajes,
 *                             satelites) para el diagnostico
 *     /api/offline/historial  las desconexiones TERMINADAS (90 dias), de
 *                             `sin_reportar.huecos()`: la misma cuenta que
 *                             la condicion de alertas
 *
 * La interfaz es la del suyo (`records`, `allowed`, `observe`…), asi la
 * vista no se toca. Lo que la plataforma TODAVIA NO GUARDA --consultas,
 * revision en terreno, notas, fallas-- llega vacio, y la vista muestra lo
 * que el diseño muestra cuando no hay nada registrado. Escribirlo tira
 * «Integración pendiente»: un registro que se ve guardado y se pierde al
 * recargar seria peor que no ofrecerlo.
 *
 * `equipmentKey` y `parseUnreportedTimestamp` son los suyos, sin cambios.
 */
import { computed, ref, shallowRef, watch } from "vue"
import { useRoute } from "vue-router"

import {
  traerEquiposSinReporte,
  traerHistorialSinReporte,
} from "../offline/apiOfflineService.js"
import { useActivosService } from "../activos/useActivosService.js"
import { useAccessControl } from "../../composables/auth/useAccessControl.js"
import { equipmentKey } from "../../utils/unreported/unreportedEquipmentIdentity.js"
export { equipmentKey } from "../../utils/unreported/unreportedEquipmentIdentity.js"

// Copiada de su `unreportedLifecycleStore.js`.
export const parseUnreportedTimestamp = (value) => {
  if (!value) return null
  const match = String(value).match(
    /^(\d{2})-(\d{2})-(\d{4})(?:[,\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?/,
  )
  const date = match
    ? new Date(
        +match[3],
        +match[2] - 1,
        +match[1],
        +(match[4] || 0),
        +(match[5] || 0),
        +(match[6] || 0),
      )
    : new Date(value)
  if (
    match &&
    (date.getFullYear() !== +match[3] ||
      date.getMonth() !== +match[2] - 1 ||
      date.getDate() !== +match[1])
  )
    return null
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

// La lista de ahora se vuelve a pedir si tiene mas de 15 s. El historial
// cuesta segundos en la API (~1,1 us por paquete, acotado por
// `PREVIA_TOPE_PAQUETES`), asi que se pide al abrir y despues cada cinco
// minutos como mucho, no en cada vuelta de su reloj de un minuto.
const VIEJA_MS = 15 * 1000
const HISTORIAL_VIEJO_MS = 5 * 60 * 1000
const HISTORIAL_DIAS = 90
const PENDIENTE =
  "Integración pendiente: la plataforma todavía no guarda consultas, notas ni revisiones en terreno."

// La ultima lectura antes de callarse, con los nombres que espera su
// `describeUnreportedDiagnosis`. La señal de la API es la escala 0-5 del
// equipo y no dBm, asi que no se pasa: seria un numero con otra unidad.
const lecturaDe = (equipo) => ({
  reportedAt: equipo.ultimoReporte || null,
  lastTelemetryAt: equipo.ultimoReporte || null,
  ...(equipo.voltajeExterno != null ? { externalVoltage: equipo.voltajeExterno } : {}),
  ...(equipo.voltajeBateria != null ? { internalVoltage: equipo.voltajeBateria } : {}),
  ...(Number.isInteger(equipo.satelites) ? { satellites: equipo.satelites } : {}),
})

export const useUnreportedLifecycleStore = () => {
  const route = useRoute()
  const { accessibleCompanies } = useAccessControl()
  // `/offline` (sin empresa en la ruta) es la entrada de plataforma: la API
  // contesta con la PRIMERA empresa del usuario (`tenant_de`), y las filas
  // tienen que llevar esa misma, o su `allowed` las esconde a todas.
  const empresa = computed(() =>
    String(route?.params?.empresaId || accessibleCompanies.value?.[0]?.id || ""),
  )
  const { activos } = useActivosService()

  const sinReportar = shallowRef([])
  const episodios = shallowRef([])
  const umbralHoras = ref(6)
  const ahora = ref(Date.now())
  let ultimaCarga = 0
  let ultimoHistorial = 0

  const cargarAhora = async () => {
    const datos = await traerEquiposSinReporte(empresa.value)
    sinReportar.value = datos.equipos || []
    ahora.value = Date.now()
  }
  const cargarHistorial = async () => {
    const datos = await traerHistorialSinReporte(empresa.value, HISTORIAL_DIAS)
    episodios.value = datos.episodios || []
  }
  const avisar = (e) => console.error("[sin reporte] no se pudo traer la lista:", e)
  const cargar = () => {
    ultimaCarga = ultimoHistorial = Date.now()
    return Promise.all([cargarAhora(), cargarHistorial()]).catch(avisar)
  }

  // Los equipos con la forma de activo que espera su
  // `buildUnreportedEquipment`: los callados ahora y los que tuvieron
  // alguna desconexion en el periodo. El tipo de vehiculo (para la
  // imagen) sale de la flota que el adaptador de activos ya tiene.
  const activoPorId = computed(() => new Map((activos.value || []).map((a) => [String(a.id), a])))
  const assets = computed(() => {
    const porId = new Map()
    const ficha = (id) => activoPorId.value.get(String(id).replace(/^asset-/, "")) || {}
    for (const e of sinReportar.value) {
      const activo = ficha(e.id)
      porId.set(e.id, {
        id: e.id,
        companyId: empresa.value,
        imei: e.imei,
        nombrePantalla: e.nombre,
        patente: e.patente,
        lastTelemetryAt: e.ultimoReporte,
        direccion: e.direccion || undefined,
        assetType: activo.assetType,
        mapIcon: activo.mapIcon,
        telemetry: lecturaDe(e),
      })
    }
    for (const e of episodios.value) {
      if (porId.has(e.id)) continue
      const activo = ficha(e.id)
      porId.set(e.id, {
        id: e.id,
        companyId: empresa.value,
        imei: e.imei,
        nombrePantalla: e.nombre,
        patente: e.patente,
        assetType: activo.assetType,
        mapIcon: activo.mapIcon,
      })
    }
    return [...porId.values()]
  })

  // Lo que su store guardaba por equipo, armado con lo que dice la API.
  const records = computed(() => {
    const umbralMs = umbralHoras.value * 3600000
    const callados = new Map(sinReportar.value.map((e) => [e.imei, e]))
    const terminadas = new Map()
    for (const e of episodios.value) {
      const lista = terminadas.get(e.imei) || []
      lista.push({
        id: `api-${e.imei}-${e.inicio}`,
        lastReportAt: e.inicio,
        recoveredAt: e.fin,
        durationMs: Number(e.duracionS) * 1000,
        detectedAt: null,
      })
      terminadas.set(e.imei, lista)
    }
    const salida = {}
    for (const asset of assets.value) {
      const callado = callados.get(asset.imei)
      const cerradas = (terminadas.get(asset.imei) || []).sort(
        (a, b) => Date.parse(a.lastReportAt) - Date.parse(b.lastReportAt),
      )
      const ultimoReporte = callado
        ? callado.ultimoReporte || null
        : cerradas.at(-1)?.recoveredAt || null
      const mudoMs = ultimoReporte ? ahora.value - Date.parse(ultimoReporte) : Infinity
      const sinReportarAhora = Boolean(callado) && mudoMs > umbralMs
      const lectura = callado && callado.ultimoReporte ? lecturaDe(callado) : undefined
      salida[equipmentKey(asset)] = {
        mode: sinReportarAhora ? "active" : "reporting",
        lastSeenAt: ultimoReporte,
        recoveredAt: "",
        outageDurationMs: null,
        followUp: "pending",
        historyInitialized: true,
        consultations: [],
        notes: [],
        ...(lectura ? { telemetry: lectura } : {}),
        interruptions: [
          ...cerradas,
          ...(sinReportarAhora && ultimoReporte
            ? [
                {
                  id: `outage-${ultimoReporte}`,
                  lastReportAt: ultimoReporte,
                  detectedAt: null,
                  recoveredAt: null,
                  durationMs: null,
                  ...(lectura ? { telemetry: lectura } : {}),
                },
              ]
            : []),
        ],
        equipment: {
          name: asset.nombrePantalla || String(asset.imei),
          company: "",
          companyId: String(asset.companyId),
          imei: String(asset.imei),
          location: asset.direccion || "Sin posicion conocida",
        },
      }
    }
    return salida
  })

  // La misma regla de acceso que el suyo: la API ya acoto por usuario,
  // esto solo evita mostrar un equipo de una empresa fuera del contexto.
  const allowed = (row, context) =>
    Boolean(
      context.user?.id &&
      (Array.isArray(context.companyIds)
        ? row.companyId != null &&
          context.companyIds.some((id) => String(id) === String(row.companyId))
        : row.companyId == null && context.companies?.includes(row.company)),
    )

  // Su vista llama a `observe` al montar, cada minuto y con «Actualizar».
  // Aca no hay nada que observar --lo decide el servidor--: toma el umbral
  // elegido y, si lo cargado es viejo, vuelve a pedir.
  const observe = (_rows, _context, thresholdHours) => {
    const horas = Number(thresholdHours)
    if (Number.isFinite(horas) && horas > 0 && horas !== umbralHoras.value) umbralHoras.value = horas
    const reloj = Date.now()
    if (reloj - ultimaCarga > VIEJA_MS) {
      ultimaCarga = reloj
      cargarAhora().catch(avisar)
    }
    if (reloj - ultimoHistorial > HISTORIAL_VIEJO_MS) {
      ultimoHistorial = reloj
      cargarHistorial().catch(avisar)
    }
  }

  const pendiente = () => {
    throw new Error(PENDIENTE)
  }

  watch(empresa, cargar)

  return {
    assets,
    records,
    migrationWarning: shallowRef(""),
    allowed,
    observe,
    receiveReport: pendiente,
    simulateDisconnection: pendiente,
    saveFault: pendiente,
    addNote: pendiente,
    editNote: pendiente,
    deleteNote: pendiente,
    setFollowUp: pendiente,
    addConsultation: pendiente,
    editConsultation: pendiente,
    deleteConsultation: pendiente,
  }
}
