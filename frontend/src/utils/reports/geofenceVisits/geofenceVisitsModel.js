/**
 * VISITAS A GEOCERCAS: el modelo del informe.
 *
 * Entra la respuesta de `/api/informes/visitas-geocercas` --las geocercas,
 * los cruces y los vehiculos-- y sale todo lo que dibujan el PDF, el Excel
 * y la vista previa. No hay otra cuenta en ningun lado: si el PDF dijera
 * un tiempo y el Excel otro, alguno de los dos estaria haciendo la suya.
 *
 * LOS CRUCES SE EMPAREJAN CON `emparejarCruces`, el MISMO del informe de
 * eventos de reglas. Lo raro no se esconde ni se inventa: «ya estaba
 * dentro al inicio», «salida sin entrada registrada», «sigue dentro al
 * cierre».
 *
 * UNA RUTA ES UN RECORRIDO, NO UNA EXCURSION (decision del 30-10-2026, con
 * los numeros reales a la vista). El informe de eventos muestra una ruta
 * como excursiones --se salio y volvio-- porque la regla vigila el desvio.
 * Aca eso no sirve: con las 5 rutas de produccion, cada una tenia ~30
 * vehiculos «fuera al cierre» con excursiones medianas de 20 horas, o sea
 * vehiculos que nunca usan esa ruta. La pregunta de este informe es CUANDO
 * recorrio cada vehiculo la ruta, asi que se empareja igual que un area:
 * entro al corredor y salio.
 *
 * CADA CRUCE DICE DE DONDE SALE: «nocturno» es `geofence_events` tal
 * cual; «calculado» es un dia que nadie habia calculado --el de hoy, una
 * geocerca nueva-- y que el informe calculo con la misma funcion del
 * nocturno. Una visita con algun cruce calculado se marca.
 */

import { duracion } from "../../alertas/alertaTextos.js"
import { SIGUEN_ABIERTAS, emparejarCruces } from "../geocercas/visitasDeCruces.js"

export const FUENTES_DE_VISITA = {
  nocturno: { rotulo: "Nocturno", explicacion: "los cruces del cálculo nocturno, tal cual" },
  calculado: {
    rotulo: "Calculada",
    explicacion: "el cálculo nocturno no había cubierto ese día: la calcula el informe con la misma función",
  },
}

/*
 * UNA VISITA DE MENOS DE DOS MINUTOS ES UNA PASADA, no una parada: un
 * vehiculo que atraviesa un area de 300 m a 40 km/h tarda 27 s. Es el
 * corte del hallazgo «son pasadas», no un filtro: la visita sigue en la
 * tabla.
 */
export const PASADA_HASTA_S = 120

const instante = (iso) => {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

const esRuta = (g) => g?.tipo === "route"

/* Las palabras: de un área se está «dentro»; de una ruta, «en la ruta». */
const ESTADO = {
  completa: (r) => (r ? "Recorrido: entró a la ruta y salió" : "Visita: entró y salió"),
  antesDelInicio: (r) => (r ? "Ya estaba en la ruta al inicio" : "Ya estaba dentro al inicio"),
  abierta: (r) => (r ? "Sigue en la ruta al cierre" : "Sigue dentro al cierre"),
  antesYAbierta: (r) => (r ? "En la ruta todo el período" : "Dentro todo el período"),
  sinCierre: (r) => (r ? "Entrada a la ruta sin salida registrada" : "Entrada sin salida registrada"),
  sinApertura: (r) => (r ? "Salida de la ruta sin entrada registrada" : "Salida sin entrada registrada"),
}

const mediana = (lista) => {
  if (!lista.length) return null
  const o = [...lista].sort((a, b) => a - b)
  return o[Math.floor((o.length - 1) / 2)]
}

/** «26-10 12:51», de un «2026-10-26T12:51:00» que ya es hora de Chile. */
export const diaYHora = (local) => {
  const t = String(local || "")
  if (t.length < 16) return ""
  return `${t.slice(8, 10)}-${t.slice(5, 7)} ${t.slice(11, 16)}`
}

/** «26-10-2026», de un «2026-10-26…». */
export const diaLargo = (local) => {
  const t = String(local || "")
  return t.length >= 10 ? `${t.slice(8, 10)}-${t.slice(5, 7)}-${t.slice(0, 4)}` : ""
}

/** Cuánto duró, y «—» si no se sabe: un cero se lee como un dato que falta. */
export const tiempoDeVisita = (s) => (s === null || s === undefined ? "—"
  : duracion(Math.max(0, Math.round(Number(s)))))

/* ── El modelo ────────────────────────────────────────────────────── */

export const buildGeofenceVisitsModel = ({
  geocercas: pedidas = [], cruces = [], vehiculos = [], desde = "", hasta = "",
  desdeTs = null, hastaTs = null, parametros = {},
} = {}) => {
  /*
   * CON «TODAS», UNA GEOCERCA DESACTIVADA SIN NINGUN CRUCE NO ENTRA: hay
   * versiones viejas de las rutas con el mismo nombre que la vigente, y
   * listarlas en cero duplicaba los nombres sin decir nada. Elegida a mano
   * si entra: alguien la pidio.
   */
  const todas = !parametros?.geocercas?.length && !parametros?.grupos?.length
  const conCruces = new Set(cruces.map((c) => String(c.geofenceId)))
  const geocercas = todas
    ? pedidas.filter((g) => g.activa !== false || conCruces.has(String(g.id)))
    : pedidas
  const geocercaPorId = new Map(geocercas.map((g) => [String(g.id), g]))
  const vehiculoPorId = new Map(vehiculos.map((v) => [String(v.deviceId), v]))

  /* ── Los cruces de cada par vehículo-geocerca, en orden ── */
  const porPar = new Map()
  for (const c of cruces) {
    const k = `${c.deviceId}|${c.geofenceId}`
    if (!porPar.has(k)) porPar.set(k, [])
    porPar.get(k).push(c)
  }

  const visitas = []
  for (const [k, lista] of porPar) {
    const [equipoId, geofenceId] = k.split("|")
    const g = geocercaPorId.get(geofenceId)
    const ruta = esRuta(g)
    if (!g) continue
    // EL ABRIDOR ANTERIOR AL PERIODO VA PRIMERO, y despues el orden del
    // tiempo: es el mismo orden que usa el informe de eventos.
    lista.sort((a, b) => (a.antes === b.antes ? instante(a.inicio) - instante(b.inicio)
                                              : a.antes ? -1 : 1))
    // `ruta: false` A PROPOSITO, tambien para una ruta: se empareja la
    // entrada con la salida. Ver la docstring.
    for (const v of emparejarCruces(lista, { ruta: false, desdeTs, hastaTs })) {
      const propias = [v.apertura, v.cierre].filter((c) => c && !c.antes)
      const lugar = v.apertura || v.cierre
      const vehiculo = vehiculoPorId.get(equipoId)
      visitas.push({
        id: `v-${equipoId}-${geofenceId}-${instante(lugar.inicio)}-${v.estado}`,
        equipoId,
        vehiculo: vehiculo?.vehiculo || `Equipo ${equipoId}`,
        geofenceId,
        geocerca: g?.nombre || `Geocerca ${geofenceId}`,
        ruta,
        estado: v.estado,
        estadoTexto: ESTADO[v.estado](ruta),
        abiertaAlCierre: SIGUEN_ABIERTAS.has(v.estado),
        sinPareja: v.estado === "sinApertura" || v.estado === "sinCierre",
        llegadaLocal: v.apertura?.inicioLocal || null,
        llegadaAntes: Boolean(v.apertura?.antes),
        salidaLocal: v.cierre?.inicioLocal || null,
        inicio: lugar.inicio,
        // EL DIA DE LA VISITA ES EL DE LA LLEGADA, si la llegada es del
        // periodo; si no, el de la salida.
        fecha: String((v.apertura && !v.apertura.antes ? v.apertura.inicioLocal : null)
                      || v.cierre?.inicioLocal || desde || "").slice(0, 10),
        duracionS: v.segundos,
        segundosEnPeriodo: v.segundosEnPeriodo,
        fuente: propias.some((c) => c.fuente === "calculado") ? "calculado" : "nocturno",
        posicion: Number.isFinite(lugar.lat) && Number.isFinite(lugar.lng)
          ? { lat: lugar.lat, lng: lugar.lng } : null,
        cruces: propias.length,
      })
    }
  }
  visitas.sort((a, b) => String(a.vehiculo).localeCompare(String(b.vehiculo), "es")
    || instante(a.inicio) - instante(b.inicio)
    || String(a.geocerca).localeCompare(String(b.geocerca), "es"))

  /* ── Por vehículo, con su subtotal ── */
  const porVehiculo = []
  const iv = new Map()
  for (const v of visitas) {
    if (!iv.has(v.equipoId)) {
      const x = { equipoId: v.equipoId, vehiculo: v.vehiculo, filas: [], visitas: 0,
                  recorridos: 0, abiertas: 0, segundosDentro: 0, segundosEnRuta: 0,
                  geocercas: new Set() }
      iv.set(v.equipoId, x)
      porVehiculo.push(x)
    }
    const x = iv.get(v.equipoId)
    x.filas.push(v)
    if (v.ruta) { x.recorridos += 1; x.segundosEnRuta += v.segundosEnPeriodo || 0 }
    else { x.visitas += 1; x.segundosDentro += v.segundosEnPeriodo || 0 }
    if (v.abiertaAlCierre) x.abiertas += 1
    x.geocercas.add(v.geofenceId)
  }
  for (const x of porVehiculo) x.geocercas = x.geocercas.size

  /* ── Por geocerca: TODAS las elegidas, aunque no tengan visitas ── */
  const porGeocerca = geocercas.map((g) => {
    const deAca = visitas.filter((v) => v.geofenceId === String(g.id))
    const conDuracion = deAca.map((v) => v.duracionS).filter((s) => s !== null && s !== undefined)
    return {
      geofenceId: String(g.id),
      nombre: g.nombre,
      ruta: esRuta(g),
      activa: g.activa !== false,
      dias: g.dias || {},
      formaActualDesde: g.formaActualDesde || null,
      diasConFormaAnterior: g.diasConFormaAnterior || [],
      visitas: deAca.length,
      vehiculos: new Set(deAca.map((v) => v.equipoId)).size,
      // QUIENES (30-12-2026, asset-reports-7): la patente, o el nombre si no tiene.
      quienes: [...new Set(deAca.map((v) => String(v.vehiculo || "").trim()).filter(Boolean))]
        .sort((x, y) => x.localeCompare(y, "es", { numeric: true })),
      abiertas: deAca.filter((v) => v.abiertaAlCierre).length,
      sinPareja: deAca.filter((v) => v.sinPareja).length,
      pasadas: esRuta(g) ? 0 : conDuracion.filter((s) => s < PASADA_HASTA_S).length,
      conDuracion: conDuracion.length,
      segundos: deAca.reduce((s, v) => s + (v.segundosEnPeriodo || 0), 0),
      medianaS: mediana(conDuracion),
      maximaS: conDuracion.length ? Math.max(...conDuracion) : null,
    }
  }).sort((a, b) => b.segundos - a.segundos || b.visitas - a.visitas
                    || String(a.nombre).localeCompare(String(b.nombre), "es"))

  /* ── Por día, todos los días del período aunque estén en cero ── */
  const porDia = []
  if (desde && hasta) {
    const d = new Date(`${desde}T12:00:00Z`)
    const fin = new Date(`${hasta}T12:00:00Z`)
    while (d <= fin) {
      porDia.push({ fecha: d.toISOString().slice(0, 10), visitas: 0, recorridos: 0 })
      d.setUTCDate(d.getUTCDate() + 1)
    }
  }
  const di = new Map(porDia.map((x, i) => [x.fecha, i]))
  for (const v of visitas) {
    const i = di.get(v.fecha)
    if (i === undefined) continue
    if (v.ruta) porDia[i].recorridos += 1
    else porDia[i].visitas += 1
  }

  /* ── El ranking: más tiempo dentro primero ── */
  const ranking = porVehiculo
    .map(({ filas: _f, ...x }) => x)
    .sort((a, b) => b.segundosDentro - a.segundosDentro || b.visitas - a.visitas
                    || b.segundosEnRuta - a.segundosEnRuta
                    || String(a.vehiculo).localeCompare(String(b.vehiculo), "es"))

  const areas = visitas.filter((v) => !v.ruta)
  const totals = {
    visitas: areas.length,
    recorridos: visitas.length - areas.length,
    segundosEnRuta: visitas.filter((v) => v.ruta).reduce((s, v) => s + (v.segundosEnPeriodo || 0), 0),
    vehiculos: porVehiculo.length,
    geocercas: geocercas.length,
    geocercasConVisitas: porGeocerca.filter((g) => g.visitas).length,
    segundosDentro: areas.reduce((s, v) => s + (v.segundosEnPeriodo || 0), 0),
    medianaS: mediana(areas.map((v) => v.duracionS).filter((s) => s !== null && s !== undefined)),
    abiertas: visitas.filter((v) => v.abiertaAlCierre).length,
    sinPareja: visitas.filter((v) => v.sinPareja).length,
    calculadas: visitas.filter((v) => v.fuente === "calculado").length,
    cruces: cruces.filter((c) => !c.antes).length,
    diasCalculados: geocercas.reduce((s, g) => s + (g.dias?.calculado || 0), 0),
    diasSinDatos: geocercas.reduce((s, g) => s + (g.dias?.sinDatos || 0), 0),
  }

  return {
    desde, hasta, parametros,
    geocercas,
    visitas,
    porVehiculo,
    porGeocerca,
    porDia,
    ranking,
    totals,
    puntos: visitas.filter((v) => v.posicion)
      .map((v) => ({ ...v.posicion, ruta: v.ruta, fuente: v.fuente, lugar: v.geocerca })),
  }
}

/* ── Los hallazgos ────────────────────────────────────────────────── */

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0)
const n = (v) => Number(v || 0).toLocaleString("es-CL")
/** «el 01-10, del 03-10 al 05-10 y el 09-10»: los días seguidos, juntos. */
export const rangosDeDias = (fechas) => {
  const dias = [...fechas].sort()
  const tramos = []
  for (const f of dias) {
    const ultimo = tramos[tramos.length - 1]
    const siguiente = ultimo && new Date(Date.parse(`${ultimo[1]}T12:00:00Z`) + 86400e3)
      .toISOString().slice(0, 10)
    if (ultimo && siguiente === f) ultimo[1] = f
    else tramos.push([f, f])
  }
  const corto = (f) => `${f.slice(8, 10)}-${f.slice(5, 7)}`
  const partes = tramos.map(([a, b]) => (a === b ? `el ${corto(a)}` : `del ${corto(a)} al ${corto(b)}`))
  return partes.length <= 1 ? partes.join("")
    : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`
}

const lista = (nombres, tope = 4) => (nombres.length <= tope ? nombres.join(", ")
  : `${nombres.slice(0, tope).join(", ")} y ${n(nombres.length - tope)} más`)

/*
 * LA FORMA EDITADA (decisión del 30-10-2026): editar una geocerca no
 * recalcula sus cruces viejos, y el informe lo dice --en las DOS
 * versiones--: desde cuándo rige la forma actual, y qué días se midieron
 * con la anterior.
 */
export const avisosDeForma = (model) => {
  const salida = []
  for (const g of model.porGeocerca) {
    if (!g.formaActualDesde) continue
    const cuando = `${diaLargo(g.formaActualDesde)} a las ${String(g.formaActualDesde).slice(11, 16)}`
    salida.push(
      `${g.nombre} cambió de forma el ${cuando}: la forma actual rige desde entonces` +
      (g.diasConFormaAnterior.length
        ? `, y ${rangosDeDias(g.diasConFormaAnterior)} se ${g.diasConFormaAnterior.length === 1 ? "midió" : "midieron"} con la forma anterior.`
        : "; todos los días del período se midieron con ella."))
  }
  return salida
}

export const buildGeofenceVisitsObservations = (model) => {
  const salida = []
  const t = model.totals

  // Lo que sigue abierto al cierre, por geocerca.
  for (const g of model.porGeocerca) {
    if (!g.abiertas) continue
    salida.push(
      `${n(g.abiertas)} ${g.abiertas === 1 ? "vehículo sigue" : "vehículos siguen"} ` +
      `${g.ruta ? "en la ruta" : "dentro de"} ${g.nombre} al cierre.`
      + (g.medianaS !== null ? ` ${g.ruta ? "El recorrido mediano" : "La visita mediana"} dura ${tiempoDeVisita(g.medianaS)}.` : ""))
  }

  // Donde se concentra el tiempo.
  const conTiempo = model.porGeocerca.filter((g) => !g.ruta && g.segundos > 0)
  if (conTiempo.length >= 2 && pct(conTiempo[0].segundos, t.segundosDentro) >= 50) {
    salida.push(`${conTiempo[0].nombre} concentra el ${pct(conTiempo[0].segundos, t.segundosDentro)} % ` +
                "del tiempo dentro de geocercas del período.")
  }

  // Las pasadas: una geocerca cuyas visitas son casi todas de segundos.
  for (const g of model.porGeocerca) {
    if (g.ruta || g.conDuracion < 10 || g.pasadas * 5 < g.conDuracion) continue
    salida.push(`El ${pct(g.pasadas, g.conDuracion)} % de las visitas a ${g.nombre} duran menos de ` +
                `${PASADA_HASTA_S / 60} minutos: son pasadas, no paradas.`)
  }

  // La concentración en pocos vehículos, por tiempo dentro.
  const r = model.ranking.filter((x) => x.segundosDentro > 0)
  if (r.length >= 5) {
    let acumulado = 0
    let k = 0
    while (k < r.length && acumulado * 2 < t.segundosDentro) { acumulado += r[k].segundosDentro; k += 1 }
    if (k * 5 <= r.length) {
      salida.push(`${n(k)} ${k === 1 ? "vehículo suma" : "vehículos suman"} la mitad del tiempo dentro de geocercas.`)
    }
  }

  // La visita más larga, si se sabe entera.
  const larga = model.visitas.filter((v) => !v.ruta && v.estado === "completa")
    .sort((a, b) => b.duracionS - a.duracionS)[0]
  if (larga && larga.duracionS >= 6 * 3600) {
    salida.push(`La visita más larga: ${larga.vehiculo} en ${larga.geocerca}, ${tiempoDeVisita(larga.duracionS)} ` +
                `(del ${diaYHora(larga.llegadaLocal)} al ${diaYHora(larga.salidaLocal)}).`)
  }

  // Lo que no tiene pareja: un cruce que el informe no puede cerrar.
  if (t.sinPareja) {
    salida.push(`${n(t.sinPareja)} ${t.sinPareja === 1 ? "cruce no tiene" : "cruces no tienen"} pareja ` +
                "(una salida sin entrada o al revés): el equipo no reportó en ese paso, y no se inventa.")
  }

  // Las geocercas elegidas sin ninguna visita. Las desactivadas van en su
  // propio hallazgo, abajo: ahi el cero no es «nadie fue».
  const vacias = model.porGeocerca.filter((g) => !g.visitas && g.activa)
  if (vacias.length && vacias.length < model.porGeocerca.length) {
    salida.push(`Sin visitas en el período: ${lista(vacias.map((g) => g.nombre))}.`)
  }

  salida.push(...avisosDeForma(model))

  // De dónde sale cada día.
  if (t.diasCalculados) {
    salida.push(`${n(t.diasCalculados)} ${t.diasCalculados === 1 ? "día-geocerca se calculó" : "días-geocerca se calcularon"} ` +
                "al pedir el informe: el cálculo nocturno no los había cubierto. Las visitas que salen de ahí se marcan.")
  }
  const apagadas = model.porGeocerca.filter((g) => g.dias?.sinDatos)
  if (apagadas.length) {
    salida.push(`${lista(apagadas.map((g) => g.nombre))} ${apagadas.length === 1 ? "está desactivada" : "están desactivadas"}: ` +
                "los días que el cálculo nocturno no cubrió no tienen datos, y no se calculan con una geocerca que hoy no rige.")
  }

  return salida
}
