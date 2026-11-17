<!--
  EL EDITOR DE SCRIPTS: oscuro, con números de línea y resaltado.

  Sin agregar ninguna dependencia, porque la plataforma no tiene librería
  de editor y meter una por esto sería pagar 200 KB de bundle para
  colorear veinte palabras. El truco es el de siempre y funciona: un
  `<textarea>` TRANSPARENTE encima de un `<pre>` resaltado, los dos con
  exactamente la misma tipografía, interlineado y relleno. El cursor y la
  selección los dibuja el textarea de verdad, así que copiar, pegar,
  deshacer y el teclado andan sin que escribamos nada.

  Las dos cosas que lo rompen si se descuidan: que el `<pre>` y el
  `<textarea>` no tengan la MISMA métrica —se desalinea una línea más
  abajo— y que el scroll no esté sincronizado.

  El resaltador conoce la gramática de NUESTRO motor y nada más:
  comentarios, textos, números, las palabras de la lista blanca, los tres
  espacios (`var`, `ficha`, `out`) y las funciones del catálogo. No es un
  resaltador de Python: si mañana el motor acepta algo nuevo, se agrega
  acá y se ve.
-->
<template>
  <div
    class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#0b1020]"
    style="box-shadow: 0 1px 2px rgba(16, 35, 114, 0.08)"
  >
    <!-- La barra del archivo -->
    <div class="flex shrink-0 items-center gap-2 bg-[#121a38] px-3 py-1.5">
      <span class="h-2 w-2 shrink-0 rounded-full bg-[#ff8a3d]" aria-hidden="true" />
      <span class="truncate font-mono text-[10px] font-bold text-[#aab6d4]">
        {{ nombre || "sin_nombre" }}.script
      </span>
      <span class="ml-auto shrink-0 rounded-md bg-[#1d2a52] px-2 py-0.5 text-[9px] font-black text-[#9fb4e8]">
        {{ lineas.length }} {{ lineas.length === 1 ? "línea" : "líneas" }}
      </span>
      <!--
        PANTALLA COMPLETA. El botón vive acá, en la barra del editor, y
        no en la del paso: así está en el MISMO lugar para entrar y para
        salir. Uno abajo en la pantalla y otro arriba en el overlay se
        buscan dos veces.
      -->
      <button
        type="button"
        data-prueba="editor-expandir"
        class="flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#1d2a52] px-1.5 text-[9px] font-black text-[#9fb4e8] transition hover:bg-[#2a3a6e] hover:text-white"
        :title="expandido ? 'Volver al panel (Esc)' : 'Expandir a pantalla completa'"
        :aria-pressed="expandido ? 'true' : 'false'"
        @click="emit('expandir', !expandido)"
      >
        <svg v-if="!expandido" viewBox="0 0 24 24" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
        <svg v-else viewBox="0 0 24 24" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        </svg>
        {{ expandido ? "Salir" : "Expandir" }}
      </button>
    </div>

    <div ref="caja" class="relative flex min-h-0 flex-1 bg-[#0d142b]">
      <!-- NÚMEROS DE LÍNEA. Se mueven con el scroll del textarea. -->
      <div
        ref="gutter"
        class="shrink-0 select-none overflow-hidden bg-[#111a38] py-3 text-right"
        aria-hidden="true"
      >
        <div
          v-for="(l, i) in lineas"
          :key="i"
          class="px-2.5 font-mono text-[12px] leading-[20px] text-[#5b6b96]"
        >
          {{ i + 1 }}
        </div>
      </div>

      <div class="relative min-w-0 flex-1">
        <!--
          El resaltado va DEBAJO y no recibe eventos. `aria-hidden`
          porque el contenido accesible es el textarea.
        -->
        <pre
          ref="pintado"
          class="pointer-events-none absolute inset-0 m-0 overflow-auto whitespace-pre px-3.5 py-3 font-mono text-[12px] leading-[20px] text-[#dfe6f5]"
          aria-hidden="true"
        ><template v-for="(l, i) in lineas" :key="i"><span v-for="(t, j) in l" :key="j" :style="{ color: t.c }">{{ t.s }}</span>{{ "\n" }}</template></pre>

        <label class="sr-only" :for="idCampo">Script de la variable</label>
        <textarea
          :id="idCampo"
          ref="campo"
          :value="modelValue"
          spellcheck="false"
          autocapitalize="off"
          autocomplete="off"
          wrap="off"
          class="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre border-0 bg-transparent px-3.5 py-3 font-mono text-[12px] leading-[20px] text-transparent caret-[#ff8a3d] outline-none"
          style="caret-color: #ff8a3d"
          @input="alEscribir"
          @scroll="sincronizar"
          @keydown.tab.prevent="sangrar"
          @keydown.ctrl.enter.prevent="emit('probar')"
          @keydown.meta.enter.prevent="emit('probar')"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue"

const props = defineProps({
  modelValue: { type: String, default: "" },
  nombre: { type: String, default: "" },
  funciones: { type: Array, default: () => [] },
  expandido: { type: Boolean, default: false },
})

const emit = defineEmits(["update:modelValue", "probar", "expandir"])

const campo = ref(null)
const pintado = ref(null)
const gutter = ref(null)

/* Un id propio para que el `for` del label apunte a este y no a otro. */
const idCampo = `script-${Math.random().toString(36).slice(2, 9)}`

/* Los colores. Todos claros sobre #0d142b, así que todos pasan 4,5:1. */
const COLOR = {
  comentario: "#7b89ab",
  texto: "#7ee3a0",
  numero: "#8fd0ff",
  clave: "#ff8a3d",
  espacio: "#c9a6ff",
  funcion: "#7ee3a0",
  plano: "#dfe6f5",
}

const CLAVES = new Set([
  "if", "elif", "else", "for", "in", "and", "or", "not", "is",
  "None", "True", "False",
])

const ESPACIOS = new Set(["var", "ficha", "out", "tabla"])

/*
 * El resaltador, línea por línea para que los números no se corran.
 * Es a propósito un recorrido con una sola expresión regular por token
 * y no un analizador: la gramática es chica y conocida.
 */
const PIEZA = /^(\s+|#.*$|"[^"]*"|'[^']*'|\d+\.?\d*|[A-Za-z_][A-Za-z0-9_]*|.)/

const pintar = (linea) => {
  const salida = []
  let resto = linea
  while (resto.length) {
    const m = PIEZA.exec(resto)
    const s = m ? m[1] : resto[0]
    resto = resto.slice(s.length)

    let c = COLOR.plano
    if (s.startsWith("#")) c = COLOR.comentario
    else if (s.startsWith('"') || s.startsWith("'")) c = COLOR.texto
    else if (/^\d/.test(s)) c = COLOR.numero
    else if (CLAVES.has(s)) c = COLOR.clave
    else if (ESPACIOS.has(s)) c = COLOR.espacio
    else if (props.funciones.includes(s)) c = COLOR.funcion

    salida.push({ s, c })
  }
  return salida.length ? salida : [{ s: "", c: COLOR.plano }]
}

const lineas = computed(() => String(props.modelValue || "").split("\n").map(pintar))

const alEscribir = (e) => emit("update:modelValue", e.target.value)

/* Los tres paneles se mueven juntos o el resaltado deja de calzar. */
const sincronizar = () => {
  if (pintado.value && campo.value) {
    pintado.value.scrollTop = campo.value.scrollTop
    pintado.value.scrollLeft = campo.value.scrollLeft
  }
  if (gutter.value && campo.value) {
    gutter.value.scrollTop = campo.value.scrollTop
  }
}

/* Tab mete cuatro espacios en vez de saltar de campo: es un editor. */
const sangrar = () => {
  const el = campo.value
  if (!el) return
  const { selectionStart: a, selectionEnd: b } = el
  const texto = String(props.modelValue || "")
  emit("update:modelValue", `${texto.slice(0, a)}    ${texto.slice(b)}`)
  requestAnimationFrame(() => {
    el.selectionStart = a + 4
    el.selectionEnd = a + 4
  })
}

/**
 * Inserta una plantilla EN EL CURSOR, como el editor que se tomó de
 * referencia. Si el script está vacío, reemplaza: así el primer clic
 * deja el ejemplo limpio y no pegado a los comentarios de bienvenida.
 */
const insertar = (texto) => {
  const el = campo.value
  const actual = String(props.modelValue || "")
  if (!el || !actual.trim()) {
    emit("update:modelValue", texto)
    return
  }
  const a = el.selectionStart ?? actual.length
  const b = el.selectionEnd ?? actual.length
  const antes = actual.slice(0, a)
  const salto = antes && !antes.endsWith("\n") ? "\n" : ""
  emit("update:modelValue", `${antes}${salto}${texto}${actual.slice(b)}`)
  requestAnimationFrame(() => {
    const donde = (antes + salto + texto).length
    el.focus()
    el.selectionStart = donde
    el.selectionEnd = donde
  })
}

/*
 * INSERTAR EN EL CURSOR, SIN SALTO DE LÍNEA. Es otra operación que
 * `insertar`, y no un parámetro: una PLANTILLA es un bloque de código y
 * tiene que empezar en su propia línea, mientras que una SEÑAL del panel
 * de variables se mete en el medio de una expresión —
 * `out["x"] = var["fuel_level"] * 2` — y un salto ahí rompe el script.
 * Mezclar las dos en una función con una bandera dejaría la decisión en
 * quien llama, que es justo donde no se ve.
 */
const insertarEnCursor = (texto) => {
  const el = campo.value
  const actual = String(props.modelValue || "")
  const a = el?.selectionStart ?? actual.length
  const b = el?.selectionEnd ?? actual.length
  emit("update:modelValue", `${actual.slice(0, a)}${texto}${actual.slice(b)}`)
  requestAnimationFrame(() => {
    if (!el) return
    const donde = a + texto.length
    el.focus()
    el.selectionStart = donde
    el.selectionEnd = donde
  })
}

/*
 * LA POSICIÓN DEL CURSOR, PARA SOBREVIVIR UNA MUDANZA DEL NODO.
 *
 * El botón de pantalla completa TELEPORTA este componente al `body`, y
 * un `<textarea>` que cambia de lugar en el DOM pierde el foco y la
 * selección —el valor no, que es una propiedad del elemento, y además
 * vive en el `v-model` del padre—. Sin esto, expandir para ver mejor
 * una línea larga te deja el cursor al principio del script, que es lo
 * contrario de lo que se pidió.
 *
 * Va acá y no en el padre porque el `<textarea>` es de este componente:
 * el padre no tiene por qué saber que adentro hay un campo.
 */
const posicion = () => ({
  a: campo.value?.selectionStart ?? 0,
  b: campo.value?.selectionEnd ?? 0,
  scroll: campo.value?.scrollTop ?? 0,
})

const restaurar = (donde) => {
  const el = campo.value
  if (!el || !donde) return
  el.focus()
  el.selectionStart = donde.a
  el.selectionEnd = donde.b
  el.scrollTop = donde.scroll
  /* El resaltado y los números viajan con el scroll del textarea, y
     al mudarse el nodo el `@scroll` no se dispara: se sincroniza a mano
     o el resaltado queda corrido respecto del texto. */
  sincronizar()
}

defineExpose({
  insertar,
  insertarEnCursor,
  enfocar: () => campo.value?.focus(),
  posicion,
  restaurar,
})
</script>

<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
}
</style>
