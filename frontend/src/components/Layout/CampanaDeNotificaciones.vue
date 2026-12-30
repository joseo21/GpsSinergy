<!--
  LA CAMPANA COMO PANEL DE NOTIFICACIONES (30-12-2026, funcion a454695b, pedida
  por José «como el de Freshdesk»). Hasta esa fecha la campana era un enlace a
  la Bandeja; un comentario de AppHeader explicaba por que no tenia desplegable
  («seria una tercera copia de la lista»). José lo pidio por escrito, asi que
  se hizo, y la lista NO es otra copia: son las ultimas alertas emitidas tal
  cual las da /api/alertas, y cada una lleva a la Bandeja.

  El contador sigue siendo el de siempre (sin atender + en curso) y el punto
  ambar el de las detectadas con atraso: «Marcar como leído» quita las marcas
  de NO LEIDA dentro del panel, no cambia lo que hay que atender.
-->
<template>
  <div ref="raiz" class="relative shrink-0">
    <button
      ref="boton"
      type="button"
      data-prueba="campana-alertas"
      class="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white transition-all duration-200 hover:border-white/20 hover:bg-white/[0.08] acostado:h-10 acostado:w-10 compacta:h-10 compacta:w-10"
      :class="abierto ? 'border-white/30 bg-white/[0.1]' : ''"
      :aria-label="pendientes ? `Notificaciones: ${pendientes} alertas sin atender` : 'Notificaciones: ninguna alerta sin atender'"
      :aria-expanded="abierto"
      aria-haspopup="dialog"
      :title="titulo"
      @click="alternar"
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      <span
        v-if="pendientes"
        data-prueba="campana-contador"
        class="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[9px] font-black leading-none text-white shadow-sm"
        :class="criticas ? 'bg-[#dc2626]' : 'bg-[#ff6600]'"
      >
        {{ pendientes > 99 ? "99+" : pendientes }}
      </span>
      <span
        v-if="tarde"
        data-prueba="campana-atraso"
        class="absolute -bottom-0.5 -right-0.5 h-[9px] w-[9px] rounded-full border border-[#102372] bg-[#f59e0b] shadow-sm"
      />
    </button>

    <Teleport to="body">
      <section
        v-if="abierto"
        ref="panel"
        role="dialog"
        aria-label="Notificaciones"
        data-prueba="notificaciones-panel"
        class="notificaciones-panel"
        :style="posicion"
      >
        <header class="flex items-center justify-between gap-3 border-b border-[#e6ebf2] px-4 py-3">
          <div class="min-w-0">
            <h2 class="text-[14px] font-black text-[#102372]">Notificaciones</h2>
            <p class="text-[11px] font-semibold text-slate-500" data-prueba="notificaciones-resumen">
              {{ noLeidas ? `${noLeidas} sin leer` : "Todo leído" }}
            </p>
          </div>
          <button
            type="button"
            class="shrink-0 cursor-pointer text-[11px] font-black text-[#ff6600] hover:text-[#e65c00] disabled:cursor-default disabled:text-slate-300"
            data-prueba="notificaciones-marcar"
            :disabled="!noLeidas || guardando"
            @click="marcarLeidas"
          >
            Marcar como leído
          </button>
        </header>

        <div class="notificaciones-lista">
          <p v-if="cargando && !lista.length" class="px-4 py-6 text-center text-[12px] font-semibold text-slate-500">Cargando…</p>
          <p v-else-if="error" role="alert" class="px-4 py-6 text-center text-[12px] font-bold text-rose-700">{{ error }}</p>
          <p v-else-if="!lista.length" class="px-4 py-6 text-center text-[12px] font-semibold text-slate-500" data-prueba="notificaciones-vacio">
            No hay notificaciones.
          </p>
          <ul v-else>
            <li v-for="n in lista" :key="n.id">
              <button
                type="button"
                class="notificacion"
                :class="{ 'is-no-leida': n.noLeida }"
                data-prueba="notificacion"
                :data-no-leida="n.noLeida || undefined"
                @click="abrir(n)"
              >
                <span class="notificacion-nivel" :class="`nivel-${n.nivel}`" aria-hidden="true"></span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">{{ n.tipo }}</span>
                  <span class="block truncate text-[13px] font-bold text-[#172033]">{{ n.titulo }}</span>
                  <span class="block truncate text-[11px] font-semibold text-slate-500">{{ n.activo }}</span>
                </span>
                <span class="shrink-0 text-right">
                  <span class="block whitespace-nowrap text-[10px] font-semibold text-slate-500">{{ n.haceS === null ? "" : antiguedadEnPalabras(n.haceS) }}</span>
                  <span v-if="n.noLeida" class="notificacion-punto" aria-label="sin leer"></span>
                </span>
              </button>
            </li>
          </ul>
        </div>

        <footer class="border-t border-[#e6ebf2] px-4 py-2.5 text-center">
          <RouterLink
            :to="rutaDeAlertas"
            class="text-[12px] font-black text-[#102372] hover:text-[#ff6600]"
            data-prueba="notificaciones-ir"
            @click="abierto = false"
          >
            Ir a Alertas
          </RouterLink>
        </footer>
      </section>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { useRouter } from "vue-router"

import { traerAlertas } from "../../services/alertas/alertasService.js"
import { usePreferences } from "../../services/preferences/apiPreferencesAdapter.js"
import { antiguedadEnPalabras } from "../../utils/formatoHora.js"
import { CLAVE_LEIDAS, leidasHastaAhora, notificacionesDe } from "../../utils/alertas/notificaciones.js"

const props = defineProps({
  rutaDeAlertas: { type: String, required: true },
  empresaId: { type: String, default: "" },
  pendientes: { type: Number, default: 0 },
  criticas: { type: Number, default: 0 },
  tarde: { type: Number, default: 0 },
  titulo: { type: String, default: "" },
})

const router = useRouter()
const { asegurar, leer, guardar } = usePreferences()
const raiz = ref(null)
const boton = ref(null)
const panel = ref(null)
const abierto = ref(false)
const cargando = ref(false)
const guardando = ref(false)
const error = ref("")
const alertas = ref([])
const leidasHasta = ref(null)
const posicion = ref({})

const lista = computed(() => notificacionesDe(alertas.value, { leidasHasta: leidasHasta.value, empresa: props.empresaId }))
const noLeidas = computed(() => lista.value.filter((n) => n.noLeida).length)

const empresaDeLaRuta = computed(() => props.empresaId || props.rutaDeAlertas.split("/")[2] || "")

const cargar = async () => {
  cargando.value = true
  error.value = ""
  try {
    await asegurar()
    leidasHasta.value = leer(CLAVE_LEIDAS, null)
    alertas.value = (await traerAlertas({ empresaId: empresaDeLaRuta.value, limite: 30, historicas: "no" })) || []
  } catch (e) {
    error.value = `No se pudieron traer las notificaciones: ${e?.message || e}`
  } finally {
    cargando.value = false
  }
}

// EL PANEL BAJO LA CAMPANA; en el telefono ocupa el ancho (con 8 px de margen).
const ubicar = () => {
  const caja = boton.value?.getBoundingClientRect()
  if (!caja) return
  const ancho = Math.min(380, window.innerWidth - 16)
  const izquierda = Math.max(8, Math.min(caja.right - ancho, window.innerWidth - ancho - 8))
  posicion.value = { top: `${Math.round(caja.bottom + 8)}px`, left: `${Math.round(izquierda)}px`, width: `${ancho}px` }
}

const alCliquearAfuera = (e) => {
  if (raiz.value?.contains(e.target) || panel.value?.contains(e.target)) return
  abierto.value = false
}
const alTeclear = (e) => {
  if (e.key === "Escape") {
    abierto.value = false
    boton.value?.focus()
  }
}

watch(abierto, async (si) => {
  if (si) {
    ubicar()
    document.addEventListener("pointerdown", alCliquearAfuera, true)
    document.addEventListener("keydown", alTeclear)
    window.addEventListener("resize", ubicar)
    await nextTick()
    cargar()
  } else {
    document.removeEventListener("pointerdown", alCliquearAfuera, true)
    document.removeEventListener("keydown", alTeclear)
    window.removeEventListener("resize", ubicar)
  }
})
onBeforeUnmount(() => {
  abierto.value = false
  document.removeEventListener("pointerdown", alCliquearAfuera, true)
  document.removeEventListener("keydown", alTeclear)
  window.removeEventListener("resize", ubicar)
})
// Otra empresa: otra lista.
watch(() => props.empresaId, () => { alertas.value = []; if (abierto.value) cargar() })

const alternar = () => { abierto.value = !abierto.value }

const marcarLeidas = async () => {
  const hasta = leidasHastaAhora(alertas.value)
  const antes = leidasHasta.value
  leidasHasta.value = hasta
  guardando.value = true
  try {
    await guardar(CLAVE_LEIDAS, hasta)
  } catch (e) {
    leidasHasta.value = antes
    error.value = `No se pudo guardar: ${e?.message || e}`
  } finally {
    guardando.value = false
  }
}

const abrir = (n) => {
  abierto.value = false
  router.push(n.destino)
}
</script>

<style scoped>
.notificaciones-panel {
  position: fixed;
  z-index: var(--capa-encabezado);
  display: flex;
  flex-direction: column;
  max-height: min(560px, calc(100svh - 96px));
  overflow: hidden;
  border: 1px solid #d8dee8;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 18px 45px rgba(15, 23, 42, 0.18);
}
.notificaciones-lista { min-height: 0; flex: 1; overflow-y: auto; }
.notificacion {
  display: flex; width: 100%; align-items: flex-start; gap: 10px; padding: 10px 16px;
  border-bottom: 1px solid #eef1f6; text-align: left; background: #fff; cursor: pointer;
}
.notificacion:hover { background: #f8fafc; }
.notificacion.is-no-leida { background: #fff7ed; }
.notificacion.is-no-leida:hover { background: #ffedd5; }
.notificacion-nivel { margin-top: 4px; height: 10px; width: 10px; flex-shrink: 0; border-radius: 9999px; background: #94a3b8; }
.notificacion-nivel.nivel-critica { background: #dc2626; }
.notificacion-nivel.nivel-advertencia { background: #f59e0b; }
.notificacion-nivel.nivel-informativa { background: #3b82f6; }
.notificacion-punto { display: inline-block; margin-top: 6px; height: 8px; width: 8px; border-radius: 9999px; background: #ff6600; }
</style>
