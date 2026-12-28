<!--
  EL CALENDARIO DE `CampoFecha` (17-12-2026): uno solo, montado en `App.vue`,
  en la capa superior del navegador (`popover`) para quedar encima de cualquier
  dialogo. Meses en castellano, semanas de lunes a domingo, respeta el minimo y
  el maximo del campo, «Hoy» y «Borrar».
-->
<template>
  <!--
    DENTRO DEL DIALOGO QUE CONTIENE AL CAMPO (28-12-2026, pendiente 9854b603):
    con un <dialog> modal abierto, el navegador deja inerte todo lo que no esta
    adentro, asi que el calendario montado en App.vue se veia encima pero los
    clics lo atravesaban («Registrar renovacion»: elegir un dia no completaba
    el campo). Es lo mismo que paso con la ventana de señales el 19-11-2026.
  -->
  <Teleport v-if="estado" :to="destino">
  <div
    ref="caja"
    popover="manual"
    class="calendario-flotante"
    :style="posicion"
    role="dialog"
    aria-label="Elegir fecha"
    data-prueba="calendario"
    @keydown.esc="cerrarCalendario"
  >
    <header>
      <button type="button" aria-label="Mes anterior" data-prueba="calendario-anterior" @click="mes = mesSiguiente(mes, -1)">‹</button>
      <strong data-prueba="calendario-mes">{{ MESES[mes.mes - 1] }} {{ mes.anio }}</strong>
      <button type="button" aria-label="Mes siguiente" data-prueba="calendario-siguiente" @click="mes = mesSiguiente(mes, 1)">›</button>
    </header>
    <div class="dias-semana"><span v-for="(d, i) in DIAS_SEMANA" :key="i">{{ d }}</span></div>
    <div v-for="(semana, i) in semanas" :key="i" class="semana">
      <template v-for="(dia, j) in semana" :key="j">
        <button
          v-if="dia"
          type="button"
          :disabled="fuera(dia)"
          :class="{ elegido: dia === estado.valor, hoy: dia === hoy }"
          :data-prueba="`calendario-dia-${dia}`"
          @click="elegir(dia)"
        >{{ Number(dia.slice(8)) }}</button>
        <span v-else></span>
      </template>
    </div>
    <footer>
      <button type="button" data-prueba="calendario-hoy" :disabled="fuera(hoy)" @click="elegir(hoy)">Hoy</button>
      <button type="button" data-prueba="calendario-borrar" @click="elegir('')">Borrar</button>
    </footer>
  </div>
</Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"

import { DIAS_SEMANA, MESES, mesSiguiente, semanasDelMes } from "../../utils/fechaChilena.js"
import { diaDeChile } from "../../utils/bandeja/periodoDeLaBandeja.js"
import { calendarioAbierto, cerrarCalendario } from "./calendarioFlotante.js"

const estado = calendarioAbierto
const caja = ref(null)
const hoy = diaDeChile()
const mes = ref({ anio: 2026, mes: 1 })
const posicion = ref({})
const destino = computed(() => estado.value?.ancla?.closest?.("dialog[open]") || "body")

const semanas = computed(() => semanasDelMes(mes.value.anio, mes.value.mes))
const fuera = (dia) => Boolean((estado.value?.min && dia < estado.value.min) || (estado.value?.max && dia > estado.value.max))
const elegir = (dia) => {
  estado.value?.elegir?.(dia)
  cerrarCalendario()
}

const ubicar = () => {
  const ancla = estado.value?.ancla
  if (!ancla?.getBoundingClientRect) return
  const r = ancla.getBoundingClientRect()
  const alto = 300
  const ancho = 260
  const abajo = r.bottom + 4 + alto <= window.innerHeight || r.top < alto
  posicion.value = {
    top: `${Math.max(4, abajo ? r.bottom + 4 : r.top - alto - 4)}px`,
    left: `${Math.max(4, Math.min(r.left, window.innerWidth - ancho - 4))}px`,
  }
}

watch(estado, async (e) => {
  if (!e) return
  const base = /^\d{4}-\d{2}/.test(e.valor || "") ? e.valor : hoy
  mes.value = { anio: Number(base.slice(0, 4)), mes: Number(base.slice(5, 7)) }
  ubicar()
  await nextTick()
  try { caja.value?.showPopover?.() } catch { /* ya abierto o sin popover: queda fijo */ }
})

/* Se cierra al tocar afuera (salvo en su propio campo) y al desplazar la pagina. */
const alTocar = (ev) => {
  if (!estado.value) return
  if (caja.value?.contains(ev.target) || ev.target === estado.value.ancla) return
  cerrarCalendario()
}
const alDesplazar = (ev) => {
  if (estado.value && !caja.value?.contains(ev.target)) ubicar()
}
onMounted(() => {
  document.addEventListener("pointerdown", alTocar, true)
  window.addEventListener("scroll", alDesplazar, true)
  window.addEventListener("resize", ubicar)
})
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", alTocar, true)
  window.removeEventListener("scroll", alDesplazar, true)
  window.removeEventListener("resize", ubicar)
})
</script>

<style scoped>
.calendario-flotante {
  position: fixed;
  inset: auto;
  margin: 0;
  z-index: var(--capa-globo);
  width: 260px;
  padding: 10px;
  border: 1px solid #d8dee8;
  border-radius: 10px;
  background: white;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
  color: #102372;
  font-size: 12px;
}
header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
header strong { font-weight: 800; text-transform: capitalize; }
header button { width: 28px; height: 28px; border-radius: 6px; font-size: 16px; font-weight: 800; }
header button:hover { background: #f1f5f9; }
.dias-semana, .semana { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
.dias-semana span { text-align: center; font-size: 10px; font-weight: 800; color: #64748b; padding: 2px 0; }
.semana button, .semana span { height: 30px; }
.semana button { border-radius: 6px; font-weight: 700; }
.semana button:hover:not(:disabled) { background: #fff3eb; color: #ff6600; }
.semana button:disabled { color: #cbd5e1; cursor: not-allowed; }
.semana button.hoy { outline: 1px solid #ff6600; }
.semana button.elegido { background: #ff6600; color: white; }
footer { display: flex; justify-content: space-between; margin-top: 6px; border-top: 1px solid #eef2f7; padding-top: 6px; }
footer button { padding: 4px 10px; border-radius: 6px; font-weight: 800; color: #102372; }
footer button:hover:not(:disabled) { background: #f1f5f9; }
footer button:disabled { color: #cbd5e1; }
</style>
