<template>
  <!--
    El mismo dibujo que el marcador del mapa.
    Un camion tiene que verse igual en el mapa y en mantenciones: si en
    una pantalla es una silueta azul y en la otra un cuadrado gris con
    una forma generica, son dos vehiculos distintos para quien mira.

    El color NO esta en la imagen -- los PNG del mapa son fijos -- sino
    en la baldosa que la contiene. Asi el mismo dibujo puede decir "al
    dia" o "vencida" sin tener ocho imagenes por estado.
  -->
  <span
    class="relative flex shrink-0 items-center justify-center rounded-xl ring-1 ring-inset"
    :class="[sizeClass, toneClass]"
    :title="label"
  >
    <img :src="src" :alt="label" class="max-h-[64%] w-[72%] object-contain" />
    <slot />
  </span>
</template>

<script setup>
import { computed } from "vue"

import busIconUrl from "../../assets/map/vehicle-blue-bus.png"
import carIconUrl from "../../assets/map/vehicle-blue-car.png"
import machineryIconUrl from "../../assets/map/vehicle-yellow-machinery.png"
import motorcycleIconUrl from "../../assets/map/vehicle-blue-motorcycle.png"
import pickupIconUrl from "../../assets/map/vehicle-blue-pickup.png"
import trailerIconUrl from "../../assets/map/vehicle-blue-trailer.png"
import truckIconUrl from "../../assets/map/vehicle-blue-truck.png"
import vanIconUrl from "../../assets/map/vehicle-blue-van.png"
import { getAssetTypeLabel, getAssetTypeMapIcon } from "../../utils/activos/assetTypeOptions.js"

/* Las mismas claves que `assetMarkerIcons`, sin arrastrar Leaflet. */
const IMAGENES = {
  "vehicle-3d": carIconUrl,
  "vehicle-car": carIconUrl,
  "vehicle-pickup": pickupIconUrl,
  "vehicle-truck": truckIconUrl,
  "vehicle-bus": busIconUrl,
  "vehicle-van": vanIconUrl,
  "vehicle-motorcycle": motorcycleIconUrl,
  "vehicle-machinery": machineryIconUrl,
  "vehicle-trailer": trailerIconUrl,
}

/*
 * Los tonos van del mismo semaforo que el resto del modulo. El anillo
 * interno hace el trabajo del borde sin sumar un pixel de alto.
 */
const TONOS = {
  "al-dia": "bg-emerald-50 ring-emerald-300",
  proxima: "bg-amber-50 ring-amber-300",
  vencida: "bg-rose-50 ring-rose-300",
  "en-taller": "bg-blue-50 ring-blue-300",
  "sin-lectura": "bg-slate-100 ring-slate-300",
  "sin-configurar": "bg-slate-100 ring-slate-200",
  neutral: "bg-slate-100 ring-slate-200",
}

const TAMANOS = {
  sm: "h-9 w-9",
  md: "h-11 w-11",
  lg: "h-14 w-14",
}

const props = defineProps({
  assetType: { type: String, default: "" },
  mapIcon: { type: String, default: "" },
  status: { type: String, default: "neutral" },
  size: { type: String, default: "md" },
})

const clave = computed(() => {
  const propuesta = props.mapIcon || getAssetTypeMapIcon(props.assetType)

  return IMAGENES[propuesta] ? propuesta : getAssetTypeMapIcon(props.assetType)
})

const src = computed(() => IMAGENES[clave.value] || carIconUrl)
const label = computed(() => getAssetTypeLabel(props.assetType || clave.value))
const toneClass = computed(() => TONOS[props.status] || TONOS.neutral)
const sizeClass = computed(() => TAMANOS[props.size] || TAMANOS.md)
</script>
