<template>
  <!--
    ENCIMA DE LOS CONTADORES Y DENTRO DEL MAPA (tanda 5, 21-12-2026): con zoom
    de Windows 125 % el mapa mide ~500 px, el panel era mas alto y los
    contadores del mapa (capa 520) tapaban «Cancelar» y «Guardar»: no se podia
    guardar. Ahora va en la 530 y, si no entra, se desplaza dentro del mapa.

    EN EL TELEFONO ES UNA HOJA ABAJO (14-12-2026), parado y acostado: arriba
    tapaba casi todo el mapa y los toques caian en el formulario. Plegada --lo
    normal mientras se marcan puntos-- muestra el titulo, el nombre y los
    botones; «Más datos» despliega el resto. En pantallas grandes, igual que
    antes.

    REDISEÑO (30-12-2026, pendiente 547d2092): pasos segun el tipo con el
    actual destacado; el radio en metros con numero y deslizador; contador de
    puntos y «Deshacer» en poligono y ruta; grupo con «+ Crear grupo» ahi mismo;
    paleta de colores ademas del selector libre; resumen con tipo, tamaño
    (radio, area en m² o ha, largo) y puntos; «Cancelar» y «Guardar geocerca»
    fijos abajo, con aviso si hay cambios sin guardar. Se mueve arrastrando el
    titulo, se minimiza a una barra con su nombre y recuerda su posicion.
  -->
  <div
    ref="raiz"
    data-prueba="geocerca-formulario"
    data-arrastrable
    :style="arrastre.estilo.value"
    class="absolute left-3 right-3 top-3 z-[530] flex max-h-[calc(100%-24px)] max-w-[360px] flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-lg sm:left-[68px] sm:right-auto sm:w-[340px] max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:z-[545] max-sm:max-h-[60%] max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-2xl acostado:inset-x-auto acostado:left-auto acostado:right-0 acostado:top-auto acostado:bottom-0 acostado:z-[545] acostado:max-h-[60%] acostado:w-[340px] acostado:rounded-b-none acostado:rounded-tr-none"
  >
    <!-- SE MUEVE DESDE AQUI (30-12-2026, geofences-3): arrastrar el titulo. -->
    <header class="flex items-start justify-between gap-2 border-b border-[#edf0f5] px-3 py-2 sm:cursor-move" :class="plegada ? 'max-sm:py-1.5 acostado:py-1.5' : ''" data-prueba="geocerca-mover" title="Arrastrar para mover" @pointerdown="arrastre.alBajar">
      <div class="min-w-0 flex-1">
        <p class="truncate text-[11px] font-black text-[#102372]">{{ helperTitle }}</p>
        <p v-if="minimizado" class="truncate text-[10px] font-semibold text-slate-500" data-prueba="geocerca-barra">{{ nombreActual }} · {{ resumen.tipo }}</p>
        <!-- En la hoja plegada del telefono, el paso actual en una linea. -->
        <p v-else-if="plegada" class="hidden truncate text-[10px] font-bold text-[#ff6600] max-sm:block acostado:block">{{ pasos.actual }}. {{ pasos.pasos[pasos.actual - 1]?.texto }}<template v-if="tipo === 'polygon' || tipo === 'route'"> · {{ textoDePuntos }}</template></p>
      </div>
      <button
        type="button"
        data-prueba="geocerca-mas-datos"
        class="hidden h-7 shrink-0 cursor-pointer items-center rounded-lg border border-[#d8dee8] bg-white px-2 text-[10px] font-black text-[#102372] max-sm:inline-flex acostado:inline-flex"
        :aria-expanded="!plegada"
        @click="plegada = !plegada"
      >
        {{ plegada ? "Más datos ▴" : "Menos ▾" }}
      </button>
      <button
        type="button"
        data-prueba="geocerca-minimizar"
        class="h-7 w-7 shrink-0 rounded-md border border-[#d8dee8] text-[12px] font-black leading-none text-slate-500 transition hover:border-[#ff6600] hover:text-[#ff6600] max-sm:hidden acostado:hidden"
        :title="minimizado ? 'Mostrar' : 'Minimizar'"
        :aria-expanded="!minimizado"
        @click="minimizado = !minimizado"
      >
        {{ minimizado ? "▢" : "–" }}
      </button>
    </header>

    <div v-show="!minimizado" class="min-h-0 flex-1 overflow-y-auto px-3 py-2" :class="plegada ? 'max-sm:py-1.5 acostado:py-1.5' : ''">
      <!-- LOS PASOS: el actual destacado. -->
      <ol class="mb-2 grid grid-cols-3 gap-1" :class="ocultoEnHoja" data-prueba="geocerca-pasos">
        <li
          v-for="paso in pasos.pasos"
          :key="paso.n"
          class="flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] font-black leading-tight"
          :class="paso.n === pasos.actual ? 'bg-[#102372] text-white' : paso.n < pasos.actual ? 'bg-[#eef3ff] text-[#102372]' : 'bg-slate-100 text-slate-400'"
          :data-prueba="paso.n === pasos.actual ? 'geocerca-paso-actual' : undefined"
          :aria-current="paso.n === pasos.actual ? 'step' : undefined"
        >
          <span class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px]" :class="paso.n === pasos.actual ? 'bg-white text-[#102372]' : 'bg-white/70'">{{ paso.n < pasos.actual ? "✓" : paso.n }}</span>
          <span class="min-w-0">{{ paso.texto }}</span>
        </li>
      </ol>
      <p class="mb-2 text-[10px] font-semibold leading-snug text-slate-500" :class="ocultoEnHoja">{{ helperText }}</p>

      <!-- LA API RECHAZO EL GUARDADO (tanda 5): el panel sigue abierto con lo
           escrito y la forma dibujada, y dice por que. -->
      <p
        v-if="errorDeEdicion?.mensaje"
        data-prueba="geocerca-error"
        role="alert"
        class="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700"
      >
        No se guardó: {{ errorDeEdicion.mensaje }}
        <span v-if="errorDeEdicion.campo === 'forma'" class="mt-0.5 block font-semibold">
          Corrige la forma en el mapa y vuelve a guardar.
        </span>
      </p>

      <div class="grid gap-2">
        <label class="block">
          <span class="etiqueta" :class="ocultoEnHoja">Nombre</span>
          <input
            :value="datos.name"
            type="text"
            placeholder="Nombre de la geocerca"
            data-prueba="geocerca-nombre"
            class="campo"
            :aria-invalid="errorDeEdicion?.campo === 'nombre' || undefined"
            :class="errorDeEdicion?.campo === 'nombre' ? '!border-red-400' : ''"
            @input="!editingDraft && campo('name', $event.target.value)"
            @change="editingDraft && campo('name', $event.target.value)"
            @keydown.enter.prevent="$event.target.blur()"
          />
          <span v-if="errorDeEdicion?.campo === 'nombre'" data-prueba="geocerca-error-campo" class="error-campo">{{ errorDeEdicion.mensaje }}</span>
          <span v-if="nombreRepetido" data-prueba="geocerca-nombre-repetido" class="mt-1 block text-[10px] font-bold text-[#a94729]">{{ nombreRepetido }}</span>
        </label>

        <div :class="['contents', ocultoEnHoja]">
          <!-- EL GRUPO, con «+ Crear grupo» ahi mismo: la API crea el grupo
               por su nombre al guardar. -->
          <label class="block">
            <span class="etiqueta">Grupo</span>
            <div v-if="!creandoGrupo" class="flex gap-1.5">
              <select :value="datos.groupName || ''" class="campo min-w-0 flex-1" data-prueba="geocerca-grupo" @change="campo('groupName', $event.target.value)">
                <option value="">Sin grupo</option>
                <option v-if="grupoNuevo" :value="grupoNuevo">{{ grupoNuevo }} (nuevo)</option>
                <option v-for="group in normalizedGeofenceGroups" :key="group.id" :value="group.name">{{ group.label }}</option>
              </select>
              <button type="button" class="boton-chico shrink-0" data-prueba="geocerca-crear-grupo" @click="empezarGrupo">+ Crear grupo</button>
            </div>
            <div v-else class="flex gap-1.5">
              <input
                ref="campoGrupo"
                v-model="nombreDeGrupo"
                type="text"
                maxlength="80"
                placeholder="Nombre del grupo nuevo"
                class="campo min-w-0 flex-1"
                data-prueba="geocerca-grupo-nuevo"
                @keydown.enter.prevent="confirmarGrupo"
                @keydown.esc.prevent="creandoGrupo = false"
              />
              <button type="button" class="boton-chico shrink-0" data-prueba="geocerca-grupo-confirmar" :disabled="!!errorDeGrupo" @click="confirmarGrupo">Usar</button>
              <button type="button" class="boton-chico shrink-0" @click="creandoGrupo = false">×</button>
            </div>
            <span v-if="creandoGrupo && errorDeGrupo" class="error-campo" data-prueba="geocerca-grupo-error">{{ errorDeGrupo }}</span>
            <span v-if="errorDeEdicion?.campo === 'grupo'" data-prueba="geocerca-error-campo" class="error-campo">{{ errorDeEdicion.mensaje }}</span>
          </label>

          <!-- COLOR: paleta y selector libre. -->
          <div class="block">
            <span class="etiqueta">Color</span>
            <div class="flex flex-wrap items-center gap-1.5" data-prueba="geocerca-paleta">
              <button
                v-for="c in PALETA_DE_GEOCERCAS"
                :key="c"
                type="button"
                class="h-6 w-6 rounded-full border-2 transition"
                :class="colorActual === c ? 'border-[#172033] ring-2 ring-[#ff6600]/40' : 'border-white shadow-[0_0_0_1px_#d8dee8]'"
                :style="{ backgroundColor: c }"
                :title="c"
                :aria-label="`Color ${c}`"
                :aria-pressed="colorActual === c"
                :data-prueba="`geocerca-color-${c.slice(1)}`"
                @click="campo('color', c)"
              ></button>
              <label class="relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-[#d8dee8]" title="Otro color" :style="{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }">
                <input :value="colorActual" type="color" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Otro color" data-prueba="geocerca-color-libre" @change="campo('color', $event.target.value)" />
              </label>
            </div>
            <span v-if="errorDeEdicion?.campo === 'color'" data-prueba="geocerca-error-campo" class="error-campo">{{ errorDeEdicion.mensaje }}</span>
          </div>

          <!-- EL RELLENO (solo areas: una ruta es una linea). -->
          <div v-if="tipo !== 'route'" class="block">
            <span class="etiqueta">Opacidad del relleno</span>
            <div class="flex items-center gap-2">
              <input
                :value="Math.round(rellenoActual * 100)"
                type="range"
                min="5"
                max="100"
                step="5"
                class="min-w-0 flex-1 accent-[#102372]"
                aria-label="Opacidad del relleno"
                data-prueba="geocerca-opacidad"
                @input="campo('opacity', Number($event.target.value) / 100)"
              />
              <span class="w-[44px] shrink-0 text-right text-[11px] font-black text-[#102372]" data-prueba="geocerca-opacidad-valor">{{ Math.round(rellenoActual * 100) }} %</span>
            </div>
          </div>

          <!-- EL RADIO: numero y deslizador (circulo con centro). -->
          <div v-if="tipo === 'circle' && (editingDraft || centroDelBorrador)" class="block">
            <span class="etiqueta">Radio (m)</span>
            <div class="flex items-center gap-2">
              <input
                :value="radioActual"
                type="range"
                min="10"
                :max="maxDeslizador"
                step="10"
                class="min-w-0 flex-1 accent-[#102372]"
                aria-label="Radio"
                data-prueba="geocerca-radio-deslizador"
                @input="cambiarRadio($event.target.value)"
              />
              <CampoNumero
                :model-value="radioActual"
                :decimales="0"
                class="campo !w-[96px] shrink-0"
                data-prueba="geocerca-radio"
                @update:model-value="cambiarRadio($event)"
              />
            </div>
          </div>

          <!-- El ancho del corredor solo aplica a una ruta. -->
          <label v-if="tipo === 'route'" class="block">
            <span class="etiqueta">Ancho del corredor (m)</span>
            <CampoNumero
              :model-value="datos.toleranceMeters || 100"
              :decimales="0"
              min="10"
              max="5000"
              class="campo"
              data-prueba="geocerca-ancho"
              @update:model-value="campo('toleranceMeters', Number($event))"
              @keydown.enter.prevent="$event.target.blur()"
            />
            <span v-if="errorDeEdicion?.campo === 'tolerancia'" data-prueba="geocerca-error-campo" class="error-campo">{{ errorDeEdicion.mensaje }}</span>
            <span class="mt-1 block text-[10px] font-semibold leading-snug text-slate-400">
              Cuánto puede alejarse del camino sin contar como desvío.
            </span>
          </label>
        </div>

        <label class="block" :class="ocultoEnHoja">
          <span class="etiqueta">Descripción <span class="normal-case tracking-normal text-slate-400">(opcional)</span></span>
          <textarea
            :value="datos.description || ''"
            rows="2"
            maxlength="500"
            placeholder="Por ejemplo: portón norte, horario de carga…"
            class="campo !h-auto py-1.5 leading-snug"
            data-prueba="geocerca-descripcion"
            @change="campo('description', $event.target.value)"
          ></textarea>
          <span class="mt-0.5 block text-right text-[9px] font-semibold text-slate-400">{{ (datos.description || "").length }}/500</span>
        </label>

        <!-- PUNTOS: contador, deshacer y agregar (polígono y ruta). -->
        <div v-if="tipo === 'polygon' || tipo === 'route'" class="flex flex-wrap items-center gap-1.5" :class="ocultoEnHoja">
          <span class="rounded-md bg-[#f1f5f9] px-2 py-1 text-[10px] font-black text-[#102372]" data-prueba="geocerca-puntos">{{ textoDePuntos }}</span>
          <button v-if="editingDraft" type="button" class="boton-chico" :class="editAddPoint ? '!border-[#FF6600] !bg-[#FF6600] !text-white' : ''" data-prueba="geocerca-agregar-punto" @click="$emit('update-edit-add-point', !editAddPoint)">+ Punto</button>
          <button type="button" class="boton-chico" :disabled="!puedeDeshacer" data-prueba="geocerca-deshacer" @click="deshacer">Deshacer último</button>
        </div>

        <!-- EL RESUMEN de la forma. -->
        <dl class="grid grid-cols-3 gap-1 rounded-lg bg-[#f8fafc] px-2.5 py-2" :class="ocultoEnHoja" data-prueba="geocerca-resumen">
          <div><dt class="etiqueta !mb-0">Tipo</dt><dd class="text-[11px] font-black text-[#102372]">{{ resumen.tipo }}</dd></div>
          <div class="col-span-2"><dt class="etiqueta !mb-0">Tamaño</dt><dd class="text-[11px] font-black text-[#102372]" data-prueba="geocerca-tamano">{{ resumen.tamano }}</dd></div>
        </dl>
      </div>
    </div>

    <!-- BOTONES FIJOS ABAJO, con aviso si hay cambios sin guardar. -->
    <footer v-show="!minimizado || descartando" class="border-t border-[#edf0f5] bg-white px-3 py-2" :class="plegada ? 'max-sm:pt-1.5 acostado:pt-1.5' : ''">
      <div v-if="descartando" class="flex flex-wrap items-center justify-between gap-2" data-prueba="geocerca-pregunta-descartar">
        <p class="text-[11px] font-bold text-[#a94729]">¿Descartar los cambios sin guardar?</p>
        <div class="flex gap-1.5">
          <button type="button" class="boton" data-prueba="geocerca-seguir" @click="descartando = false">Seguir editando</button>
          <button type="button" class="boton !border-red-200 !bg-red-50 !text-red-700" data-prueba="geocerca-descartar" @click="salir">Descartar</button>
        </div>
      </div>
      <div v-else class="flex items-center justify-end gap-1.5">
        <button type="button" class="boton" data-prueba="geocerca-cancelar" @click="cancelar">Cancelar</button>
        <button
          v-if="editingDraft"
          type="button"
          class="boton-primario"
          data-prueba="geocerca-guardar-edicion"
          :disabled="guardando"
          :class="guardando ? 'cursor-wait opacity-60' : ''"
          @click="$emit('save-editing')"
        >
          {{ guardando ? "Guardando…" : "Guardar geocerca" }}
        </button>
        <button
          v-else
          type="button"
          class="boton-primario"
          data-prueba="geocerca-guardar"
          :disabled="!puedeGuardarBorrador"
          :title="puedeGuardarBorrador ? '' : motivoSinGuardar"
          @click="$emit('terminar-borrador')"
        >
          Guardar geocerca
        </button>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue"

import CampoNumero from "../../ui/CampoNumero.vue"
import { useArrastrable } from "../../../composables/ui/useArrastrable.js"
import { DEFAULT_GEOFENCE_COLOR, normalizeGeofenceColor } from "../../../utils/geofenceUtils.js"
import { PALETA_DE_GEOCERCAS, pasosDeGeocerca, resumenDeForma } from "../../../utils/geocercas/medidasDeGeocerca.js"

const props = defineProps({
  // Las de la empresa, para avisar si el nombre ya esta usado (14-12-2026).
  geocercasExistentes: { type: Array, default: () => [] },
  drawMode: { type: String, default: null },
  editingDraft: { type: Object, default: null },
  helperTitle: { type: String, default: "" },
  helperText: { type: String, default: "" },
  draftGeofenceForm: { type: Object, required: true },
  geofenceGroups: { type: Array, default: () => [] },
  draftGeofencePreviewName: { type: String, default: "" },
  editAddPoint: { type: Boolean, default: false },
  editingColor: { type: String, default: DEFAULT_GEOFENCE_COLOR },
  editingPreviewName: { type: String, default: "Geocerca sin nombre" },
  canRemoveLastEditPoint: { type: Boolean, default: false },
  // { mensaje, campo } cuando la API rechazo guardar la edicion.
  errorDeEdicion: { type: Object, default: null },
  guardando: { type: Boolean, default: false },
  // Lo que se va marcando en una geocerca NUEVA (30-12-2026, 547d2092).
  puntosDelBorrador: { type: Array, default: () => [] },
  centroDelBorrador: { type: Object, default: null },
  radioDelBorrador: { type: Number, default: 0 },
})

const emit = defineEmits([
  "update-draft-field",
  "update-editing-meta",
  "update-edit-add-point",
  "remove-last-edit-point",
  "save-editing",
  "cancel-editing",
  "radio-borrador",
  "terminar-borrador",
  "deshacer-punto",
  "cancelar-borrador",
])

const raiz = ref(null)
const arrastre = useArrastrable({ clave: "geocerca", elemento: raiz })
const minimizado = ref(false)
// La hoja del telefono arranca PLEGADA: mientras se marcan puntos se ve el
// nombre y los botones, y el mapa queda libre. En pantallas grandes no pliega.
const plegada = ref(true)
// Con un error, la hoja se despliega: el campo con el problema tiene que verse.
watch(() => props.errorDeEdicion, (e) => { if (e) { plegada.value = false; minimizado.value = false } })
const ocultoEnHoja = computed(() => (plegada.value ? "max-sm:hidden acostado:hidden" : ""))

const tipo = computed(() => props.editingDraft?.type || props.drawMode || "")
const datos = computed(() => props.editingDraft || props.draftGeofenceForm || {})
const campo = (nombre, valor) => {
  if (props.editingDraft) emit("update-editing-meta", nombre, valor)
  else emit("update-draft-field", nombre, valor)
}
const nombreActual = computed(() => (props.editingDraft ? props.editingPreviewName : props.draftGeofencePreviewName) || "Geocerca")
const rellenoActual = computed(() => {
  const o = Number(datos.value.opacity)
  return Number.isFinite(o) && o > 0 ? o : 0.12
})
const colorActual = computed(() => normalizeGeofenceColor(props.editingDraft ? props.editingColor : props.draftGeofenceForm.color))

// LOS PUNTOS que cuentan: los marcados (en una ruta, los clics y no el trazado).
const puntosActuales = computed(() => {
  if (!props.editingDraft) return props.puntosDelBorrador || []
  const d = props.editingDraft
  if (d.type === "route" && Array.isArray(d.marcados) && d.marcados.length >= 2) return d.marcados
  return d.coordinates || []
})
const radioActual = computed(() => Math.round(Number(props.editingDraft ? props.editingDraft.radius : props.radioDelBorrador) || 0))
const maxDeslizador = computed(() => Math.max(2000, Math.ceil((radioActual.value * 1.5) / 100) * 100))
const cambiarRadio = (v) => {
  const m = Math.round(Number(v))
  if (!Number.isFinite(m) || m < 10) return
  if (props.editingDraft) emit("update-editing-meta", "radius", m)
  else emit("radio-borrador", m)
}

const pasos = computed(() => pasosDeGeocerca({
  tipo: tipo.value,
  editando: Boolean(props.editingDraft),
  puntos: puntosActuales.value.length,
  tieneCentro: Boolean(props.centroDelBorrador),
}))
const resumen = computed(() => {
  // En una ruta el largo es el del trazado (lo que se vigila), los puntos los marcados.
  const d = props.editingDraft
  const forma = d?.type === "route" ? d.coordinates : puntosActuales.value
  const r = resumenDeForma({ tipo: tipo.value, radio: radioActual.value, puntos: forma })
  return r
})
const textoDePuntos = computed(() => {
  const n = puntosActuales.value.length
  const minimo = tipo.value === "polygon" ? 3 : 2
  const base = `${n} ${n === 1 ? "punto" : "puntos"}`
  return n < minimo ? `${base} · mínimo ${minimo} puntos` : base
})
const puedeDeshacer = computed(() => (props.editingDraft ? props.canRemoveLastEditPoint : puntosActuales.value.length > 0))
const deshacer = () => (props.editingDraft ? emit("remove-last-edit-point") : emit("deshacer-punto"))

const puedeGuardarBorrador = computed(() => {
  if (tipo.value === "circle") return Boolean(props.centroDelBorrador) && props.radioDelBorrador >= 10
  if (tipo.value === "polygon") return puntosActuales.value.length >= 3
  if (tipo.value === "route") return puntosActuales.value.length >= 2
  return false
})
const motivoSinGuardar = computed(() => {
  if (tipo.value === "circle") return props.centroDelBorrador ? "El radio tiene que ser de 10 m o más." : "Primero haz clic en el centro."
  return tipo.value === "polygon" ? "Marca al menos 3 puntos." : "Marca al menos 2 puntos."
})

// EL GRUPO NUEVO, por su nombre.
const creandoGrupo = ref(false)
const nombreDeGrupo = ref("")
const grupoNuevo = ref("")
const campoGrupo = ref(null)
const clave = (t) => String(t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()
const errorDeGrupo = computed(() => {
  const n = nombreDeGrupo.value.trim()
  if (!n) return "Escribe el nombre del grupo."
  if (clave(n) === "sin grupo") return "«Sin grupo» está reservado."
  return ""
})
const empezarGrupo = async () => {
  nombreDeGrupo.value = ""
  creandoGrupo.value = true
  await nextTick()
  campoGrupo.value?.focus()
}
const confirmarGrupo = () => {
  if (errorDeGrupo.value) return
  const n = nombreDeGrupo.value.trim()
  const existente = normalizedGeofenceGroups.value.find((g) => clave(g.name) === clave(n))
  if (!existente) grupoNuevo.value = n
  campo("groupName", existente ? existente.name : n)
  creandoGrupo.value = false
}

// CAMBIOS SIN GUARDAR: en una nueva, si ya se marco algo; al editar, si algo
// difiere de lo guardado.
const original = computed(() => (props.editingDraft ? props.geocercasExistentes.find((g) => g?.id === props.editingDraft.id) : null))
const firma = (g) => JSON.stringify(g ? [g.name, g.groupName || "", normalizeGeofenceColor(g.color), g.toleranceMeters || null, g.radius || null, g.center || null, g.coordinates || null, g.marcados || null, g.opacity ?? null, g.description || ""] : null)
const hayCambios = computed(() => {
  if (props.editingDraft) return Boolean(original.value) && firma(original.value) !== firma(props.editingDraft)
  return Boolean(props.centroDelBorrador) || (props.puntosDelBorrador || []).length > 0
})
const descartando = ref(false)
const salir = () => {
  descartando.value = false
  if (props.editingDraft) emit("cancel-editing")
  else emit("cancelar-borrador")
}
const cancelar = () => {
  if (hayCambios.value) { descartando.value = true; minimizado.value = false; return }
  salir()
}

// MISMO NOMBRE QUE OTRA (14-12-2026): se avisa, no se impide -- dos bodegas
// pueden llamarse igual en ciudades distintas. Se compara como en la API
// (`geocercas_iguales.nombre_normalizado`): sin mayusculas, tildes ni espacios
// de mas.
const normalizarNombre = (t) =>
  String(t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).filter(Boolean).join(" ")
const nombreRepetido = computed(() => {
  const propio = props.editingDraft?.id
  const nombre = props.editingDraft ? props.editingDraft.name : props.draftGeofenceForm?.name
  const k = normalizarNombre(nombre)
  if (!k) return ""
  const otra = props.geocercasExistentes.find((g) => g?.id !== propio && normalizarNombre(g?.name) === k)
  return otra ? `Ya existe una geocerca llamada «${otra.name}»: va a quedar otra con el mismo nombre.` : ""
})

const normalizedGeofenceGroups = computed(() => {
  const groupsByName = new Map()
  props.geofenceGroups.forEach((group) => {
    const name = String(group?.name || group?.label || group || "").trim()
    if (!name) return
    groupsByName.set(name.toLocaleLowerCase("es"), { id: String(group?.id || name), name, label: group?.label || name })
  })
  return Array.from(groupsByName.values()).sort((a, b) => a.label.localeCompare(b.label, "es", { sensitivity: "base" }))
})
</script>

<style scoped>
.etiqueta { margin-bottom: 4px; display: block; font-size: 10px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; color: #94a3b8; }
.campo { height: 34px; width: 100%; border-radius: 8px; border: 1px solid #e2e8f0; background: #fff; padding: 0 10px; font-size: 12px; font-weight: 600; color: #334155; outline: none; transition: border-color 0.15s; }
.campo:focus { border-color: #102372; }
.error-campo { margin-top: 4px; display: block; font-size: 10px; font-weight: 700; color: #b91c1c; }
.boton-chico { height: 28px; border-radius: 6px; border: 1px solid #d8dee8; background: #fff; padding: 0 8px; font-size: 10px; font-weight: 900; color: #102372; transition: border-color 0.15s, color 0.15s; }
.boton-chico:hover:not(:disabled) { border-color: #ff6600; color: #ff6600; }
.boton-chico:disabled { opacity: 0.45; cursor: not-allowed; }
.boton { height: 34px; border-radius: 8px; border: 1px solid #d8dee8; background: #fff; padding: 0 12px; font-size: 11px; font-weight: 900; color: #102372; }
.boton:hover { border-color: #ff6600; color: #ff6600; }
.boton-primario { height: 34px; border-radius: 8px; border: 0; background: #102372; padding: 0 14px; font-size: 11px; font-weight: 900; color: #fff; }
.boton-primario:hover:not(:disabled) { background: #0c1b59; }
.boton-primario:disabled { background: #cbd5e1; cursor: not-allowed; }
footer { padding-bottom: max(6px, env(safe-area-inset-bottom)); }
</style>

<style>
/* Con la hoja abierta en el telefono, los botones + y − del mapa quedaban
   encima de «Guardar geocerca»: se esconden mientras tanto (se acerca con los
   dedos). */
@media (max-width: 639px) {
  body:has([data-prueba="geocerca-formulario"]) .leaflet-bottom.leaflet-right { display: none; }
}
</style>
