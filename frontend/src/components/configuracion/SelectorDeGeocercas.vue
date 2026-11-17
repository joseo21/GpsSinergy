<!--
  EL SELECTOR DE GEOCERCAS DE UNA REGLA (28-10-2026).

  **El tope era 25 geocercas escritas una por una**, y eso no se hace:
  elegir doscientas a mano es imposible y mantenerlas al día cuando
  alguien dibuja la bodega nueva, también. Por eso `geofence_groups`
  tenía CERO filas y los grupos vivían en un texto libre.

  Ahora el selector tiene DOS PESTAÑAS y UN SOLO CONTADOR:

    Grupos          la regla guarda el GRUPO, no la lista. Una geocerca
                    agregada al grupo entra sola en las reglas que lo
                    usan, y el historial de la regla lo registra
    Individuales    las de siempre, para lo que no es un grupo

  UN CONTADOR Y NO DOS, porque es el número que alguien compara contra el
  tope. Y es EXACTO: el endpoint manda a qué grupos pertenece cada
  geocerca, así que una elegida que ya está en un grupo se cuenta una
  vez. Sin ese dato el contador tendría que decir «aproximadamente», y un
  contador que aproxima no sirve para decidir si la regla se activa.

  LA CLASE SE ELIGE PRIMERO, y es el cambio de forma: **una regla es de
  ÁREAS o de RUTAS**. De un área se entra y se sale; de un corredor el
  vehículo se SALE --el desvío-- y después vuelve, y los dos filtros de
  la excursión no significan nada en un área. Hasta hoy la clase se
  DEDUCÍA de la primera que se marcaba y la otra se escondía; con grupos
  eso no alcanza, porque un grupo es una bolsa que puede tener las dos
  cosas. Que esté escrita es además lo que hace que agregarle una ruta a
  un grupo de bodegas no convierta la regla en otra cosa.

  LAS REGLAS PURAS --el buscador, la unión exacta, el texto del
  contador-- viven en `utils/alertas/geocercasSelector.js` con su prueba
  de node, por lo mismo que `senalesSelector.js`: lo que se puede
  equivocar en silencio es el número.
-->
<template>
  <div>
    <!-- ── LA CLASE ─────────────────────────────────────────────── -->
    <p class="sg-lbl">Qué vigila la regla</p>
    <div class="mt-1 grid gap-1.5 sm:grid-cols-2">
      <button
        v-for="c in CLASES"
        :key="c.id"
        type="button"
        :data-prueba="`clase-${c.id}`"
        :disabled="!c.hay"
        class="rounded-[10px] border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50"
        :class="
          clase === c.id
            ? 'border-[#102372] bg-[#eef2ff]'
            : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
        "
        @click="elegirClase(c.id)"
      >
        <span class="block text-[11px] font-black text-[#102372]">{{ c.rotulo }}</span>
        <span class="block text-[10px] font-semibold text-slate-500">
          {{ c.hay ? c.ayuda : "esta empresa no tiene ninguna dibujada" }}
        </span>
      </button>
    </div>

    <!-- ── LAS DOS PESTAÑAS ─────────────────────────────────────── -->
    <div class="mt-3">
      <SegmentedTabs :items="solapas" :active="solapa" @select="solapa = $event">
        <template #icono="{ item }">
          <svg
            class="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              v-if="item.key === 'grupos'"
              d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
            />
            <template v-else>
              <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </template>
          </svg>
        </template>
      </SegmentedTabs>
    </div>

    <!-- ── EL BUSCADOR Y «TODAS LAS VISIBLES» ───────────────────── -->
    <div class="mt-2 flex flex-wrap items-center gap-1.5">
      <input
        v-model="busqueda"
        type="search"
        data-prueba="buscar-geocercas"
        :placeholder="solapa === 'grupos' ? 'Buscar un grupo…' : 'Buscar una geocerca…'"
        class="min-w-0 flex-1 rounded-[10px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#102372] outline-none focus:border-[#FF6600]"
      />
      <button
        type="button"
        data-prueba="todas-las-visibles"
        :disabled="!visibles.length"
        class="shrink-0 rounded-[10px] border border-[#102372] bg-white px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.05em] text-[#102372] transition hover:bg-[#eef2ff] disabled:cursor-not-allowed disabled:opacity-40"
        @click="alternarVisibles"
      >
        {{ todasLasVisiblesMarcadas ? "Quitar las visibles" : `Seleccionar las ${visibles.length} visibles` }}
      </button>
    </div>

    <!-- ── LOS GRUPOS ───────────────────────────────────────────── -->
    <div v-if="solapa === 'grupos'" class="mt-1.5">
      <!--
        SIN GRUPOS NO SE DICE «no hay nada», SE DICE QUÉ HACER: los
        grupos se crean en la pantalla de Geocercas, y un vacío que no
        dice dónde se lee como que la pantalla está rota.
      -->
      <p
        v-if="!grupos.length"
        data-prueba="sin-grupos"
        class="m-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-snug text-amber-800"
      >
        Esta empresa todavía no tiene grupos de geocercas. Se crean en Flota → Geocercas:
        se marcan varias y «Agregar al grupo». Una regla que vigila un grupo se amplía
        sola cuando alguien dibuja una geocerca y la agrega.
      </p>
      <p
        v-else-if="!visibles.length"
        class="m-0 text-[11px] font-semibold text-slate-500"
      >
        Ningún grupo se llama así.
      </p>
      <div v-else data-prueba="lista-de-grupos" class="grid gap-1 sm:grid-cols-2">
        <label
          v-for="g in visibles"
          :key="g.id"
          :data-prueba="`grupo-${g.id}`"
          class="flex items-center gap-2 rounded-[10px] border p-2 transition"
          :class="
            gruposElegidos.includes(g.id)
              ? 'border-[#102372] bg-[#eef2ff]'
              : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
          "
        >
          <input
            type="checkbox"
            class="h-3.5 w-3.5 accent-[#FF6600]"
            :checked="gruposElegidos.includes(g.id)"
            @change="alternarGrupo(g.id)"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[11px] font-black text-[#102372]">
              {{ g.nombre }}
            </span>
            <!--
              CUÁNTAS TIENE HOY, de la clase de la regla. «14» sin decir
              que son 12 áreas y 2 rutas promete doce cuando la regla es
              de rutas.
            -->
            <span class="block text-[10px] font-semibold text-slate-500">
              {{ cuentaDelGrupo(g, clase) }}
              {{ cuentaDelGrupo(g, clase) === 1 ? queSingular : quePlural }} hoy
              <span v-if="!cuentaDelGrupo(g, clase)" class="text-amber-700">
                · no aporta nada a esta regla
              </span>
            </span>
          </span>
        </label>
      </div>
    </div>

    <!-- ── LAS INDIVIDUALES ─────────────────────────────────────── -->
    <div v-else class="mt-1.5">
      <p
        v-if="!visibles.length"
        data-prueba="sin-individuales"
        class="m-0 text-[11px] font-semibold text-slate-500"
      >
        {{
          busqueda
            ? "Ninguna geocerca se llama así."
            : clase === "rutas"
              ? "Esta empresa no tiene rutas dibujadas."
              : "Esta empresa no tiene áreas dibujadas."
        }}
      </p>
      <div v-else data-prueba="lista-de-geocercas" class="grid gap-1 sm:grid-cols-2">
        <label
          v-for="a in visibles"
          :key="a.id"
          :data-prueba="`area-${a.id}`"
          class="flex items-center gap-2 rounded-[10px] border p-2 transition"
          :class="
            elegidas.includes(a.id)
              ? 'border-[#102372] bg-[#eef2ff]'
              : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
          "
        >
          <input
            type="checkbox"
            class="h-3.5 w-3.5 accent-[#FF6600]"
            :checked="elegidas.includes(a.id)"
            @change="alternarGeocerca(a.id)"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[11px] font-black text-[#102372]">
              {{ a.nombre }}
            </span>
            <span class="block text-[10px] font-semibold text-slate-500">
              {{
                a.tipo === "circle" ? "Círculo" : a.tipo === "polygon" ? "Polígono" : "Ruta · corredor"
              }}
              <!--
                QUE YA ESTÁ EN UN GRUPO ELEGIDO se DICE, en vez de
                dejarla marcable dos veces sin efecto: el contador la
                cuenta una sola, y sin esta línea alguien la marca
                esperando que el número suba.
              -->
              <span v-if="yaEnUnGrupo(a)" class="text-[#FF6600]">
                · ya entra por un grupo
              </span>
            </span>
          </span>
        </label>
      </div>
    </div>

    <!-- ── UN SOLO CONTADOR ─────────────────────────────────────── -->
    <p
      v-if="resumen.total"
      data-prueba="contador-geocercas"
      class="m-0 mt-2 rounded-lg border border-[#d8dee8] bg-white px-2.5 py-2 text-[11px] font-bold leading-snug text-[#102372]"
    >
      {{ resumen.texto }}
      <span v-if="resumen.grupos" class="block font-semibold text-slate-500">
        La regla guarda el grupo, no la lista: si alguien agrega una geocerca al grupo,
        entra sola y queda registrado en el historial de la regla.
      </span>
    </p>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import SegmentedTabs from "../ui/SegmentedTabs.vue"
import {
  cuentaDelGrupo,
  geocercasDeLaClase,
  gruposFiltrados,
  resumenDeLaSeleccion,
} from "../../utils/alertas/geocercasSelector.js"

const props = defineProps({
  /** `{id, nombre, tipo, esArea, grupos}` de la empresa, ya activas. */
  geocercas: { type: Array, default: () => [] },
  /** `{id, nombre, areas, rutas}`: cuántas tiene cada grupo HOY. */
  grupos: { type: Array, default: () => [] },
  elegidas: { type: Array, default: () => [] },
  gruposElegidos: { type: Array, default: () => [] },
  clase: { type: String, default: "areas" },
})

const emit = defineEmits(["update:elegidas", "update:gruposElegidos", "update:clase"])

const solapa = ref("individuales")
const busqueda = ref("")

const hayAreas = computed(() => props.geocercas.some((g) => g.esArea))
const hayRutas = computed(() => props.geocercas.some((g) => !g.esArea))

const CLASES = computed(() => [
  {
    id: "areas",
    rotulo: "Áreas",
    ayuda: "círculos y polígonos: se entra y se sale",
    hay: hayAreas.value || props.clase === "areas",
  },
  {
    id: "rutas",
    rotulo: "Rutas",
    ayuda: "corredores: se sale del corredor y se vuelve",
    hay: hayRutas.value || props.clase === "rutas",
  },
])

const queSingular = computed(() => (props.clase === "rutas" ? "ruta" : "área"))
const quePlural = computed(() => (props.clase === "rutas" ? "rutas" : "áreas"))

const gruposVisibles = computed(() => gruposFiltrados(props.grupos, busqueda.value))
const geocercasVisibles = computed(() =>
  geocercasDeLaClase(props.geocercas, props.clase, busqueda.value),
)
const visibles = computed(() =>
  solapa.value === "grupos" ? gruposVisibles.value : geocercasVisibles.value,
)

const solapas = computed(() => [
  { key: "grupos", label: "Grupos", count: props.grupos.length, prueba: "solapa-grupos" },
  {
    key: "individuales",
    label: "Individuales",
    count: geocercasDeLaClase(props.geocercas, props.clase).length,
    prueba: "solapa-individuales",
  },
])

const resumen = computed(() =>
  resumenDeLaSeleccion({
    geocercas: props.geocercas,
    elegidas: props.elegidas,
    gruposElegidos: props.gruposElegidos,
    clase: props.clase,
    grupos: props.grupos,
  }),
)

const yaEnUnGrupo = (a) =>
  (a.grupos || []).some((g) => props.gruposElegidos.map(Number).includes(Number(g)))

const todasLasVisiblesMarcadas = computed(() => {
  if (!visibles.value.length) return false
  const marcadas = solapa.value === "grupos" ? props.gruposElegidos : props.elegidas
  return visibles.value.every((v) => marcadas.map(Number).includes(Number(v.id)))
})

const alternarGrupo = (id) => {
  const n = Number(id)
  const ahora = props.gruposElegidos.map(Number)
  emit(
    "update:gruposElegidos",
    ahora.includes(n) ? ahora.filter((x) => x !== n) : [...ahora, n],
  )
}

const alternarGeocerca = (id) => {
  const n = Number(id)
  const ahora = props.elegidas.map(Number)
  emit("update:elegidas", ahora.includes(n) ? ahora.filter((x) => x !== n) : [...ahora, n])
}

/**
 * «Seleccionar las N visibles» y su vuelta.
 *
 * SOBRE LAS VISIBLES Y NO SOBRE TODAS, que es la diferencia entera: con
 * «bodega» escrito en el buscador, el botón marca las bodegas. Un botón
 * que marcara las doscientas sería imposible de deshacer sin recargar.
 */
const alternarVisibles = () => {
  const ids = visibles.value.map((v) => Number(v.id))
  const marcadas = (solapa.value === "grupos" ? props.gruposElegidos : props.elegidas).map(
    Number,
  )
  const nuevas = todasLasVisiblesMarcadas.value
    ? marcadas.filter((x) => !ids.includes(x))
    : [...new Set([...marcadas, ...ids])]
  emit(solapa.value === "grupos" ? "update:gruposElegidos" : "update:elegidas", nuevas)
}

/**
 * CAMBIAR DE CLASE SUELTA LAS ELEGIDAS DE LA OTRA, y no es una
 * comodidad: el servidor rechaza una regla de áreas que nombre una ruta,
 * así que dejarlas marcadas sería dejar el botón Guardar apuntando a un
 * 400 que no se ve en la pantalla.
 *
 * LOS GRUPOS NO SE SUELTAN: un grupo puede tener las dos cosas, y lo que
 * aporta ya lo decide la clase. Soltarlos obligaría a volver a elegirlos
 * por un cambio que no los invalida.
 */
const elegirClase = (nueva) => {
  if (nueva === props.clase) return
  const dejan = props.geocercas
    .filter((g) => (nueva === "rutas" ? !g.esArea : !!g.esArea))
    .map((g) => Number(g.id))
  emit("update:elegidas", props.elegidas.map(Number).filter((id) => dejan.includes(id)))
  emit("update:clase", nueva)
}

/*
 * EL BUSCADOR SE LIMPIA AL CAMBIAR DE PESTAÑA **Y AL CAMBIAR DE CLASE**:
 * lo que se buscaba en una lista no quiere decir nada en la otra, y una
 * lista que se abre vacía se lee como que no tiene nada.
 *
 * LA CLASE FALTABA, y lo encontró el arnés contra la API real el
 * 28-10-2026: con «taller» escrito en el buscador, pasar la regla de
 * ÁREAS a RUTAS dejaba la lista en CERO --ninguna ruta se llama así-- y
 * eso se lee como «esta empresa no tiene rutas dibujadas», que es
 * justamente el texto que aparece debajo. Las áreas y las rutas son dos
 * listas distintas por el mismo motivo que las dos pestañas.
 */
watch([solapa, () => props.clase], () => {
  busqueda.value = ""
})
</script>
