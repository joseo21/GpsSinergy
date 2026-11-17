<template>
  <!--
    LA FICHA DE UN CONDUCTOR (paquete 8): la licencia actual y el
    historial de las anteriores, con las acciones que su permiso deja.
    Una accion que la API rechazaria NO SE MUESTRA.

    DESDE EL 13-11-2026 SON SUS DOS VENTANAS del commit 8257b44: «Licencia
    actual» (800 px, cabecera compacta) e «Historial de renovaciones», con
    la franja del conductor y una tabla de renovaciones. Es un `<dialog>`
    nativo, como el suyo: Esc lo cierra y el fondo lo pone el navegador.
  -->
  <Teleport to="body">
    <dialog
      ref="dialogo"
      class="driver-dialog driver-reference-dialog driver-current-dialog"
      :class="{ 'driver-renew-history-dialog': seccion === 'historial' }"
      aria-labelledby="conductor-titulo"
      data-prueba="conductor-detalle"
      @cancel.prevent="$emit('cerrar')"
    >
      <header>
        <SvgIcon name="reporte" class="driver-reference-heading-icon" />
        <div>
          <h2 id="conductor-titulo">{{ seccion === "historial" ? "Historial de renovaciones" : "Licencia actual" }}</h2>
          <p>{{ seccion === "historial" ? "Registro de renovaciones de la licencia de conducir." : conductor.nombre }}</p>
        </div>
        <button type="button" title="Cerrar" aria-label="Cerrar" data-prueba="conductor-detalle-cerrar" @click="$emit('cerrar')">
          <SvgIcon name="close" />
        </button>
      </header>

      <div v-if="seccion === 'historial'" class="driver-reference-summary">
        <SvgIcon name="user" />
        <div><strong>{{ conductor.nombre }}</strong><small>RUT: {{ conductor.rut }}</small></div>
        <div>
          <small>Licencia actual: <strong>{{ conductor.licencia?.clases?.join(", ") || "Sin licencia" }}</strong></small>
          <small>Vencimiento: {{ conductor.licencia ? formatearDia(conductor.licencia.vence) : "Sin fecha" }}</small>
        </div>
        <span class="driver-state" :class="claveDeDiseno(estado)">{{ ESTADOS[estado].rotulo }}</span>
      </div>

      <div class="driver-dialog-body">
        <LicenciaActual
          v-if="seccion === 'actual'"
          :conductor="conductor"
          :por-vencer-dias="porVencerDias"
          :puede-editar="puedeEditar"
          :puede-dar-de-baja="puedeDarDeBaja"
          :cambiando-estado="cambiandoEstado"
          :error-de-estado="errorDeEstado"
          @historial="seccion = 'historial'"
          @editar="$emit('editar', conductor)"
          @renovar="$emit('renovar', conductor)"
          @alternar-baja="$emit('alternar-baja', conductor)"
        />
        <template v-else>
          <h3 class="driver-history-title">Historial de renovaciones ({{ renovaciones.length }})</h3>
          <p v-if="!renovaciones.length" data-prueba="conductor-historial">Sin renovaciones registradas.</p>
          <div v-else class="driver-history-table-wrap">
            <table class="driver-history-table" data-prueba="conductor-historial">
              <thead>
                <tr><th>Renovación</th><th>Clase</th><th>Vencimiento</th><th>Registrado por</th><th>Documentos</th></tr>
              </thead>
              <tbody>
                <tr v-for="r in renovaciones" :key="r.licencia.id">
                  <td>{{ formatearDia(r.licencia.otorgada || String(r.licencia.creadaEn || "").slice(0, 10)) }}</td>
                  <td>{{ r.licencia.clases.join(", ") }}</td>
                  <td>{{ formatearDia(r.licencia.vence) }}</td>
                  <td>{{ r.licencia.creadaPor || "Sin dato" }}</td>
                  <td>
                    <div class="driver-license-history-actions">
                      <span class="driver-history-no-photos">Sin fotos registradas</span>
                    </div>
                    <small v-if="r.anterior">Licencia anterior: {{ r.anterior.clases.join(", ") }}</small>
                    <small v-if="r.anterior">Vencía el {{ formatearDia(r.anterior.vence) }}</small>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>

      <footer>
        <button v-if="seccion === 'historial'" type="button" data-prueba="conductor-seccion-actual" @click="seccion = 'actual'">Volver a licencia</button>
        <button type="button" @click="$emit('cerrar')">Cerrar</button>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, ref } from "vue"

import SvgIcon from "../icons/SvgIcon.vue"
import LicenciaActual from "./LicenciaActual.vue"
import { ESTADOS, claveDeDiseno, estadoVisible, renovacionesDe } from "../../utils/conductores/conductores.js"
import { formatearDia } from "../../utils/formatoHora.js"

const props = defineProps({
  conductor: { type: Object, required: true },
  seccionInicial: { type: String, default: "actual" },
  porVencerDias: { type: Number, default: 30 },
  puedeEditar: { type: Boolean, default: false },
  puedeDarDeBaja: { type: Boolean, default: false },
  cambiandoEstado: { type: Boolean, default: false },
  errorDeEstado: { type: String, default: "" },
})
defineEmits(["cerrar", "editar", "renovar", "alternar-baja"])

const dialogo = ref(null)
onMounted(() => dialogo.value?.showModal?.())

const seccion = ref(props.seccionInicial === "historial" ? "historial" : "actual")
const estado = computed(() => estadoVisible(props.conductor))
const renovaciones = computed(() => renovacionesDe(props.conductor))
</script>
