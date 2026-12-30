<!--
  EL FILTRO DE FECHA Y HORA DEL ITINERARIO, COMO ICONO (30-12-2026, pendiente
  be43e51b). Reemplaza la fila «Hora desde / Hora hasta» y los dos campos de
  «Fecha»: un boton con calendario en la barra de «Eventos del recorrido» que
  abre un panel flotante (no un cuadro que tape todo) con los atajos, un
  calendario de un mes donde se elige un dia o un rango, «Desde» y «Hasta» con
  su fecha y su hora en 24 h, «Limpiar» y «Aplicar». En el telefono es una hoja
  abajo. Se cierra con un clic afuera o con Esc.

  Los atajos son LOS MISMOS de arriba (emite `atajo` con su valor), asi que no
  hay dos controles que hagan lo mismo de dos maneras. El atajo se aplica en
  el acto y cierra el panel.
-->
<template>
  <button
    ref="boton"
    type="button"
    class="relative flex h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 text-[10px] font-black transition"
    :class="hayFiltro ? 'border-[#FF6600]/40 bg-[#fff7ed] text-[#FF6600]' : 'border-[#d8dee8] bg-[#f8fafc] text-[#102372] hover:bg-white hover:text-[#FF6600]'"
    :title="`Fecha y hora: ${rotulo}`"
    :aria-label="`Fecha y hora: ${rotulo}`"
    :aria-expanded="abierto"
    data-prueba="boton-fecha-hora"
    @pointerdown.stop
    @click.stop="alternar"
  >
    <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
    <span class="max-w-[150px] truncate" data-prueba="fecha-hora-rotulo">{{ rotulo }}</span>
    <span v-if="hayFiltro" class="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#FF6600]" data-prueba="fecha-hora-punto" aria-hidden="true"></span>
  </button>

  <Teleport to="body">
    <div
      v-if="abierto"
      ref="panel"
      class="filtro-fh"
      :class="{ 'es-hoja': esHoja }"
      :style="esHoja ? {} : posicion"
      role="dialog"
      aria-label="Fecha y hora del itinerario"
      data-prueba="panel-fecha-hora"
      @keydown.esc.stop="cerrar"
    >
      <div class="filtro-fh-cuerpo">
        <nav class="filtro-fh-atajos" aria-label="Atajos">
          <button
            v-for="a in ATAJOS"
            :key="a.valor"
            type="button"
            :class="{ activo: rango === a.valor }"
            :data-prueba="`fecha-hora-atajo-${a.valor}`"
            @click="elegirAtajo(a.valor)"
          >{{ a.rotulo }}</button>
        </nav>

        <div class="filtro-fh-calendario">
          <header>
            <button type="button" aria-label="Mes anterior" data-prueba="fh-mes-anterior" @click="mes = mesSiguiente(mes, -1)">‹</button>
            <select :value="mes.mes" aria-label="Mes" data-prueba="fh-mes" @change="mes = { ...mes, mes: Number($event.target.value) }">
              <option v-for="(m, i) in MESES" :key="m" :value="i + 1">{{ m }}</option>
            </select>
            <select :value="mes.anio" aria-label="Año" data-prueba="fh-anio" @change="mes = { ...mes, anio: Number($event.target.value) }">
              <option v-for="a in anios" :key="a" :value="a">{{ a }}</option>
            </select>
            <button type="button" aria-label="Mes siguiente" data-prueba="fh-mes-siguiente" @click="mes = mesSiguiente(mes, 1)">›</button>
          </header>
          <div class="dias-semana"><span v-for="(d, i) in DIAS_SEMANA" :key="i">{{ d }}</span></div>
          <div v-for="(semana, i) in semanas" :key="i" class="semana">
            <template v-for="(dia, j) in semana" :key="j">
              <button
                v-if="dia"
                type="button"
                :disabled="dia > hoy"
                :class="{ extremo: dia === borrador.desde || dia === borrador.hasta, adentro: dia > borrador.desde && dia < borrador.hasta, hoy: dia === hoy }"
                :data-prueba="`fh-dia-${dia}`"
                @click="elegirDia(dia)"
              >{{ Number(dia.slice(8)) }}</button>
              <span v-else></span>
            </template>
          </div>
        </div>
      </div>

      <div class="filtro-fh-campos">
        <label>
          Desde
          <span class="fila">
            <CampoFecha v-model="borrador.desde" :max="hoy" class="campo" data-prueba="fh-desde-fecha" />
            <CampoHora v-model="borrador.horaDesde" etiqueta="Desde" clase-campo="campo-hora" />
          </span>
        </label>
        <label>
          Hasta
          <span class="fila">
            <CampoFecha v-model="borrador.hasta" :max="hoy" class="campo" data-prueba="fh-hasta-fecha" />
            <CampoHora v-model="borrador.horaHasta" etiqueta="Hasta" clase-campo="campo-hora" />
          </span>
        </label>
      </div>
      <p v-if="error" role="alert" class="filtro-fh-error" data-prueba="fh-error">{{ error }}</p>

      <footer>
        <button type="button" class="secundario" data-prueba="fh-limpiar" @click="limpiar">Limpiar</button>
        <button type="button" class="primario" :disabled="Boolean(error)" data-prueba="fh-aplicar" @click="aplicar">Aplicar</button>
      </footer>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue"

import CampoFecha from "../../ui/CampoFecha.vue"
import CampoHora from "../../ui/CampoHora.vue"
import { DIAS_SEMANA, MESES, mesSiguiente, semanasDelMes } from "../../../utils/fechaChilena.js"
import { diaDeChile } from "../../../utils/bandeja/periodoDeLaBandeja.js"
import { HORA_DESDE_DEFECTO, HORA_HASTA_DEFECTO, errorDeVentana, hayFiltroDeHora } from "../../../utils/activos/ventanaHoraria.js"

const props = defineProps({
  desde: { type: String, default: "" },
  hasta: { type: String, default: "" },
  horaDesde: { type: String, default: "" },
  horaHasta: { type: String, default: "" },
  rango: { type: String, default: "" },
})
const emit = defineEmits(["aplicar", "atajo"])

const ATAJOS = [
  { valor: "today", rotulo: "Hoy" },
  { valor: "yesterday", rotulo: "Ayer" },
  { valor: "week", rotulo: "Esta semana" },
  { valor: "last-week", rotulo: "Última semana" },
]

const hoy = diaDeChile()
const abierto = ref(false)
const boton = ref(null)
const panel = ref(null)
const posicion = ref({})
const esHoja = ref(false)
const borrador = reactive({ desde: "", hasta: "", horaDesde: HORA_DESDE_DEFECTO, horaHasta: HORA_HASTA_DEFECTO })
const mes = ref({ anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) })
const eligiendoHasta = ref(false)

const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}` : "")
const hayFiltro = computed(() => hayFiltroDeHora(props.horaDesde, props.horaHasta))
const rotulo = computed(() => {
  if (!hayFiltro.value) return "Todo el período"
  const a = props.horaDesde || HORA_DESDE_DEFECTO, b = props.horaHasta || HORA_HASTA_DEFECTO
  return props.desde === props.hasta
    ? `${ddmm(props.desde)} ${a}–${b}`
    : `${ddmm(props.desde)} ${a} – ${ddmm(props.hasta)} ${b}`
})
const anios = computed(() => Array.from({ length: 4 }, (_, i) => Number(hoy.slice(0, 4)) - 3 + i))
const semanas = computed(() => semanasDelMes(mes.value.anio, mes.value.mes))
const error = computed(() => {
  if (!borrador.desde || !borrador.hasta) return "Elige las dos fechas."
  if (borrador.hasta < borrador.desde) return "La fecha «Hasta» tiene que ser igual o posterior a «Desde»."
  return errorDeVentana({ desde: borrador.desde, hasta: borrador.hasta, horaDesde: borrador.horaDesde, horaHasta: borrador.horaHasta })
})

const copiarDeProps = ({ horas = true } = {}) => {
  borrador.desde = props.desde
  borrador.hasta = props.hasta
  if (horas) {
    borrador.horaDesde = props.horaDesde || HORA_DESDE_DEFECTO
    borrador.horaHasta = props.horaHasta || HORA_HASTA_DEFECTO
  }
  if (props.desde) mes.value = { anio: Number(props.desde.slice(0, 4)), mes: Number(props.desde.slice(5, 7)) }
  eligiendoHasta.value = false
}

const ubicar = () => {
  esHoja.value = window.innerWidth < 640
  if (esHoja.value || !boton.value) return
  const r = boton.value.getBoundingClientRect()
  const ancho = Math.min(520, window.innerWidth - 16)
  const alto = panel.value?.offsetHeight || 420
  const left = Math.max(8, Math.min(r.right - ancho, window.innerWidth - ancho - 8))
  const abajo = r.bottom + 6
  const top = abajo + alto > window.innerHeight - 8 ? Math.max(8, r.top - alto - 6) : abajo
  posicion.value = { left: `${left}px`, top: `${top}px`, width: `${ancho}px` }
}

const abrir = async () => {
  copiarDeProps()
  abierto.value = true
  ubicar()
  await nextTick()
  ubicar()
}
const cerrar = () => { abierto.value = false }
const alternar = () => (abierto.value ? cerrar() : abrir())

const elegirDia = (dia) => {
  if (!eligiendoHasta.value || dia < borrador.desde) {
    borrador.desde = dia
    borrador.hasta = dia
    eligiendoHasta.value = true
  } else {
    borrador.hasta = dia
    eligiendoHasta.value = false
  }
}
// El atajo se aplica en el acto (vuelve a buscar el periodo) y cierra el panel.
const elegirAtajo = (valor) => {
  emit("atajo", valor)
  cerrar()
}
const limpiar = () => {
  borrador.horaDesde = HORA_DESDE_DEFECTO
  borrador.horaHasta = HORA_HASTA_DEFECTO
}
const aplicar = () => {
  if (error.value) return
  emit("aplicar", { ...borrador })
  cerrar()
}

const alClicAfuera = (e) => {
  if (!abierto.value) return
  if (panel.value?.contains(e.target) || boton.value?.contains(e.target)) return
  // El calendario de CampoFecha y las listas viven en la capa superior: no cuentan como afuera.
  if (e.target.closest?.('[data-prueba="calendario"]')) return
  cerrar()
}
const alEsc = (e) => { if (e.key === "Escape" && abierto.value) cerrar() }
watch(abierto, (si) => {
  if (si) {
    document.addEventListener("pointerdown", alClicAfuera, true)
    document.addEventListener("keydown", alEsc)
    window.addEventListener("resize", ubicar)
  } else {
    document.removeEventListener("pointerdown", alClicAfuera, true)
    document.removeEventListener("keydown", alEsc)
    window.removeEventListener("resize", ubicar)
  }
})
onBeforeUnmount(() => { abierto.value = false })
</script>

<style scoped>
.filtro-fh { position: fixed; z-index: var(--capa-menu-contextual, 4800); display: grid; gap: 10px; padding: 12px; max-height: calc(100vh - 16px); overflow-y: auto; border: 1px solid #d8dee8; border-radius: 12px; background: #fff; box-shadow: 0 16px 40px rgba(16, 35, 114, 0.18); color: #172033; font-size: 12px; }
.filtro-fh.es-hoja { left: 0; right: 0; bottom: 0; top: auto; width: auto; max-height: 85vh; border-radius: 16px 16px 0 0; padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }
.filtro-fh-cuerpo { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 12px; }
.es-hoja .filtro-fh-cuerpo { grid-template-columns: minmax(0, 1fr); }
.filtro-fh-atajos { display: flex; flex-direction: column; gap: 4px; }
.es-hoja .filtro-fh-atajos { flex-direction: row; flex-wrap: wrap; }
.filtro-fh-atajos button { min-height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid #d8dee8; background: #f8fafc; text-align: left; font-size: 11px; font-weight: 800; color: #102372; }
.filtro-fh-atajos button.activo { border-color: #102372; background: #102372; color: #fff; }
.filtro-fh-calendario header { display: flex; align-items: center; gap: 4px; margin-bottom: 6px; }
.filtro-fh-calendario header button { width: 28px; height: 28px; border-radius: 6px; border: 1px solid #d8dee8; background: #fff; font-weight: 800; color: #102372; }
.filtro-fh-calendario header select { flex: 1; min-width: 0; height: 28px; border: 1px solid #d8dee8; border-radius: 6px; font-size: 11px; font-weight: 700; color: #102372; text-transform: capitalize; }
.dias-semana, .semana { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; }
.dias-semana span { text-align: center; font-size: 10px; font-weight: 800; color: #5f7396; }
.semana button { height: 30px; border-radius: 6px; border: 0; background: transparent; font-size: 11px; font-weight: 700; color: #172033; }
.semana button:hover:not(:disabled) { background: #eef2ff; }
.semana button:disabled { color: #cbd5e1; }
.semana button.hoy { box-shadow: inset 0 0 0 1px #FF6600; }
.semana button.adentro { background: #eef2ff; border-radius: 0; }
.semana button.extremo { background: #102372; color: #fff; }
.filtro-fh-campos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.es-hoja .filtro-fh-campos { grid-template-columns: minmax(0, 1fr); }
.filtro-fh-campos label { display: grid; gap: 4px; font-size: 10px; font-weight: 800; color: #5f7396; }
.filtro-fh-campos .fila { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.filtro-fh-campos :deep(.campo) { width: 110px; height: 32px; border: 1px solid #d8dee8; border-radius: 8px; padding: 0 8px; font-size: 12px; font-weight: 700; color: #172033; }
.filtro-fh-campos :deep(.campo-hora) { height: 32px; border: 1px solid #d8dee8; border-radius: 8px; padding: 0 4px; font-size: 12px; font-weight: 700; color: #102372; }
.filtro-fh-error { margin: 0; font-size: 11px; font-weight: 700; color: #b91c1c; }
.filtro-fh footer { display: flex; justify-content: flex-end; gap: 8px; }
.filtro-fh footer button { height: 36px; padding: 0 14px; border-radius: 8px; font-size: 12px; font-weight: 800; }
.filtro-fh footer .secundario { border: 1px solid #d8dee8; background: #fff; color: #102372; }
.filtro-fh footer .primario { border: 0; background: #102372; color: #fff; }
.filtro-fh footer .primario:disabled { background: #cbd5e1; }
</style>
