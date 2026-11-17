/**
 * EVENTOS DE REGLAS: el modelo que consumen el básico, el profesional y
 * el Excel.
 *
 * NADA DE ESTO DETECTA. El servidor manda las alertas de la bandeja tal
 * cual --mismo filtro, misma serialización-- y, para los días que ninguna
 * pasada con la regla activa cubrió, lo que calcula el motor con la regla
 * de hoy. Lo que se hace acá es acomodarlo para leerlo:
 *
 *   - las geocercas se leen como VISITAS (entró, salió, cuánto estuvo) y
 *     las rutas como EXCURSIONES (se salió, volvió, cuánto se alejó),
 *     armadas con los cruces de `geofence_events` y no solo con las
 *     alertas: una regla «solo entradas» no tiene alertas de salida, y
 *     sin la salida no hay visita;
 *   - dos eventos de la misma regla que se pisan en el mismo vehículo se
 *     MARCAN y su tiempo se cuenta una vez;
 *   - y los hallazgos salen de reglas escritas acá, con su prueba. Un
 *     hallazgo que no se cumple no se escribe.
 *
 * Las horas llegan YA en hora de Chile (`inicioLocal`) desde el servidor:
 * el programado lo arma `gps-reportes`, que no tiene por qué tener la zona
 * puesta. Las cuentas de tiempo van sobre los instantes (`inicio`), que
 * traen su zona.
 */

import { ACCIONES, detalleEnPalabras, duracion, rotuloDeNivel } from "../../alertas/alertaTextos.js"
import {
  ESTADO_DE_VISITA,
  SIGUEN_ABIERTAS,
  distanciaEnPalabras,
  emparejarCruces,
} from "../geocercas/visitasDeCruces.js"

export const FUENTES = {
  alerta: { rotulo: "Alerta", explicacion: "lo que la bandeja de alertas tiene" },
  retroactiva: { rotulo: "Retroactiva", explicacion: "la regla aplicada a datos anteriores: no se atiende" },
  calculada: { rotulo: "Calculada", explicacion: "la regla no avisaba ese día: lo calcula el motor con la regla de hoy" },
}

export const ORDEN_DE_NIVEL = { critica: 0, advertencia: 1, informativa: 2 }

/* Lo que una persona hizo con la alerta, en una palabra. */
const ROTULO_CORTO_DE_ACCION = {
  real: "Real", falsa: "Falsa alarma", vista: "Vista", contacto: "Contacto", nota: "Nota",
}

/*
 * DESDE CUANTAS ALERTAS EN UN MISMO ACTO una atencion es MASIVA. Atender
 * varias escribe una fila por alerta con el MISMO autor y el MISMO
 * instante, y el servidor cuenta cuantas entraron en ese acto
 * (`enElActo`). Medido el 30-10-2026: de los ocho actos de produccion uno
 * es de una alerta y los otros siete van de 60 a 1.102, asi que el corte
 * no decide ningun caso real; diez deja afuera marcar a mano un puñado
 * mirando cada una, que si es un juicio.
 */
export const MASIVA_DESDE = 10

/* La leyenda, en un solo lugar: la dicen el PDF y el Excel. */
export const ATENCION_MASIVA =
  `«(masiva)»: atendida en un solo acto junto con ${MASIVA_DESDE} o más alertas; ` +
  "no es un juicio sobre cada una."

export const esMasiva = (a) => Number(a?.enElActo || 1) >= MASIVA_DESDE

const instante = (iso) => {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

/** «26-10 12:51», de un «2026-10-26T12:51:00» que ya es hora de Chile. */
export const diaYHora = (local) => {
  const t = String(local || "")
  if (t.length < 16) return ""
  return `${t.slice(8, 10)}-${t.slice(5, 7)} ${t.slice(11, 16)}`
}

export const soloHora = (local) => String(local || "").slice(11, 16)

/** «26-10-2026», de un «2026-10-26…». */
export const diaLargo = (local) => {
  const t = String(local || "")
  return t.length >= 10 ? `${t.slice(8, 10)}-${t.slice(5, 7)}-${t.slice(0, 4)}` : ""
}

/** Cuánto duró, y «—» si fue un instante: «0 s» se lee como un dato que falta. */
export const duracionDeFila = (s) => (Number(s) > 0 ? duracion(Math.round(Number(s))) : "—")

const esRuta = (g) => g?.tipo === "route"

/* ── La atención ─────────────────────────────────────────────────── */

/**
 * La última acción que alguien tomó, en palabras: «Real · jose · 28-10
 * «se llamó»». Una calculada y una retroactiva no se atienden, y lo dicen.
 */
export const atencionEnPalabras = (e) => {
  if (e.fuente === "calculada") {
    return e.motivo === "pendiente"
      ? "Todavía sin pase nocturno"
      : "La regla no avisaba"
  }
  if (e.fuente === "retroactiva") return "No se atiende"
  const ats = e.atenciones || []
  if (!ats.length) return "Sin atender"
  const ultima = ats[ats.length - 1]
  const rotulo = ROTULO_CORTO_DE_ACCION[ultima.accion] || ACCIONES[ultima.accion]?.rotulo
                 || ultima.accion
  // «(masiva)» y no la cuenta: la cuenta va en el hallazgo, y en la
  // columna partiria la fila en dos.
  const partes = [esMasiva(ultima) ? `${rotulo} (masiva)` : rotulo]
  if (ultima.autor && ultima.autor !== "—") partes.push(ultima.autor)
  partes.push(diaYHora(ultima.cuandoLocal).slice(0, 5))
  const nota = String(ultima.nota || "").trim()
  return partes.join(" · ") + (nota ? ` «${nota.length > 40 ? `${nota.slice(0, 39)}…` : nota}»` : "")
}

const masGrave = (niveles) =>
  [...niveles].filter(Boolean).sort((a, b) => (ORDEN_DE_NIVEL[a] ?? 9) - (ORDEN_DE_NIVEL[b] ?? 9))[0]
  || "informativa"

/* ── Las visitas y las excursiones: `geocercas/visitasDeCruces.js` ── */

export { distanciaEnPalabras, emparejarCruces }

/* ── El modelo ────────────────────────────────────────────────────── */

const claveDeCruce = (deviceId, geofenceId, iso) =>
  `${deviceId}|${geofenceId}|${instante(iso)}`

export const buildRuleEventsModel = ({
  reglas = [], eventos = [], cruces = [], geocercas = [], vehiculos = [],
  desde = "", hasta = "", desdeTs = null, hastaTs = null, distanciaTopeM = 5000,
  parametros = {},
} = {}) => {
  const reglaPorId = new Map(reglas.map((r) => [String(r.id), r]))
  const geocercaPorId = new Map(geocercas.map((g) => [String(g.id), g]))
  const nombreDeRegla = (id, emitido) => reglaPorId.get(String(id))?.nombre || emitido || ""

  /* Cada evento, con lo que la tabla dice de él. */
  const base = eventos.map((e) => ({
    ...e,
    // EL NOMBRE DE HOY y no el que la alerta guardó: una regla renombrada
    // sigue siendo la misma regla, y agrupar por el nombre viejo la
    // partiría en dos. El viejo queda en `reglaNombre`.
    regla: nombreDeRegla(e.reglaId, e.reglaNombre),
    fecha: String(e.inicioLocal || "").slice(0, 10),
    lugar: e.detalle?.geofence_nombre || e.direccion || "",
    detalleTexto: detalleEnPalabras(e),
    atencionTexto: atencionEnPalabras(e),
    nivelRotulo: rotuloDeNivel(e.nivel),
    superpuesta: false,
  }))

  /* ── Superpuestos: la misma regla, el mismo vehículo, se pisan ── */
  const porReglaYEquipo = new Map()
  for (const e of base) {
    if (!(Number(e.duracionS) > 0) || e.tipo === "geocerca") continue
    const k = `${e.reglaId}|${e.equipoId}`
    if (!porReglaYEquipo.has(k)) porReglaYEquipo.set(k, [])
    porReglaYEquipo.get(k).push(e)
  }
  /* El tiempo, UNA VEZ: la unión de los intervalos de cada regla. */
  const segundosPorEquipo = new Map()
  for (const lista of porReglaYEquipo.values()) {
    lista.sort((a, b) => instante(a.inicio) - instante(b.inicio))
    let finMax = null
    let union = 0
    for (const e of lista) {
      const ini = instante(e.inicio)
      const fin = instante(e.fin)
      if (finMax !== null && ini < finMax) {
        e.superpuesta = true
        if (fin > finMax) { union += (fin - finMax) / 1000; finMax = fin }
      } else {
        union += (fin - ini) / 1000
        finMax = fin
      }
    }
    const dev = lista[0].equipoId
    segundosPorEquipo.set(dev, (segundosPorEquipo.get(dev) || 0) + Math.round(union))
  }

  /* ── Las visitas, de las reglas de geocerca ── */
  const eventoDeCruce = new Map()
  for (const e of base) {
    if (e.tipo !== "geocerca" || !e.geofenceId) continue
    eventoDeCruce.set(claveDeCruce(e.equipoId, e.geofenceId, e.inicio), e)
  }
  const crucesPorPar = new Map()
  for (const c of cruces) {
    const k = `${c.deviceId}|${c.geofenceId}`
    if (!crucesPorPar.has(k)) crucesPorPar.set(k, [])
    crucesPorPar.get(k).push(c)
  }
  const usados = new Set()
  const visitas = []
  for (const [k, lista] of crucesPorPar) {
    const [deviceId, geofenceId] = k.split("|")
    const g = geocercaPorId.get(geofenceId)
    const ruta = esRuta(g)
    lista.sort((a, b) => (a.antes === b.antes ? instante(a.inicio) - instante(b.inicio)
                                              : a.antes ? -1 : 1))
    for (const v of emparejarCruces(lista, { ruta, desdeTs, hastaTs })) {
      const eventosDeLaVisita = [v.apertura, v.cierre]
        .filter(Boolean)
        .map((c) => eventoDeCruce.get(claveDeCruce(deviceId, geofenceId, c.inicio)))
        .filter(Boolean)
      // Una visita entra al informe si ALGUNA regla elegida la disparó:
      // por su entrada, por su salida o por las dos.
      if (!eventosDeLaVisita.length) continue
      eventosDeLaVisita.forEach((e) => usados.add(e.id))
      const lider = eventosDeLaVisita[0]
      const atenciones = eventosDeLaVisita.map((e) => e.atencionTexto)
      const distancia = ruta
        ? [v.apertura?.distanciaEjeM, v.cierre?.distanciaEjeM]
            .filter((x) => x !== null && x !== undefined).reduce((m, x) => Math.max(m, x), -1)
        : -1
      visitas.push({
        id: `v-${lider.id}`,
        tipo: "geocerca",
        esVisita: true,
        ruta,
        estado: v.estado,
        estadoTexto: ESTADO_DE_VISITA[v.estado](ruta),
        abiertaAlCierre: SIGUEN_ABIERTAS.has(v.estado),
        reglaId: lider.reglaId,
        regla: lider.regla,
        equipoId: deviceId,
        vehiculo: lider.vehiculo,
        geofenceId,
        lugar: g?.nombre || lider.lugar,
        inicioLocal: v.apertura?.inicioLocal || null,
        aperturaAntes: Boolean(v.apertura?.antes),
        finLocal: v.cierre?.inicioLocal || null,
        inicio: v.apertura?.inicio || v.cierre?.inicio,
        fecha: String((v.apertura?.antes ? null : v.apertura?.inicioLocal)
                      || v.cierre?.inicioLocal || "").slice(0, 10),
        duracionS: v.segundos,
        segundosEnPeriodo: v.segundosEnPeriodo,
        distanciaEjeM: distancia >= 0 ? distancia : null,
        detalleTexto: [ESTADO_DE_VISITA[v.estado](ruta),
                       distancia >= 0 ? distanciaEnPalabras(distancia, distanciaTopeM) : ""]
          .filter(Boolean).join(" · "),
        nivel: masGrave(eventosDeLaVisita.map((e) => e.nivel)),
        nivelRotulo: rotuloDeNivel(masGrave(eventosDeLaVisita.map((e) => e.nivel))),
        fuente: eventosDeLaVisita.some((e) => e.fuente === "alerta") ? "alerta"
          : eventosDeLaVisita.some((e) => e.fuente === "retroactiva") ? "retroactiva"
            : "calculada",
        atencionTexto: atenciones.length === 2 && atenciones[0] === atenciones[1]
          ? `${atenciones[0]} (las dos)` : atenciones.join(" / "),
        eventos: eventosDeLaVisita,
        posicion: lider.posicion,
        superpuesta: false,
      })
    }
  }

  /* Lo que no es visita: todo lo demás, y un cruce que no tiene par. */
  const filas = [
    ...base.filter((e) => !usados.has(e.id)),
    ...visitas,
  ].sort((a, b) =>
    String(a.vehiculo).localeCompare(String(b.vehiculo), "es")
    || String(a.fecha || "").localeCompare(String(b.fecha || ""))
    || (instante(a.inicio) ?? 0) - (instante(b.inicio) ?? 0)
    || String(a.regla).localeCompare(String(b.regla), "es"))

  /* ── Por vehículo, con su subtotal ── */
  const porVehiculo = []
  const indice = new Map()
  for (const f of filas) {
    if (!indice.has(f.equipoId)) {
      const v = { equipoId: f.equipoId, vehiculo: f.vehiculo, filas: [], eventos: 0,
                  segundos: 0, visitas: 0, abiertas: 0, segundosDentro: 0, superpuestas: 0 }
      indice.set(f.equipoId, v)
      porVehiculo.push(v)
    }
    const v = indice.get(f.equipoId)
    v.filas.push(f)
    v.eventos += 1
    if (f.esVisita) {
      v.visitas += 1
      if (f.abiertaAlCierre) v.abiertas += 1
      v.segundosDentro += f.segundosEnPeriodo || 0
    }
    if (f.superpuesta) v.superpuestas += 1
  }
  for (const v of porVehiculo) v.segundos = segundosPorEquipo.get(v.equipoId) || 0

  /* ── Los totales ── */
  const reales = base.filter((e) => e.fuente === "alerta")
  const atendidas = reales.filter((e) => e.estado && e.estado !== "sin_atender")
  const esperas = reales.map((e) => e.primeraAtencionS).filter((s) => s !== null && s !== undefined)
    .sort((a, b) => a - b)
  const totals = {
    eventos: filas.length,
    deLaBandeja: filas.filter((f) => f.fuente !== "calculada").length,
    calculados: filas.filter((f) => f.fuente === "calculada").length,
    retroactivas: filas.filter((f) => f.fuente === "retroactiva").length,
    alertas: reales.length,
    atendidas: atendidas.length,
    sinAtender: reales.length - atendidas.length,
    pctAtendidas: reales.length ? Math.round((atendidas.length * 100) / reales.length) : null,
    medianaPrimeraAtencionS: esperas.length ? esperas[Math.floor((esperas.length - 1) / 2)] : null,
    vehiculos: porVehiculo.length,
    visitas: visitas.filter((v) => !v.ruta).length,
    excursiones: visitas.filter((v) => v.ruta).length,
    abiertas: visitas.filter((v) => v.abiertaAlCierre).length,
    superpuestas: filas.filter((f) => f.superpuesta).length,
    porNivel: Object.fromEntries(["critica", "advertencia", "informativa"].map(
      (n) => [n, filas.filter((f) => f.nivel === n).length])),
  }

  /* ── Por día, todos los días del período aunque estén en cero ── */
  const porDia = []
  if (desde && hasta) {
    const d = new Date(`${desde}T12:00:00Z`)
    const fin = new Date(`${hasta}T12:00:00Z`)
    while (d <= fin) {
      const fecha = d.toISOString().slice(0, 10)
      porDia.push({ fecha, bandeja: 0, calculados: 0 })
      d.setUTCDate(d.getUTCDate() + 1)
    }
  }
  const diaIdx = new Map(porDia.map((x, i) => [x.fecha, i]))
  for (const f of filas) {
    const i = diaIdx.get(f.fecha)
    if (i === undefined) continue
    if (f.fuente === "calculada") porDia[i].calculados += 1
    else porDia[i].bandeja += 1
  }

  /* ── El ranking: más eventos primero, y a igualdad más tiempo ── */
  const ranking = [...porVehiculo]
    .sort((a, b) => b.eventos - a.eventos || b.segundos - a.segundos
                    || String(a.vehiculo).localeCompare(String(b.vehiculo), "es"))
    .map(({ filas: _f, ...v }) => v)

  /* ── El tiempo en cada geocerca ── */
  const porGeocerca = []
  const gIdx = new Map()
  for (const v of visitas) {
    if (!gIdx.has(v.geofenceId)) {
      const g = { geofenceId: v.geofenceId, nombre: v.lugar, ruta: v.ruta, visitas: 0,
                  abiertas: 0, vehiculos: new Set(), segundos: 0, duraciones: [],
                  masLejosM: null }
      gIdx.set(v.geofenceId, g)
      porGeocerca.push(g)
    }
    const g = gIdx.get(v.geofenceId)
    g.visitas += 1
    g.vehiculos.add(v.equipoId)
    if (v.abiertaAlCierre) g.abiertas += 1
    g.segundos += v.segundosEnPeriodo || 0
    if (v.duracionS !== null && v.duracionS !== undefined) g.duraciones.push(v.duracionS)
    if (v.distanciaEjeM !== null) g.masLejosM = Math.max(g.masLejosM ?? 0, v.distanciaEjeM)
  }
  for (const g of porGeocerca) {
    g.duraciones.sort((a, b) => a - b)
    g.medianaS = g.duraciones.length ? g.duraciones[Math.floor((g.duraciones.length - 1) / 2)] : null
    g.maximaS = g.duraciones.length ? g.duraciones[g.duraciones.length - 1] : null
    g.vehiculos = g.vehiculos.size
    delete g.duraciones
  }
  porGeocerca.sort((a, b) => b.segundos - a.segundos || a.nombre.localeCompare(b.nombre, "es"))

  /* ── Los puntos del mapa: donde EMPEZÓ cada fila ── */
  const puntos = filas
    .map((f) => ({ ...(f.posicion?.inicio || {}), nivel: f.nivel, fuente: f.fuente,
                   lugar: f.lugar }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))

  /* ── Por regla, para el encabezado y los hallazgos ── */
  const porRegla = reglas.map((r) => {
    const deLaRegla = filas.filter((f) => String(f.reglaId) === String(r.id))
    const alertasDeLaRegla = base.filter((e) => String(e.reglaId) === String(r.id)
                                               && e.fuente === "alerta")
    const finales = alertasDeLaRegla.map((e) => {
      const fuertes = (e.atenciones || []).filter((a) => a.accion === "real" || a.accion === "falsa")
      return fuertes.length ? fuertes[fuertes.length - 1] : null
    }).filter(Boolean)
    return {
      ...r,
      eventos: deLaRegla.length,
      calculados: deLaRegla.filter((f) => f.fuente === "calculada").length,
      pendientes: deLaRegla.filter((f) => f.fuente === "calculada"
                                         && f.motivo === "pendiente").length,
      alertas: alertasDeLaRegla.length,
      falsas: finales.filter((a) => a.accion === "falsa"),
      reales: finales.filter((a) => a.accion === "real").length,
      realesMasivas: finales.filter((a) => a.accion === "real" && esMasiva(a)).length,
    }
  })

  return {
    desde, hasta, parametros,
    reglas: porRegla,
    filas,
    porVehiculo,
    visitas,
    totals,
    porDia,
    ranking,
    porGeocerca,
    puntos,
    geocercas,
    vehiculosDelPedido: vehiculos,
    distanciaTopeM,
    sinAtenderMasVieja: reales.filter((e) => e.estado === "sin_atender")
      .map((e) => e.inicioLocal).sort()[0] || null,
  }
}

/* ── Los hallazgos ────────────────────────────────────────────────── */

/*
 * Las palabras que dicen DE QUÉ es una regla. Si el nombre dice una cosa
 * y el tipo otra, los eventos se leen mal: «Puerta abierta» era una regla
 * de ralentí, y sus 519 eventos no eran de puertas.
 */
const PALABRAS_DE_TIPO = [
  { re: /puerta/i, tipos: ["senal_umbral", "combinada"], que: "puertas" },
  { re: /velocidad|exceso|km\/?h/i, tipos: ["exceso_velocidad", "combinada", "senal_umbral"], que: "velocidad" },
  { re: /ralent/i, tipos: ["ralenti", "combinada"], que: "ralentí" },
  { re: /geocerca|zona/i, tipos: ["geocerca", "combinada"], que: "geocercas" },
  { re: /combustible|carga|ca[ií]da/i, tipos: ["combustible_carga", "combustible_caida"], que: "combustible" },
  { re: /reporta/i, tipos: ["sin_reportar"], que: "equipos sin reportar" },
]

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0)
const n = (v) => Number(v || 0).toLocaleString("es-CL")

export const buildRuleEventsObservations = (model) => {
  const salida = []
  const t = model.totals

  for (const r of model.reglas) {
    const engano = PALABRAS_DE_TIPO.find((p) => p.re.test(r.nombre) && !p.tipos.includes(r.tipo))
    if (engano && r.eventos) {
      salida.push(
        `«${r.nombre}» es una regla de ${String(r.tipoRotulo || r.tipo).toLowerCase()}: ` +
        `sus ${n(r.eventos)} eventos no son de ${engano.que}. Conviene renombrarla.`)
    }
  }

  for (const r of model.reglas) {
    const cerradas = r.falsas.length + r.reales
    if (cerradas < 10 || r.falsas.length * 2 < cerradas) continue
    /*
     * UNA ATENCION MASIVA NO ES UN JUICIO SOBRE CADA ALERTA. El 23-10-2026
     * se marcaron 1.102 alertas como falsa alarma en un solo acto, y el
     * hallazgo decia «el 88 % quedo como falsa alarma», que se lee como
     * una regla mal calibrada. Se dice cuantas fueron en bloque, quien,
     * cuando y de cuantas alertas era el acto.
     */
    const masivas = r.falsas.filter(esMasiva)
    const sueltas = r.falsas.length - masivas.length
    let frase = `El ${pct(r.falsas.length, cerradas)} % de las alertas atendidas de «${r.nombre}» ` +
      "quedó como falsa alarma"
    if (masivas.length * 10 >= r.falsas.length * 8) {
      const actos = new Map()
      for (const a of masivas) {
        const clave = `${a.autor}|${a.cuando}`
        if (!actos.has(clave)) actos.set(clave, { ...a, aca: 0 })
        actos.get(clave).aca += 1
      }
      const [mayor] = [...actos.values()].sort((a, b) => b.enElActo - a.enElActo)
      const quien = mayor.autor && mayor.autor !== "—" ? mayor.autor : "alguien"
      const cuando = `el ${diaLargo(mayor.cuandoLocal)} a las ${soloHora(mayor.cuandoLocal)}`
      const deEsta = mayor.aca < mayor.enElActo
        ? ` (${n(mayor.aca)} de esta regla en el período)` : ""
      frase += actos.size === 1
        ? `, pero en una atención masiva: ${quien} marcó ${n(mayor.enElActo)} alertas a la vez ` +
          `${cuando}${deEsta}.`
        : `, pero en ${n(actos.size)} atenciones masivas; la mayor, de ${quien} ${cuando}, ` +
          `marcó ${n(mayor.enElActo)} alertas a la vez${deEsta}.`
      frase += " No es un juicio sobre cada alerta"
      frase += sueltas ? `: solo ${n(sueltas)} se ${sueltas === 1 ? "revisó" : "revisaron"} de a una.` : "."
      if (r.reales && r.realesMasivas === r.reales) {
        frase += ` Las ${n(r.reales)} reales también se marcaron en bloque.`
      }
    } else {
      frase += masivas.length ? `; ${n(masivas.length)} de ellas en atenciones masivas.` : "."
    }
    salida.push(frase)
  }

  if (t.sinAtender > 0) {
    salida.push(
      `${n(t.sinAtender)} ${t.sinAtender === 1 ? "alerta sigue" : "alertas siguen"} sin atender` +
      (model.sinAtenderMasVieja ? `; la más antigua es del ${diaLargo(model.sinAtenderMasVieja)}.` : "."))
  }

  for (const g of model.porGeocerca) {
    if (!g.abiertas) continue
    salida.push(
      g.ruta
        ? `${n(g.abiertas)} ${g.abiertas === 1 ? "vehículo sigue" : "vehículos siguen"} fuera de ` +
          `${g.nombre} al cierre.`
        : `${n(g.abiertas)} ${g.abiertas === 1 ? "vehículo sigue" : "vehículos siguen"} dentro de ` +
          `${g.nombre} al cierre` +
          (g.medianaS ? `. La visita mediana dura ${duracion(g.medianaS)}.` : "."))
  }

  // CUANTOS VEHICULOS SUMAN LA MITAD. Solo si la concentracion es de
  // verdad: con cinco vehiculos, que dos hagan la mitad no dice nada.
  if (model.ranking.length >= 5 && t.eventos >= 20) {
    let acumulado = 0
    let k = 0
    for (const v of model.ranking) {
      acumulado += v.eventos
      k += 1
      if (acumulado * 2 >= t.eventos) break
    }
    if (k <= Math.max(1, Math.floor(model.ranking.length / 5))) {
      salida.push(`${n(k)} ${k === 1 ? "vehículo suma" : "vehículos suman"} el ` +
                  `${pct(acumulado, t.eventos)} % de los eventos.`)
    }
  }

  for (const r of model.reglas) {
    const inactivos = r.calculados - r.pendientes
    if (inactivos > 0) {
      salida.push(
        `${n(inactivos)} ${inactivos === 1 ? "evento" : "eventos"} de «${r.nombre}» ` +
        `${inactivos === 1 ? "es calculado" : "son calculados"}: la regla no avisaba esos días.`)
    }
    if (r.pendientes > 0) {
      salida.push(
        `${n(r.pendientes)} ${r.pendientes === 1 ? "evento" : "eventos"} de «${r.nombre}» ` +
        "todavía no tienen el pase nocturno: los calcula el motor y mañana pueden cambiar.")
    }
  }

  if (t.superpuestas > 0) {
    salida.push(
      `${n(t.superpuestas)} ${t.superpuestas === 1 ? "evento se superpone" : "eventos se superponen"} ` +
      "con otro de la misma regla y el mismo vehículo; el tiempo se cuenta una vez.")
  }

  return salida
}
