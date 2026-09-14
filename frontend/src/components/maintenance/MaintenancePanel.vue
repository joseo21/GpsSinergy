<template>
  <!--
    Un panel del tablero, con su manija para moverlo.
    El `order` de CSS es lo que lo reubica en la grilla: asi el contenido
    no se vuelve a montar al cambiar de lugar y un gráfico no se redibuja
    por haberse corrido un casillero.
  -->
  <section
    class="flex flex-col rounded-xl border bg-white p-3 transition"
    :class="[
      dragging
        ? 'border-[#ff6600] opacity-40'
        : over
          ? 'border-[#ff6600] ring-2 ring-[#ff6600]/30'
          : 'border-[#dfe5ee]',
    ]"
    :style="{ order: position }"
    :draggable="draggable"
    :aria-label="title"
  >
    <header class="mb-2 flex flex-wrap items-start justify-between gap-2">
      <div class="flex min-w-0 items-start gap-1.5">
        <!--
          La manija, no el panel entero: adentro hay botones y listas que
          se tienen que poder usar sin que el panel se despegue.
        -->
        <button
          v-if="canReorder"
          type="button"
          class="mt-0.5 shrink-0 cursor-grab rounded px-1 text-[13px] leading-none text-slate-300 transition hover:bg-[#f1f5fb] hover:text-[#ff6600] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6600] active:cursor-grabbing"
          :title="`Mover ${title}`"
          :aria-label="`Mover el panel ${title}. Alt más flecha arriba o abajo`"
          @mousedown="$emit('grab')"
          @keydown="alTeclado"
        >
          ⠿
        </button>

        <div class="min-w-0">
          <h3 class="text-[12px] font-black text-[#102372]">{{ title }}</h3>
          <p v-if="subtitle" class="mt-0.5 text-[10px] font-semibold text-slate-500">
            <slot name="subtitle">{{ subtitle }}</slot>
          </p>
        </div>
      </div>

      <slot name="actions" />
    </header>

    <div class="min-w-0 flex-1">
      <slot />
    </div>
  </section>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: "" },
  position: { type: Number, default: 0 },
  draggable: { type: Boolean, default: false },
  dragging: { type: Boolean, default: false },
  over: { type: Boolean, default: false },
  canReorder: { type: Boolean, default: true },
})

const emit = defineEmits(["grab", "move"])

const alTeclado = (evento) => {
  if (!evento.altKey) return
  if (evento.key !== "ArrowUp" && evento.key !== "ArrowDown") return

  evento.preventDefault()
  emit("move", evento.key === "ArrowUp" ? -1 : 1)
}
</script>
