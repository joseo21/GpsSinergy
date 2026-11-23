<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[930] flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      @click.self="cerrar"
    >
      <section
        class="flex max-h-[calc(100vh-16px)] w-full max-w-[860px] flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
      >
        <header class="shrink-0 border-b border-white/10 bg-[#102372] px-4 py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[10px] font-black uppercase tracking-[0.16em] text-white/55">
                Mantenciones
              </p>
              <h2 class="mt-0.5 truncate text-[15px] font-black text-white">Tipos de mantención</h2>
            </div>

            <button
              type="button"
              class="rounded-lg px-2 py-1 text-[18px] font-black leading-none text-white/65 transition hover:bg-white/10 hover:text-white"
              @click="cerrar"
            >
              ×
            </button>
          </div>
        </header>

        <div class="grid min-h-0 flex-1 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <!-- LISTA -->
          <aside class="flex min-h-0 flex-col border-r border-[#d8dee8] bg-[#f6f8fb]">
            <div class="shrink-0 border-b border-[#d8dee8] p-2.5">
              <button
                v-if="canManage"
                type="button"
                class="h-8 w-full rounded bg-[#ff6600] px-3 text-[10px] font-black uppercase tracking-[0.07em] text-white transition hover:bg-[#e65c00]"
                @click="nuevoTipo"
              >
                Tipo nuevo
              </button>
            </div>

            <!--
              Reordenar el catalogo.
              El orden es una declaracion de prioridades de la empresa y
              se ve en toda la plataforma, asi que se guarda en la base y
              no en el navegador. Se puede arrastrar o mover con el
              teclado: un tablero sin mouse tiene que poder hacer lo
              mismo, y con quince tipos arrastrar es lo lento.
            -->
            <p
              v-if="canManage"
              id="ayuda-orden-tipos"
              class="shrink-0 px-2.5 pt-2 text-[9px] font-bold leading-4 text-slate-500"
            >
              Arrastrá para cambiar el orden, o con el teclado
              <kbd class="rounded bg-white px-1 font-black text-slate-600 ring-1 ring-slate-300">
                Alt
              </kbd>
              +
              <kbd class="rounded bg-white px-1 font-black text-slate-600 ring-1 ring-slate-300">
                ↑
              </kbd>
              <kbd class="rounded bg-white px-1 font-black text-slate-600 ring-1 ring-slate-300">
                ↓
              </kbd>
            </p>

            <ul class="min-h-0 flex-1 overflow-auto p-2" @dragover.prevent @drop.prevent="soltar">
              <li
                v-for="(tipo, indice) in ordered"
                :key="tipo.id"
                class="relative"
                :draggable="canManage"
                @dragstart="empezarArrastre(tipo, indice, $event)"
                @dragover.prevent="arrastrarSobre(indice, $event)"
                @dragend="terminarArrastre"
              >
                <!-- Donde va a quedar: una linea naranja en el hueco -->
                <span
                  v-if="marcador === indice"
                  class="pointer-events-none absolute -top-1 left-0 right-0 z-10 h-0.5 rounded bg-[#ff6600]"
                ></span>
                <span
                  v-else-if="marcador === indice + 1 && indice === ordered.length - 1"
                  class="pointer-events-none absolute -bottom-1 left-0 right-0 z-10 h-0.5 rounded bg-[#ff6600]"
                ></span>

                <button
                  type="button"
                  class="mb-1.5 block w-full rounded border px-2.5 py-2 text-left transition"
                  :class="[
                    tipo.id === selectedId
                      ? 'border-[#ff6600] bg-white shadow-sm'
                      : 'border-[#d8dee8] bg-white hover:border-[#ff6600]/50',
                    arrastrando === tipo.id ? 'opacity-40' : '',
                    canManage ? 'cursor-grab active:cursor-grabbing' : '',
                  ]"
                  :aria-describedby="canManage ? 'ayuda-orden-tipos' : undefined"
                  @click="seleccionar(tipo)"
                  @keydown="moverConTeclado(indice, $event)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="flex min-w-0 items-center gap-1.5">
                      <!-- Manija: dice que la fila se puede tomar -->
                      <span
                        v-if="canManage"
                        class="shrink-0 leading-none text-slate-300"
                        aria-hidden="true"
                        >⠿</span
                      >
                      <span class="truncate text-[11.5px] font-black text-[#102372]">
                        {{ tipo.name }}
                      </span>
                    </span>

                    <span
                      class="shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-[0.06em]"
                      :class="
                        tipo.system ? 'bg-slate-100 text-slate-600' : 'bg-[#fff7ed] text-[#c2410c]'
                      "
                    >
                      {{ tipo.system ? "De fábrica" : "Propia" }}
                    </span>
                  </div>

                  <p class="mt-0.5 text-[9.5px] font-bold text-slate-500">
                    Cada {{ formatReading(tipo.interval, tipo.criterion) }} ·
                    {{ planCountOf(tipo.id) }}
                    {{ planCountOf(tipo.id) === 1 ? "equipo" : "equipos" }}
                  </p>
                </button>
              </li>
            </ul>

            <!-- Lo que acaba de pasar, para quien no ve la pantalla -->
            <p aria-live="polite" class="sr-only">{{ anuncio }}</p>
          </aside>

          <!-- EDITOR -->
          <div class="flex min-h-0 flex-col">
            <div v-if="!draft" class="flex flex-1 items-center justify-center p-6">
              <p class="max-w-[300px] text-center text-[11.5px] font-bold text-slate-500">
                Elegí un tipo para ver o cambiar sus intervalos, o creá uno nuevo para tu empresa.
              </p>
            </div>

            <template v-else>
              <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-3">
                <div class="grid gap-2.5">
                  <label>
                    <span :class="etiquetaClass">Nombre</span>
                    <input
                      v-model="draft.name"
                      type="text"
                      :disabled="!editable"
                      :class="campoClass"
                      placeholder="Cambio de correa"
                    />
                  </label>

                  <div class="grid gap-2.5 sm:grid-cols-3">
                    <label>
                      <span :class="etiquetaClass">Se controla por</span>
                      <select v-model="draft.criterion" :disabled="!editable" :class="campoClass">
                        <option v-for="c in criteria" :key="c.id" :value="c.id">
                          {{ c.label }}
                        </option>
                      </select>
                    </label>

                    <label>
                      <span :class="etiquetaClass">Cada ({{ unidad }})</span>
                      <CampoNumero
                        v-model.number="draft.interval"
                        :decimales="0"
                        min="1"
                        :disabled="!editable"
                        :class="campoClass"
                      />
                    </label>

                    <label>
                      <span :class="etiquetaClass">Avisar con ({{ unidad }})</span>
                      <CampoNumero
                        v-model.number="draft.warning"
                        :decimales="0"
                        min="0"
                        :disabled="!editable"
                        :class="campoClass"
                      />
                    </label>
                  </div>

                  <label>
                    <span :class="etiquetaClass">Descripción</span>
                    <input
                      v-model="draft.description"
                      type="text"
                      :disabled="!editable"
                      :class="campoClass"
                      placeholder="Qué incluye este servicio"
                    />
                  </label>
                </div>

                <p
                  v-if="!editable && draft.id"
                  class="mt-2.5 rounded border border-[#cfd8e6] bg-white px-3 py-2 text-[10.5px] font-bold leading-4 text-slate-600"
                >
                  Un tipo de fábrica no se edita. Duplicalo y ajustá la copia: se crea en tu empresa
                  con estos mismos intervalos.
                </p>

                <!--
                  Aplicar a varios equipos: cargar el mismo plan de a uno
                  en veinte camiones es el trabajo que hace que nadie lo
                  cargue. Los que ya lo tienen se saltean solos.
                -->
                <section
                  v-if="canManage && draft.id"
                  class="mt-3 rounded border border-[#d8dee8] bg-white p-3"
                >
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
                      Aplicar a la flota
                    </p>
                    <button
                      type="button"
                      class="text-[10px] font-black text-[#ff6600] hover:underline"
                      @click="alternarTodos"
                    >
                      {{
                        pendientes.length === seleccionados.length
                          ? "Ninguno"
                          : "Todos los que faltan"
                      }}
                    </button>
                  </div>

                  <p class="mt-0.5 text-[9.5px] font-semibold text-slate-400">
                    Los equipos que ya lo tienen no aparecen.
                  </p>

                  <div
                    v-if="pendientes.length"
                    class="mt-2 max-h-[150px] overflow-auto rounded border border-[#eef2f7]"
                  >
                    <label
                      v-for="activo in pendientes"
                      :key="activo.id"
                      class="flex cursor-pointer items-center gap-2 border-b border-[#eef2f7] px-2 py-1.5 last:border-b-0 hover:bg-[#f8fafc]"
                    >
                      <input
                        v-model="seleccionados"
                        type="checkbox"
                        :value="activo.id"
                        class="h-3.5 w-3.5 accent-[#ff6600]"
                      />
                      <span class="truncate text-[10.5px] font-bold text-slate-700">
                        {{ activo.name }}
                        <span v-if="activo.patente" class="text-slate-400">
                          · {{ activo.patente }}
                        </span>
                      </span>
                    </label>
                  </div>

                  <p v-else class="mt-2 text-[10.5px] font-semibold text-slate-400">
                    Todos los equipos ya tienen este plan.
                  </p>

                  <button
                    v-if="pendientes.length"
                    type="button"
                    class="mt-2 h-8 w-full rounded bg-[#102372] text-[10.5px] font-black text-white transition hover:bg-[#0c1b59] disabled:opacity-50"
                    :disabled="!seleccionados.length || ocupado"
                    @click="aplicar"
                  >
                    Crear el plan en {{ seleccionados.length }}
                    {{ seleccionados.length === 1 ? "equipo" : "equipos" }}
                  </button>
                </section>
              </div>

              <footer
                class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#d8dee8] bg-white px-3 py-2.5"
              >
                <p v-if="mensaje" class="text-[10.5px] font-bold" :class="mensajeClass">
                  {{ mensaje }}
                </p>
                <span v-else></span>

                <div class="flex items-center gap-1.5">
                  <button
                    v-if="draft.id"
                    type="button"
                    class="h-8 rounded border border-[#cfd8e6] bg-white px-3 text-[10.5px] font-black text-[#102372] transition hover:border-[#ff6600]"
                    :disabled="ocupado"
                    @click="duplicar"
                  >
                    Duplicar
                  </button>

                  <button
                    v-if="editable && draft.id"
                    type="button"
                    class="h-8 rounded border border-red-200 bg-white px-3 text-[10.5px] font-black text-red-700 transition hover:border-red-400"
                    :disabled="ocupado"
                    @click="eliminar"
                  >
                    Eliminar
                  </button>

                  <button
                    v-if="editable"
                    type="button"
                    class="h-8 rounded bg-[#ff6600] px-4 text-[10.5px] font-black text-white transition hover:bg-[#e65c00] disabled:opacity-50"
                    :disabled="ocupado || !draft.name.trim()"
                    @click="guardar"
                  >
                    {{ draft.id ? "Guardar" : "Crear tipo" }}
                  </button>
                </div>
              </footer>
            </template>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import CampoNumero from "../ui/CampoNumero.vue"
import { computed, nextTick, reactive, ref, watch } from "vue"

import {
  CRITERIA,
  formatReading,
  getCriterionUnit,
} from "../../utils/maintenance/formatoMantencionesActual.js"

const props = defineProps({
  types: {
    type: Array,
    default: () => [],
  },
  plans: {
    type: Array,
    default: () => [],
  },
  assets: {
    type: Array,
    default: () => [],
  },
  canManage: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(["update:modelValue", "create", "update", "delete", "apply", "reorder"])

const criteria = CRITERIA
const campoClass =
  "h-8 w-full rounded border border-[#d8dee8] bg-white px-2.5 text-[11.5px] font-bold text-[#102372] outline-none focus:border-[#ff6600] disabled:bg-slate-50 disabled:text-slate-400"
const etiquetaClass = "mb-1 block text-[9px] font-black uppercase tracking-[0.09em] text-slate-500"

/*
 * El orden se maneja local mientras se arrastra y se guarda al soltar.
 * Esperar la respuesta del servidor para mover la fila haria que la fila
 * se quede pegada al mouse: el arrastre tiene que sentirse inmediato.
 */
const ordenLocal = ref([])
const arrastrando = ref(null)
const marcador = ref(null)
const anuncio = ref("")

const ordered = computed(() => {
  if (!ordenLocal.value.length) return props.types

  const porId = new Map(props.types.map((tipo) => [tipo.id, tipo]))
  const ordenados = ordenLocal.value.map((id) => porId.get(id)).filter(Boolean)
  // Un tipo recien creado todavia no esta en el orden local: va al final
  // en vez de desaparecer de la lista.
  const conocidos = new Set(ordenLocal.value)

  return [...ordenados, ...props.types.filter((tipo) => !conocidos.has(tipo.id))]
})

const idsOrdenados = () => ordered.value.map((tipo) => tipo.id)

const mover = (desde, hasta) => {
  const ids = idsOrdenados()

  if (hasta < 0 || hasta >= ids.length || desde === hasta) return false

  const [movido] = ids.splice(desde, 1)

  ids.splice(hasta, 0, movido)
  ordenLocal.value = ids

  return true
}

const guardarOrden = async () => {
  try {
    await emitAsync("reorder", idsOrdenados())
  } catch (e) {
    // Si el servidor no lo acepto, la lista vuelve a lo que el servidor
    // dice: dejarla movida seria mentir sobre lo que quedo guardado.
    ordenLocal.value = []
    mensajeError.value = true
    mensaje.value = e?.message || "No se pudo guardar el orden"
  }
}

const empezarArrastre = (tipo, indice, evento) => {
  if (!props.canManage) return

  arrastrando.value = tipo.id
  marcador.value = null
  evento.dataTransfer.effectAllowed = "move"
  // Firefox no arranca el arrastre sin algo en el portapapeles.
  evento.dataTransfer.setData("text/plain", tipo.id)
}

const arrastrarSobre = (indice, evento) => {
  if (!arrastrando.value) return

  const caja = evento.currentTarget.getBoundingClientRect()
  const mitad = evento.clientY - caja.top > caja.height / 2

  marcador.value = mitad ? indice + 1 : indice
}

const soltar = () => {
  if (!arrastrando.value || marcador.value === null) return terminarArrastre()

  const desde = idsOrdenados().indexOf(arrastrando.value)
  const hasta = marcador.value > desde ? marcador.value - 1 : marcador.value

  if (mover(desde, hasta)) {
    anuncio.value = `${props.types.find((tipo) => tipo.id === arrastrando.value)?.name} quedó en la posición ${hasta + 1} de ${ordered.value.length}`
    guardarOrden()
  }

  terminarArrastre()
}

const terminarArrastre = () => {
  arrastrando.value = null
  marcador.value = null
}

/*
 * Alt + flechas. Sin esto el orden solo existe para quien puede usar un
 * mouse, y el que ordena el catalogo es justo el que pasa el dia en el
 * teclado.
 */
const moverConTeclado = (indice, evento) => {
  if (!props.canManage || !evento.altKey) return
  if (evento.key !== "ArrowUp" && evento.key !== "ArrowDown") return

  evento.preventDefault()

  const destino = indice + (evento.key === "ArrowUp" ? -1 : 1)

  if (!mover(indice, destino)) return

  anuncio.value = `${ordered.value[destino]?.name} quedó en la posición ${destino + 1} de ${ordered.value.length}`
  guardarOrden()

  // El foco sigue a la fila, no al lugar: si no, la segunda flecha mueve
  // al vecino.
  nextTick(() => {
    const filas = evento.currentTarget.closest("ul")?.querySelectorAll("button")

    filas?.[destino]?.focus()
  })
}

const selectedId = ref(null)
const draft = ref(null)
const seleccionados = ref([])
const ocupado = ref(false)
const mensaje = ref("")
const mensajeError = ref(false)

const mensajeClass = computed(() => (mensajeError.value ? "text-red-700" : "text-emerald-700"))

const editable = computed(() => {
  if (!draft.value) return false
  if (!props.canManage) return false

  return !draft.value.id || !draft.value.system
})

const unidad = computed(() => {
  if (!draft.value) return ""

  return draft.value.criterion === "fecha" ? "días" : getCriterionUnit(draft.value.criterion)
})

const planCountOf = (typeId) => {
  return new Set(
    props.plans.filter((plan) => plan.typeId === typeId).map((plan) => String(plan.assetId)),
  ).size
}

/** Los equipos que TODAVIA no tienen este tipo: el resto no es elegible. */
const pendientes = computed(() => {
  if (!draft.value?.id) return []

  const conEste = new Set(
    props.plans
      .filter((plan) => plan.typeId === draft.value.id)
      .map((plan) => String(plan.assetId)),
  )

  return props.assets.filter((activo) => !conEste.has(String(activo.id)))
})

const buildDraft = (tipo) => {
  return reactive({
    id: tipo?.id || null,
    name: tipo?.name || "",
    description: tipo?.description || "",
    criterion: tipo?.criterion || "odometro",
    interval: tipo?.interval ?? 10000,
    warning: tipo?.warning ?? 1000,
    system: tipo?.system || false,
  })
}

const seleccionar = (tipo) => {
  mensaje.value = ""
  selectedId.value = tipo.id
  draft.value = buildDraft(tipo)
  seleccionados.value = []
}

const nuevoTipo = () => {
  mensaje.value = ""
  selectedId.value = null
  draft.value = buildDraft(null)
  seleccionados.value = []
}

const cerrar = () => emit("update:modelValue", false)

const avisar = (texto, esError = false) => {
  mensaje.value = texto
  mensajeError.value = esError
}

const conBloqueo = async (accion) => {
  ocupado.value = true

  try {
    await accion()
  } catch (e) {
    avisar(e.message || "No se pudo completar la operación", true)
  } finally {
    ocupado.value = false
  }
}

const datosDelDraft = () => ({
  name: draft.value.name.trim(),
  description: draft.value.description.trim(),
  criterion: draft.value.criterion,
  interval: Number(draft.value.interval),
  warning: Number(draft.value.warning) || 0,
})

const guardar = () => {
  return conBloqueo(async () => {
    if (draft.value.id) {
      await emitAsync("update", draft.value.id, datosDelDraft())
      avisar("Tipo guardado. Los planes ya creados no cambian.")

      return
    }

    const creado = await emitAsync("create", datosDelDraft())

    if (creado?.id) seleccionar(creado)

    avisar("Tipo creado.")
  })
}

const duplicar = () => {
  return conBloqueo(async () => {
    const creado = await emitAsync("create", {
      ...datosDelDraft(),
      name: `${draft.value.name} (copia)`,
    })

    if (creado?.id) seleccionar(creado)

    avisar("Copia creada. Ahora sí se puede editar.")
  })
}

const eliminar = () => {
  return conBloqueo(async () => {
    await emitAsync("delete", draft.value.id)
    nuevoTipo()
    avisar("Tipo eliminado. Los planes que salieron de él siguen andando.")
  })
}

const alternarTodos = () => {
  seleccionados.value =
    seleccionados.value.length === pendientes.value.length
      ? []
      : pendientes.value.map((activo) => activo.id)
}

const aplicar = () => {
  return conBloqueo(async () => {
    const resultado = await emitAsync("apply", draft.value.id, [...seleccionados.value])

    seleccionados.value = []
    avisar(
      `Se crearon ${resultado?.created ?? 0} planes` +
        (resultado?.skipped ? `, ${resultado.skipped} ya lo tenían.` : "."),
    )
  })
}

/*
 * Los emits de Vue no devuelven nada y aca hace falta saber si el
 * servidor acepto y con que id quedo. El padre resuelve la promesa.
 */
const emitAsync = (evento, ...args) => {
  return new Promise((resolve, reject) => {
    emit(evento, ...args, { resolve, reject })
  })
}

// Tras guardar se recarga el catalogo: hay que releer el borrador para
// mostrar lo que quedo en el servidor y no lo que se tipeo.
watch(
  () => props.types,
  () => {
    if (!selectedId.value) return

    const actual = props.types.find((tipo) => tipo.id === selectedId.value)

    if (actual) draft.value = buildDraft(actual)
  },
)
</script>
