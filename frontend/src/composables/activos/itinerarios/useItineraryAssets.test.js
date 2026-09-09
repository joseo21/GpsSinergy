import assert from "node:assert/strict"
import test from "node:test"
import { reactive, ref } from "vue"

import { useItineraryAssets } from "./useItineraryAssets.js"

const normalizeText = (value) => {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
}

const montar = (activos) => {
  return useItineraryAssets({
    props: reactive({ activos }),
    searchTerm: ref(""),
    formError: ref(""),
    normalizeText,
  })
}

/**
 * Antes, una lista vacia caia en `mockItineraryAssets`: el panel mostraba
 * vehiculos de demo como si fueran flota del cliente. Sin activos no hay
 * activos.
 */
test("sin activos la lista queda vacia, no cae en datos de demo", () => {
  const { normalizedAssets } = montar([])

  assert.deepEqual(normalizedAssets.value, [])
})

/**
 * El otro lado del mismo problema: a cada activo real se le mezclaba
 * encima el de demo que calzara por id, patente o IMEI, rellenando
 * posicion, odometro y hora del ultimo reporte. Un equipo sin reportar
 * aparecia ubicado y con kilometraje.
 */
test("un activo sin telemetria no se rellena con datos inventados", () => {
  const { normalizedAssets } = montar([
    {
      id: "asset-real-001",
      imei: "863719067621293",
      patente: "PRUEBA-01",
      vehiculo: "Camioneta Padre Las Casas",
      estado: "offline",
    },
  ])

  const [activo] = normalizedAssets.value

  assert.equal(activo.id, "asset-real-001")
  assert.equal(activo.patente, "PRUEBA-01")
  assert.equal(activo.estado, "offline")
  assert.equal(activo.lat, undefined)
  assert.equal(activo.lng, undefined)
  assert.equal(activo.odometer, undefined)
  assert.equal(activo.timestamp, undefined)
  assert.equal(activo.speed, 0)
})

/**
 * La lista normalizada es corta a proposito, pero la tabla de itinerarios
 * lee variables del equipo que no estan en ella. Por eso se conserva el
 * activo original debajo de los campos normalizados.
 */
test("se conservan los campos del activo original", () => {
  const { normalizedAssets } = montar([
    {
      id: "asset-1",
      patente: "TEST-01",
      "io:external_voltage": 27.4,
      canRpm: 2150,
      assetTagIds: ["3"],
      mapIcon: "vehicle-truck",
    },
  ])

  const [activo] = normalizedAssets.value

  assert.equal(activo["io:external_voltage"], 27.4)
  assert.equal(activo.canRpm, 2150)
  assert.deepEqual(activo.assetTagIds, ["3"])
  assert.equal(activo.mapIcon, "vehicle-truck")
})

test("la telemetria real si se normaliza", () => {
  const { normalizedAssets } = montar([
    {
      id: "asset-1",
      patente: "TEST-01",
      latitude: -33.45,
      longitude: -70.66,
      velocidad: "42 km/h",
      conductor: "Ana Torres",
      lastReport: "2026-09-09T12:00:00.000Z",
    },
  ])

  const [activo] = normalizedAssets.value

  assert.equal(activo.lat, -33.45)
  assert.equal(activo.lng, -70.66)
  assert.equal(activo.speed, 42)
  assert.equal(activo.velocidad_kmh, 42)
  assert.equal(activo.conductor, "Ana Torres")
  assert.equal(activo.timestamp, "2026-09-09T12:00:00.000Z")
})

test("un activo sin conductor ni estado usa los textos por defecto", () => {
  const { normalizedAssets } = montar([{ id: "asset-1", patente: "TEST-01" }])

  const [activo] = normalizedAssets.value

  assert.equal(activo.conductor, "Sin conductor")
  assert.equal(activo.deviceId, "Sin dispositivo")
  assert.equal(activo.estado, "offline")
})

test("el buscador filtra por nombre, patente, equipo y conductor", () => {
  const { filteredAssets } = useItineraryAssets({
    props: reactive({
      activos: [
        { id: "a1", patente: "AAAA-11", vehiculo: "Camion norte", conductor: "Ana" },
        { id: "a2", patente: "BBBB-22", vehiculo: "Furgon sur", conductor: "Luis" },
      ],
    }),
    searchTerm: ref("furgon"),
    formError: ref(""),
    normalizeText,
  })

  assert.equal(filteredAssets.value.length, 1)
  assert.equal(filteredAssets.value[0].patente, "BBBB-22")
})

/**
 * El watcher corre con `immediate`, asi que al abrir el panel ya queda
 * seleccionado el primer activo: sin esto la vista arrancaria sin nada
 * que graficar.
 */
test("al montar queda seleccionado el primer activo", () => {
  const { selectedAssetIds } = montar([
    { id: "a1", patente: "AAAA-11" },
    { id: "a2", patente: "BBBB-22" },
  ])

  assert.deepEqual(selectedAssetIds.value, ["a1"])
})

test("seleccionar y deseleccionar no deja repetidos", () => {
  const { selectedAssetIds, toggleAsset, isAssetSelected, clearSelectedAssets } = montar([
    { id: "a1", patente: "AAAA-11" },
    { id: "a2", patente: "BBBB-22" },
  ])

  toggleAsset({ id: "a1" }) // saca el que quedo puesto al montar
  toggleAsset({ id: "a2" })
  toggleAsset({ id: "a2" })
  toggleAsset({ id: "a2" })

  assert.deepEqual(selectedAssetIds.value, ["a2"])
  assert.equal(isAssetSelected("a2"), true)
  assert.equal(isAssetSelected("a1"), false)

  clearSelectedAssets()

  assert.deepEqual(selectedAssetIds.value, [])
})

test("sin activos no queda ninguna seleccion pendiente", () => {
  const { selectedAssetIds } = montar([])

  assert.deepEqual(selectedAssetIds.value, [])
})
