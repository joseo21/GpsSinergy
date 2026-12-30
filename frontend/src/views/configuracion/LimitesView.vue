<!--
  LÍMITES CON LA PANTALLA DE SEBASTIÁN (19-11-2026).

  Su `ConfigurationLimitsView.vue`: sus dos solapas, su lista de tipos con el
  dibujo de cada uno, su detalle y su pie. Los datos y el guardado son los de
  la pantalla actual --el MISMO `useLimitesDeEmpresa`--, así que lo que llega
  a la API es lo mismo por construcción (`limites_previa.mjs` lo mide).

  Lo que cambió de su archivo, todo con motivo:
    la vista previa del umbral  los cortes REALES de `excesos_velocidad.py`
                                (leve, moderado, grave y dónde se cierra),
                                no «dentro / en el límite / +10» (decisión 2)
    el valor original           el de la plataforma, que manda el servidor
    el precio por litro         el último que se usó (`/api/combustible`), o
                                que todavía no se usó ninguno
    «Restablecer valores»       cada tipo que difiere del valor de la
                                plataforma vuelve a él, en las dos pestañas
                                (consumo desde el 16-12-2026, con la API
                                aceptando `litrosHora: null`); pregunta antes
                                y se aplica al guardar
    los sin tipo                el aviso con los vehículos, como hoy
  Sin la barra de solapas de Configuración: se llega por el menú lateral.
-->
<template>
  <section class="limits-page" aria-label="Límites">
    <div class="limits-workspace">
      <div class="limits-modes" role="tablist" aria-label="Tipo de límite">
        <button
          v-for="p in PESTANAS"
          :id="'tab-' + p.id"
          :key="p.id"
          type="button"
          role="tab"
          :aria-selected="pestana === p.id"
          aria-controls="limits-panel"
          :class="{ active: pestana === p.id }"
          :data-prueba="`limites-pestana-${p.id}`"
          @click="pestana = p.id"
        >
          {{ p.rotulo }}
        </button>
      </div>
      <p v-if="cargando" class="limits-loading">Cargando los límites…</p>
      <p v-else-if="error" class="limits-error" role="alert">{{ error }}</p>
      <div v-else id="limits-panel" role="tabpanel" :aria-labelledby="'tab-' + pestana">
        <div v-if="pestana === 'consumo'" class="limits-price" data-prueba="limites-precio">
          <SvgIcon name="volumen" />
          <span>Precio del combustible por litro</span>
          <div v-if="ultimoPrecio">
            <strong>${{ ultimoPrecio.precioLitro.toLocaleString("es-CL", { maximumFractionDigits: 2 }) }}</strong><span> / litro</span>
          </div>
          <div v-else><strong>—</strong></div>
          <small>{{
            ultimoPrecio
              ? `Para estimar el costo del ralentí. Último precio usado: ${formatearDia(String(ultimoPrecio.registradoEn).slice(0, 10))}. Es el que usan los informes programados; se cambia al pedir un informe.`
              : "Todavía no se usó ningún precio por litro. Hasta que se escriba uno al pedir un informe, los informes muestran los litros estimados y no el costo."
          }}</small>
        </div>
        <div class="limits-editor-layout">
          <nav class="limits-type-list" aria-label="Tipos de vehículo">
            <div class="limits-list-heading">
              <span>Tipos de vehículo</span><span>Vehículos</span><span>{{ pestana === "velocidad" ? "Límite (km/h)" : "Consumo (L/h)" }}</span>
            </div>
            <button
              v-for="fila in filas"
              :key="fila.tipo"
              type="button"
              class="limits-type-option"
              :class="{ selected: actual?.tipo === fila.tipo }"
              :aria-pressed="actual?.tipo === fila.tipo"
              :data-prueba="`limite-tipo-${fila.tipo}`"
              @click="elegir(fila.tipo)"
            >
              <span class="limits-type-name"
                ><img v-if="imagen(fila.tipo)" :src="imagen(fila.tipo)" :class="{ 'limits-bus-image': fila.tipo === 'bus' }" alt="" /><strong
                  >{{ fila.nombre }}<small v-if="fila.sinGuardar" class="limits-unsaved"> · sin guardar</small></strong
                ></span
              >
              <span>{{ cuantos[fila.tipo] || 0 }}</span>
              <span class="limits-list-value"><strong>{{ fila.valor ?? "—" }}</strong><small>{{ unidad }}</small></span>
              <span aria-hidden="true">›</span>
            </button>
          </nav>
          <div v-if="actual" class="limits-detail" data-prueba="limite-detalle">
            <header class="limits-detail-heading">
              <img v-if="imagen(actual.tipo)" :src="imagen(actual.tipo)" :class="{ 'limits-bus-image': actual.tipo === 'bus' }" alt="" />
              <div><h2>{{ actual.nombre }}</h2><p>{{ cuantos[actual.tipo] || 0 }} vehículos</p></div>
            </header>
            <div class="limits-detail-fields">
              <div class="limits-value-field">
                <label for="limits-selected-value">{{
                  pestana === "velocidad" ? "Límite de velocidad (km/h)" : "Consumo con el motor detenido (L/h)"
                }}</label>
                <div class="limits-input-group">
                  <CampoNumero
                    id="limits-selected-value"
                    :decimales="pestana === 'velocidad' ? 0 : 2"
                    :min="pestana === 'velocidad' ? 10 : 0"
                    :max="pestana === 'velocidad' ? 200 : 100"
                    :model-value="valorEnCampo"
                    :placeholder="String(actual.fabrica ?? '')"
                    :disabled="!acciones.limitesEditar"
                    data-prueba="limite-campo"
                    @update:model-value="escribir"
                  /><span>{{ unidad }}</span>
                  <!-- JUNTO AL CAMPO (30-12-2026, limits-1): lo guardado y lo de la
                       plataforma, para comparar sin bajar la vista. -->
                  <span class="limits-references" data-prueba="limite-referencias">
                    <span>{{ pestana === "velocidad" ? "Límite guardado" : "Consumo guardado" }} <b>{{ actual.guardado ?? actual.valorEfectivo ?? "—" }} {{ unidad }}</b></span>
                    <span v-if="pestana === 'velocidad'">Valor de la plataforma <b>{{ actual.fabrica ?? "—" }} {{ unidad }}</b></span>
                    <span v-else>Origen <b>{{ actual.propio ? "la empresa" : "la plataforma" }}</b></span>
                  </span>
                </div>
                <p v-if="errorDelCampo" class="limits-field-error" role="alert">{{ errorDelCampo }}</p>
                <p v-if="!acciones.limitesEditar" class="limits-field-note">Para cambiarlo hace falta poder editar la flota.</p>
              </div>
            </div>
            <!--
              SU VISTA PREVIA, CON LOS CORTES DE VERDAD (decisión 2): los de
              `excesos_velocidad.py` aplicados a este límite, no un ejemplo.
            -->
            <section v-if="pestana === 'velocidad' && bandas" class="limits-threshold-preview" aria-label="Vista previa del umbral" data-prueba="limite-bandas">
              <header><h3>Vista previa del umbral</h3><span>Exceso sobre {{ bandas.limite }} km/h</span></header>
              <!-- CADA GRAVEDAD CON SU NOMBRE Y SU RANGO (30-12-2026, limits-2). -->
              <div class="limits-threshold-track" aria-hidden="true">
                <span>Leve · {{ bandas.limite }}–{{ bandas.moderado - 1 }}</span>
                <span>Moderado · {{ bandas.moderado }}–{{ bandas.grave - 1 }}</span>
                <span>Grave · {{ bandas.grave }}+</span>
              </div>
              <div class="limits-threshold-examples">
                <div><strong>{{ bandas.limite }} <small>km/h</small></strong><span>Leve: lo pasa</span></div>
                <div><strong>{{ bandas.moderado }} <small>km/h</small></strong><span>Moderado</span></div>
                <div><strong>{{ bandas.grave }} <small>km/h</small></strong><span>Grave</span></div>
              </div>
              <p><SvgIcon name="detail-info" />El exceso termina cuando la velocidad baja de {{ bandas.cierra }} km/h. Una regla de alerta puede usar su propio límite; este es el que usa el informe cuando no se escribe otro al pedirlo.</p>
            </section>
            <!-- Sin la caja de resumen (30-12-2026, limits-3): repetia los vehiculos
                 (estan en el titulo) y lo guardado y la plataforma (junto al campo). -->
            <div class="limits-type-explanation">
              <SvgIcon name="detail-info" />
              <div>
                <strong>{{ pestana === "velocidad" ? "Cómo se aplica este límite" : "Cómo se calcula el consumo" }}</strong>
                <p>{{
                  pestana === "velocidad"
                    ? "El límite corresponde a los vehículos del tipo seleccionado. El valor guardado es el que usan los informes; si la empresa no escribió uno, rige el de la plataforma."
                    : "El consumo configurado indica los litros estimados por cada hora con el motor detenido. Los informes utilizan este valor junto al tiempo en ralentí; el costo depende del precio del combustible indicado al generar el informe."
                }}</p>
              </div>
            </div>
          </div>
        </div>
        <!--
          LOS SIN TIPO (se mantiene, decisión del 19-11-2026): un vehículo
          sin tipo cae del informe de excesos en silencio.
        -->
        <div v-if="sinTipo && pestana === 'velocidad'" class="limits-untyped" data-prueba="limites-sin-tipo">
          <p>
            {{ sinTipo }} {{ sinTipo === 1 ? "vehículo no tiene" : "vehículos no tienen" }} tipo asignado. No se
            les puede aplicar ningún límite, así que quedan fuera del informe de excesos.
            <button type="button" @click="mostrandoSinTipo = !mostrandoSinTipo">
              {{ mostrandoSinTipo ? "ocultar" : "ver cuáles son" }}
            </button>
          </p>
          <ul v-if="mostrandoSinTipo">
            <li v-for="v in sinTipoVehiculos" :key="v.deviceId">
              {{ v.vehiculo }}<template v-if="v.patente"> · {{ v.patente }}</template>
            </li>
          </ul>
          <p v-if="mostrandoSinTipo" class="limits-untyped-note">El tipo se elige en la ficha del vehículo, en «Tipo de activo».</p>
        </div>
      </div>
      <footer v-if="acciones.limitesEditar" class="limits-actions">
        <p :class="{ 'limits-error': mensajeEsError }" role="status" data-prueba="limites-mensaje">{{ mensajeDelPie }}</p>
        <button
          class="limits-discard"
          type="button"
          :disabled="!cambios.length || guardando"
          title="Descarta los cambios de ambas pestañas y vuelve a lo último guardado"
          data-prueba="limites-descartar"
          @click="descartar"
        >
          <SvgIcon name="limits-reset" />Descartar cambios
        </button>
        <button
          type="button"
          :disabled="!puedeRestablecer"
          :title="motivoRestablecer"
          data-prueba="limites-restablecer"
          @click="restablecer"
        >
          <SvgIcon name="limits-reset" />Restablecer valores
        </button>
        <button
          type="button"
          class="limits-save"
          :disabled="!cambios.length || hayErrores || guardando"
          data-prueba="limites-guardar"
          @click="guardarTodo"
        >
          <SvgIcon name="limits-save" />{{ guardando ? "Guardando…" : "Guardar cambios" }}
        </button>
      </footer>
    </div>
  </section>
</template>

<script setup>
import CampoNumero from "../../components/ui/CampoNumero.vue"
import { computed, onBeforeUnmount, onMounted } from "vue"
import { onBeforeRouteLeave } from "vue-router"

import SvgIcon from "../../components/icons/SvgIcon.vue"
import { getAssetImageMarkerVariant } from "../../composables/activos/map/assetMarkers/assetMarkerIcons.js"
import { useLimitesDeEmpresa } from "../../composables/configuracion/useLimitesDeEmpresa.js"
import { formatearDia } from "../../utils/formatoHora.js"

const {
  PESTANAS,
  acciones,
  pestana,
  cargando,
  error,
  tipos,
  sinTipo,
  sinTipoVehiculos,
  mostrandoSinTipo,
  ultimoPrecio,
  borradores,
  guardando,
  mensajeEsError,
  unidad,
  cambios,
  hayErrores,
  filas,
  actual,
  elegir,
  valorEnCampo,
  errorDelCampo,
  bandas,
  escribir,
  mensajeDelPie,
  cargar,
  guardarTodo,
  descartar,
} = useLimitesDeEmpresa()

/* Los vehiculos de cada tipo: los cuenta el servidor (`equipos`). */
const cuantos = computed(() => Object.fromEntries(tipos.value.map((t) => [t.asset_type, t.equipos])))
const imagen = (tipo) => getAssetImageMarkerVariant({ assetType: tipo })?.url

/*
 * «RESTABLECER VALORES» (16-12-2026): se activa cuando algun tipo de la
 * pestaña difiere del valor de la plataforma --contando lo escrito y no
 * guardado--, pregunta diciendo cuales y cuantos, y los deja en el borrador
 * vacio («el de la plataforma»): se aplica al guardar, como todo en esta
 * pantalla, y la API lo deja en Auditoria. Hasta esa fecha en consumo iba
 * siempre deshabilitado (la API no mandaba el valor de fabrica) y en
 * velocidad miraba solo lo guardado.
 */
const numeroDe = (v) => (v === "" || v === null || v === undefined ? null : Number(v))
const valorQueQueda = (f) => {
  const escrito = borradores[pestana.value][f.tipo]
  if (escrito === undefined) return numeroDe(f.valorEfectivo)
  return escrito === "" ? numeroDe(f.fabrica) : numeroDe(escrito)
}
const distintosDeFabrica = computed(() =>
  filas.value.filter((f) => f.fabrica !== null && f.fabrica !== undefined && valorQueQueda(f) !== Number(f.fabrica)))
const puedeRestablecer = computed(() =>
  acciones.value?.limitesEditar !== false && !guardando.value && distintosDeFabrica.value.length > 0)
const motivoRestablecer = computed(() =>
  distintosDeFabrica.value.length
    ? `Vuelve ${distintosDeFabrica.value.length} ${distintosDeFabrica.value.length === 1 ? "valor" : "valores"} al de la plataforma. Se aplica al guardar.`
    : "Todos los valores ya son los de la plataforma.")
const restablecer = () => {
  const lista = distintosDeFabrica.value
  if (!lista.length) return
  const fmt = (v) => (v === null ? "—" : Number(v).toLocaleString("es-CL", { maximumFractionDigits: 2 }))
  const detalle = lista.map((f) => `• ${f.nombre}: ${fmt(valorQueQueda(f))} → ${fmt(f.fabrica)} ${unidad.value}`).join("\n")
  const n = lista.length
  if (!window.confirm(`Se restablecerán ${n} ${n === 1 ? "valor" : "valores"} a los de fábrica:\n${detalle}\n\nSe aplica al guardar.`)) return
  for (const f of lista) borradores[pestana.value][f.tipo] = ""
}

/* SALIR CON CAMBIOS AVISA, igual que la pantalla actual. */
const PREGUNTA_SALIR = "Hay límites sin guardar. ¿Salir y descartarlos?"
onBeforeRouteLeave(() => !cambios.value.length || window.confirm(PREGUNTA_SALIR))
const alCerrarLaPestana = (evento) => {
  if (!cambios.value.length) return
  evento.preventDefault()
  evento.returnValue = ""
}
window.addEventListener("beforeunload", alCerrarLaPestana)
onBeforeUnmount(() => window.removeEventListener("beforeunload", alCerrarLaPestana))
onMounted(cargar)
</script>

<style scoped>
.limits-origin, .limits-original { background: #edf2f8; color: #526585; }
.limits-page {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  padding: 12px;
  background: #f5f7fb;
  color: #00165c;
  overflow: auto;
}
.limits-workspace {
  width: 100%;
  min-width: 0;
  padding: 14px;
  border: 1px solid #d5deed;
  border-radius: 8px;
  background: white;
}
.limits-modes {
  display: flex;
  gap: 0;
  margin-bottom: 12px;
  border-bottom: 1px solid #d5deed;
}
.limits-modes button {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 24px;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: #64748b;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}
.limits-modes button.active {
  border-bottom-color: #ff6600;
  color: #102372;
}
.limits-modes button:hover {
  color: #102372;
}
.limits-modes :deep(.svg-icon-wrapper) {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
}
.limits-info {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 14px;
  margin-top: 12px;
  margin-bottom: 0;
  flex-shrink: 0;
  border: 1px solid #cfe2ff;
  border-radius: 8px;
  background: #eef6ff;
  font-size: 14px;
  line-height: 1.5;
}
.limits-info :deep(.svg-icon-wrapper) {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  color: #0072d9;
}
.limits-info p {
  margin: 0;
}
.limits-table-scroll {
  min-width: 0;
  border: 1px solid #e2e9f3;
  border-radius: 8px;
}
.limits-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 14px;
}
.limits-table thead {
  background: #edf2f8;
  color: #4c638c;
  font-size: 12px;
}
.limits-table th,
.limits-table td {
  padding: 6px 16px;
  overflow-wrap: anywhere;
  text-align: left;
}
.limits-table thead th {
  height: 40px;
}
.limits-table th:first-child {
  width: 26%;
}
.limits-table th:nth-child(2) {
  width: 13%;
}
.limits-table th:nth-child(3) {
  width: 23%;
}
.limits-table th:nth-child(4) {
  width: 10%;
}
.limits-table tbody tr {
  height: 46px;
  border-top: 1px solid #e1e7f1;
}
.limits-table td {
  color: #5673a5;
}
.limits-vehicle {
  display: flex;
  align-items: center;
  gap: 14px;
}
.limits-vehicle img {
  width: 54px;
  height: 40px;
  flex-shrink: 0;
  object-fit: contain;
}
.limits-vehicle :deep(.svg-icon-wrapper) {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
}
.limits-page img.limits-bus-image {
  transform: scale(1.4);
  transform-origin: center;
}
.limits-table input {
  width: min(100%, 208px);
  min-width: 0;
  height: 34px;
  padding: 6px 12px;
  border: 1px solid #d2dced;
  border-radius: 8px;
  background: white;
  color: #00165c;
  font: inherit;
  text-align: right;
}
.limits-table input::-webkit-inner-spin-button {
  opacity: 1;
}
button:focus-visible,
input:focus-visible,
a:focus-visible {
  outline: 2px solid #ff6600;
  outline-offset: 2px;
}
.limits-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}
.limits-actions p {
  flex: 1;
  margin: 0;
  color: #50688f;
  font-size: 13px;
}
.limits-actions button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 40px;
  padding: 8px 18px;
  border: 1px solid #bdcbe0;
  border-radius: 8px;
  background: white;
  color: #50617f;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.limits-actions button.limits-save {
  background: #ff6600;
  border-color: #ff6600;
  color: white;
}
button:disabled,
input:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.limits-actions p.limits-error,
.limits-warning {
  color: #c52335;
}
@media (min-width: 901px) and (min-height: 650px) {
  .limits-workspace {
    display: flex;
    flex: 1;
    flex-direction: column;
  }
  #limits-panel {
    display: flex;
    flex: 1;
    flex-direction: column;
  }
  .limits-table-scroll,
  .limits-table,
  .limits-table tbody {
    display: flex;
    flex: 1;
    flex-direction: column;
  }
  .limits-table thead {
    flex-shrink: 0;
  }
  .limits-table tr {
    display: grid;
    grid-template-columns: 26% 13% 23% 10% 28%;
    align-items: center;
  }
  .limits-table tbody tr {
    flex: 1;
    min-height: 46px;
    height: auto;
  }
  .limits-table th:nth-child(n) {
    width: auto;
  }
  .limits-table thead th {
    display: flex;
    align-items: center;
  }
}
@media (max-width: 900px) {
  .limits-page {
    padding: 12px;
  }
  .limits-workspace {
    padding: 12px;
  }
  .limits-modes button {
    font-size: 14px;
    padding: 10px 12px;
    gap: 12px;
  }
  .limits-table {
    font-size: 12px;
  }
  .limits-table th,
  .limits-table td {
    padding: 6px 8px;
  }
  .limits-vehicle {
    gap: 6px;
  }
  .limits-actions {
    flex-wrap: wrap;
  }
  .limits-actions p {
    flex-basis: 100%;
  }
}
@media (max-width: 500px) {
  .limits-vehicle img {
    width: 44px;
    height: 34px;
  }
  .limits-table thead {
    font-size: 10px;
  }
  .limits-table th,
  .limits-table td {
    padding: 6px 3px;
  }
  .limits-vehicle {
    flex-direction: column;
    align-items: flex-start;
  }
  .limits-table input {
    padding: 4px;
  }
  .limits-modes {
    grid-template-columns: 1fr;
    margin-bottom: 14px;
  }
  .limits-modes button {
    min-height: 50px;
  }
  .limits-info {
    padding: 12px;
    gap: 10px;
    font-size: 13px;
  }
  .limits-actions button {
    flex: 1;
    padding: 10px;
    font-size: 12px;
  }
}

.limits-price {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  flex-shrink: 0;
  margin: 0 0 12px;
  padding: 10px 12px;
  border: 1px solid #e2e9f3;
  border-radius: 6px;
  background: #f8fafc;
  color: #526585;
  font-size: 12px;
  line-height: 1.5;
}
.limits-price > span { font-weight: 600; }
.limits-price strong { color: #102372; font-size: 16px; font-weight: 800; }
.limits-price small { flex: 1 1 340px; color: #64748b; font-size: 12px; }

.limits-editor-layout { display: grid; grid-template-columns: minmax(320px, 35%) minmax(0, 1fr); gap: 18px; flex: 1; }
.limits-type-list { min-width: 0; background: #f6f8fb; padding: 8px; border-radius: 6px; display: flex; flex-direction: column; }
.limits-list-heading, .limits-type-option { display: grid; grid-template-columns: minmax(0, 1fr) 65px 65px 12px; gap: 8px; align-items: center; }
.limits-list-heading { padding: 12px 10px; color: #526585; font-size: 12px; }
.limits-type-option { flex: 1; width: 100%; min-height: 64px; border: 1px solid transparent; border-bottom-color: #e2e9f3; padding: 10px; background: white; color: #00165c; text-align: left; cursor: pointer; font: inherit; font-size: 13px; }
.limits-type-option.selected { border-color: #cfe2ff; border-left: 4px solid #1682ff; background: #eaf3ff; border-radius: 5px; }
.limits-type-name { display: flex; align-items: center; gap: 12px; min-width: 0; overflow-wrap: anywhere; }
.limits-type-name img { width: 66px; height: 46px; object-fit: contain; }
.limits-list-value strong { font-size: 18px; }
.limits-list-value small { display: block; color: #526585; margin-top: 3px; font-size: 11px; }
.limits-detail { min-width: 0; padding: 20px; border: 1px solid #d8dee8; border-radius: 6px; background: white; }
.limits-detail-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; margin-bottom: 24px; }
.limits-detail-heading > img { width: 110px; height: 80px; object-fit: contain; }
.limits-detail-heading > div { flex: 1; }
.limits-detail h2 { margin: 0; font-size: 20px; font-weight: 750; }
.limits-detail-heading p { margin: 8px 0 0; color: #526585; font-size: 13px; }
.limits-detail-fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 24px 0; border-top: 1px solid #e2e9f3; }
.limits-value-field label { display: block; margin-bottom: 8px; font-size: 13px; font-weight: 600; }
.limits-input-group { display: flex; align-items: center; gap: 14px; }
.limits-input-group input { width: 100%; max-width: 280px; min-width: 0; height: 38px; box-sizing: border-box; border: 1px solid #cfd8e6; border-radius: 6px; color: #102372; background: white; padding: 6px 12px; font-size: 17px; font-weight: 700; }
.limits-input-group > span { flex-shrink: 0; font-size: 13px; }
.limits-workspace { padding: 16px; }
/* Mas angosto (30-12-2026, limits-0): era minmax(350px, 34.5%). */
.limits-editor-layout { grid-template-columns: minmax(300px, 28%) minmax(0, 1fr); gap: 16px; }
.limits-list-heading, .limits-type-option { grid-template-columns: minmax(0, 1fr) 20% 19% 12px; }
.limits-type-list { padding: 8px; }
.limits-list-heading { min-height: 36px; padding: 4px 14px; }
.limits-type-option { min-height: 78px; padding: 12px 14px; }
.limits-type-name img { width: 64px; height: 46px; }
.limits-type-name { gap: 16px; }
.limits-detail { padding: 24px 18px; }
.limits-detail-heading { min-height: 56px; margin: 0 0 16px; }
.limits-detail-heading > img { width: 80px; height: 56px; }
.limits-detail-fields { background: transparent; border: 0; border-top: 1px solid #edf1f5; border-radius: 0; padding: 18px 0; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.limits-input-group > span { display: flex; align-items: center; justify-content: center; min-width: 42px; height: 38px; color: #526585; }
.limits-detail-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 16px 0; margin: 12px 0 0; background: transparent; border: 0; border-top: 1px solid #edf1f5; border-bottom: 1px solid #edf1f5; border-radius: 0; }
.limits-detail-summary > div { display: grid; grid-template-columns: 32px minmax(0, 1fr); align-content: start; gap: 8px 12px; padding: 8px 16px; border-right: 1px solid #d5deed; overflow-wrap: anywhere; }
.limits-detail-summary > div:last-child { border-right: 0; }
.limits-detail-summary :deep(.svg-icon-wrapper) { grid-row: span 2; width: 22px; height: 22px; color: #526585; }
.limits-detail-summary dt { font-size: 12px; color: #526585; }
.limits-detail-summary dd { margin: 0; font-size: 14px; font-weight: 600; color: #102372; }
.limits-actions { padding: 2px 4px 14px; }
.limits-actions button { min-height: 38px; }
@media (min-width: 1001px) and (min-height: 650px) { .limits-type-option { min-height: 78px; } }
@media (max-width: 1200px) { .limits-detail-fields { gap: 18px; padding: 20px; grid-template-columns: minmax(0, 1fr); } .limits-type-name img { width: 54px; } .limits-detail-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 0; } .limits-detail-summary > div:nth-child(2) { border-right: 0; } }
@media (max-width: 1000px) { .limits-editor-layout { grid-template-columns: minmax(280px, 40%) minmax(0, 1fr); } .limits-detail { padding: 16px; } .limits-detail-fields { grid-template-columns: 1fr; } .limits-detail-state { border-left: 0; padding-left: 0; } .limits-type-name img { width: 44px; } }
@media (max-width: 650px) { .limits-editor-layout { grid-template-columns: 1fr; } .limits-detail-heading > img { width: 75px; height: 60px; } }
.limits-detail-summary dd { overflow-wrap: anywhere; white-space: pre-wrap; }
.limits-editor-layout { flex: 0 0 auto; align-items: stretch; }
.limits-type-option { min-height: 66px; }
.limits-workspace, #limits-panel { flex: 0 0 auto; }
.limits-workspace { min-height: 0; }

.limits-threshold-preview { margin-top: 18px; padding: 20px 0; border-top: 1px solid #d5deed; }
.limits-threshold-preview header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
.limits-threshold-preview h3 { margin: 0; font-size: 15px; }
.limits-threshold-preview header > span { color: #526585; font-size: 12px; }
.limits-threshold-track { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; border-radius: 6px; overflow: hidden; }
.limits-threshold-track span { display: flex; align-items: center; justify-content: center; min-height: 26px; padding: 2px 6px; font-size: 11px; font-weight: 800; text-align: center; line-height: 1.2; }
.limits-threshold-track span:nth-child(1) { background: #fef3c7; color: #854d0e; border-bottom: 4px solid #e4aa23; }
.limits-threshold-track span:nth-child(2) { background: #ffedd5; color: #9a3412; border-bottom: 4px solid #ff6600; }
.limits-threshold-track span:nth-child(3) { background: #fee2e2; color: #991b1b; border-bottom: 4px solid #dc2626; }
.limits-input-group { flex-wrap: wrap; }
.limits-references { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: #526585; }
.limits-references b { color: #102372; font-weight: 800; }
.limits-threshold-examples { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 16px 0; }
.limits-threshold-examples > div { display: flex; flex-direction: column; gap: 8px; }
.limits-threshold-examples strong { font-size: 18px; }
.limits-threshold-examples small { font-size: 12px; font-weight: 400; }
.limits-threshold-examples span { font-size: 12px; color: #526585; }
.limits-threshold-examples > div:last-child strong { color: #ad4700; }
.limits-threshold-preview > p { display: flex; align-items: flex-start; gap: 10px; margin: 18px 0 0; color: #526585; font-size: 12px; line-height: 1.5; }
@media (max-width: 500px) { .limits-threshold-examples strong { font-size: 18px; } }
.limits-original-summary { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.limits-original-summary > div:nth-child(2) { border-right: 1px solid #d5deed; }
@media (max-width: 650px) { .limits-original-summary { grid-template-columns: 1fr; } .limits-original-summary > div { border-right: 0; } .limits-original-summary > div:nth-child(2) { border-right: 0; } }
@media (min-width: 1001px) and (min-height: 600px) {
  .limits-page { display: flex; padding: 10px 12px; box-sizing: border-box; }
  .limits-workspace { flex: 1; min-height: 0; min-width: 0; padding: 12px 16px; }
  .limits-modes { flex-shrink: 0; margin-bottom: 10px; }
  .limits-modes button { min-height: 38px; padding: 8px 24px; }
  #limits-panel { flex: 1; min-height: 0; }
  .limits-editor-layout { flex: 1; min-height: 0; }
  .limits-type-list { min-height: 0; }
  .limits-list-heading { flex: 0 0 30px; min-height: 0; padding: 0 12px; }
  .limits-type-option { flex: 1 1 0; min-height: 0; padding: 3px 12px; box-sizing: border-box; }
  .limits-type-name { gap: 12px; }
  .limits-type-name img { width: 64px; height: clamp(26px, 4.7vh, 46px); }
  .limits-list-value strong { font-size: 16px; }
  .limits-list-value small { margin-top: 1px; font-size: 10px; }
  .limits-detail { padding: 16px 18px; min-height: 0; }
  .limits-detail-heading { min-height: 48px; margin: 0 0 14px; }
  .limits-detail-heading > img { width: 76px; height: 52px; }
  .limits-detail h2 { font-size: 20px; }
  .limits-detail-heading p { margin-top: 4px; }
  .limits-detail-fields { padding: 16px 0; }
  .limits-value-field label { margin-bottom: 8px; }
  .limits-input-group input, .limits-input-group > span { height: 38px; }
  .limits-input-group input { font-size: 17px; }
  .limits-threshold-preview { margin-top: 14px; padding: 14px 0; }
  .limits-threshold-preview header { margin-bottom: 14px; }
  .limits-threshold-examples { margin: 12px 0; }
  .limits-threshold-preview > p { margin-top: 12px; }
  .limits-detail-summary { padding: 14px 0; margin-top: 8px; }
  .limits-detail-summary > div { padding: 6px 12px; }
  .limits-actions { flex-shrink: 0; margin-top: 10px; padding: 0; }
  .limits-actions button { min-height: 38px; padding: 8px 16px; }
  .limits-price { padding: 6px 10px; margin-bottom: 8px; }
}
@media (min-width: 1001px) and (min-height: 600px) and (max-height: 750px) {
  .limits-detail-heading { min-height: 44px; margin-bottom: 8px; }
  .limits-detail-heading > img { height: 46px; width: 76px; }
  .limits-detail-fields { padding: 12px 0; }
  .limits-threshold-preview { padding: 10px 0; margin-top: 10px; }
  .limits-threshold-preview header { margin-bottom: 10px; }
  .limits-threshold-examples { margin: 10px 0; }
  .limits-threshold-examples strong { font-size: 18px; }
  .limits-detail-summary { padding: 10px 6px; }
}
.limits-type-explanation { display: flex; align-items: flex-start; gap: 12px; margin-top: 22px; padding: 0 8px; color: #526585; font-size: 12px; line-height: 1.6; }
.limits-type-explanation strong { color: #102372; font-size: 13px; }
.limits-type-explanation p { margin: 6px 0 0; max-width: 95ch; }
@media (min-width: 1001px) and (min-height: 600px) and (max-height: 750px) { .limits-type-explanation { margin-top: 12px; font-size: 11px; line-height: 1.4; } }

/* Lo nuestro que su archivo no tenía: carga, error del campo, sin tipo. */
.limits-loading { padding: 24px; font-size: 13px; font-weight: 700; color: #5f7396; }
.limits-field-error { margin: 6px 0 0; font-size: 12px; font-weight: 700; color: #dc2626; }
.limits-field-note { margin: 6px 0 0; font-size: 12px; font-weight: 600; color: #5f7396; }
.limits-unsaved { font-size: 11px; font-weight: 700; color: #c2410c; }
.limits-untyped { margin-top: 12px; border: 1px solid #fecaca; border-radius: 10px; background: #fef2f2; padding: 12px 14px; font-size: 13px; font-weight: 600; color: #b32e2e; }
.limits-untyped p { margin: 0; }
.limits-untyped button { cursor: pointer; font-weight: 900; text-decoration: underline; color: inherit; background: none; border: 0; padding: 0; }
.limits-untyped ul { margin: 6px 0 0; padding-left: 18px; font-weight: 700; color: #172033; }
.limits-untyped-note { margin-top: 6px !important; font-weight: 500; color: #64748b; }
/* Su fila reparte el alto entre los tipos (`flex: 1`): con nueve no se nota,
   con tres quedaban de 190 px. Cada una con su alto natural. */
.limits-type-option { flex: 0 0 auto; }
/* Con la página de alto fijo, el detalle y la lista se DESPLAZAN en su caja:
   su CSS les daba `min-height: 0` sin `overflow`, y cuando el contenido no
   entraba (1.366 x 768 con el aviso de los sin tipo) se derramaba sobre el
   pie. `limites_previa.mjs` lo mide. */
@media (min-width: 1001px) and (min-height: 600px) {
  .limits-detail, .limits-type-list { overflow-y: auto; }
}
</style>
