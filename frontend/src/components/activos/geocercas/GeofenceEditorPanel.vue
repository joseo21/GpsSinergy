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
  -->
  <div
    data-prueba="geocerca-formulario"
    data-arrastrable
    :style="arrastre.estilo.value"
    class="absolute left-3 right-3 top-3 z-[530] max-h-[calc(100%-24px)] max-w-[360px] overflow-y-auto rounded-xl border border-[#d8dee8] bg-white px-3 py-2 shadow-lg sm:left-[68px] sm:right-auto max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:z-[545] max-sm:max-h-[60%] max-sm:max-w-none max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:pb-[max(8px,env(safe-area-inset-bottom))] acostado:inset-x-auto acostado:left-auto acostado:right-0 acostado:top-auto acostado:bottom-0 acostado:z-[545] acostado:max-h-[60%] acostado:w-[340px] acostado:overflow-y-auto acostado:rounded-b-none acostado:rounded-tr-none"
  >
    <!-- SE MUEVE DESDE AQUI (30-12-2026, geofences-3): arrastrar el titulo. -->
    <div class="flex items-start justify-between gap-2 sm:cursor-move" data-prueba="geocerca-mover" title="Arrastrar para mover" @pointerdown="arrastre.alBajar">
      <div class="min-w-0">
        <p class="text-[11px] font-black text-[#102372]">
          {{ helperTitle }}
        </p>

        <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
          {{ helperText }}
        </p>
      </div>

      <button
        type="button"
        data-prueba="geocerca-mas-datos"
        class="hidden h-8 shrink-0 cursor-pointer items-center rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[10px] font-black text-[#102372] max-sm:inline-flex acostado:inline-flex"
        :aria-expanded="!plegada"
        @click="plegada = !plegada"
      >
        {{ plegada ? "Más datos ▴" : "Menos ▾" }}
      </button>
    </div>

    <div v-if="drawMode && !editingDraft" class="mt-3 grid gap-2 border-t border-[#edf0f5] pt-3">
      <label class="block">
        <span class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
          Nombre
        </span>

        <input
          :value="draftGeofenceForm.name"
          type="text"
          placeholder="Nombre de la geocerca"
          class="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#102372]"
          @input="$emit('update-draft-field', 'name', $event.target.value)"
        />
        <span
          v-if="nombreRepetido"
          data-prueba="geocerca-nombre-repetido"
          class="mt-1 block text-[10px] font-bold text-[#a94729]"
        >
          {{ nombreRepetido }}
        </span>
      </label>

      <div :class="['contents', ocultoEnHoja]">

      <label class="block">
        <span class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
          Grupo
        </span>

        <select
          :value="draftGeofenceForm.groupName"
          class="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 outline-none transition focus:border-[#102372]"
          @change="$emit('update-draft-field', 'groupName', $event.target.value)"
        >
          <option value="">Sin grupo</option>

          <option v-for="group in normalizedGeofenceGroups" :key="group.id" :value="group.name">
            {{ group.label }}
          </option>
        </select>
      </label>

      <div class="grid grid-cols-2 gap-2">
        <label class="block">
          <span
            class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400"
          >
            Color
          </span>

          <input
            :value="draftColor"
            type="color"
            class="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
            @input="$emit('update-draft-field', 'color', $event.target.value)"
          />
        </label>

        <div class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <span class="block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
            Tipo
          </span>

          <p class="mt-1 text-[11px] font-black text-[#102372]">
            {{ drawModeLabel }}
          </p>
        </div>
      </div>

      <!--
        El ancho del corredor solo aplica a una ruta. Estaba fijo en 100 m
        y no habia forma de cambiarlo desde la interfaz, asi que una ruta
        urbana y una faena vigilaban con el mismo margen.
      -->
      <label v-if="drawMode === 'route'" class="block">
        <span class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
          Ancho del corredor (m)
        </span>

        <CampoNumero
          :model-value="draftGeofenceForm.toleranceMeters"
          :decimales="0"
          min="10"
          max="5000"
          class="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 outline-none transition focus:border-[#102372]"
          @update:model-value="$emit('update-draft-field', 'toleranceMeters', Number($event))"
        />

        <span class="mt-1 block text-[10px] font-semibold leading-snug text-slate-400">
          Cuanto puede alejarse del camino sin contar como desvio. El trazado sigue las calles
          reales, asi que no hace falta un margen grande para compensar las curvas.
        </span>
      </label>

      <div class="flex items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-3 py-2">
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
            Vista previa
          </p>

          <p class="mt-0.5 truncate text-[11px] font-black text-slate-700">
            {{ draftGeofencePreviewName }}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <span
            class="h-5 w-5 rounded-full border border-slate-200"
            :style="{ backgroundColor: draftColor }"
            title="Color"
          ></span>
        </div>
      </div>
      </div>
    </div>

    <div v-if="editingDraft" class="mt-3 grid gap-2 border-t border-[#edf0f5] pt-3">
      <!-- LA API RECHAZO EL GUARDADO (tanda 5): el panel sigue abierto con lo
           escrito y la forma dibujada, y dice por que. -->
      <p
        v-if="errorDeEdicion?.mensaje"
        data-prueba="geocerca-error"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700"
      >
        No se guardó: {{ errorDeEdicion.mensaje }}
        <span v-if="errorDeEdicion.campo === 'forma'" class="mt-0.5 block font-semibold">
          Corrige la forma en el mapa y vuelve a guardar.
        </span>
      </p>
      <label class="block">
        <span class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
          Nombre
        </span>

        <input
          :value="editingDraft.name"
          type="text"
          placeholder="Nombre de la geocerca"
          class="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#102372]"
          :aria-invalid="errorDeEdicion?.campo === 'nombre' || undefined"
          :class="errorDeEdicion?.campo === 'nombre' ? '!border-red-400' : ''"
          @change="$emit('update-editing-meta', 'name', $event.target.value)"
          @keydown.enter.prevent="$event.target.blur()"
        />
        <span v-if="errorDeEdicion?.campo === 'nombre'" data-prueba="geocerca-error-campo" class="mt-1 block text-[10px] font-bold text-red-700">
          {{ errorDeEdicion.mensaje }}
        </span>
        <span
          v-if="nombreRepetido"
          data-prueba="geocerca-nombre-repetido"
          class="mt-1 block text-[10px] font-bold text-[#a94729]"
        >
          {{ nombreRepetido }}
        </span>
      </label>

      <div :class="['contents', ocultoEnHoja]">

      <label class="block">
        <span class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
          Grupo
        </span>

        <select
          :value="editingDraft.groupName"
          class="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 outline-none transition focus:border-[#102372]"
          @change="$emit('update-editing-meta', 'groupName', $event.target.value)"
          @keydown.enter.prevent="$event.target.blur()"
        >
          <option value="">Sin grupo</option>

          <option v-for="group in normalizedGeofenceGroups" :key="group.id" :value="group.name">
            {{ group.label }}
          </option>
        </select>
        <span v-if="errorDeEdicion?.campo === 'grupo'" data-prueba="geocerca-error-campo" class="mt-1 block text-[10px] font-bold text-red-700">
          {{ errorDeEdicion.mensaje }}
        </span>
      </label>

      <div class="grid grid-cols-2 gap-2">
        <label class="block">
          <span
            class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400"
          >
            Color
          </span>

          <input
            :value="currentEditingColor"
            type="color"
            class="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
            @change="$emit('update-editing-meta', 'color', $event.target.value)"
          />
          <span v-if="errorDeEdicion?.campo === 'color'" data-prueba="geocerca-error-campo" class="mt-1 block text-[10px] font-bold text-red-700">
            {{ errorDeEdicion.mensaje }}
          </span>
        </label>

        <div class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <span class="block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
            Tipo
          </span>

          <p class="mt-1 text-[11px] font-black text-[#102372]">
            {{ editingTypeLabel }}
          </p>
        </div>
      </div>

      <label v-if="editingDraft.type === 'route'" class="block">
        <span class="mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
          Ancho del corredor (m)
        </span>

        <CampoNumero
          :model-value="editingDraft.toleranceMeters || 100"
          :decimales="0"
          min="10"
          max="5000"
          class="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 outline-none transition focus:border-[#102372]"
          @update:model-value="$emit('update-editing-meta', 'toleranceMeters', Number($event))"
          @keydown.enter.prevent="$event.target.blur()"
        />
        <span v-if="errorDeEdicion?.campo === 'tolerancia'" data-prueba="geocerca-error-campo" class="mt-1 block text-[10px] font-bold text-red-700">
          {{ errorDeEdicion.mensaje }}
        </span>
      </label>

      <!--
        Largo y numero de puntos del trazado. Con la ruta pegada a las
        calles los puntos son los del camino real y no los clics: verlos
        es la forma de notar que el trazado se calculo y no quedaron
        rectas entre esquinas.
      -->
      <div v-if="rutaResumen" class="grid grid-cols-2 gap-2 rounded-lg bg-[#f8fafc] px-3 py-2">
        <div>
          <span class="block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
            Largo
          </span>

          <p class="mt-0.5 text-[11px] font-black text-[#102372]">{{ rutaResumen.largoLabel }}</p>
        </div>

        <div>
          <span class="block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
            Puntos del trazado
          </span>

          <p class="mt-0.5 text-[11px] font-black text-[#102372]">{{ rutaResumen.puntos }}</p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-3 py-2">
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
            Vista previa
          </p>

          <p class="mt-0.5 truncate text-[11px] font-black text-slate-700">
            {{ editingPreviewName }}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <span
            class="h-5 w-5 rounded-full border border-slate-200"
            :style="{ backgroundColor: currentEditingColor }"
            title="Color"
          ></span>
        </div>
      </div>
      </div>
    </div>

    <div
      v-if="editingDraft?.type === 'polygon' || editingDraft?.type === 'route'"
      class="mt-2 flex flex-wrap gap-2"
    >
      <button
        type="button"
        class="cursor-pointer rounded-md bg-[#eef3ff] px-2 py-1 text-[10px] font-black text-[#102372] transition hover:bg-[#dbe6ff]"
        :class="editAddPoint ? 'bg-[#FF6600] text-white hover:bg-[#FF6600]' : ''"
        @click="$emit('update-edit-add-point', !editAddPoint)"
      >
        + Punto
      </button>

      <button
        type="button"
        class="cursor-pointer rounded-md bg-red-50 px-2 py-1 text-[10px] font-black text-red-600 transition hover:bg-red-100"
        :disabled="!canRemoveLastEditPoint"
        :class="!canRemoveLastEditPoint ? 'cursor-not-allowed opacity-50' : ''"
        @click="$emit('remove-last-edit-point')"
      >
        Quitar último
      </button>

      <button
        type="button"
        class="cursor-pointer rounded-md border border-[#d8dee8] bg-white px-2 py-1 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
        @click="$emit('cancel-editing')"
      >
        Cancelar
      </button>

      <button
        type="button"
        class="cursor-pointer rounded-md bg-[#102372] px-2 py-1 text-[10px] font-black text-white transition hover:bg-[#0c1b59]"
        data-prueba="geocerca-guardar-edicion"
        :disabled="guardando"
        :class="guardando ? 'cursor-wait opacity-60' : ''"
        @click="$emit('save-editing')"
      >
        {{ guardando ? "Guardando…" : "Guardar" }}
      </button>
    </div>

    <div v-if="editingDraft?.type === 'circle'" class="mt-2 flex gap-2">
      <button
        type="button"
        class="cursor-pointer rounded-md border border-[#d8dee8] bg-white px-2 py-1 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
        @click="$emit('cancel-editing')"
      >
        Cancelar
      </button>

      <button
        type="button"
        class="cursor-pointer rounded-md bg-[#102372] px-2 py-1 text-[10px] font-black text-white transition hover:bg-[#0c1b59]"
        data-prueba="geocerca-guardar-edicion"
        :disabled="guardando"
        :class="guardando ? 'cursor-wait opacity-60' : ''"
        @click="$emit('save-editing')"
      >
        {{ guardando ? "Guardando…" : "Guardar" }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { useArrastrable } from "../../../composables/ui/useArrastrable.js"
const arrastre = useArrastrable()
import CampoNumero from "../../ui/CampoNumero.vue"
import { computed, ref, watch } from "vue"

import { DEFAULT_GEOFENCE_COLOR, normalizeGeofenceColor } from "../../../utils/geofenceUtils.js"
import { resumenDeRuta } from "../../../utils/activos/routeGeofenceUtils.js"

const props = defineProps({
  // Las de la empresa, para avisar si el nombre ya esta usado (14-12-2026).
  geocercasExistentes: {
    type: Array,
    default: () => [],
  },
  drawMode: {
    type: String,
    default: null,
  },
  editingDraft: {
    type: Object,
    default: null,
  },
  helperTitle: {
    type: String,
    default: "",
  },
  helperText: {
    type: String,
    default: "",
  },
  draftGeofenceForm: {
    type: Object,
    required: true,
  },
  geofenceGroups: {
    type: Array,
    default: () => [],
  },
  draftGeofencePreviewName: {
    type: String,
    default: "",
  },
  editAddPoint: {
    type: Boolean,
    default: false,
  },
  editingColor: {
    type: String,
    default: DEFAULT_GEOFENCE_COLOR,
  },
  editingPreviewName: {
    type: String,
    default: "Geocerca sin nombre",
  },
  canRemoveLastEditPoint: {
    type: Boolean,
    default: false,
  },
  // { mensaje, campo } cuando la API rechazo guardar la edicion.
  errorDeEdicion: {
    type: Object,
    default: null,
  },
  guardando: {
    type: Boolean,
    default: false,
  },
})

// La hoja del telefono arranca PLEGADA: mientras se marcan puntos se ve el
// nombre y los botones, y el mapa queda libre. En pantallas grandes no pliega.
const plegada = ref(true)
// Con un error, la hoja se despliega: el campo con el problema tiene que verse.
watch(() => props.errorDeEdicion, (e) => { if (e) plegada.value = false })

// MISMO NOMBRE QUE OTRA (14-12-2026): se avisa, no se impide -- dos bodegas
// pueden llamarse igual en ciudades distintas. Se compara como en la API
// (`geocercas_iguales.nombre_normalizado`): sin mayusculas, tildes ni espacios
// de mas.
const normalizarNombre = (t) =>
  String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter(Boolean).join(" ")
const nombreRepetido = computed(() => {
  const propio = props.editingDraft?.id
  const nombre = props.editingDraft ? props.editingDraft.name : props.draftGeofenceForm?.name
  const clave = normalizarNombre(nombre)
  if (!clave) return ""
  const otra = props.geocercasExistentes.find((g) => g?.id !== propio && normalizarNombre(g?.name) === clave)
  return otra ? `Ya existe una geocerca llamada «${otra.name}»: va a quedar otra con el mismo nombre.` : ""
})
const ocultoEnHoja = computed(() => (plegada.value ? "max-sm:hidden acostado:hidden" : ""))

defineEmits([
  "update-draft-field",
  "update-editing-meta",
  "update-edit-add-point",
  "remove-last-edit-point",
  "save-editing",
  "cancel-editing",
])

const draftColor = computed(() => {
  return normalizeGeofenceColor(props.draftGeofenceForm.color)
})

const currentEditingColor = computed(() => {
  return normalizeGeofenceColor(props.editingColor)
})

const normalizedGeofenceGroups = computed(() => {
  const groupsByName = new Map()

  props.geofenceGroups.forEach((group) => {
    const name = String(group?.name || group?.label || group || "").trim()

    if (!name) return

    groupsByName.set(name.toLocaleLowerCase("es"), {
      id: String(group?.id || name),
      name,
      label: group?.label || name,
    })
  })

  return Array.from(groupsByName.values()).sort((firstGroup, secondGroup) => {
    return firstGroup.label.localeCompare(secondGroup.label, "es", {
      sensitivity: "base",
    })
  })
})

const drawModeLabel = computed(() => {
  const labels = {
    circle: "Circular",
    polygon: "Polígono",
    route: "Ruta",
  }

  return labels[props.drawMode] || "Geocerca"
})

/** Solo para rutas: el resto de los tipos no tiene trazado que resumir. */
const rutaResumen = computed(() => {
  if (props.editingDraft?.type !== "route") return null

  return resumenDeRuta(props.editingDraft)
})

const editingTypeLabel = computed(() => {
  const labels = {
    circle: "Circular",
    polygon: "Polígono",
    route: "Ruta",
  }

  return labels[props.editingDraft?.type] || "Geocerca"
})
</script>
