<!--
  LAS REGLAS DE ALERTA CON EL ASISTENTE DE SEBASTIÁN
  (19-11-2026).

  Su lista (`AlarmConfigPanel.vue`, presentación «configuration») y su
  barra de filtros, sobre NUESTRAS reglas (`useReglasEvento`, el mismo que
  la pantalla de Configuración). El editor es el NUESTRO en su variante
  «asistente»: los mismos campos, el mismo `cuerpo()` y el mismo guardado,
  así que una regla creada o editada acá se guarda EXACTAMENTE igual que
  desde la pantalla actual. `pruebas-alertas/reglas_previa.mjs` lo mide
  contra la API de verdad, tipo por tipo.

  Lo que no tiene su diseño y la API sí: el nivel según la gravedad, la
  previa de 30 días, lo retroactivo. Lo que su diseño tiene y la API no:
  la empresa y las etiquetas de acceso en el alcance (no se muestran) y el
  correo con proveedor (deshabilitado con su motivo, como hoy).
-->
<template>
  <section class="reglas-previa h-full min-h-0 overflow-y-auto bg-[#f4f7fb] p-3 sm:p-4">
    <div class="alarm-config-layout alarm-config-configuration">
      <div v-if="error && !editando" class="rules-load-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" @click="recargar">Reintentar lectura</button>
      </div>
      <section class="configuration-rule-list">
        <AlarmRuleFilters
          v-model:search-term="busqueda"
          v-model:selected-status="filtroEstado"
          v-model:selected-type="filtroTipo"
          class="configuration-rule-toolbar"
          integrated-clear
          hide-company
          :can-manage="puedeConfigurar && !error"
          :feedback-message="avisoCorreo"
          :type-options="opcionesDeTipo"
          :inbox-to="rutaDeLaBandeja"
          :puede-limpiar="hayFiltro"
          @clear="limpiarFiltros"
          @create="abrirNueva"
        />
        <!--
          NINGUNA REGLA ACTIVA (20-11-2026): el 19-11 dos reglas se apagaron con
          dos clics y la plataforma dejo de emitir alertas sin que nada lo
          dijera. Ahora se dice, aca y en la Bandeja.
        -->
        <p v-if="sinReglasActivas" class="rules-none-active" role="status" data-prueba="sin-reglas-activas">
          Ninguna regla activa: no se emiten alertas.
        </p>
        <div class="configuration-rule-rows" aria-label="Reglas configuradas">
          <p v-if="cargando" class="configuration-rule-empty">Cargando las reglas…</p>
          <article
            v-for="regla in reglasDeLaPagina"
            :key="regla.id"
            class="configuration-rule-row"
            :data-prueba="`regla-${regla.id}`"
          >
            <span class="configuration-rule-type-icon" :class="tonoDeTipo(regla.tipo)" aria-hidden="true">
              <SvgIcon :name="iconoDeTipo(regla.tipo)" />
            </span>
            <div class="configuration-rule-copy">
              <div class="configuration-rule-title">
                <h2>{{ regla.nombre }}</h2>
                <span
                  class="rule-level-badge"
                  :class="{ critical: !nivelPorGravedad(regla) && regla.nivel === 'critica' }"
                  >{{ nivelPorGravedad(regla) ? "Nivel según gravedad" : rotuloDeNivel(regla.nivel) }}</span
                >
              </div>
              <p class="configuration-rule-description">{{ frase(regla) }}</p>
              <!-- Quien la desactivo y cuando, del historial de la regla. -->
              <p
                v-if="!regla.activa && regla.desactivada"
                class="configuration-rule-deactivated"
                :data-prueba="`desactivada-${regla.id}`"
              >
                Desactivada por {{ regla.desactivada.por || regla.desactivada.correo }} el
                {{ formatearFechaHoraCorta(new Date(regla.desactivada.en)) }}
              </p>
              <div class="configuration-rule-extra">
                <p v-if="!tipoListo(regla.tipo)" class="configuration-rule-condition">
                  {{ tipoPorClave.get(regla.tipo)?.proximamente || "Este tipo todavía no se puede activar." }}
                </p>
                <div class="configuration-rule-channels">
                  <span v-if="regla.avisaPlataforma">En plataforma</span
                  ><span
                    v-if="rotuloDeCorreo(correos[String(regla.id)])"
                    class="muted"
                    :data-prueba="`correo-regla-${regla.id}`"
                    >{{
                    rotuloDeCorreo(correos[String(regla.id)])
                  }}</span>
                </div>
              </div>
            </div>
            <div class="configuration-rule-summary">
              <dl>
                <div>
                  <dt>{{ umbral(regla).rotulo }}</dt>
                  <dd>{{ umbral(regla).valor }}</dd>
                </div>
                <div>
                  <dt>Alcance</dt>
                  <dd>{{ alcance(regla) }}</dd>
                </div>
                <div>
                  <dt>Vigencia</dt>
                  <dd>{{ vigencia(regla) }}</dd>
                </div>
              </dl>
              <div class="configuration-rule-actions">
                <button
                  v-if="puedeConfigurar"
                  type="button"
                  :data-prueba="`editar-regla-${regla.id}`"
                  @click="abrirEdicion(regla)"
                >
                  Editar
                </button>
                <!-- ELIMINAR (28-12-2026, funcion autorizada «b»): con el mismo
                     permiso que pide la API, con confirmacion y a Auditoria; las
                     alertas que ya emitio se conservan. -->
                <button
                  v-if="puedeConfigurar"
                  type="button"
                  class="configuration-rule-delete"
                  :title="`Eliminar ${regla.nombre}`"
                  :aria-label="`Eliminar ${regla.nombre}`"
                  :data-prueba="`eliminar-regla-${regla.id}`"
                  @click="reglaAEliminar = regla"
                >
                  <SvgIcon name="trash" />
                </button>
                <button
                  type="button"
                  role="switch"
                  class="configuration-rule-switch"
                  :aria-checked="regla.activa"
                  :aria-label="(regla.activa ? 'Desactivar ' : 'Activar ') + regla.nombre"
                  :title="!regla.activa && !tipoListo(regla.tipo) ? motivo(regla.tipo) : ''"
                  :disabled="!puedeConfigurar || (!regla.activa && !tipoListo(regla.tipo))"
                  :data-prueba="`activar-regla-${regla.id}`"
                  @click="alternar(regla)"
                >
                  <span></span>
                </button>
                <!-- EL ESTADO JUNTO AL INTERRUPTOR (23-12-2026, «alert-settings-0»):
                     antes iba arriba, al lado del nombre, lejos de lo que lo cambia. -->
                <span
                  class="rule-active-badge"
                  :class="{ inactive: !regla.activa }"
                  :data-prueba="`estado-regla-${regla.id}`"
                  >{{ regla.activa ? "Activa" : "Inactiva" }}</span
                >
              </div>
            </div>
          </article>
          <p
            v-if="!cargando && !reglasVisibles.length"
            class="configuration-rule-empty"
            :data-prueba="hayFiltro ? 'reglas-sin-coincidencias' : 'sin-reglas'"
          >
            {{ hayFiltro ? "No se encontraron reglas." : "No hay reglas configuradas." }}
          </p>
        </div>
        <footer class="configuration-rule-pagination">
          <span
            >Mostrando {{ reglasVisibles.length ? (pagina - 1) * porPagina + 1 : 0 }}-{{
              Math.min(pagina * porPagina, reglasVisibles.length)
            }}
            de {{ reglasVisibles.length }}</span
          >
          <!-- CUANTAS POR PAGINA (tanda 6): como en Usuarios. -->
          <label class="configuration-rule-page-size">
            Mostrar
            <select v-model.number="porPagina" data-prueba="reglas-por-pagina" aria-label="Reglas por página">
              <option v-for="n in OPCIONES_POR_PAGINA" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <div v-if="paginas > 1">
            <button type="button" :disabled="pagina === 1" aria-label="Reglas anteriores" @click="pagina--">
              <SvgIcon name="chevron-left" /></button
            ><strong>{{ pagina }} / {{ paginas }}</strong
            ><button
              type="button"
              :disabled="pagina >= paginas"
              aria-label="Reglas siguientes"
              @click="pagina++"
            >
              <SvgIcon name="chevron-right" />
            </button>
          </div>
        </footer>
      </section>
    </div>

    <Teleport to="body">
      <dialog
        v-if="editando"
        ref="dialogo"
        class="alarm-rule-modal-overlay"
        :aria-label="editando.id ? 'Editar regla' : 'Nueva regla'"
        v-cuadro="pedirCerrar"
      >
        <ReglaEventoEditor
          ref="editor"
          variante="asistente"
          :regla="editando"
          :tipos="tiposDeRegla"
          :equipos="activosDeLaEmpresa"
          :operadores="operadoresDeSenal"
          :presets="presetsDeSenal"
          :gravedades="gravedades"
          :combinada="combinada"
          :empresa-id="empresaDeLasReglas()"
          :correo-apagado="envioActivo === false"
          @cancelar="editando = null"
          @guardado="alGuardar"
        />
      </dialog>
    </Teleport>
    <div
      v-if="porDesactivar"
      class="rules-confirm-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-desactivar"
      data-prueba="confirmar-desactivar"
      v-cuadro="() => { porDesactivar = null }"
      @keydown.esc="porDesactivar = null"
    >
      <div class="rules-confirm-card">
        <h2 id="titulo-desactivar">¿Desactivar «{{ porDesactivar.nombre }}»?</h2>
        <p>Dejará de emitir alertas. ¿Desactivar?</p>
        <div class="rules-confirm-actions">
          <button type="button" data-prueba="cancelar-desactivar" data-cerrar-cuadro @click="porDesactivar = null">Cancelar</button>
          <button type="button" class="danger" data-prueba="si-desactivar" @click="confirmarDesactivar">Desactivar</button>
        </div>
      </div>
    </div>
    <ConfirmDialog
      :model-value="Boolean(reglaAEliminar)"
      title="Eliminar regla"
      :message="`¿Eliminar la regla «${reglaAEliminar?.nombre || ''}»?`"
      detail="Deja de avisar desde ya. Las alertas que ya emitió se conservan en la Bandeja y en los informes, y la eliminación queda en Auditoría. No se puede deshacer."
      confirm-label="Eliminar"
      data-prueba="confirmar-eliminar-regla"
      @update:model-value="(v) => { if (!v) reglaAEliminar = null }"
      @cancel="reglaAEliminar = null"
      @confirm="confirmarEliminacion"
    />
  </section>
</template>

<script setup>
import { claveDePersona } from "../../services/storage/claveDePersona.js"
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"

import ReglaEventoEditor from "../../components/configuracion/ReglaEventoEditor.vue"
import AlarmRuleFilters from "../../components/reglas/AlarmRuleFilters.vue"
import SvgIcon from "../../components/icons/SvgIcon.vue"
import ConfirmDialog from "../../components/ui/ConfirmDialog.vue"
import { avisar } from "../../composables/ui/avisoFlotante.js"
import { useAssetTagsAdmin } from "../../composables/activos/etiquetas/useAssetTagsAdmin.js"
import { useAccionesPermitidas } from "../../composables/auth/useAccionesPermitidas.js"
import { useReglasEvento } from "../../composables/reports/useReglasEvento.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { traerResumenDeCorreo } from "../../services/correo/correoService.js"
import {
  alcance,
  duracion,
  frase as fraseDeRegla,
  iconoDeTipo,
  reglaNueva,
  reglaParaEditar,
  sinTildes,
  vigencia,
} from "../../utils/alertas/reglaEnLaLista.js"
import { rotuloDeCorreo } from "../../utils/correo/correoTextos.js"

const route = useRoute()
const activeCompanyId = computed(() => String(route.params.empresaId || ""))
const permitidas = useAccionesPermitidas(activeCompanyId)
const puedeConfigurar = computed(() => Boolean(permitidas.value.configurarReglas))

const {
  reglasDeEvento,
  tiposDeRegla,
  tiposListos,
  tipoPorClave,
  operadoresDeSenal,
  presetsDeSenal,
  gravedades,
  combinada,
  empresaDeLasReglas,
  cargando,
  error,
  recargar,
  cambiarActiva,
  eliminar,
} = useReglasEvento()

const reglaAEliminar = ref(null)
const eliminando = ref(false)
const confirmarEliminacion = async () => {
  const regla = reglaAEliminar.value
  reglaAEliminar.value = null
  if (!regla || eliminando.value) return
  eliminando.value = true
  try {
    await eliminar(regla.id)
    avisar(`Regla «${regla.nombre}» eliminada. Sus alertas siguen en la Bandeja.`, { tipo: "exito", prueba: "aviso-regla-eliminada" })
  } catch (e) {
    avisar(`No se pudo eliminar «${regla.nombre}»: ${e?.message || e}`, { tipo: "error", ms: 0, prueba: "aviso-regla-eliminada" })
  } finally {
    eliminando.value = false
  }
}

// LA MISMA FLOTA que la pantalla actual le pasa al editor (Configuración
// la saca de aca): el alcance tiene que ofrecer los mismos vehiculos.
const { activosDeLaEmpresa } = useAssetTagsAdmin({ activeCompanyId, canManageAssetTags: ref(false) })

const editando = ref(null)
const avisoCorreo = ref("")
const dialogo = ref(null)
const editor = ref(null)

const frase = (regla) => fraseDeRegla(regla, tipoPorClave.value)
const tipoListo = (tipo) => Boolean(tipoPorClave.value.get(tipo)?.listo)
const motivo = (tipo) => tipoPorClave.value.get(tipo)?.motivo || ""
const nivelPorGravedad = (regla) => !!tipoPorClave.value?.get?.(regla.tipo)?.conGravedad
const NIVELES = { informativa: "Informativa", advertencia: "Advertencia", critica: "Crítica" }
const rotuloDeNivel = (nivel) => NIVELES[nivel] || nivel
const TONO = { exceso_velocidad: "danger", combustible_caida: "warning", combustible_carga: "warning", combinada: "purple" }
const tonoDeTipo = (tipo) => TONO[tipo] || ""

/* «Umbral» de su columna: el límite propio si lo hay, si no la duración mínima. */
const umbral = (regla) => {
  if (regla.tipo === "exceso_velocidad" && regla.parametros?.limite === "propio") {
    return { rotulo: "Límite", valor: `${regla.parametros.limite_kmh} km/h` }
  }
  if (regla.tipo === "exceso_velocidad") return { rotulo: "Límite", valor: "El de su tipo" }

  return { rotulo: "Mínimo", valor: duracion(regla.duracionMinimaS) }
}

// ── los filtros: su barra, con «all» por «todos» ──────────────────────
const busqueda = ref("")
const filtroTipo = ref("all")
const filtroEstado = ref("all")
const hayFiltro = computed(() => Boolean(busqueda.value.trim()) || filtroTipo.value !== "all" || filtroEstado.value !== "all")
const limpiarFiltros = () => {
  busqueda.value = ""
  filtroTipo.value = "all"
  filtroEstado.value = "all"
}
/* Solo los tipos que tienen alguna regla: un filtro que ofrece un tipo sin reglas deja la lista vacía. */
const opcionesDeTipo = computed(() =>
  [...new Set(reglasDeEvento.value.map((r) => r.tipo))]
    .map((tipo) => ({
      id: tipo,
      label: tipo === "combinada" ? "Varias condiciones a la vez" : tipoPorClave.value.get(tipo)?.rotulo || tipo,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "es")),
)
const reglasVisibles = computed(() => {
  const q = sinTildes(busqueda.value.trim())
  return reglasDeEvento.value.filter((regla) => {
    if (filtroTipo.value !== "all" && regla.tipo !== filtroTipo.value) return false
    if (filtroEstado.value === "enabled" && !regla.activa) return false
    if (filtroEstado.value === "disabled" && regla.activa) return false
    if (!q) return true
    return sinTildes(`${regla.nombre} ${frase(regla)} ${tipoPorClave.value.get(regla.tipo)?.rotulo || ""}`).includes(q)
  })
})

// ── sus páginas: 6, 20 o 50 (tanda 6), recordado en el navegador ───
const OPCIONES_POR_PAGINA = [6, 20, 50]
const CLAVE_POR_PAGINA = "sinergy.reglas.porPagina"
const leerPorPagina = () => {
  try {
    const n = Number(localStorage.getItem(claveDePersona(CLAVE_POR_PAGINA)))
    return OPCIONES_POR_PAGINA.includes(n) ? n : 6
  } catch {
    return 6
  }
}
const porPagina = ref(leerPorPagina())
watch(porPagina, (n) => {
  pagina.value = 1
  try {
    localStorage.setItem(claveDePersona(CLAVE_POR_PAGINA), String(n))
  } catch {
    /* sin almacenamiento: vale para esta visita */
  }
})
const pagina = ref(1)
const paginas = computed(() => Math.max(1, Math.ceil(reglasVisibles.value.length / porPagina.value)))
const reglasDeLaPagina = computed(() => reglasVisibles.value.slice((pagina.value - 1) * porPagina.value, pagina.value * porPagina.value))
watch([busqueda, filtroTipo, filtroEstado], () => {
  pagina.value = 1
})
watch(paginas, (n) => {
  pagina.value = Math.min(pagina.value, n)
})

const rutaDeLaBandeja = computed(() => (activeCompanyId.value ? `/app/${activeCompanyId.value}/alertas` : ""))

const correos = ref({})
// `null` = todavia no se sabe; solo `false` lo deshabilita.
const envioActivo = ref(null)
const cargarCorreos = async () => {
  try {
    const r = await traerResumenDeCorreo(empresaDeLasReglas())
    correos.value = r?.reglas || {}
    envioActivo.value = typeof r?.envioActivo === "boolean" ? r.envioActivo : null
  } catch {
    correos.value = {}
  }
}
onMounted(cargarCorreos)

// ── el modal ──────────────────────────────────────────────────────────
const abrirNueva = () => {
  avisoCorreo.value = ""
  editando.value = reglaNueva(tiposListos.value)
}
const abrirEdicion = (regla) => {
  avisoCorreo.value = ""
  editando.value = reglaParaEditar(regla)
}
watch(editando, async (r) => {
  if (!r) return
  await nextTick()
  if (dialogo.value && !dialogo.value.open) dialogo.value.showModal?.()
})
/*
 * Esc o un clic afuera es lo MISMO que «Cancelar»: pasa por el editor, que
 * pregunta si hay cambios sin guardar. Cerrar el modal por otro camino
 * perderia el borrador sin preguntar.
 */
const pedirCerrar = () => {
  dialogo.value?.querySelector("[data-prueba='cancelar-regla']")?.click()
}

const alGuardar = async (guardada) => {
  editando.value = null
  avisoCorreo.value = guardada?.avisoCorreo || ""
  await recargar()
  await cargarCorreos()
}

// DESACTIVAR SE CONFIRMA (20-11-2026), diciendo la consecuencia. Activar no:
// no deja de avisar nada.
const porDesactivar = ref(null)
const sinReglasActivas = computed(
  () => !cargando.value && reglasDeEvento.value.length > 0 && !reglasDeEvento.value.some((r) => r.activa),
)
const cambiar = async (regla, activa) => {
  try {
    await cambiarActiva(regla.id, activa)
  } catch (e) {
    error.value = e?.message || "No se pudo cambiar el estado"
  }
}
const alternar = (regla) => {
  if (regla.activa) {
    porDesactivar.value = regla
    return
  }
  return cambiar(regla, true)
}
const confirmarDesactivar = async () => {
  const regla = porDesactivar.value
  porDesactivar.value = null
  if (regla) await cambiar(regla, false)
}
</script>

<style scoped>
/* Su lista y el fondo del modal, copiados de su `AlarmConfigPanel.vue`. */
.alarm-config-layout {
  display: grid;
  height: 100%;
  min-height: 0;
  gap: 0.75rem;
}

.alarm-rule-modal-overlay {
  position: fixed;
  inset: 0;
  margin: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  border: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
  background: rgb(15 23 42 / 0.48);
}

.alarm-config-layout.alarm-config-configuration {
  display: flex;
  height: 100%;
  min-height: 0;
}
.configuration-rule-list {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  min-width: 0;
  color: #102372;
}
.configuration-rule-header {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  padding: 0 0 14px;
}
.configuration-rule-icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 7px;
  background: #e4ecff;
  color: #163bda;
  flex-shrink: 0;
}
.configuration-rule-icon :deep(.svg-icon-wrapper) {
  width: 28px;
  height: 28px;
}
.configuration-rule-heading {
  flex: 1;
  min-width: 0;
}
.configuration-rule-header h1 {
  margin: 0;
  font-size: 24px;
  line-height: 1.3;
  font-weight: 800;
}
.configuration-rule-header p {
  margin: 5px 0 0;
  font-size: 13px;
  line-height: 1.5;
}
.configuration-rule-search {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  width: auto;
  min-width: 140px;
  min-height: 42px;
  padding: 0 12px;
  border: 1px solid #ccd8ed;
  border-radius: 6px;
  background: white;
  color: #7185a6;
}
.configuration-rule-search input {
  width: 100%;
  min-width: 0;
  padding: 10px 0;
  border: 0;
  background: transparent;
  outline: none;
  font: inherit;
  font-size: 13px;
  color: #102372;
}
.configuration-rule-search:focus-within {
  outline: 2px solid #476aca;
  outline-offset: 1px;
}
.configuration-rule-header button,
.configuration-rule-header a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 8px 18px;
  border: 1px solid #ccd8ed;
  border-radius: 6px;
  background: white;
  color: #102372;
  font-size: 13px;
  font-weight: 800;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
}
.configuration-rule-header button.primary {
  background: #ff6600;
  border-color: #ff6600;
  color: white;
}

.configuration-rule-rows {
  display: flex;
  flex-direction: column;
  gap: 0;
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid #d8dee8;
  border-bottom: 0;
  border-radius: 8px 8px 0 0;
  background: white;
}
.configuration-rule-row {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 20px;
  min-height: 112px;
  padding: 14px 20px;
  border: 0;
  border-bottom: 1px solid #edf1f5;
  border-radius: 0;
  background: white;
}
.configuration-rule-row:last-of-type { border-bottom: 0; }
.configuration-rule-row:focus-within { background: #f8faff; }
.configuration-rule-copy {
  flex: 1;
  min-width: 0;
}
.configuration-rule-type-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  align-self: flex-start;
  margin-top: 2px;
  border-radius: 8px;
  color: #2563eb;
  background: #eef5ff;
}
.configuration-rule-type-icon.warning {
  color: #ff8a00;
  background: #fff7e8;
}
.configuration-rule-type-icon.danger {
  color: #ef1b23;
  background: #fff0f0;
}
.configuration-rule-type-icon.purple {
  color: #7c3aed;
  background: #f3edff;
}
.configuration-rule-type-icon :deep(.svg-icon-wrapper) {
  width: 22px;
  height: 22px;
}
.configuration-rule-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px;
}
.configuration-rule-title h2 {
  margin: 0;
  font-size: 16px;
  line-height: 1.4;
  font-weight: 800;
  overflow-wrap: anywhere;
}
.rule-active-badge,
.rule-level-badge {
  display: inline-block;
  padding: 3px 9px;
  border-radius: 5px;
  background: #e1f8ea;
  color: #087c43;
  font-size: 12px;
  font-weight: 800;
}
.rule-active-badge.inactive {
  background: #edf1f6;
  color: #7185a6;
}
.rule-level-badge {
  background: #edf0fb;
  color: #102372;
}
.rule-level-badge.critical {
  background: #ffe4e8;
  color: #d30827;
}
.configuration-rule-description {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
}
.configuration-rule-condition {
  margin: 3px 0 0;
  color: #7185a6;
  font-size: 12px;
  line-height: 1.5;
}
.configuration-rule-channels {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.configuration-rule-channels span {
  padding: 3px 8px;
  border: 0;
  border-radius: 5px;
  background: #f1f4f8;
  font-size: 10px;
  line-height: 1.3;
  font-weight: 600;
}
.configuration-rule-channels span.muted {
  background: #f0f3f8;
  color: #8899b6;
}
.configuration-rule-summary {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
}
.configuration-rule-summary dl {
  display: grid;
  grid-template-columns: 100px 165px 115px;
  margin: 0;
}
.configuration-rule-summary dl > div {
  padding: 0 18px;
  border-left: 1px solid #e2e9f4;
  min-width: 0;
}
.configuration-rule-summary dt {
  margin-bottom: 6px;
  color: #7185a6;
  font-size: 10px;
}
.configuration-rule-summary dd {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  font-weight: 800;
  overflow-wrap: anywhere;
}
.configuration-rule-actions {
  display: flex;
  align-items: center;
  gap: 20px;
  padding-left: 20px;
  border-left: 1px solid #e2e9f4;
}
.configuration-rule-actions > .rule-active-badge {
  min-width: 66px;
  margin-left: -10px;
  text-align: center;
}
@media (max-width: 1023px) {
  .configuration-rule-actions > .rule-active-badge { margin-left: -4px; }
}
.configuration-rule-actions > button:not([role="switch"]) {
  min-height: 40px;
  min-width: 78px;
  padding: 8px 16px;
  border: 1px solid #ccd8ed;
  border-radius: 6px;
  background: white;
  color: #102372;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}
.configuration-rule-actions > button.configuration-rule-delete:not([role="switch"]) {
  min-width: 40px;
  width: 40px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #b32e2e;
}
.configuration-rule-actions > button.configuration-rule-delete:not([role="switch"]):hover {
  border-color: #b32e2e;
  background: #fff5f5;
}
.configuration-rule-actions > button.configuration-rule-delete:not([role="switch"]) :deep(svg) {
  width: 16px;
  height: 16px;
}
.configuration-rule-switch {
  position: relative;
  display: block;
  width: 46px;
  height: 26px;
  padding: 3px;
  border: 0;
  border-radius: 16px;
  background: #a4afc1;
  cursor: pointer;
  flex-shrink: 0;
}
.configuration-rule-switch[aria-checked="true"] {
  background: #22b53e;
}
.configuration-rule-switch span {
  display: block;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 3px #0002;
  transition: transform 0.15s;
}
.configuration-rule-switch[aria-checked="true"] span {
  transform: translateX(20px);
}
.configuration-rule-switch:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.configuration-rule-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  min-height: 46px;
  margin-top: 0;
  padding: 10px 16px;
  border: 1px solid #d8dee8;
  border-radius: 0 0 8px 8px;
  background: white;
  color: #102372;
  font-size: 12px;
  flex-shrink: 0;
}
.configuration-rule-page-size {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  margin-right: 10px;
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}
.configuration-rule-page-size select {
  height: 30px;
  border: 1px solid #d8dee8;
  border-radius: 8px;
  background: #fff;
  padding: 0 6px;
  font-size: 11px;
  font-weight: 800;
  color: #102372;
  cursor: pointer;
}
.configuration-rule-pagination > div {
  display: flex;
  align-items: center;
  gap: 10px;
}
.configuration-rule-pagination button {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid #ccd8ed;
  border-radius: 5px;
  background: white;
  color: #102372;
  cursor: pointer;
}
.configuration-rule-pagination button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.configuration-rule-feedback {
  margin: 0 10px 12px;
  color: #087a55;
  font-size: 12px;
}
.configuration-rule-empty {
  padding: 24px;
  text-align: center;
  color: #7185a6;
  font-size: 13px;
}
.configuration-rule-list button:focus-visible,
.configuration-rule-list a:focus-visible {
  outline: 2px solid #ff6600;
  outline-offset: 2px;
}
/* Con la papelera (28-12-2026) la fila completa no entra a 1.440 px: hasta
   1.520 se usan las columnas compactas del resumen y de las acciones. */
@media (max-width: 1520px) {
  .configuration-rule-summary dl {
    grid-template-columns: 85px 145px 95px;
  }
  .configuration-rule-summary dl > div {
    padding: 0 12px;
  }
  .configuration-rule-actions {
    gap: 12px;
    padding-left: 14px;
  }
}
@media (max-width: 1350px) {
  .configuration-rule-header {
    flex-wrap: wrap;
  }
  .configuration-rule-heading {
    flex-basis: 55%;
  }
  .configuration-rule-header h1 {
    font-size: 21px;
  }
  .configuration-rule-search {
    flex: 1;
    width: auto;
  }
  .configuration-rule-summary dl {
    grid-template-columns: 85px 145px 95px;
  }
  .configuration-rule-summary dl > div {
    padding: 0 12px;
  }
  .configuration-rule-actions {
    gap: 12px;
    padding-left: 14px;
  }
  .configuration-rule-row {
    gap: 12px;
    padding: 14px;
  }
}
@media (max-width: 1100px) {
  .configuration-rule-row {
    flex-wrap: wrap;
  }
  .configuration-rule-summary {
    width: 100%;
    justify-content: space-between;
    padding-top: 12px;
    border-top: 1px solid #e7ecf7;
  }
  .configuration-rule-summary dl {
    grid-template-columns: 100px 165px 115px;
  }
}
@media (max-width: 700px) {
  .configuration-rule-header {
    padding: 6px 0 16px;
    gap: 10px;
  }
  .configuration-rule-icon {
    width: 42px;
    height: 42px;
  }
  .configuration-rule-heading {
    flex-basis: 75%;
  }
  .configuration-rule-header h1 {
    font-size: 19px;
  }
  .configuration-rule-search {
    flex-basis: 100%;
    order: 2;
  }
  .configuration-rule-header a,
  .configuration-rule-header button {
    font-size: 12px;
    padding: 8px 12px;
    min-height: 38px;
  }
  .configuration-rule-summary {
    flex-wrap: wrap;
    gap: 14px;
  }
  .configuration-rule-summary dl {
    width: 100%;
    grid-template-columns: 1fr 1.4fr 1fr;
  }
  .configuration-rule-summary dl > div {
    padding: 0 8px;
  }
  .configuration-rule-summary dd {
    font-size: 12px;
  }
  .configuration-rule-actions {
    margin-left: auto;
    padding: 0;
    border: 0;
  }
  .configuration-rule-title h2 {
    font-size: 15px;
  }
  .configuration-rule-pagination {
    font-size: 12px;
  }
}
@media (min-width: 1101px) {
  .configuration-rule-row {
    min-height: 90px;
    padding: 10px 16px;
    gap: 12px;
  }
  .configuration-rule-title {
    gap: 7px;
  }
  .configuration-rule-title h2 {
    font-size: 15px;
    line-height: 20px;
  }
  .rule-active-badge,
  .rule-level-badge {
    padding: 1px 6px;
    font-size: 12px;
    line-height: 17px;
  }
  .configuration-rule-description {
    margin: 2px 0 0;
    font-size: 13px;
    line-height: 18px;
  }
  .configuration-rule-extra {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 3px 10px;
    margin-top: 3px;
  }
  .configuration-rule-condition {
    margin: 0;
    font-size: 12px;
    line-height: 17px;
  }
  .configuration-rule-channels {
    margin: 0;
    gap: 5px;
  }
  .configuration-rule-channels span {
    padding: 1px 5px;
    font-size: 10px;
    line-height: 14px;
  }
  .configuration-rule-type-icon {
    width: 34px;
    height: 34px;
    align-self: center;
    margin-top: 0;
  }
  .configuration-rule-actions > button:not([role="switch"]) {
    min-height: 34px;
    min-width: 68px;
    padding: 6px 12px;
    font-size: 13px;
  }
  .configuration-rule-summary dd {
    font-size: 14px;
  }
  .configuration-rule-summary dt {
    font-size: 11px;
  }
}
@media (min-width: 1351px) {
  .configuration-rule-summary {
    flex: 0 0 44%;
    min-width: 530px;
  }
  .configuration-rule-summary dl {
    flex: 1;
    grid-template-columns: minmax(80px, 1fr) minmax(130px, 1.6fr) minmax(110px, 1.1fr);
  }
  .configuration-rule-summary dd {
    line-height: 1.4;
  }
}
.configuration-rule-toolbar {
  flex-shrink: 0;
  margin-bottom: 14px;
}
.configuration-rule-type-icon :deep(svg) {
  width: 22px;
  height: 22px;
  max-width: 22px;
  max-height: 22px;
  transform: none;
  overflow: hidden;
}
.alarm-rule-modal-overlay::backdrop {
  background: transparent;
}
.rules-load-error { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 12px 16px; color: #a31f32; background: #fff0f1; border: 1px solid #f0b6bf; border-radius: 6px; font-size: 13px; }
.rules-load-error span { flex: 1; min-width: 180px; }
.rules-load-error button { padding: 8px 12px; background: white; border: 1px solid #f0b6bf; border-radius: 5px; color: #a31f32; cursor: pointer; }
@media (max-height: 640px) {
  .alarm-rule-modal-overlay {
    padding: 8px;
  }
}

/* Las protecciones de las reglas (20-11-2026). */
.rules-none-active {
  margin: 0;
  border: 1px solid #fecaca;
  border-radius: 0.5rem;
  background: #fef2f2;
  padding: 0.6rem 0.85rem;
  color: #b91c1c;
  font-size: 0.75rem;
  font-weight: 800;
}
.configuration-rule-deactivated {
  margin: 0.25rem 0 0;
  color: #92400e;
  font-size: 0.7rem;
  font-weight: 700;
}
.rules-confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgb(2 6 23 / 0.55);
}
.rules-confirm-card {
  width: min(26rem, 100%);
  border-radius: 0.75rem;
  background: #fff;
  padding: 1.1rem 1.2rem;
  box-shadow: 0 24px 80px rgb(15 23 42 / 0.34);
}
.rules-confirm-card h2 {
  margin: 0;
  color: #102372;
  font-size: 0.95rem;
  font-weight: 900;
}
.rules-confirm-card p {
  margin: 0.5rem 0 0;
  color: #334155;
  font-size: 0.8rem;
}
.rules-confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
}
.rules-confirm-actions button {
  height: 2.25rem;
  border: 1px solid #cfd8e6;
  border-radius: 0.5rem;
  background: #fff;
  padding: 0 0.9rem;
  color: #102372;
  font-size: 0.75rem;
  font-weight: 800;
}
.rules-confirm-actions button.danger {
  border-color: #dc2626;
  background: #dc2626;
  color: #fff;
}
</style>
