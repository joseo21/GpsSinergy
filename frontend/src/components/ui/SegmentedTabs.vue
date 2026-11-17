<!--
  LA BARRA DE SOLAPAS DE LA PLATAFORMA, EN UN SOLO LUGAR.

  Estaba copiada en tres pantallas --Flota, Configuracion y
  Mantenciones-- y las tres se veian distinto, porque cada copia fue
  envejeciendo sola. El 20-10-2026 Flota quedo con cuatro solapas en vez
  de ocho y se noto: las solapas se estiraban hasta un tope de 150 px con
  rotulos de 60, la activa quedaba cortada contra el borde y su radio no
  calzaba con el del contenedor. Arreglar eso en una copia habria dejado
  las otras dos como estaban.

  LAS TRES REGLAS DE GEOMETRIA, que es lo que esto garantiza:

  1. **Se reparten en partes iguales** todo el ancho de la barra
     (`flex-1 basis-0`), con el icono y el rotulo CENTRADOS. No es
     «ancho del contenido»: una barra de cuatro solapas pegadas a la
     izquierda con medio ancho vacio a la derecha se ve desbalanceada.
  2. **La activa tiene 4 px de margen** contra el contenedor, en los
     cuatro lados. El relleno va en el CONTENEDOR (`p-1`) y no en la
     solapa, asi que el margen no puede quedar en tres lados y en el
     cuarto no -- que es exactamente lo que pasaba cuando el contenedor
     llevaba `px-1 pt-1` y la solapa `border-b-0`.
  3. **El radio de adentro es el de afuera menos el margen**: 12 - 4 = 8
     (`rounded-xl` -> `rounded-lg`). Si no, la curva de la solapa cruza
     la del contenedor y se ve cortada.

  EL ANCHO QUE DECIDE SI ENTRAN LOS ROTULOS ES EL DE ESTA BARRA, no el
  de la pantalla ni el del panel que la contiene. Por eso declara su
  propio contenedor (`@container/solapas`) en vez de usar el
  `@container/panel` de Flota: asi la misma barra se acomoda igual en el
  panel de 380 px, en una pagina de 1.920 y dentro de un modal, sin que
  cada pantalla tenga que declararle nada.

  **Y LAS SOLAPAS LLEVAN NOMBRE A CUALQUIER ANCHO** (10-11-2026, con el
  diseño de Sebastián). Hasta esa fecha, debajo de `@lg` (512 px)
  quedaban los iconos solos, y el panel de Flota arranca en 380 px: o
  sea que el caso por defecto era una tira de cuatro dibujos sin
  palabras. Ahora, debajo de `@lg` el rotulo BAJA debajo del icono en
  letra chica, con el contador al lado, y todas siguen midiendo lo
  mismo.

  No conoce ningun dominio: recibe `items` y avisa que se eligio.
-->
<template>
  <div class="@container/solapas rounded-xl border border-[#d8dee8] bg-[#f8fafc] p-1">
    <div
      class="solapas-sin-barra flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden"
      role="tablist"
      @wheel.prevent="desplazarConLaRueda"
    >
      <component
        :is="item.to ? RouterLink : 'button'"
        v-for="item in items"
        :key="item.key"
        :to="item.to"
        :type="item.to ? undefined : 'button'"
        :role="item.to ? undefined : 'tab'"
        :aria-selected="item.to ? undefined : item.key === active"
        :data-prueba="item.prueba"
        :title="tituloDe(item)"
        :draggable="reordenable"
        class="group flex h-9 min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg border px-3 text-[10px] font-black no-underline transition @max-lg/solapas:h-11 @max-lg/solapas:flex-col @max-lg/solapas:gap-1 @max-lg/solapas:px-1"
        :class="[
          item.key === active
            ? 'border-[#102372] bg-[#102372] text-white shadow-sm'
            : 'border-transparent bg-transparent text-[#102372] hover:bg-white hover:text-[#FF6600]',
          reordenable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          arrastrandoSobre === item.key && arrastrada !== item.key
            ? 'ring-2 ring-[#FF6600]/30'
            : '',
        ]"
        @click="elegir(item)"
        @dragstart="empezarArrastre($event, item.key)"
        @dragover="arrastrarSobre($event, item.key)"
        @drop="soltar($event, item.key)"
        @dragend="terminarArrastre"
      >
        <!--
          El icono lo pone quien use la barra: cada pantalla dibuja los
          suyos y esto no tiene por que conocerlos. Sin `slot` no hay
          hueco y la solapa queda con el rotulo solo.
        -->
        <span v-if="$slots.icono" class="flex shrink-0 items-center">
          <slot name="icono" :item="item" />
        </span>

        <!--
          El rotulo y el contador van en una FILA propia: a lo ancho
          quedan al lado del icono, y debajo de `@lg` la solapa pasa a
          columna y esta fila queda debajo del icono, junta.
        -->
        <span class="flex min-w-0 max-w-full items-center justify-center gap-1.5 @max-lg/solapas:gap-1">
          <span
            class="min-w-0 truncate whitespace-nowrap @max-lg/solapas:text-[9px] @max-lg/solapas:leading-none"
          >
            {{ item.label }}
          </span>

          <!--
            El contador y el chip van juntos en el mismo lugar y no se
            pueden dar los dos: uno dice CUANTOS hay y el otro QUE ES.
          -->
          <span
            v-if="item.count !== null && item.count !== undefined"
            class="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black @max-lg/solapas:px-1 @max-lg/solapas:py-0 @max-lg/solapas:text-[8px] @max-lg/solapas:leading-[13px]"
            :class="
              item.key === active
                ? 'bg-white/15 text-white'
                : 'bg-[#102372]/10 text-[#102372] group-hover:bg-[#FF6600]/10 group-hover:text-[#FF6600]'
            "
          >
            {{ item.count }}
          </span>

          <span
            v-else-if="item.chip"
            class="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black @max-lg/solapas:hidden"
            :class="item.key === active ? 'bg-white/20 text-white' : 'bg-[#eef2ff] text-[#102372]'"
          >
            {{ item.chip }}
          </span>
        </span>
      </component>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue"
import { RouterLink } from "vue-router"

const props = defineProps({
  /**
   * `{ key, label, count?, chip?, to?, prueba? }`.
   *
   * Con `to` la solapa es un ENLACE de verdad --se puede abrir en otra
   * pestaña y se puede copiar-- y sin `to` es un boton que avisa.
   */
  items: {
    type: Array,
    default: () => [],
  },
  active: {
    type: String,
    default: "",
  },
  /** Arrastrar para reordenar. Solo Flota lo usa. */
  reordenable: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(["select", "reorder"])

const arrastrada = ref(null)
const arrastrandoSobre = ref(null)
const huboArrastre = ref(false)

const tituloDe = (item) => {
  return item.count === null || item.count === undefined
    ? item.label
    : `${item.label} (${item.count})`
}

const elegir = (item) => {
  /*
   * Un arrastre termina con un `click` en la solapa que se solto, asi
   * que sin esto reordenar CAMBIA de solapa de yapa.
   */
  if (huboArrastre.value) return
  if (item.to) return

  emit("select", item.key)
}

const empezarArrastre = (event, key) => {
  if (!props.reordenable) return

  arrastrada.value = key
  arrastrandoSobre.value = null
  huboArrastre.value = false

  event.dataTransfer.effectAllowed = "move"
  event.dataTransfer.setData("text/plain", key)
}

const arrastrarSobre = (event, key) => {
  if (!props.reordenable) return
  if (!arrastrada.value || arrastrada.value === key) return

  event.preventDefault()

  arrastrandoSobre.value = key
  event.dataTransfer.dropEffect = "move"
}

const soltar = (event, key) => {
  if (!props.reordenable) return

  event.preventDefault()

  const desde = event.dataTransfer.getData("text/plain") || arrastrada.value

  if (desde && desde !== key) {
    huboArrastre.value = true
    emit("reorder", desde, key)
  }

  terminarArrastre()
}

const terminarArrastre = () => {
  arrastrada.value = null
  arrastrandoSobre.value = null

  window.setTimeout(() => {
    huboArrastre.value = false
  }, 120)
}

/* La rueda del mouse desplaza la tira cuando no entra. */
const desplazarConLaRueda = (event) => {
  const tira = event.currentTarget

  if (!tira) return

  tira.scrollLeft += event.deltaY || event.deltaX
}
</script>

<style scoped>
/*
 * Sin barra de desplazamiento visible: la tira se desplaza con la rueda
 * y con el arrastre, y una barra de 15 px debajo de solapas de 36
 * desbalancea la caja.
 */
.solapas-sin-barra {
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.solapas-sin-barra::-webkit-scrollbar {
  display: none;
}
</style>
