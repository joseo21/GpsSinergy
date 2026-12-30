import assert from "node:assert/strict"
import test from "node:test"

import {
  getContainingGeofence,
  getGeofenceLocationLabelForAsset,
  withGeofenceLocationAddress,
} from "./geofenceMembershipUtils.js"

test("geofence membership returns the GEOFENCE name, not the group (30-12-2026)", () => {
  const asset = {
    id: "asset-1",
    lat: -33.4489,
    lng: -70.6693,
    direccion: "Direccion real",
  }
  const geofences = [
    {
      id: "peaje-1",
      name: "Peaje Alameda norte",
      groupName: "PEAJE",
      type: "circle",
      center: {
        lat: -33.4489,
        lng: -70.6693,
      },
      radius: 120,
    },
  ]

  assert.equal(getGeofenceLocationLabelForAsset(asset, geofences), "Peaje Alameda norte")
  assert.equal(getContainingGeofence(asset, geofences)?.id, "peaje-1")

  const resolvedAsset = withGeofenceLocationAddress(asset, geofences)

  assert.equal(resolvedAsset.address, "Peaje Alameda norte")
  assert.equal(resolvedAsset.direccion, "Peaje Alameda norte")
  assert.equal(resolvedAsset.lastPosition, "Peaje Alameda norte")
  assert.equal(resolvedAsset.geofenceName, "Peaje Alameda norte")
  assert.equal(resolvedAsset.geofenceGroupName, "PEAJE")
})

test("geofence membership can keep the original address when address replacement is disabled", () => {
  const asset = {
    id: "asset-1",
    lat: -33.4489,
    lng: -70.6693,
    address: "Direccion real",
    direccion: "Direccion real",
    lastPosition: "Direccion real",
  }
  const geofences = [
    {
      id: "peaje-1",
      name: "Peaje Alameda norte",
      groupName: "PEAJE",
      type: "circle",
      center: {
        lat: -33.4489,
        lng: -70.6693,
      },
      radius: 120,
    },
  ]

  const resolvedAsset = withGeofenceLocationAddress(asset, geofences, {
    replaceAddress: false,
  })

  assert.equal(getGeofenceLocationLabelForAsset(asset, geofences, { enabled: false }), "")
  assert.equal(resolvedAsset.address, "Direccion real")
  assert.equal(resolvedAsset.direccion, "Direccion real")
  assert.equal(resolvedAsset.lastPosition, "Direccion real")
  assert.equal(resolvedAsset.geofenceLocationLabel, "Peaje Alameda norte")
})

test("geofence membership falls back to the geofence name when no group exists", () => {
  const asset = {
    id: "asset-1",
    lat: -33.45,
    lng: -70.67,
  }
  const geofences = [
    {
      id: "zone-1",
      name: "Base Santiago",
      type: "polygon",
      coordinates: [
        { lat: -33.451, lng: -70.671 },
        { lat: -33.451, lng: -70.669 },
        { lat: -33.449, lng: -70.669 },
        { lat: -33.449, lng: -70.671 },
      ],
    },
  ]

  assert.equal(getGeofenceLocationLabelForAsset(asset, geofences), "Base Santiago")
})

test("geofence membership preserves the original asset when it is outside all geofences", () => {
  const asset = {
    id: "asset-1",
    lat: -33.48,
    lng: -70.7,
    direccion: "Direccion real",
  }
  const geofences = [
    {
      id: "peaje-1",
      name: "Peaje Alameda norte",
      groupName: "PEAJE",
      type: "circle",
      center: {
        lat: -33.4489,
        lng: -70.6693,
      },
      radius: 120,
    },
  ]

  assert.equal(getGeofenceLocationLabelForAsset(asset, geofences), "")
  assert.equal(withGeofenceLocationAddress(asset, geofences), asset)
})

test("lugarConGeocerca: dentro, la geocerca arriba y la direccion debajo; fuera, solo la direccion", async () => {
  const { lugarConGeocerca } = await import("./geofenceMembershipUtils.js")
  assert.deepEqual(lugarConGeocerca("Av. Alemania 0671", "Oficina Sinergy"), { principal: "Oficina Sinergy", secundaria: "Av. Alemania 0671" })
  assert.deepEqual(lugarConGeocerca("Av. Alemania 0671", ""), { principal: "Av. Alemania 0671", secundaria: "" })
})
