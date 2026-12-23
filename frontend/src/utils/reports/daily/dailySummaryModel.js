/**
 * KILOMETRAJE DIARIO, armado desde `resumen_diario` del servidor.
 *
 * La version anterior traia el historial completo al navegador
 * (`precargarHistorial`) y lo recorria punto por punto: un mes de 100
 * equipos son millones de posiciones por cada vez que alguien abre el
 * informe. Ahora el servidor ya tiene una fila por vehiculo y dia, y esto
 * solo la acomoda.
 *
 * El calculo NO se repite aca. `api/resumen_diario.py` da el mismo numero
 * que `resumirPorDia` del navegador -- hay prueba que corre las dos
 * implementaciones sobre la misma telemetria real y compara -- asi que
 * volver a sumar seria tener dos verdades para el mismo camion.
 */

import { formatearFecha } from "../../formatoHora.js"

/* Un dia con el motor puesto mas de esto sin avanzar va a su seccion. */
export const RALENTI_PROLONGADO_MIN = 120

/*
 * Cuando la ignicion dejo de significar "el motor esta andando".
 *
 * Hay equipos que reportan ignicion encendida las 24 h: sensores de
 * cerradura y de temperatura, que no tienen motor, y alguno cableado a
 * corriente permanente. Medido el 02-10-2026 sobre la flota real: de 220
 * dias con mas de 2 h de ralenti, 218 eran ralenti de verdad --el
 * vehiculo trabajo ese dia-- y 5 dias-equipo de 3 equipos tenian este
 * otro patron.
 *
 * Mezclarlos arruina las dos lecturas: la seccion de ralenti se llena de
 * equipos sin motor, y el problema de configuracion queda escondido
 * adentro de una metrica de operacion. Son hallazgos distintos y se
 * arreglan en lugares distintos.
 */
export const IGNICION_PEGADA_MIN = 20 * 60
export const IGNICION_PEGADA_KM = 1

/*
 * Cuando un dia es anomalo. Las DOS condiciones, no una:
 *
 *   - mas de 3 veces el promedio del propio vehiculo: contra su promedio
 *     y no contra el de la flota, porque una camioneta de reparto y un
 *     camion de ruta no se comparan entre si;
 *   - y mas de 100 km ese dia: sin esto, un vehiculo que hace 2 km por
 *     dia aparece "anomalo" el dia que hace 7, y eso es ruido.
 */
export const ANOMALO_VECES = 3
export const ANOMALO_KM_MIN = 100

/* Los tres estados de un dia. "No reporto" y "reporto quieto" no son lo
 * mismo: uno se arregla en el equipo y el otro en la operacion. */
export const DIA_SIN_REPORTE = "sin-reporte"
export const DIA_SIN_MOVIMIENTO = "sin-movimiento"
export const DIA_CON_MOVIMIENTO = "movio"

const numero = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}

const soloFecha = (valor) => String(valor || "").slice(0, 10)

/**
 * Los dias del periodo, en orden.
 *
 * Aritmetica de calendario y no sumar 86.400.000 ms: en el cambio de hora
 * de Chile un dia dura 23 o 25 h y el periodo se correria un dia.
 */
export const diasDelPeriodo = (desde, hasta) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2 || d2 < d1) return []

  const dias = []
  let [a, m, d] = d1.split("-").map(Number)

  while (true) {
    const key = `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    if (key > d2) break
    // `Date.UTC` solo para sacar el dia de la semana: es una etiqueta,
    // no un instante, asi que la zona no entra en juego.
    const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay()
    dias.push({ key, dia: d, mes: m, anio: a, diaSemana: dow, finDeSemana: dow === 0 || dow === 6 })
    if (dias.length > 400) break   // un periodo mas largo que un año no se dibuja

    d += 1
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
    if (d > ultimo) {
      d = 1
      m += 1
      if (m > 12) {
        m = 1
        a += 1
      }
    }
  }

  return dias
}

const vacio = (dia) => ({
  fecha: dia.key,
  estado: DIA_SIN_REPORTE,
  km: 0,
  minutosMovimiento: 0,
  minutosMotor: 0,
  minutosRalenti: 0,
  velMax: null,
  reportes: 0,
  direccionInicio: null,
  direccionFin: null,
  horaInicio: null,
  horaFin: null,
  parcial: false,
  saltosDescartados: 0,
})

const deFila = (f, dia) => {
  const km = numero(f.km_gps)
  const reportes = numero(f.paquetes)

  return {
    fecha: dia.key,
    // Un dia con paquetes pero sin kilometros REPORTO y no se movio. Sin
    // esta distincion el calendario pinta igual "no tenemos el dato" y
    // "el camion no salio", que se arreglan en lugares distintos.
    estado: reportes === 0 ? DIA_SIN_REPORTE : km > 0 ? DIA_CON_MOVIMIENTO : DIA_SIN_MOVIMIENTO,
    km,
    minutosMovimiento: numero(f.minutos_movimiento),
    minutosMotor: numero(f.minutos_motor),
    minutosRalenti: numero(f.minutos_ralenti),
    velMax: f.vel_max === null || f.vel_max === undefined ? null : numero(f.vel_max),
    reportes,
    direccionInicio: f.direccion_ini || null,
    direccionFin: f.direccion_fin || null,
    horaInicio: f.ts_ini || null,
    horaFin: f.ts_fin || null,
    // El dia en curso lo calcula la API al vuelo y todavia no cerro.
    parcial: Boolean(f.parcial),
    saltosDescartados: numero(f.saltos_descartados),
  }
}

const velocidadPromedio = (km, minutos) => {
  if (!(minutos > 0) || !(km > 0)) return null
  return (km / minutos) * 60
}

/**
 * El modelo que consumen las dos versiones del informe.
 *
 * `resumenes` son las filas de `/api/informes/resumen-diario` tal como
 * vienen. `assets` es opcional y solo se usa para el nombre cuando el
 * vehiculo no trajo ninguno.
 */
/** «nunca reportó» o «su último reporte fue el 03-12-2026». */
export const motivoSinDatos = (ultimoReporte) => {
  if (!ultimoReporte) return "nunca reportó"
  const dia = formatearFecha(ultimoReporte, "")
  if (!dia) return "no envió datos en el período"
  return `no envió datos en el período (su último reporte fue el ${dia})`
}

export const buildDailySummaryModel = ({
  resumenes = [],
  sinDatos = [],
  desde,
  hasta,
  assets = [],
} = {}) => {
  const dias = diasDelPeriodo(desde, hasta)
  const indiceDeDia = new Map(dias.map((dia, i) => [dia.key, i]))
  const nombrePorId = new Map(
    (assets || []).map((a) => [String(a?.id ?? a?.deviceId ?? ""), a]),
  )

  /* Agrupa las filas del servidor por vehiculo. */
  const porVehiculo = new Map()

  for (const f of resumenes) {
    const id = String(f.device_id ?? f.deviceId ?? "")
    const fecha = soloFecha(f.fecha)
    const i = indiceDeDia.get(fecha)
    // Una fila fuera del periodo pedido se ignora en silencio: puede
    // venir del dia en curso cuando el periodo termina ayer.
    if (i === undefined) continue

    let v = porVehiculo.get(id)
    if (!v) {
      const activo = nombrePorId.get(id)
      v = {
        deviceId: id,
        label: f.vehiculo || activo?.name || activo?.nombre || activo?.label || `Equipo ${id}`,
        patente: f.patente || activo?.patente || activo?.plate || "",
        dias: dias.map(vacio),
      }
      porVehiculo.set(id, v)
    }
    v.dias[i] = deFila(f, dias[i])
  }

  /*
   * LOS CONSULTADOS QUE NO MANDARON NADA EN EL PERIODO (23-12-2026): sin fila
   * en el servidor no aparecian, aunque el encabezado los contara. Entran con
   * todos sus dias sin reporte y con el motivo, y caen en «Sin recorrido».
   */
  for (const f of sinDatos || []) {
    const id = String(f.device_id ?? f.deviceId ?? "")
    if (!id || porVehiculo.has(id)) continue
    const activo = nombrePorId.get(id)
    porVehiculo.set(id, {
      deviceId: id,
      label: f.vehiculo || activo?.name || activo?.nombre || activo?.label || `Equipo ${id}`,
      patente: f.patente || "",
      dias: dias.map(vacio),
      motivoSinDatos: motivoSinDatos(f.ultimoReporte),
    })
  }

  const filas = Array.from(porVehiculo.values()).map((v) => {
    const kmPorDia = v.dias.map((d) => d.km)
    const totalKm = kmPorDia.reduce((s, km) => s + km, 0)
    const diasConMovimiento = v.dias.filter((d) => d.estado === DIA_CON_MOVIMIENTO)
    const diasReportados = v.dias.filter((d) => d.estado !== DIA_SIN_REPORTE)

    /*
     * El promedio del vehiculo se saca sobre los dias que SE MOVIO, no
     * sobre los dias del periodo: un camion que anduvo dos de treinta no
     * promedia sobre treinta, y si lo hiciera cualquier dia de trabajo
     * normal daria "anomalo".
     */
    const kmMovidos = diasConMovimiento.reduce((s, d) => s + d.km, 0)
    const promedioPropio = diasConMovimiento.length
      ? kmMovidos / diasConMovimiento.length
      : 0

    /*
     * Cada dia se compara contra el promedio de los OTROS dias, no contra
     * uno que lo incluye. Incluirlo hace que el dia suba su propia vara y
     * el contraste se desarme justo donde tiene que servir: con cuatro
     * dias ningun valor puede pasar de 4 veces el promedio, y con dos no
     * puede pasar de 2, asi que un umbral de 3 nunca se alcanzaria.
     *
     * Con un solo dia de movimiento no hay con que comparar y no se
     * declara anomalia: "no se puede juzgar" no es "esta bien".
     */
    const anomalos = diasConMovimiento.filter((d) => {
      const otros = diasConMovimiento.length - 1
      if (otros < 1) return false
      const promedioOtros = (kmMovidos - d.km) / otros

      return (
        promedioOtros > 0 && d.km > promedioOtros * ANOMALO_VECES && d.km > ANOMALO_KM_MIN
      )
    })
    const ignicionPegada = v.dias.filter(
      (d) => d.minutosMotor > IGNICION_PEGADA_MIN && d.km < IGNICION_PEGADA_KM,
    )
    const pegados = new Set(ignicionPegada.map((d) => d.fecha))
    const ralentiProlongado = v.dias.filter(
      (d) => d.minutosRalenti > RALENTI_PROLONGADO_MIN && !pegados.has(d.fecha),
    )

    const minutosMovimiento = v.dias.reduce((s, d) => s + d.minutosMovimiento, 0)
    const minutosMotor = v.dias.reduce((s, d) => s + d.minutosMotor, 0)
    const velMax = v.dias.reduce(
      (mayor, d) => (d.velMax === null ? mayor : Math.max(mayor, d.velMax)),
      0,
    )
    const conDireccion = v.dias.filter((d) => d.estado !== DIA_SIN_REPORTE)

    return {
      deviceId: v.deviceId,
      label: v.label,
      patente: v.patente,
      motivoSinDatos: v.motivoSinDatos || "",
      dias: v.dias,
      kmPerDay: kmPorDia,
      estados: v.dias.map((d) => d.estado),
      totalKm,
      promedioPropio,
      activeDays: diasConMovimiento.length,
      reportedDays: diasReportados.length,
      silentDays: dias.length - diasReportados.length,
      movingMinutes: minutosMovimiento,
      engineMinutes: minutosMotor,
      // Motor puesto sin avanzar: lo que gasta sin recorrer un metro.
      idleMinutes: v.dias.reduce((s, d) => s + d.minutosRalenti, 0),
      maxSpeed: Math.round(velMax),
      averageSpeed: velocidadPromedio(totalKm, minutosMovimiento),
      anomalousDays: anomalos,
      prolongedIdleDays: ralentiProlongado,
      stuckIgnitionDays: ignicionPegada,
      // Primera salida y ultima llegada del periodo, para el encabezado
      // de cada vehiculo en el detalle.
      primeraDireccion: conDireccion[0]?.direccionInicio || null,
      ultimaDireccion: conDireccion[conDireccion.length - 1]?.direccionFin || null,
      tieneDiaParcial: v.dias.some((d) => d.parcial),
    }
  })

  /* El que mas anduvo primero: es lo que se mira antes que nada. */
  filas.sort((a, b) => b.totalKm - a.totalKm || a.label.localeCompare(b.label, "es"))

  const activas = filas.filter((f) => f.totalKm > 0)
  const maximo = activas.reduce((mayor, f) => Math.max(mayor, f.totalKm), 0)
  const totalKm = filas.reduce((s, f) => s + f.totalKm, 0)
  const minutosMovimiento = filas.reduce((s, f) => s + f.movingMinutes, 0)

  const fleetKmPerDay = dias.map((dia, i) => ({
    ...dia,
    km: filas.reduce((s, f) => s + (f.kmPerDay[i] || 0), 0),
    vehiculos: filas.filter((f) => f.estados[i] === DIA_CON_MOVIMIENTO).length,
  }))

  /* Una fila por vehiculo y dia: es lo que lista el BASICO. */
  const detalle = []
  for (const f of filas) {
    for (const d of f.dias) {
      // Los dias sin reporte quedan FUERA del detalle: una pagina de
      // guiones esconde las filas que importan. El calendario si los
      // muestra, con su propio color.
      if (d.estado === DIA_SIN_REPORTE) continue
      detalle.push({
        deviceId: f.deviceId,
        label: f.label,
        patente: f.patente,
        ...d,
      })
    }
  }

  return {
    days: dias,
    rows: filas,
    activeRows: activas.map((f) => ({ ...f, share: maximo > 0 ? f.totalKm / maximo : 0 })),
    idleRows: filas.filter((f) => f.totalKm <= 0),
    detail: detalle,
    fleetKmPerDay,
    attention: {
      // Dia+vehiculo, no vehiculo: lo anomalo es el DIA.
      anomalous: filas.flatMap((f) =>
        f.anomalousDays.map((d) => ({
          ...d,
          deviceId: f.deviceId,
          label: f.label,
          patente: f.patente,
          promedioPropio: f.promedioPropio,
        })),
      ),
      prolongedIdle: filas.flatMap((f) =>
        f.prolongedIdleDays.map((d) => ({
          ...d,
          deviceId: f.deviceId,
          label: f.label,
          patente: f.patente,
        })),
      ),
      stuckIgnition: filas.flatMap((f) =>
        f.stuckIgnitionDays.map((d) => ({
          ...d,
          deviceId: f.deviceId,
          label: f.label,
          patente: f.patente,
        })),
      ),
      silent: filas.filter((f) => f.reportedDays === 0),
      parked: filas.filter((f) => f.reportedDays > 0 && f.totalKm <= 0),
    },
    totals: {
      assets: filas.length,
      moved: activas.length,
      days: dias.length,
      totalKm,
      kmPerDay: dias.length ? totalKm / dias.length : 0,
      averageKm: filas.length ? totalKm / filas.length : 0,
      averageMovedKm: activas.length ? totalKm / activas.length : 0,
      withoutMovement: filas.length - activas.length,
      movingMinutes: minutosMovimiento,
      idleMinutes: filas.reduce((s, f) => s + f.idleMinutes, 0),
      maxSpeed: filas.reduce((mayor, f) => Math.max(mayor, f.maxSpeed), 0),
      averageSpeed: velocidadPromedio(totalKm, minutosMovimiento),
      // Dias-vehiculo sin un solo paquete, sobre el total posible: dice
      // cuanta de la grilla del calendario esta vacia.
      silentDayCells: filas.reduce((s, f) => s + f.silentDays, 0),
      diasParciales: filas.some((f) => f.tieneDiaParcial),
    },
  }
}

/**
 * Las observaciones que el informe escribe solo.
 *
 * Son frases sobre lo que YA esta en el informe, no conclusiones nuevas:
 * quien lo lee tiene que poder verificar cada una mirando las tablas.
 */
export const buildObservations = (model) => {
  const obs = []
  const t = model?.totals
  if (!t) return obs

  if (t.assets === 0) {
    obs.push("No hay vehículos con datos en el período consultado.")
    return obs
  }

  if (t.withoutMovement > 0) {
    const silenciosos = model.attention.silent.length
    const quietos = model.attention.parked.length
    const partes = []
    if (quietos) partes.push(`${quietos} reportó${quietos === 1 ? "" : "aron"} sin moverse`)
    if (silenciosos) partes.push(`${silenciosos} no envió ningún dato`)
    obs.push(
      `${t.withoutMovement} de ${t.assets} vehículos no registraron recorrido: ${partes.join(" y ")}.`,
    )
  }

  if (model.attention.anomalous.length) {
    const n = model.attention.anomalous.length
    obs.push(
      `${n} día${n === 1 ? "" : "s"} con recorrido muy por encima de lo habitual del propio ` +
        `vehículo (más de ${ANOMALO_VECES} veces su promedio y más de ${ANOMALO_KM_MIN} km). ` +
        `Conviene confirmar que corresponden a viajes reales.`,
    )
  }

  if (model.attention.prolongedIdle.length) {
    const n = model.attention.prolongedIdle.length
    const horas = model.attention.prolongedIdle.reduce((s, d) => s + d.minutosRalenti, 0) / 60
    obs.push(
      `${n} día${n === 1 ? "" : "s"} con motor encendido más de ${RALENTI_PROLONGADO_MIN / 60} h ` +
        `sin movimiento, ${horas.toFixed(1)} h en total. Es consumo sin recorrido.`,
    )
  }

  if (model.attention.stuckIgnition.length) {
    const equipos = new Set(model.attention.stuckIgnition.map((d) => d.label))
    obs.push(
      `${equipos.size} equipo${equipos.size === 1 ? " reportó" : "s reportaron"} la ignición encendida ` +
        `más de 20 h en días sin recorrido. No es ralentí: o el sensor está cableado a ` +
        `corriente permanente, o el equipo no va montado en un vehículo con motor. ` +
        `Esos días quedan fuera del ralentí para no falsear la cuenta.`,
    )
  }

  const conSaltos = model.detail.filter((d) => d.saltosDescartados > 0)
  if (conSaltos.length) {
    const total = conSaltos.reduce((s, d) => s + d.saltosDescartados, 0)
    obs.push(
      `Se descartaron ${total} salto${total === 1 ? "" : "s"} de posición imposibles en ` +
        `${conSaltos.length} día${conSaltos.length === 1 ? "" : "s"}, para que un rebote de GPS ` +
        `no sume kilómetros que el vehículo no hizo.`,
    )
  }

  if (t.diasParciales) {
    obs.push(
      "El período incluye el día de hoy, que todavía no cerró: su kilometraje es parcial y " +
        "va a aumentar hasta la medianoche.",
    )
  }

  return obs
}
