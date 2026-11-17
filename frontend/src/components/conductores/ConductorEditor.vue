<template>
  <!--
    EL EDITOR DE CONDUCTORES (paquete 8, 12-11-2026), con tres modos que
    son TRES ACTOS distintos:

      alta      la persona y su licencia
      editar    solo los datos de la persona: la licencia no se edita
      renovar   solo la licencia nueva; la actual queda en el historial

    Espera la respuesta de la API (`guardar` es una funcion que devuelve
    una promesa): si la API rechaza, se queda abierto con el motivo. Y
    cerrar con algo escrito pregunta.
  -->
  <Teleport to="body">
    <!--
      Desde el 13-11-2026 con sus ventanas del commit 8257b44:
      «Registrar renovacion» (la de referencia, 800 px, con la franja del
      conductor) y «Agregar conductor» con su bloque «Avisos de
      vencimiento». Lo que no tiene backend --las fotos, el comprobante,
      las observaciones de la renovacion, los canales y la anticipacion por
      conductor-- va como el lo muestra, deshabilitado con «Integración
      pendiente». Un `<dialog>` nativo, como el suyo.
    -->
    <dialog
      ref="dialogo"
      class="driver-dialog"
      :class="modo === 'renovar' ? 'driver-reference-dialog driver-renew-dialog' : 'driver-create-dialog'"
      aria-labelledby="conductor-editor-titulo"
      data-prueba="conductor-editor"
      @cancel.prevent="cerrar"
    >
      <header>
        <SvgIcon v-if="modo === 'renovar'" name="maintenance-calendar" class="driver-reference-heading-icon" />
        <div>
          <h2 id="conductor-editor-titulo">{{ TITULOS[modo] }}</h2>
          <p>{{ subtitulo }}</p>
        </div>
        <button type="button" title="Cerrar" aria-label="Cerrar" :disabled="guardando" @click="cerrar">
          <SvgIcon name="close" />
        </button>
      </header>

      <div v-if="modo === 'renovar' && conductor" class="driver-reference-summary">
        <SvgIcon name="user" />
        <div><strong>{{ conductor.nombre }}</strong><small>RUT: {{ conductor.rut }}</small></div>
        <div>
          <small>Licencia actual: <strong>{{ conductor.licencia?.clases?.join(", ") }}</strong></small>
          <small>Vencimiento: {{ conductor.licencia ? formatearDia(conductor.licencia.vence) : "Sin fecha" }}</small>
        </div>
        <span class="driver-state" :class="claveDeDiseno(estadoVisible(conductor))">{{ ESTADOS[estadoVisible(conductor)].rotulo }}</span>
      </div>

      <form novalidate @submit.prevent="enviar">
        <div class="driver-dialog-body">
          <p v-if="errorDeApi" role="alert" class="driver-error" data-prueba="conductor-error">{{ errorDeApi }}</p>

          <!-- REGISTRAR RENOVACION -->
          <div v-if="modo === 'renovar'" class="driver-reference-form">
            <label>
              <span>Fecha de renovación (opcional)</span>
              <input v-model="b.otorgada" type="date" :max="hoy" />
              <span v-if="mostrar('otorgada')" class="error">{{ errores.otorgada }}</span>
            </label>
            <label>
              <span>Nueva fecha de vencimiento <span class="driver-required">*</span></span>
              <input v-model="b.vence" type="date" :min="conductor?.licencia?.vence" data-prueba="conductor-vence" />
              <span v-if="mostrar('vence')" class="error">{{ errores.vence }}</span>
            </label>
            <div class="driver-reference-class">
              <span>Clase de licencia <span class="driver-required">*</span></span>
              <details class="driver-class-select">
                <summary data-prueba="conductor-clases-abrir">{{ b.clases.join(", ") || "Seleccionar clase" }}</summary>
                <div class="driver-class-grid" role="group" aria-label="Clases de licencia" data-prueba="conductor-clases">
                  <label v-for="c in CLASES" :key="c.clave" class="driver-class" :class="{ checked: b.clases.includes(c.clave) }" :title="c.nota" :data-prueba="`clase-${c.clave}`">
                    <input v-model="b.clases" type="checkbox" :value="c.clave" /><span>{{ c.clave }}</span>
                  </label>
                </div>
              </details>
              <span v-if="mostrar('clases')" class="error">{{ errores.clases }}</span>
            </div>
            <section class="driver-renewal-photos" aria-labelledby="renovacion-fotos-titulo">
              <h3 id="renovacion-fotos-titulo">Fotografías de la nueva licencia <span class="integracion">Integración pendiente</span></h3>
              <div class="driver-renewal-photo-grid">
                <div v-for="lado in LADOS" :key="lado" class="driver-renewal-photo-field">
                  <label class="driver-renewal-photo-label">
                    <span class="driver-receipt-upload driver-renewal-photo-upload deshabilitado" aria-disabled="true">
                      <SvgIcon name="reporte" />
                      <strong>{{ lado }}</strong><small>JPG, PNG o WebP (máx. 5 MB)</small>
                      <span class="driver-upload-command"><SvgIcon name="upload" />Subir fotografía</span>
                    </span>
                  </label>
                </div>
              </div>
            </section>
            <details class="driver-renewal-additional">
              <summary>Información adicional (opcional)</summary>
              <label class="driver-renewal-receipt">
                <span>Comprobante adicional (opcional) <span class="integracion">Integración pendiente</span></span>
                <span class="driver-receipt-upload driver-receipt-upload-bar deshabilitado" aria-disabled="true">
                  <SvgIcon name="reporte" /><span class="driver-receipt-copy">PDF, JPG o PNG (máx. 5 MB)</span><span class="driver-upload-command">Adjuntar archivo</span>
                </span>
              </label>
              <label>Número de licencia (opcional)<input v-model="b.numero" /></label>
              <label>Municipalidad (opcional)<input v-model="b.municipalidad" /></label>
              <label class="driver-reference-notes">
                <span>Observaciones (opcional) <span class="integracion">Integración pendiente</span></span>
                <textarea rows="3" disabled placeholder="Ej: Renovación realizada en Dirección de Tránsito..." />
              </label>
            </details>
            <p v-if="conductor?.licencia" class="driver-note">
              La actual ({{ conductor.licencia.clases.join(", ") }}, vence el {{ formatearDia(conductor.licencia.vence) }}) queda en el historial. La nueva tiene que vencer después.
            </p>
          </div>

          <!-- AGREGAR CONDUCTOR / EDITAR DATOS -->
          <template v-else>
            <div class="driver-editor-sections" :class="{ 'driver-renewal-sections': modo === 'editar' }">
              <section class="driver-editor-section">
                <div class="driver-section-heading">
                  <SvgIcon name="user" />
                  <div>
                    <h3>Información personal</h3>
                    <p>Datos básicos del conductor.</p>
                  </div>
                </div>
                <div class="driver-personal-fields">
                  <label>
                    Nombre completo
                    <input v-model="b.nombre" maxlength="100" placeholder="Ej: Juan Pérez González" data-prueba="conductor-nombre" />
                    <span v-if="mostrar('nombre')" class="error">{{ errores.nombre }}</span>
                  </label>
                  <label v-if="modo === 'alta'">
                    RUT
                    <input v-model="b.rut" maxlength="12" placeholder="Ej: 12.345.678-9" data-prueba="conductor-rut" @blur="formatear" />
                    <span v-if="mostrar('rut')" class="error">{{ errores.rut }}</span>
                  </label>
                  <label>
                    Teléfono (opcional)
                    <input v-model="b.telefono" type="tel" maxlength="30" placeholder="Ej: +56 9 1234 5678" data-prueba="conductor-telefono" />
                  </label>
                  <label class="ancho">
                    Correo (opcional)
                    <input v-model="b.email" inputmode="email" placeholder="Ej: nombre@empresa.cl" />
                    <span v-if="mostrar('email')" class="error">{{ errores.email }}</span>
                  </label>
                  <label class="ancho">
                    Notas (opcional)
                    <textarea v-model="b.notas" rows="2" />
                  </label>
                </div>
                <p v-if="modo === 'editar'" class="driver-note">
                  La licencia no se edita: el vencimiento y las clases cambian con «Renovar licencia», que deja la actual en el historial.
                </p>
              </section>

              <section v-if="modo === 'alta'" class="driver-editor-section">
                <div class="driver-section-heading">
                  <SvgIcon name="reporte" />
                  <div>
                    <h3>Licencia de conducir</h3>
                    <p>Información de la licencia del conductor.</p>
                  </div>
                </div>
                <label>
                  Fecha de vencimiento
                  <input v-model="b.vence" type="date" data-prueba="conductor-vence" />
                  <span v-if="mostrar('vence')" class="error">{{ errores.vence }}</span>
                </label>
                <fieldset class="driver-license-classes">
                  <legend>Clases de licencia</legend>
                  <div class="driver-class-grid" role="group" aria-label="Clases de licencia" data-prueba="conductor-clases">
                    <label v-for="c in CLASES" :key="c.clave" class="driver-class" :class="{ checked: b.clases.includes(c.clave) }" :title="c.nota" :data-prueba="`clase-${c.clave}`">
                      <input v-model="b.clases" type="checkbox" :value="c.clave" /><span>{{ c.clave }}</span>
                    </label>
                  </div>
                  <span v-if="mostrar('clases')" class="error">{{ errores.clases }}</span>
                </fieldset>
                <div class="driver-form-grid">
                  <label>
                    Otorgada (opcional)
                    <input v-model="b.otorgada" type="date" />
                    <span v-if="mostrar('otorgada')" class="error">{{ errores.otorgada }}</span>
                  </label>
                  <label>Número (opcional)<input v-model="b.numero" /></label>
                  <label>Municipalidad (opcional)<input v-model="b.municipalidad" /></label>
                </div>
              </section>
            </div>

            <AvisosDeVencimiento :por-vencer-dias="porVencerDias" />

            <section v-if="modo === 'alta'" class="driver-editor-section driver-document-section">
              <div class="driver-section-heading">
                <SvgIcon name="support-attachment" />
                <div>
                  <h3>Documentos (opcional) <span class="integracion">Integración pendiente</span></h3>
                  <p>Las imágenes de la licencia todavía no se pueden guardar.</p>
                </div>
              </div>
              <div class="driver-form-grid">
                <label v-for="lado in LADOS" :key="lado">Licencia ({{ lado.toLowerCase() }})<input type="file" disabled /></label>
              </div>
            </section>
          </template>
        </div>

        <footer>
          <button type="button" :disabled="guardando" @click="cerrar">{{ desdeFicha ? "Volver a licencia" : "Cancelar" }}</button>
          <button type="submit" class="primary" :disabled="guardando" data-prueba="conductor-guardar">
            {{ guardando ? "Guardando..." : BOTONES[modo] }}
          </button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, ref } from "vue"

import SvgIcon from "../icons/SvgIcon.vue"
import AvisosDeVencimiento from "./AvisosDeVencimiento.vue"
import { formatearRut } from "../../utils/companies/rut.js"
import {
  CLASES,
  ESTADOS,
  borradorDe,
  borradorDeRenovacion,
  borradorVacio,
  cambiosDeDatos,
  claveDeDiseno,
  cuerpoDeAlta,
  cuerpoDeRenovacion,
  erroresDeBorrador,
  erroresDeRenovacion,
  estadoVisible,
} from "../../utils/conductores/conductores.js"
import { formatearDia, partesEnChile } from "../../utils/formatoHora.js"

const props = defineProps({
  modo: { type: String, required: true, validator: (m) => ["alta", "editar", "renovar"].includes(m) },
  conductor: { type: Object, default: null },
  companyId: { type: String, default: "" },
  // Abierto desde la ficha: cancelar dice «Volver a licencia», como el suyo.
  desdeFicha: { type: Boolean, default: false },
  porVencerDias: { type: Number, default: 30 },
  // Recibe el cuerpo y devuelve una promesa: el editor espera la respuesta.
  guardar: { type: Function, required: true },
})
const emit = defineEmits(["cerrar"])

// Sus titulos y sus botones (`titles` del diseño).
const TITULOS = { alta: "Agregar conductor", editar: "Editar datos del conductor", renovar: "Registrar renovación" }
const BOTONES = { alta: "Guardar conductor", editar: "Guardar cambios", renovar: "Guardar renovación" }
const LADOS = ["Frente", "Reverso"]
// El tope de la fecha de renovacion es HOY EN CHILE, no en el navegador.
const hoyEnChile = partesEnChile(new Date())
const hoy = `${hoyEnChile.year}-${hoyEnChile.month}-${hoyEnChile.day}`

const dialogo = ref(null)
onMounted(() => dialogo.value?.showModal?.())

const inicial = () =>
  props.modo === "alta"
    ? borradorVacio()
    : props.modo === "editar"
      ? borradorDe(props.conductor)
      : borradorDeRenovacion(props.conductor)
const b = ref(inicial())
const original = JSON.stringify(b.value)

const subtitulo = computed(() =>
  props.modo === "alta"
    ? "La persona y su licencia vigente. Las clases y el vencimiento después se cambian renovando."
    : props.modo === "editar"
      ? props.conductor?.nombre
      : "Actualiza la información de la licencia de conducir.",
)

const errores = computed(() =>
  props.modo === "renovar"
    ? erroresDeRenovacion(b.value, props.conductor?.licencia?.vence)
    : erroresDeBorrador(b.value, { alta: props.modo === "alta" }),
)
const intentado = ref(false)
const mostrar = (campo) => intentado.value && errores.value[campo]

const guardando = ref(false)
const errorDeApi = ref("")

const formatear = () => {
  b.value.rut = formatearRut(b.value.rut)
}

const enviar = async () => {
  intentado.value = true
  errorDeApi.value = ""
  if (Object.keys(errores.value).length) return

  let cuerpo
  if (props.modo === "alta") cuerpo = cuerpoDeAlta(b.value, props.companyId)
  else if (props.modo === "renovar") cuerpo = cuerpoDeRenovacion(b.value)
  else {
    cuerpo = cambiosDeDatos(b.value, props.conductor)
    if (!Object.keys(cuerpo).length) return emit("cerrar")
  }

  guardando.value = true
  try {
    await props.guardar(cuerpo)
    emit("cerrar")
  } catch (e) {
    errorDeApi.value = e?.message || "No se pudo guardar"
  } finally {
    guardando.value = false
  }
}

const cerrar = () => {
  if (guardando.value) return
  if (JSON.stringify(b.value) !== original && !window.confirm("Hay cambios sin guardar. ¿Cerrar y descartarlos?")) return
  emit("cerrar")
}

defineExpose({ cerrar })
</script>

<style scoped>
/* El estilo es el suyo, en `assets/styles/conductores-sebastian.css`; aca
   solo lo nuestro: los errores por campo y la marca de lo que espera
   integracion, con la misma forma que la de sus avisos. */
.error {
  color: #b91c1c;
  font-size: 12px;
  font-weight: 700;
}
.integracion {
  margin-left: 8px;
  padding: 3px 8px;
  border-radius: 5px;
  background: #e8eeff;
  color: #63748e;
  font-size: 11px;
  font-weight: 400;
}
/* Correo y notas son nuestros: van a todo el ancho, debajo de sus tres
   campos, para no estirar la fila de dos columnas. */
.ancho {
  grid-column: 1 / -1;
}
.deshabilitado {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>
