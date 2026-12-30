<!--
  EL INTERRUPTOR DE ICONOS Y COLORES POR EMPRESA (30-12-2026, funcion a864202d).
  Apagado por defecto (decision de José). Solo la cuenta de plataforma; cada
  cambio va a Auditoria. Encendido, el formulario de un activo deja elegir su
  icono y el color de la carroceria, y el mapa los dibuja.
-->
<template>
  <article class="advanced-setting iconos-interruptor" data-prueba="iconos-personalizados" aria-labelledby="iconos-titulo">
    <div class="advanced-setting-info">
      <header class="advanced-setting-header">
        <h2 id="iconos-titulo">Íconos y colores por vehículo</h2>
      </header>
      <p class="advanced-description">
        Encendido, al crear o editar un activo se elige su ícono y el color de la carrocería, y el mapa los muestra.
        Apagado, cada vehículo se ve con el ícono de su tipo, como siempre.
      </p>
    </div>
    <label class="iconos-switch">
      <input type="checkbox" role="switch" :checked="activo" :disabled="ocupado || activo === null" data-prueba="iconos-interruptor" @change="cambiar($event.target.checked)" />
      <span>{{ activo === null ? "Cargando…" : activo ? "Encendido" : "Apagado" }}</span>
    </label>
    <p v-if="error" role="alert" class="iconos-error">{{ error }}</p>
    <IconosAVarios v-if="activo" :company-id="companyId" />
  </article>
</template>

<script setup>
import { ref, watch } from "vue"

import { fijarInterruptorDeIconos } from "../../composables/activos/map/assetMarkers/iconosPintados.js"
import IconosAVarios from "./IconosAVarios.vue"
import { pedirAutenticado } from "../../services/auth/apiAuthAdapter.js"

const props = defineProps({ companyId: { type: String, required: true } })
const activo = ref(null)
const ocupado = ref(false)
const error = ref("")
const url = () => `/api/iconos-personalizados?companyId=${encodeURIComponent(props.companyId)}`

watch(() => props.companyId, async () => {
  activo.value = null
  error.value = ""
  try {
    activo.value = Boolean((await pedirAutenticado(url()))?.activo)
  } catch (e) {
    error.value = `No se pudo leer: ${e?.message || e}`
  }
}, { immediate: true })

const cambiar = async (valor) => {
  ocupado.value = true
  error.value = ""
  try {
    const r = await pedirAutenticado(url(), { method: "PUT", body: JSON.stringify({ activo: valor }) })
    activo.value = Boolean(r?.activo)
    fijarInterruptorDeIconos(props.companyId, activo.value)
  } catch (e) {
    error.value = `No se guardó: ${e?.message || e}`
  } finally {
    ocupado.value = false
  }
}
</script>

<style scoped>
.iconos-interruptor h2 { margin: 0; font-size: 15px; line-height: 1.3; font-weight: 750; color: #102372; }
.iconos-interruptor .advanced-description { max-width: 680px; margin: 0 0 6px; font-size: 13px; line-height: 1.45; color: #344465; }
.iconos-switch { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 800; color: #102372; cursor: pointer; }
.iconos-switch input { width: 36px; height: 20px; accent-color: #ff6600; cursor: pointer; }
.iconos-error { grid-column: 1 / -1; margin: 0; font-size: 12px; font-weight: 700; color: #b91c1c; }
</style>
