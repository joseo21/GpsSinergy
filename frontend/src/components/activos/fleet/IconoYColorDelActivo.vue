<!--
  ICONO Y COLOR DEL ACTIVO EN EL MAPA (30-12-2026, funcion a864202d, pedida por
  José). Solo se muestra si la empresa tiene encendido el interruptor
  (Configuracion -> Avanzado, cuenta de plataforma). El color pinta SOLO la
  carroceria (`utils/activos/colorDeCarroceria.js`); ventanas, ruedas, luces y
  contorno quedan como estan. Vista previa en vivo.
-->
<template>
  <div class="flex flex-col gap-2 sm:col-span-2" data-prueba="icono-y-color">
    <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">Ícono y color en el mapa</span>
    <div class="grid gap-3 rounded-lg border border-[#d8dee8] bg-[#f8fafc] p-3 md:grid-cols-[minmax(0,1fr)_120px]">
      <div class="min-w-0 space-y-3">
        <div class="grid grid-cols-4 gap-1.5 sm:grid-cols-8" role="radiogroup" aria-label="Ícono">
          <button
            v-for="op in ICONOS"
            :key="op.clave"
            type="button"
            role="radio"
            :aria-checked="iconoElegido === op.clave"
            class="grid h-12 cursor-pointer place-items-center rounded-lg border bg-white transition"
            :class="iconoElegido === op.clave ? 'border-[#FF6600] ring-2 ring-[#FF6600]/20' : 'border-[#d8dee8] hover:border-[#102372]/40'"
            :title="op.nombre"
            :data-prueba="`icono-${op.clave}`"
            @click="elegirIcono(op.clave)"
          >
            <img :src="op.url" :alt="op.nombre" class="max-h-8 max-w-[38px] object-contain" />
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Color de la carrocería">
          <button
            type="button"
            role="radio"
            :aria-checked="!color"
            class="h-7 cursor-pointer rounded-full border bg-white px-2.5 text-[10px] font-black text-[#102372]"
            :class="!color ? 'border-[#FF6600]' : 'border-[#d8dee8]'"
            data-prueba="color-original"
            @click="$emit('update:colorIcono', '')"
          >
            Original
          </button>
          <button
            v-for="c in PALETA"
            :key="c"
            type="button"
            role="radio"
            :aria-checked="color === c"
            class="h-7 w-7 cursor-pointer rounded-full border-2"
            :class="color === c ? 'border-[#FF6600] ring-2 ring-[#FF6600]/25' : 'border-white shadow-[0_0_0_1px_#cbd5e1]'"
            :style="{ background: c }"
            :title="c"
            :data-prueba="`color-${c.slice(1)}`"
            @click="$emit('update:colorIcono', c)"
          ></button>
          <label class="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-[#d8dee8] bg-white px-2 text-[10px] font-black text-[#102372]" title="Otro color">
            <input
              type="color"
              class="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              :value="color || '#2563eb'"
              data-prueba="color-libre"
              @input="$emit('update:colorIcono', $event.target.value.toLowerCase())"
            />
            Otro
          </label>
        </div>
      </div>
      <div class="grid place-items-center rounded-lg border border-[#d8dee8] bg-white p-2" aria-live="polite">
        <img :src="vista" alt="Vista previa del ícono" class="h-16 w-20 object-contain" data-prueba="icono-vista-previa" />
        <span class="mt-1 text-center text-[10px] font-semibold text-slate-500">{{ color ? color : "Color original" }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import { ASSET_IMAGE_MARKER_ICONS } from "../../../composables/activos/map/assetMarkers/assetMarkerIcons.js"
import { imagenPintada } from "../../../composables/activos/map/assetMarkers/iconosPintados.js"
import { getAssetTypeMapIcon } from "../../../utils/activos/assetTypeOptions.js"
import { PALETA } from "../../../utils/activos/colorDeCarroceria.js"

const props = defineProps({
  assetType: { type: String, default: "" },
  iconoPropio: { type: String, default: "" },
  colorIcono: { type: String, default: "" },
})
const emit = defineEmits(["update:iconoPropio", "update:colorIcono"])

const NOMBRES = { car: "Auto", pickup: "Camioneta", truck: "Camión", bus: "Bus", van: "Furgón", motorcycle: "Moto", machinery: "Maquinaria", trailer: "Remolque" }
const ICONOS = Object.entries(NOMBRES).map(([t, nombre]) => ({ clave: `vehicle-${t}`, nombre, url: ASSET_IMAGE_MARKER_ICONS[`vehicle-${t}`] }))

const delTipo = computed(() => getAssetTypeMapIcon(props.assetType))
const iconoElegido = computed(() => props.iconoPropio || delTipo.value)
const color = computed(() => String(props.colorIcono || "").toLowerCase())

// Elegir el del tipo vuelve a «sin icono propio»: si despues cambia el tipo, cambia el icono.
const elegirIcono = (clave) => emit("update:iconoPropio", clave === delTipo.value ? "" : clave)

const vista = ref("")
watch([iconoElegido, color], async ([clave, c]) => {
  const base = ASSET_IMAGE_MARKER_ICONS[clave] || ASSET_IMAGE_MARKER_ICONS["vehicle-car"]
  vista.value = base
  const pintada = await imagenPintada(clave, base, c)
  if (clave === iconoElegido.value && c === color.value) vista.value = pintada
}, { immediate: true })
</script>
