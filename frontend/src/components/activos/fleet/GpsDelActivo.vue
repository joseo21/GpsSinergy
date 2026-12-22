<template>
  <!--
    EL GPS DEL VEHICULO (tanda 7). El IMEI ya no se edita como un campo:
    cambiarlo sin fechas pegaba al vehiculo nuevo los paquetes que el equipo
    guardo cuando estaba en otro. Se retira y se instala, con confirmacion, y
    cada cosa queda en el historial de instalaciones y en Auditoria.
  -->
  <div class="flex flex-col gap-1 sm:col-span-2" data-prueba="gps-del-activo">
    <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">GPS instalado</span>

    <template v-if="!sinEquipo">
      <div class="flex flex-wrap items-center gap-2">
        <input
          :value="activo.imei"
          type="text"
          readonly
          title="El IMEI se cambia retirando el GPS e instalando otro"
          class="h-10 min-w-0 flex-1 rounded-lg border border-[#cbd5e1] bg-[#f1f5f9] px-3 text-[12px] font-semibold text-[#172033]"
          data-prueba="activo-imei"
        />
        <button
          v-if="!confirmando"
          type="button"
          class="h-10 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 text-[11px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
          data-prueba="gps-retirar"
          @click="confirmando = true"
        >
          Retirar GPS
        </button>
      </div>
      <div
        v-if="confirmando"
        class="rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-3 py-2 text-[11px] font-semibold leading-[16px] text-[#9a4b00]"
        role="alert"
        data-prueba="gps-confirmar-retiro"
      >
        <p class="m-0">{{ confirmacionDeRetiro(activo) }}</p>
        <div class="mt-2 flex justify-end gap-2">
          <button type="button" class="h-8 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 text-[11px] font-black text-[#102372]" @click="confirmando = false">
            Cancelar
          </button>
          <button
            type="button"
            :disabled="ocupado"
            class="h-8 cursor-pointer rounded-lg bg-[#b42318] px-3 text-[11px] font-black text-white disabled:opacity-60"
            data-prueba="gps-retirar-confirmar"
            @click="retirar"
          >
            {{ ocupado ? "Retirando…" : "Retirar GPS" }}
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <p class="m-0 rounded-lg border border-slate-200 bg-[#f8fafc] px-3 py-2 text-[11px] font-bold text-slate-600" data-prueba="gps-sin-gps">
        {{ textoSinGps(activo) }}. El vehículo conserva su historial; instala un GPS para que vuelva a reportar.
      </p>
      <div class="flex flex-wrap items-start gap-2">
        <input
          v-model="imeiNuevo"
          type="text"
          inputmode="numeric"
          placeholder="IMEI del GPS (15 a 17 dígitos)"
          data-sin-cambios
          class="h-10 min-w-0 flex-1 rounded-lg border border-[#cbd5e1] bg-white px-3 text-[12px] font-semibold text-[#172033] outline-none focus:border-[#FF6600]"
          data-prueba="gps-imei-nuevo"
        />
        <select
          v-model="modeloNuevo"
          data-sin-cambios
          class="h-10 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white px-2 text-[12px] font-black text-[#172033]"
          aria-label="Modelo del GPS"
        >
          <option v-for="m in modelos" :key="m.value" :value="m.value">{{ m.manufacturer }} {{ m.label }}</option>
        </select>
        <button
          type="button"
          :disabled="ocupado || !imeiValido(imeiNuevo)"
          class="h-10 cursor-pointer rounded-lg bg-[#102372] px-3 text-[11px] font-black text-white disabled:cursor-not-allowed disabled:opacity-50"
          data-prueba="gps-instalar"
          @click="instalar"
        >
          {{ ocupado ? "Instalando…" : "Instalar GPS" }}
        </button>
      </div>
      <span v-if="imeiNuevo && !imeiValido(imeiNuevo)" class="text-[10px] font-bold text-red-600">El IMEI son 15 a 17 dígitos.</span>
    </template>

    <span v-if="error" class="text-[10px] font-bold text-red-600" role="alert" data-prueba="gps-error">{{ error }}</span>
  </div>
</template>

<script setup>
import { computed, ref } from "vue"

import { instalarGpsEnActivo, retirarGpsDeActivo } from "../../../services/activos/apiActivosAdapter.js"
import { confirmacionDeRetiro, imeiValido, sinGps, textoSinGps } from "../../../utils/activos/gpsDelActivo.js"

const props = defineProps({
  activo: { type: Object, required: true },
  modelos: { type: Array, default: () => [] },
})
const emit = defineEmits(["actualizado"])

const confirmando = ref(false)
const ocupado = ref(false)
const error = ref("")
const imeiNuevo = ref("")
const modeloNuevo = ref(props.modelos[0]?.value || "")
const sinEquipo = computed(() => sinGps(props.activo) || !props.activo.imei)

const retirar = async () => {
  ocupado.value = true
  error.value = ""
  try {
    emit("actualizado", await retirarGpsDeActivo(props.activo.id))
    confirmando.value = false
  } catch (e) {
    error.value = e?.message || "No se pudo retirar el GPS."
  } finally {
    ocupado.value = false
  }
}

const instalar = async () => {
  ocupado.value = true
  error.value = ""
  try {
    emit("actualizado", await instalarGpsEnActivo(props.activo.id, { imei: imeiNuevo.value, modelo: modeloNuevo.value }))
    imeiNuevo.value = ""
  } catch (e) {
    error.value = e?.message || "No se pudo instalar el GPS."
  } finally {
    ocupado.value = false
  }
}
</script>
