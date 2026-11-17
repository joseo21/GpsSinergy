<template>
  <!--
    LA FICHA «LICENCIA ACTUAL», copiada de `DriverCurrentLicense.vue` del
    diseño de Sebastián (commit 8257b44, 13-11-2026), con nuestros datos.

    Lo que no tiene backend se muestra como lo muestra el, y deshabilitado
    con «Integración pendiente» (decision del usuario, 13-11-2026): el
    SEGUIMIENTO de la renovacion y las FOTOGRAFIAS. Nada de eso finge un
    estado: «Sin gestionar» seria afirmar algo que nadie registro.

    La anticipacion del aviso es la de la PLATAFORMA (`porVencerDias`, que
    manda la API): por conductor no se puede configurar todavia.
  -->
  <section class="current-license" aria-label="Licencia actual">
    <div class="license-identity">
      <span>RUT <strong>{{ conductor.rut }}</strong></span>
      <span>Clase <strong>{{ conductor.licencia?.clases?.join(", ") || "Sin licencia" }}</strong></span>
      <span class="license-status" :class="clave">{{ ESTADOS[estado].rotulo }}</span>
    </div>
    <dl class="license-dates">
      <div>
        <dt>Fecha de vencimiento</dt>
        <dd>{{ conductor.licencia ? formatearDia(conductor.licencia.vence) : "Sin fecha" }}</dd>
      </div>
      <div>
        <dt>{{ resumen.rotulo }}</dt>
        <dd :class="{ overdue: estado === 'vencida' }">{{ resumen.valor }}</dd>
      </div>
      <div>
        <dt>Anticipación del aviso</dt>
        <dd>{{ porVencerDias }} días</dd>
        <small class="nota">La define la plataforma</small>
      </div>
    </dl>
    <div class="license-contact">
      <span>Teléfono</span>
      <a v-if="conductor.telefono" :href="'tel:' + conductor.telefono.replace(/[^+0-9]/g, '')">{{ conductor.telefono }}</a>
      <strong v-else>No registrado</strong>
    </div>
    <div class="license-contact">
      <span>Correo</span>
      <strong>{{ conductor.email || "No registrado" }}</strong>
    </div>
    <div v-if="conductor.licencia && (conductor.licencia.numero || conductor.licencia.otorgada || conductor.licencia.municipalidad)" class="license-contact">
      <span>Licencia</span>
      <strong>{{ datosDeLicencia }}</strong>
    </div>
    <div v-if="conductor.notas" class="license-contact">
      <span>Notas</span>
      <strong class="whitespace-pre-line">{{ conductor.notas }}</strong>
    </div>
    <section class="license-followup" data-prueba="conductor-seguimiento">
      <div>
        <h3>Seguimiento de renovación</h3>
        <strong class="pendiente">Integración pendiente</strong>
        <small>El seguimiento todavía no se guarda en la plataforma.</small>
      </div>
      <button type="button" disabled title="Integración pendiente">
        <SvgIcon :name="puedeEditar ? 'pencil' : 'maintenance-time'" />{{ puedeEditar ? "Actualizar seguimiento" : "Ver seguimiento" }}
      </button>
    </section>
    <section class="license-documents">
      <h3>Fotografías de la licencia actual <span class="integracion">Integración pendiente</span></h3>
      <div class="license-photo-grid">
        <div v-for="lado in LADOS" :key="lado" class="license-photo empty">
          <SvgIcon name="reporte" /><strong>{{ lado }}</strong><small>Foto pendiente</small>
        </div>
      </div>
    </section>
    <div class="license-actions">
      <button type="button" data-prueba="conductor-seccion-historial" @click="$emit('historial')">
        <SvgIcon name="maintenance-time" />Historial
      </button>
      <button v-if="puedeEditar" type="button" data-prueba="conductor-editar" @click="$emit('editar')">
        <SvgIcon name="pencil" />Editar datos
      </button>
      <button
        v-if="puedeDarDeBaja"
        type="button"
        :class="conductor.activo ? 'peligro' : 'reactivar'"
        :disabled="cambiandoEstado"
        data-prueba="conductor-baja"
        @click="$emit('alternar-baja')"
      >
        {{ conductor.activo ? "Dar de baja" : "Reactivar" }}
      </button>
      <button
        v-if="puedeEditar && conductor.activo && conductor.licencia"
        type="button"
        class="primary"
        data-prueba="conductor-renovar"
        @click="$emit('renovar')"
      >
        <SvgIcon name="maintenance-calendar" />Renovar licencia
      </button>
    </div>
    <p v-if="errorDeEstado" class="error" data-prueba="conductor-baja-error">{{ errorDeEstado }}</p>
  </section>
</template>

<script setup>
import { computed } from "vue"

import SvgIcon from "../icons/SvgIcon.vue"
import { ESTADOS, claveDeDiseno, estadoVisible } from "../../utils/conductores/conductores.js"
import { formatearDia } from "../../utils/formatoHora.js"

const props = defineProps({
  conductor: { type: Object, required: true },
  porVencerDias: { type: Number, default: 30 },
  puedeEditar: { type: Boolean, default: false },
  puedeDarDeBaja: { type: Boolean, default: false },
  cambiandoEstado: { type: Boolean, default: false },
  errorDeEstado: { type: String, default: "" },
})
defineEmits(["historial", "editar", "renovar", "alternar-baja"])

const LADOS = ["Frente", "Reverso"]
const datosDeLicencia = computed(() => {
  const l = props.conductor.licencia || {}
  return [l.numero && `N° ${l.numero}`, l.otorgada && `otorgada el ${formatearDia(l.otorgada)}`, l.municipalidad]
    .filter(Boolean)
    .join(" · ")
})
const estado = computed(() => estadoVisible(props.conductor))
const clave = computed(() => claveDeDiseno(estado.value))

// Su `selectedExpirySummary`: «Vence en 12 días», «Venció hace 3 días».
const resumen = computed(() => {
  const dias = props.conductor.diasParaVencer
  if (!props.conductor.licencia || dias === null || dias === undefined) return { rotulo: "Vigencia", valor: "Sin fecha" }
  if (dias === 0) return { rotulo: "Vencimiento", valor: "Hoy" }
  const n = Math.abs(dias)
  return { rotulo: dias < 0 ? "Venció hace" : "Vence en", valor: `${n} ${n === 1 ? "día" : "días"}` }
})
</script>

<style scoped>
/* Copiado de `DriverCurrentLicense.vue` del diseño. */
.current-license { color: #102372; font-size: 13px; min-width: 0; }
.license-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 20px; padding-bottom: 16px; }
.license-identity strong { margin-left: 8px; }
.license-status { margin-left: auto; padding: 5px 9px; border-radius: 4px; font-size: 12px; font-weight: 700; background: #eef2f7; }
.license-status.expired { color: #c22236; background: #fff0f2; }
.license-status.soon { color: #a35400; background: #fff3df; }
.license-status.valid { color: #008263; background: #dff6ed; }
.license-dates { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin: 0; padding: 16px; border-radius: 6px; background: #f0f4fa; }
dt { color: #52658c; margin-bottom: 8px; font-size: 12px; }
dd { margin: 0; font-size: 16px; font-weight: 700; overflow-wrap: anywhere; }
.overdue { color: #c22236; }
.license-contact { display: flex; gap: 16px; padding: 14px 0; border-bottom: 1px solid #d8e0eb; }
.license-contact span { color: #52658c; min-width: 70px; }
.license-contact a { color: inherit; }
.license-followup { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 0; border-bottom: 1px solid #d8e0eb; }
h3 { font-size: 13px; margin: 0 0 10px; font-weight: inherit; }
.license-followup small { display: block; color: #63748e; margin-top: 5px; }
.license-documents { padding: 16px 0; }
.license-photo-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.license-photo { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 120px; padding: 10px; border: 1px solid #cfd9e8; border-radius: 5px; background: #f3f7fc; color: inherit; }
.license-photo small { color: #63748e; font-size: 11px; }
.license-photo :deep(svg) { width: 24px; height: 24px; }
.license-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; padding-top: 12px; border-top: 1px solid #d8e0eb; }
button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 12px; min-height: 36px; border: 1px solid #cfd9e8; border-radius: 5px; background: #fff; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: 0.55; }
button :deep(svg) { width: 16px; height: 16px; }
button.primary { background: #102f83; border-color: #102f83; color: #fff; }
button.peligro { color: #c22236; }
button.reactivar { color: #008263; }
button:focus-visible { outline: 2px solid #2967db; outline-offset: 2px; }
/* Lo nuestro: la marca de lo que espera integracion, con la de sus avisos. */
.pendiente { color: #63748e; }
.integracion { margin-left: 8px; padding: 3px 8px; border-radius: 5px; background: #e8eeff; color: #63748e; font-size: 11px; font-weight: 400; }
.nota { display: block; margin-top: 4px; color: #63748e; font-size: 11px; }
.error { margin-top: 10px; padding: 10px; border-radius: 4px; background: #fff0f0; color: #b91c1c; }
@media (max-width: 600px) { .license-dates { grid-template-columns: minmax(0, 1fr); } .license-followup { align-items: flex-start; flex-direction: column; } .license-actions button { flex: 1 1 auto; } }
</style>
