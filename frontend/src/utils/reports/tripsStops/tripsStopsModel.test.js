import test from "node:test"
import assert from "node:assert/strict"

import {
  buildTripsStopsModel,
  buildTripsStopsObservations,
  textoDeTramo,
} from "./tripsStopsModel.js"
import { bordeDeTramo } from "../../activos/viajesDelServidor.js"

const VEHICULOS = [{ deviceId: "1", vehiculo: "AAAA11" }, { deviceId: "2", vehiculo: "BBBB22" }]
const det = (equipo, ini, fin, extra = {}) => ({
  tipo: "detencion", equipoId: equipo, inicio: ini, fin, inicioLocal: ini.slice(0, 19),
  finLocal: fin.slice(0, 19), duracionS: (Date.parse(fin) - Date.parse(ini)) / 1000,
  posicion: { inicio: { lat: -38.7, lng: -72.6 } }, motorS: 0, sinReportarS: 0, deducida: false,
  maniobras: 0, viene: false, sigue: false, fuente: "nocturno", ...extra,
})
const via = (equipo, ini, fin, km, extra = {}) => ({
  tipo: "viaje", equipoId: equipo, inicio: ini, fin, inicioLocal: ini.slice(0, 19),
  finLocal: fin.slice(0, 19), duracionS: (Date.parse(fin) - Date.parse(ini)) / 1000, kmGps: km,
  velMax: 80, viene: false, sigue: false, fuente: "nocturno", ...extra,
})
const RESP = {
  desde: "2026-10-26", hasta: "2026-10-27", vehiculos: VEHICULOS, minDetencionS: 600, corteM: 300,
  tramos: [
    det("1", "2026-10-26T08:00:00", "2026-10-26T09:00:00", { motorS: 2400, direccion: "Bodega Norte" }),
    via("1", "2026-10-26T09:00:00", "2026-10-26T10:00:00", 50),
    det("1", "2026-10-26T10:00:00", "2026-10-26T10:40:00", { deducida: true, sinReportarS: 2400 }),
    det("2", "2026-10-26T08:00:00", "2026-10-27T08:00:00", { direccion: "Bodega Norte", viene: true, sigue: true }),
  ],
  // Las cuentas por dia las pone el servidor (`viajes.por_dia`).
  resumen: [{ equipoId: "1", fecha: "2026-10-26", segundosEnMarcha: 3600, segundosDetenido: 6000,
              puntos: 300, viajes: 1, km: 50, detenciones: 2, deducidas: 1, motorS: 2400 },
            { equipoId: "2", fecha: "2026-10-26", segundosEnMarcha: 0, segundosDetenido: 57600,
              puntos: 50, viajes: 0, km: 0, detenciones: 1, deducidas: 0, motorS: 0 }],
  // Las sumas, los lugares y las detenciones largas los pone `viajes.Agregador`.
  porVehiculo: [
    { equipoId: "1", vehiculo: "AAAA11", viajes: 1, detenciones: 2, km: 50, velMax: 80,
      segundosEnMarcha: 3600, segundosDetenido: 6000, motorS: 2400, segundosEnDetenciones: 6000,
      deducidas: 1, sinReportarS: 2400, calculados: 0 },
    { equipoId: "2", vehiculo: "BBBB22", viajes: 0, detenciones: 1, km: 0, velMax: null,
      segundosEnMarcha: 0, segundosDetenido: 57600, motorS: 0, segundosEnDetenciones: 86400,
      deducidas: 0, sinReportarS: 0, calculados: 0 },
  ],
  lugares: { total: 1, lista: [{ lugar: "Bodega Norte", detenciones: 3, vehiculos: 2, segundos: 92400, motorS: 2400 }] },
  puntos: [{ lat: -38.7, lng: -72.6, deducida: false, motor: true }],
  motorLargas: { total: 1, lista: [{ equipoId: "1", vehiculo: "AAAA11", inicioLocal: "2026-10-26T08:00:00",
                                     motorS: 2400, lugar: "Bodega Norte" }] },
  tramosTotal: 4, tramosIncluidos: true, topeTramos: 20000,
}

test("los totales y el subtotal por vehículo salen de los tramos del servidor", () => {
  const m = buildTripsStopsModel(RESP)
  assert.equal(m.totals.viajes, 1)
  assert.equal(m.totals.detenciones, 3)
  assert.equal(m.totals.km, 50)
  assert.equal(m.totals.deducidas, 1)
  const a = m.porVehiculo.find((x) => x.equipoId === "1")
  assert.equal(a.km, 50)
  assert.equal(a.segundosEnMarcha, 3600)
  assert.equal(a.motorS, 2400)
})

test("la detención deducida dice «equipo sin reportar», con su duración", () => {
  assert.equal(textoDeTramo(RESP.tramos[2]), "Detenido · equipo sin reportar 40 min")
  assert.equal(textoDeTramo(RESP.tramos[0]), "Detenido 1 h · motor encendido 40 min")
  assert.equal(bordeDeTramo(RESP.tramos[3]), "desde antes · sigue")
  assert.equal(bordeDeTramo({ ...RESP.tramos[3], enCurso: true }), "en curso")
})

test("los lugares, el mapa y las detenciones largas son los del servidor", () => {
  const m = buildTripsStopsModel(RESP)
  assert.deepEqual(m.dondeSeDetienen, RESP.lugares.lista)
  assert.equal(m.totalLugares, 1)
  assert.deepEqual(m.puntos, RESP.puntos)
  assert.equal(m.totals.motorLargas, 1)
  assert.equal(m.motorLargas[0].vehiculo, "AAAA11")
})

test("sin los tramos --pasaron del tope-- el informe se arma igual con las sumas", () => {
  const m = buildTripsStopsModel({ ...RESP, tramos: [], tramosTotal: 25000, tramosIncluidos: false })
  assert.equal(m.filas.length, 0)
  assert.equal(m.tramosIncluidos, false)
  assert.equal(m.tramosTotal, 25000)
  assert.equal(m.totals.viajes, 1)
  assert.equal(m.totals.km, 50)
  assert.equal(m.porVehiculo.length, 2)
  assert.equal(m.porVehiculo[0].dias.length, 1)
})

test("la presentación sugerida: más de 7 días es «Por vehículo»", async () => {
  const { presentacionSugerida, presentacionSugeridaDeRango } = await import("./tripsStopsModel.js")
  assert.equal(presentacionSugerida("2026-10-01", "2026-10-07"), "resumen")
  assert.equal(presentacionSugerida("2026-10-01", "2026-10-08"), "vehiculo")
  assert.equal(presentacionSugerida("2026-10-01", "2026-10-31"), "vehiculo")
  assert.equal(presentacionSugerida("", ""), "resumen")
  assert.equal(presentacionSugeridaDeRango("previous-day"), "resumen")
  assert.equal(presentacionSugeridaDeRango("last-7-days"), "resumen")
  assert.equal(presentacionSugeridaDeRango("last-30-days"), "vehiculo")
  assert.equal(presentacionSugeridaDeRango("current-month"), "vehiculo")
})

test("los hallazgos: motor, motor largo, vehículo sin viajes y deducidas", () => {
  const h = buildTripsStopsObservations(buildTripsStopsModel(RESP))
  assert.ok(h.some((x) => x.includes("del tiempo detenido fue con el motor encendido")), h.join("\n"))
  assert.ok(h.some((x) => x.startsWith("1 detención tuvo el motor encendido 30 min o más")), h.join("\n"))
  assert.ok(h.includes("1 vehículo no hizo ningún viaje en el período: BBBB22."), h.join("\n"))
  assert.ok(h.some((x) => x.startsWith("1 detención se deduce de un hueco del equipo")), h.join("\n"))
  assert.ok(h.some((x) => x.startsWith("Donde más tiempo pasan detenidos: Bodega Norte")), h.join("\n"))
})

/* ── El Resumen: una fila por vehículo y día ─────────────────────── */

test("el resumen por día suma EXACTAMENTE el subtotal del vehículo", () => {
  const m = buildTripsStopsModel(RESP)
  for (const x of m.porVehiculo) {
    const suma = (k) => x.dias.reduce((s, d) => s + d[k], 0)
    assert.equal(suma("km"), x.km, `${x.vehiculo}: km`)
    assert.equal(suma("viajes"), x.viajes, `${x.vehiculo}: viajes`)
    assert.equal(suma("detenciones"), x.detenciones, `${x.vehiculo}: detenciones`)
    assert.equal(suma("motorS"), x.motorS, `${x.vehiculo}: motor`)
    assert.equal(suma("deducidas"), x.deducidas, `${x.vehiculo}: deducidas`)
    assert.equal(suma("segundosEnMarcha"), x.segundosEnMarcha, `${x.vehiculo}: en marcha`)
    assert.equal(suma("segundosDetenido"), x.segundosDetenido, `${x.vehiculo}: detenido`)
  }
  assert.equal(m.filasDeResumen, m.porVehiculo.reduce((s, x) => s + x.dias.length, 0))
})

test("las filas del resumen son las del servidor, ordenadas por día", () => {
  const m = buildTripsStopsModel({
    ...RESP,
    resumen: [{ equipoId: "1", fecha: "2026-10-27", segundosEnMarcha: 60, segundosDetenido: 100,
                puntos: 5, viajes: 0, km: 2.5, detenciones: 0, deducidas: 0, motorS: 90 },
              ...RESP.resumen],
  })
  const a = m.porVehiculo.find((x) => x.equipoId === "1")
  assert.deepEqual(a.dias.map((d) => [d.fecha, d.viajes, d.km, d.detenciones, d.deducidas, d.motorS]),
                   [["2026-10-26", 1, 50, 2, 1, 2400], ["2026-10-27", 0, 2.5, 0, 0, 90]])
})

test("un día detenido entero, sin tramos que empiecen, tiene su fila y no es «sin reportes»", () => {
  const m = buildTripsStopsModel({
    ...RESP,
    resumen: [...RESP.resumen,
              { equipoId: "2", fecha: "2026-10-27", segundosEnMarcha: 0, segundosDetenido: 28800,
                puntos: 30, fuente: "calculado" }],
  })
  const b = m.porVehiculo.find((x) => x.equipoId === "2")
  const d27 = b.dias.find((d) => d.fecha === "2026-10-27")
  assert.equal(d27.detenciones, 0)
  assert.equal(d27.segundosDetenido, 28800)
  assert.equal(d27.calculado, true)
  assert.equal(d27.sinReportes, false)
})

test("la presentación: resumen por defecto, y las otras dos solo si se piden", async () => {
  const { presentacionValida } = await import("./tripsStopsModel.js")
  assert.equal(presentacionValida(undefined), "resumen")
  assert.equal(presentacionValida("cualquiera"), "resumen")
  assert.equal(presentacionValida("detalle"), "detalle")
  assert.equal(presentacionValida("vehiculo"), "vehiculo")
})

test("las páginas estimadas: la muestra de producción da lo que midió el PDF", async () => {
  const { paginasEstimadas, PAGINAS_LARGO } = await import("./tripsStopsModel.js")
  // 26 al 29-10-2026: 3.168 tramos de 92 vehiculos, 109 paginas medidas.
  const p = paginasEstimadas({ tramos: 3168, vehiculos: 92, filasDeResumen: 92 * 4 })
  assert.ok(p.detalle >= 100 && p.detalle <= 120, `detalle ${p.detalle}`)
  assert.ok(p.resumen < PAGINAS_LARGO / 2, `resumen ${p.resumen}`)
  assert.equal(paginasEstimadas({}).detalle, 1)
  assert.equal(paginasEstimadas({ vehiculos: 92 }).vehiculo, 4)
})

test("un día sin reportes se marca y no se confunde con un día quieto", () => {
  const m = buildTripsStopsModel({
    ...RESP,
    resumen: [...RESP.resumen,
              { equipoId: "1", fecha: "2026-10-27", segundosEnMarcha: 0, segundosDetenido: 0, puntos: 0 },
              { equipoId: "2", fecha: "2026-10-27", segundosEnMarcha: 0, segundosDetenido: 86400, puntos: 70 }],
  })
  const a = m.porVehiculo.find((x) => x.equipoId === "1").dias.find((d) => d.fecha === "2026-10-27")
  const b = m.porVehiculo.find((x) => x.equipoId === "2").dias.find((d) => d.fecha === "2026-10-27")
  assert.equal(a.sinReportes, true)
  assert.equal(b.sinReportes, false)
})

test("un día sin puntos que empieza una detención del equipo callado sigue siendo «sin reportes»", () => {
  const m = buildTripsStopsModel({
    ...RESP,
    resumen: [{ equipoId: "1", fecha: "2026-10-25", segundosEnMarcha: 0, segundosDetenido: 0, puntos: 0,
                viajes: 0, detenciones: 1, deducidas: 0, km: 0, motorS: 0 }, ...RESP.resumen],
  })
  const d = m.porVehiculo.find((x) => x.equipoId === "1").dias[0]
  assert.equal(d.sinReportes, true)
  assert.equal(d.detenciones, 1)
})

test("el aviso de largo: el detalle de un mes avisa, y las otras dos dicen por qué convienen", async () => {
  const { avisoDeLargoDeViajes } = await import("./tripsStopsModel.js")
  // El mes de octubre de la flota, medido el 30-10-2026: 20.638 estimados.
  const mes = { tramos: 20638, vehiculos: 102, filasDeResumen: 2958 }
  assert.match(avisoDeLargoDeViajes(mes, "detalle"),
               /^El detalle va a salir muy largo: unos 20\.638 tramos, unas 6\d\d páginas\. El resumen son unas 10\d páginas, y por vehículo unas 4 páginas\.$/)
  assert.match(avisoDeLargoDeViajes(mes, "resumen"), /^Resumen: unas 10\d páginas \(el detalle serían 6\d\d\)\.$/)
  assert.match(avisoDeLargoDeViajes(mes, "vehiculo"), /^Por vehículo: unas 4 páginas \(el detalle serían 6\d\d\)\.$/)
  // Con el tope del servidor, el detalle que no entra se dice ANTES.
  assert.match(avisoDeLargoDeViajes({ ...mes, topeTramos: 20000 }, "detalle"),
               /^El detalle no entra: son unos 20\.638 tramos y el tope es de 20\.000\./)
  const chico = { tramos: 5, vehiculos: 2, filasDeResumen: 4 }
  assert.equal(avisoDeLargoDeViajes(chico, "detalle"), "Unos 5 tramos, una página.")
  assert.equal(avisoDeLargoDeViajes(chico, "resumen"), "")
  // Una API vieja, sin `tramos`: no se inventa un largo.
  assert.equal(avisoDeLargoDeViajes({ vehiculos: 2 }, "detalle"), "")
})
