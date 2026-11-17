import test from "node:test"
import assert from "node:assert/strict"

import {
  MASIVA_DESDE,
  atencionEnPalabras,
  buildRuleEventsModel,
  buildRuleEventsObservations,
  distanciaEnPalabras,
  emparejarCruces,
} from "./ruleEventsModel.js"

/* Los instantes van en UTC y las horas locales, en Chile (UTC-3 en octubre). */
const local = (iso) => {
  const d = new Date(Date.parse(iso) - 3 * 3600 * 1000)
  return d.toISOString().slice(0, 19)
}

const cruce = (cruceTipo, iso, extra = {}) => ({
  deviceId: "142", geofenceId: "34", cruce: cruceTipo, inicio: iso, inicioLocal: local(iso),
  duracionFueraS: null, distanciaEjeM: null, abierto: false, antes: false, ...extra,
})

const alerta = (extra = {}) => ({
  id: String(extra.id ?? Math.random()),
  reglaId: "1", reglaNombre: "exceso 100", tipo: "exceso_velocidad", nivel: "advertencia",
  equipoId: "165", equipo: "SLLT55 - 378", vehiculo: "SLLT55 - 378",
  inicio: "2026-10-26T15:46:59+00:00", fin: "2026-10-26T15:53:01+00:00", duracionS: 362,
  detalle: { vel_max: 112, limite_kmh: 100, limite_origen: "propio", gravedad: "moderado" },
  estado: "cerrada", historica: false, fuente: "alerta", motivo: null,
  atenciones: [{ accion: "real", autor: "jose", cuandoLocal: "2026-10-28T09:00:00", nota: "" }],
  posicion: { inicio: { lat: -38.2, lng: -72.3 }, fin: null },
  primeraAtencionS: 3600,
  ...extra,
  inicioLocal: local(extra.inicio || "2026-10-26T15:46:59+00:00"),
  finLocal: local(extra.fin || "2026-10-26T15:53:01+00:00"),
})

const PERIODO = { desde: "2026-10-26", hasta: "2026-10-28",
                  desdeTs: "2026-10-26T03:00:00+00:00", hastaTs: "2026-10-29T03:00:00+00:00" }

test("la visita empareja la entrada con la salida siguiente", () => {
  const v = emparejarCruces([
    cruce("entrada", "2026-10-27T12:21:00+00:00"),
    cruce("salida", "2026-10-28T15:50:00+00:00"),
  ], { ruta: false, ...PERIODO })
  assert.equal(v.length, 1)
  assert.equal(v[0].estado, "completa")
  assert.equal(v[0].segundos, 27 * 3600 + 29 * 60)
})

test("una salida sin entrada no inventa la entrada", () => {
  const v = emparejarCruces([cruce("salida", "2026-10-26T03:23:00+00:00")], { ruta: false, ...PERIODO })
  assert.equal(v[0].estado, "sinApertura")
  assert.equal(v[0].apertura, null)
  assert.equal(v[0].segundos, null)
})

test("si el cruce anterior al periodo fue una entrada, ya estaba dentro y se recorta", () => {
  const v = emparejarCruces([
    cruce("entrada", "2026-10-20T10:00:00+00:00", { antes: true }),
    cruce("salida", "2026-10-26T05:00:00+00:00"),
  ], { ruta: false, ...PERIODO })
  assert.equal(v[0].estado, "antesDelInicio")
  // Dos horas DENTRO DEL PERIODO, no seis días.
  assert.equal(v[0].segundosEnPeriodo, 2 * 3600)
})

test("dos entradas seguidas: la primera queda sin salida, no se inventa", () => {
  const v = emparejarCruces([
    cruce("entrada", "2026-10-26T10:00:00+00:00"),
    cruce("entrada", "2026-10-26T12:00:00+00:00"),
    cruce("salida", "2026-10-26T13:00:00+00:00"),
  ], { ruta: false, ...PERIODO })
  assert.deepEqual(v.map((x) => x.estado), ["sinCierre", "completa"])
})

test("la que sigue abierta se mide hasta el cierre del periodo", () => {
  const v = emparejarCruces([cruce("entrada", "2026-10-29T01:13:00+00:00")], { ruta: false, ...PERIODO })
  assert.equal(v[0].estado, "abierta")
  assert.equal(v[0].segundosEnPeriodo, 107 * 60)
})

test("en una ruta abre la SALIDA y cierra la vuelta", () => {
  const v = emparejarCruces([
    cruce("salida", "2026-10-26T10:00:00+00:00", { distanciaEjeM: 5000 }),
    cruce("entrada", "2026-10-26T11:00:00+00:00", { distanciaEjeM: 5000 }),
  ], { ruta: true, ...PERIODO })
  assert.equal(v[0].estado, "completa")
  assert.equal(v[0].segundos, 3600)
})

test("la distancia que tocó el tope se escribe «más de 5 km», no «5 km»", () => {
  assert.equal(distanciaEnPalabras(5000, 5000), "a más de 5 km del eje")
  assert.equal(distanciaEnPalabras(1240, 5000), "a 1.240 m del eje")
  assert.equal(distanciaEnPalabras(null), "")
})

test("dos eventos que se pisan se marcan y el tiempo se cuenta una vez", () => {
  const model = buildRuleEventsModel({
    ...PERIODO,
    reglas: [{ id: "1", nombre: "exceso 100", tipo: "exceso_velocidad" }],
    eventos: [
      alerta({ id: "a", inicio: "2026-10-26T15:46:59+00:00", fin: "2026-10-26T15:53:01+00:00",
               duracionS: 362 }),
      alerta({ id: "b", inicio: "2026-10-26T15:51:00+00:00", fin: "2026-10-26T15:53:01+00:00",
               duracionS: 121 }),
    ],
  })
  assert.equal(model.totals.superpuestas, 1)
  assert.equal(model.filas.find((f) => f.id === "b").superpuesta, true)
  assert.equal(model.porVehiculo[0].segundos, 362)
})

test("el nombre de HOY agrupa la regla aunque la alerta guarde el viejo", () => {
  const model = buildRuleEventsModel({
    ...PERIODO,
    reglas: [{ id: "1", nombre: "exceso 100", tipo: "exceso_velocidad" }],
    eventos: [alerta({ id: "a", reglaNombre: "exceso 50" }), alerta({ id: "b",
      inicio: "2026-10-27T15:00:00+00:00", fin: "2026-10-27T15:05:00+00:00" })],
  })
  assert.deepEqual([...new Set(model.filas.map((f) => f.regla))], ["exceso 100"])
})

test("una visita entra si su entrada es una alerta, aunque la salida no lo sea", () => {
  const entrada = alerta({
    id: "g1", reglaId: "34", tipo: "geocerca", equipoId: "142", vehiculo: "HWFY29",
    inicio: "2026-10-27T12:21:00+00:00", fin: "2026-10-27T12:21:00+00:00", duracionS: 0,
    detalle: { cruce: "entrada", geofence_id: 34, geofence_nombre: "PUERTO MONTT" },
    geofenceId: "34",
  })
  const model = buildRuleEventsModel({
    ...PERIODO,
    reglas: [{ id: "34", nombre: "geocerca", tipo: "geocerca" }],
    geocercas: [{ id: "34", nombre: "PUERTO MONTT", tipo: "circle" }],
    eventos: [entrada],
    cruces: [cruce("entrada", "2026-10-27T12:21:00+00:00"),
             cruce("salida", "2026-10-28T15:50:00+00:00")],
  })
  assert.equal(model.filas.length, 1)
  const v = model.filas[0]
  assert.equal(v.esVisita, true)
  assert.equal(v.detalleTexto, "Visita: entró y salió")
  assert.equal(v.finLocal, "2026-10-28T12:50:00")
  assert.equal(model.totals.visitas, 1)
  assert.equal(model.porGeocerca[0].segundos, 27 * 3600 + 29 * 60)
})

test("una calculada dice que la regla no avisaba, y no cuenta como atendida", () => {
  const c = alerta({ id: "c1", fuente: "calculada", motivo: "inactiva", estado: null, atenciones: [] })
  assert.equal(atencionEnPalabras(c), "La regla no avisaba")
  assert.equal(atencionEnPalabras({ ...c, motivo: "pendiente" }), "Todavía sin pase nocturno")
  const model = buildRuleEventsModel({ ...PERIODO, reglas: [{ id: "1", nombre: "x" }], eventos: [c] })
  assert.equal(model.totals.calculados, 1)
  assert.equal(model.totals.alertas, 0)
  assert.equal(model.totals.pctAtendidas, null)
})

test("la atención dice qué, quién y cuándo, con la nota", () => {
  assert.equal(
    atencionEnPalabras(alerta({ atenciones: [
      { accion: "vista", autor: "ana", cuandoLocal: "2026-10-27T10:00:00", nota: "" },
      { accion: "real", autor: "jose", cuandoLocal: "2026-10-28T09:00:00", nota: "a" }] })),
    "Real · jose · 28-10 «a»")
  assert.equal(atencionEnPalabras(alerta({ atenciones: [] })), "Sin atender")
  assert.equal(atencionEnPalabras(alerta({ fuente: "retroactiva" })), "No se atiende")
})

test("los hallazgos: el nombre engañoso, la falsa alarma revisada de a una, lo abierto y lo calculado", () => {
  const falsas = Array.from({ length: 12 }, (_, i) => alerta({
    id: `f${i}`, inicio: `2026-10-26T1${i % 10}:00:00+00:00`, fin: `2026-10-26T1${i % 10}:00:30+00:00`,
    duracionS: 30, equipoId: String(100 + i), vehiculo: `V${i}`,
    atenciones: [{ accion: "falsa", autor: "jose", cuandoLocal: "2026-10-23T10:00:00", nota: "" }],
  }))
  const ralenti = Array.from({ length: 3 }, (_, i) => alerta({
    id: `r${i}`, reglaId: "67", tipo: "ralenti", fuente: "calculada", motivo: "inactiva",
    estado: null, atenciones: [], inicio: `2026-10-27T1${i}:00:00+00:00`,
    fin: `2026-10-27T1${i}:10:00+00:00`, duracionS: 600, detalle: {},
  }))
  const model = buildRuleEventsModel({
    ...PERIODO,
    reglas: [{ id: "1", nombre: "exceso 100", tipo: "exceso_velocidad", tipoRotulo: "Exceso de velocidad" },
             { id: "67", nombre: "Puerta abierta", tipo: "ralenti", tipoRotulo: "Ralentí" }],
    eventos: [...falsas, ...ralenti],
  })
  const h = buildRuleEventsObservations(model)
  assert.ok(h.some((x) => x.startsWith("«Puerta abierta» es una regla de ralentí: sus 3 eventos no son de puertas")))
  // Doce falsas en doce actos distintos: un juicio caso por caso, y el
  // hallazgo es el de la regla mal calibrada, sin nada de «masiva».
  assert.ok(h.includes("El 100 % de las alertas atendidas de «exceso 100» quedó como falsa alarma."))
  assert.ok(h.some((x) => x.startsWith("3 eventos de «Puerta abierta» son calculados")))
  // Un hallazgo que no se cumple no se escribe.
  assert.ok(!h.some((x) => x.includes("sin atender")))
  assert.ok(!h.some((x) => x.includes("se superpone")))
})

test("la concentración solo se dice cuando es de verdad", () => {
  const muchos = []
  for (let i = 0; i < 10; i += 1) {
    const n = i < 2 ? 20 : 2
    for (let j = 0; j < n; j += 1) {
      muchos.push(alerta({ id: `${i}-${j}`, equipoId: String(i), vehiculo: `V${i}`,
        inicio: `2026-10-26T${String(10 + (j % 10)).padStart(2, "0")}:${String(j).padStart(2, "0")}:00+00:00`,
        fin: `2026-10-26T${String(10 + (j % 10)).padStart(2, "0")}:${String(j).padStart(2, "0")}:10+00:00`,
        duracionS: 10 }))
    }
  }
  const model = buildRuleEventsModel({ ...PERIODO, reglas: [{ id: "1", nombre: "exceso 100",
    tipo: "exceso_velocidad" }], eventos: muchos })
  const h = buildRuleEventsObservations(model)
  assert.ok(h.includes("2 vehículos suman el 71 % de los eventos."))
})

/*
 * EL CASO DEL 23-10-2026: 1.102 alertas marcadas como falsa alarma en un
 * solo acto, y las reales tambien en bloque. El hallazgo tiene que decir
 * que fue masiva, quien, cuando y de cuantas era el acto; la fila, que la
 * atencion fue masiva.
 */
const conAtencion = (i, at) => alerta({
  id: `a${i}`, equipoId: String(100 + (i % 7)), vehiculo: `V${i % 7}`,
  inicio: `2026-10-2${1 + (i % 3)}T1${i % 10}:${String(i % 60).padStart(2, "0")}:00+00:00`,
  fin: `2026-10-2${1 + (i % 3)}T1${i % 10}:${String(i % 60).padStart(2, "0")}:30+00:00`,
  duracionS: 30, atenciones: [at],
})
const BARRIDO = { accion: "falsa", autor: "jose", cuando: "2026-10-23T14:28:40.258571+00:00",
                  cuandoLocal: "2026-10-23T11:28:40", nota: "", enElActo: 1102 }
const REGLA = [{ id: "1", nombre: "exceso 100", tipo: "exceso_velocidad" }]

test("la atención masiva se marca en la fila, y la de a una no", () => {
  assert.equal(atencionEnPalabras(conAtencion(0, BARRIDO)), "Falsa alarma (masiva) · jose · 23-10")
  assert.equal(atencionEnPalabras(conAtencion(0, { ...BARRIDO, enElActo: MASIVA_DESDE - 1 })),
               "Falsa alarma · jose · 23-10")
  // Sin el dato --una respuesta vieja-- es una atencion de a una.
  const { enElActo: _x, ...sinDato } = BARRIDO
  assert.equal(atencionEnPalabras(conAtencion(0, sinDato)), "Falsa alarma · jose · 23-10")
})

test("el hallazgo de la falsa alarma dice que fue un acto masivo, y de quién", () => {
  const eventos = []
  for (let i = 0; i < 40; i += 1) eventos.push(conAtencion(i, BARRIDO))
  for (let i = 40; i < 45; i += 1) {
    eventos.push(conAtencion(i, { accion: "real", autor: "jose", cuando: "2026-10-26T12:33:13+00:00",
                                  cuandoLocal: "2026-10-26T09:33:13", nota: "", enElActo: 116 }))
  }
  const h = buildRuleEventsObservations(buildRuleEventsModel({ ...PERIODO, reglas: REGLA, eventos }))
  assert.ok(h.includes(
    "El 89 % de las alertas atendidas de «exceso 100» quedó como falsa alarma, pero en una " +
    "atención masiva: jose marcó 1.102 alertas a la vez el 23-10-2026 a las 11:28 (40 de esta " +
    "regla en el período). No es un juicio sobre cada alerta. Las 5 reales también se marcaron " +
    "en bloque."), h.join("\n"))
})

test("si algunas falsas se revisaron de a una, el hallazgo lo cuenta", () => {
  const eventos = []
  for (let i = 0; i < 20; i += 1) eventos.push(conAtencion(i, { ...BARRIDO, enElActo: 20 }))
  for (let i = 20; i < 24; i += 1) {
    eventos.push(conAtencion(i, { ...BARRIDO, cuando: `2026-10-24T1${i - 20}:00:00+00:00`,
                                  cuandoLocal: `2026-10-24T0${i - 20}:00:00`, enElActo: 1 }))
  }
  const h = buildRuleEventsObservations(buildRuleEventsModel({ ...PERIODO, reglas: REGLA, eventos }))
  assert.ok(h.includes(
    "El 100 % de las alertas atendidas de «exceso 100» quedó como falsa alarma, pero en una " +
    "atención masiva: jose marcó 20 alertas a la vez el 23-10-2026 a las 11:28. No es un juicio " +
    "sobre cada alerta: solo 4 se revisaron de a una."), h.join("\n"))
})
