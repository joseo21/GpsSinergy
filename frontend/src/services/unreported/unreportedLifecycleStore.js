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
 * vista casi no se toca. Desde el 17-11-2026 (migracion 0065) las
 * CONSULTAS, la revision en terreno, las NOTAS y las FALLAS tambien son de
 * la API (`/api/offline/registros` y sus POST/PATCH/DELETE): sus metodos
 * de escritura son los mismos que los de su store, pero ASINCRONOS --
 * esperan a la API y despues recargan--, y tiran el mensaje del servidor
 * si algo no se puede. La revision en terreno sale de la ultima consulta,
 * como en su diseño, y quien puede registrar o tocar que lo dice la API.
 *
 * `equipmentKey` y `parseUnreportedTimestamp` son los suyos, sin cambios.
 */
import { computed, ref, shallowRef, watch } from "vue"
import { causaDeError, esPedidoCortado } from "../../utils/red/pedidoCortado.js"
import { useRoute } from "vue-router"

import {
  borrarConsultaSinReporte,
  borrarNotaSinReporte,
  editarConsultaSinReporte,
  editarNotaSinReporte,
  registrarConsultaSinReporte,
  registrarNotaSinReporte,
  traerEquiposSinReporte,
  traerHistorialSinReporte,
  traerRegistrosSinReporte,
} from "../offline/apiOfflineService.js"
import { currentConsultations } from "../../utils/unreported/unreportedFlow.js"
import { idDeEquipo } from "../../utils/ids.js"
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
// 30 dias por defecto (17-11-2026): pedir 90 tardaba varios segundos y la
// solapa decia «0» mientras tanto. Si el filtro pide mas (90 dias, todo,
// un rango anterior), la vista llama a `pedirHistorial(90)`: es el maximo
// que da la API, la telemetria mas vieja esta archivada.
const HISTORIAL_DIAS = 30
const HISTORIAL_DIAS_MAX = 90
const PENDIENTE = "Integración pendiente: la plataforma no guarda esto."
// El id numerico del dispositivo, el que viaja en los cuerpos (la regla
// de utils/ids.js: un id prefijado no viaja en un cuerpo).
const dbIdDe = (row) => Number(idDeEquipo(row))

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
  const { accessibleCompanies, canAccessModule } = useAccessControl()
  // LA VISTA GLOBAL (01-12-2026): `/offline` sin empresa en la ruta es
  // «Todas las empresas» de la cuenta de plataforma. Hasta esa fecha pedia la
  // PRIMERA empresa de la lista --«Empresa de prueba Sinergy», sin
  // vehiculos-- y mostraba cero. Ahora pide a CADA empresa con flota y junta;
  // cada fila lleva su empresa, que es la que la pantalla muestra y filtra.
  const empresas = computed(() => {
    const deLaRuta = String(route?.params?.empresaId || "")
    if (deLaRuta) return [deLaRuta]
    return (accessibleCompanies.value || [])
      .filter((c) => canAccessModule("assets", c.id))
      .map((c) => String(c.id))
  })
  const claveDeEmpresas = computed(() => empresas.value.join(","))
  const empresaDe = (row) => String(row?.companyId || row?.equipment?.companyId || empresas.value[0] || "")
  const { activos } = useActivosService()

  const sinReportar = shallowRef([])
  const episodios = shallowRef([])
  const registros = shallowRef({ permisos: {}, permisosPorEmpresa: {}, contacto: {}, consultas: [], notas: [] })
  const umbralHoras = ref(6)
  const ahora = ref(Date.now())
  let ultimaCarga = 0
  let ultimoHistorial = 0
  const diasHistorial = ref(HISTORIAL_DIAS)
  // Hasta que llega la primera respuesta, y mientras se pide un periodo
  // mas largo: la vista muestra «cargando» y no un cero.
  const historialCargando = ref(true)

  // Lo de cada empresa, marcado con su empresa (`_empresa`).
  //
  // UNA EMPRESA QUE FALLA NO VACIA LA VISTA GLOBAL (23-12-2026). Con
  // `Promise.all`, un solo rechazo dejaba la lista entera en cero: paso en
  // produccion cuando se elimino una empresa con la pestaña abierta, que la
  // seguia pidiendo y recibia 403. Ahora se muestra lo de las demas y la que
  // fallo se dice en la consola con su causa. Con UNA empresa (la de la
  // direccion) el error sigue subiendo, como antes.
  const deCadaEmpresa = async (pedir) => {
    const ids = empresas.value
    const resultados = await Promise.allSettled(ids.map(async (id) => ({ id, datos: await pedir(id) })))
    if (ids.length === 1 && resultados[0].status === "rejected") throw resultados[0].reason
    const bien = []
    resultados.forEach((r, i) => {
      if (r.status === "fulfilled") bien.push(r.value)
      else if (!esPedidoCortado(r.reason))
        console.warn(`[sin reporte] se omitio la empresa ${ids[i]}: ${causaDeError(r.reason)}`)
    })
    return bien
  }
  const cargarRegistros = async () => {
    const lista = await deCadaEmpresa(traerRegistrosSinReporte)
    // Las consultas y notas NO se marcan con la empresa: viajan de vuelta
    // en el cuerpo al editarlas, y se encuentran por el equipo.
    registros.value = {
      permisos: lista[0]?.datos?.permisos || {},
      permisosPorEmpresa: Object.fromEntries(lista.map(({ id, datos }) => [id, datos?.permisos || {}])),
      contacto: lista[0]?.datos?.contacto || {},
      consultas: lista.flatMap(({ datos }) => datos?.consultas || []),
      notas: lista.flatMap(({ datos }) => datos?.notas || []),
    }
  }
  const cargarAhora = async () => {
    const [lista] = await Promise.all([deCadaEmpresa(traerEquiposSinReporte), cargarRegistros()])
    sinReportar.value = lista.flatMap(({ id, datos }) => (datos?.equipos || []).map((e) => ({ ...e, _empresa: id })))
    ahora.value = Date.now()
  }
  const cargarHistorial = async () => {
    const dias = diasHistorial.value
    try {
      const lista = await deCadaEmpresa((id) => traerHistorialSinReporte(id, dias))
      if (dias === diasHistorial.value)
        episodios.value = lista.flatMap(({ id, datos }) => (datos?.episodios || []).map((e) => ({ ...e, _empresa: id })))
    } finally {
      if (dias === diasHistorial.value) historialCargando.value = false
    }
  }
  const pedirHistorial = (dias) => {
    const pedidos = Math.min(Math.max(Number(dias) || HISTORIAL_DIAS, HISTORIAL_DIAS), HISTORIAL_DIAS_MAX)
    if (pedidos <= diasHistorial.value) return
    diasHistorial.value = pedidos
    historialCargando.value = true
    ultimoHistorial = Date.now()
    cargarHistorial().catch(avisar)
  }
  // Con la causa real (codigo y mensaje), y nada si el pedido se corto
  // porque la persona cambio de pantalla o recargo (01-12-2026).
  const avisar = (e) => {
    if (esPedidoCortado(e)) return
    console.error(`[sin reporte] no se pudo traer la lista: ${causaDeError(e)}`)
  }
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
        companyId: e._empresa,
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
        companyId: e._empresa,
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
  const registrosPorEquipo = computed(() => {
    const porEquipo = new Map()
    const de = (equipo) => {
      const clave = String(equipo)
      if (!porEquipo.has(clave)) porEquipo.set(clave, { consultations: [], notes: [], faults: [] })
      return porEquipo.get(clave)
    }
    for (const c of registros.value.consultas || []) de(c.equipo).consultations.push(c)
    for (const n of registros.value.notas || [])
      de(n.equipo)[n.tipo === "falla" ? "faults" : "notes"].push(n)
    return porEquipo
  })

  const records = computed(() => {
    const umbralMs = umbralHoras.value * 3600000
    // El permiso de registrar es POR EMPRESA (lo decide la API de cada una).
    const puedeRegistrar = (asset) => Boolean(registros.value.permisosPorEmpresa?.[String(asset.companyId)]?.registrar)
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
      // LA REGLA ES DE LA API (11-12-2026): `sinReportar` de cada equipo
      // (nunca reporto, o callado el umbral de SU empresa o mas). Hasta esa
      // fecha se recalculaba aca con un umbral del navegador --6 h, o lo que
      // hubiera quedado guardado--, que podia no ser el de la empresa.
      const sinReportarAhora =
        Boolean(callado) && (typeof callado.sinReportar === "boolean" ? callado.sinReportar : mudoMs > umbralMs)
      const lectura = callado && callado.ultimoReporte ? lecturaDe(callado) : undefined
      const propios = registrosPorEquipo.value.get(String(dbIdDe(asset))) || {}
      const falla = (propios.faults || []).at(-1)
      salida[equipmentKey(asset)] = {
        mode: sinReportarAhora ? "active" : "reporting",
        // CORTE DE ALIMENTACION (11-12-2026): la API lo marca desde el piso
        // de 30 min aunque no llegue al umbral; va primero y en rojo.
        corteAlimentacion: sinReportarAhora && callado?.clase === "corte-alimentacion",
        lastSeenAt: ultimoReporte,
        recoveredAt: "",
        outageDurationMs: null,
        followUp: "pending",
        historyInitialized: true,
        consultations: propios.consultations || [],
        notes: propios.notes || [],
        ...(falla ? { fault: falla.text, faultAt: falla.createdAt, faultBy: falla.author } : {}),
        // Lo decide la API: el boton «Registrar consulta» se ofrece solo
        // a quien la API se lo va a aceptar.
        canRegister: puedeRegistrar(asset),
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
    // La revision en terreno es la de la ULTIMA consulta del silencio en
    // curso (su `commitConsultations`).
    for (const record of Object.values(salida)) {
      if (record.mode !== "active") continue
      const ultima = currentConsultations(record).at(-1)
      record.followUp = ultima?.decision || "pending"
      record.followUpAt = ultima?.updatedAt || ultima?.createdAt || ""
      record.followUpBy = ultima?.editedBy || ultima?.author || ""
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
  // Escribe en la API, recarga lo registrado y, si algo falla, tira el
  // mensaje del servidor para que la vista lo muestre.
  const escribir = async (pedido) => {
    await pedido
    await cargarRegistros()
  }
  const addConsultation = (row, data) =>
    escribir(registrarConsultaSinReporte(empresaDe(row), dbIdDe(row), data))
  const editConsultation = (_row, id, data) => {
    if (!id) throw new Error("Selecciona una consulta.")
    return escribir(editarConsultaSinReporte(id, data))
  }
  const deleteConsultation = (_row, id) => escribir(borrarConsultaSinReporte(id))
  const addNote = (row, text) => escribir(registrarNotaSinReporte(empresaDe(row), dbIdDe(row), "nota", text))
  const editNote = (_row, id, text) => escribir(editarNotaSinReporte(id, text))
  const deleteNote = (_row, id) => escribir(borrarNotaSinReporte(id))
  const saveFault = (row, reason) =>
    escribir(registrarNotaSinReporte(empresaDe(row), dbIdDe(row), "falla", reason))

  watch(claveDeEmpresas, cargar)

  return {
    assets,
    records,
    migrationWarning: shallowRef(""),
    historialCargando,
    pedirHistorial,
    allowed,
    observe,
    receiveReport: pendiente,
    simulateDisconnection: pendiente,
    saveFault,
    addNote,
    editNote,
    deleteNote,
    // La revision en terreno no se fija a mano: sale de la ultima consulta.
    setFollowUp: pendiente,
    addConsultation,
    editConsultation,
    deleteConsultation,
  }
}
