<template>
  <!--
    Lo unico que importa ahora mismo, con su boton al lado.
    Cambia segun que urge: vencidas > sin configurar > sin lectura > al
    dia. Un cartel fijo se deja de leer a la semana.
  -->
  <section
    class="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5"
    :class="tono.box"
  >
    <div class="flex min-w-0 items-center gap-2.5">
      <span
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-black"
        :class="tono.icon"
      >
        {{ tono.glyph }}
      </span>

      <div class="min-w-0">
        <p class="truncate text-[13px] font-black" :class="tono.title">{{ banner.title }}</p>
        <p class="truncate text-[10.5px] font-semibold text-slate-600">{{ banner.detail }}</p>
      </div>
    </div>

    <button
      v-if="banner.action && canManage"
      type="button"
      class="h-8 shrink-0 rounded px-4 text-[11px] font-black text-white transition"
      :class="
        banner.level === 'critical'
          ? 'bg-[#d03b3b] hover:bg-[#b32e2e]'
          : 'bg-[#ff6600] hover:bg-[#e65c00]'
      "
      @click="$emit('action', banner.action)"
    >
      {{ banner.actionLabel }}
    </button>
  </section>
</template>

<script setup>
import { computed } from "vue"

const props = defineProps({
  banner: { type: Object, required: true },
  canManage: { type: Boolean, default: false },
})

defineEmits(["action"])

const BANNER = {
  critical: {
    box: "border-[#d03b3b]/40 bg-[#fef2f2]",
    icon: "bg-[#d03b3b] text-white",
    title: "text-[#b32e2e]",
    glyph: "!",
  },
  warning: {
    box: "border-[#ff6600]/40 bg-[#fff7ed]",
    icon: "bg-[#ff6600] text-white",
    title: "text-[#9a3412]",
    glyph: "!",
  },
  ok: {
    box: "border-[#d8dee8] bg-white",
    icon: "bg-emerald-500 text-white",
    title: "text-[#102372]",
    glyph: "✓",
  },
}

const tono = computed(() => BANNER[props.banner.level] || BANNER.ok)
</script>
