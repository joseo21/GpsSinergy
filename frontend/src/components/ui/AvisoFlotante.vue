<!--
  EL AVISO FLOTANTE (28-12-2026): ver `composables/ui/avisoFlotante.js`. Arriba
  a la derecha, debajo de la cabecera; en el telefono, de borde a borde. No
  empuja nada: va fijo y en la capa de avisos.
-->
<template>
  <div
    v-if="aviso"
    :key="aviso.id"
    :role="aviso.tipo === 'exito' ? 'status' : 'alert'"
    :data-prueba="aviso.prueba"
    :data-tipo="aviso.tipo"
    class="aviso-flotante"
    :class="`aviso-${aviso.tipo}`"
  >
    <span>{{ aviso.texto }}</span>
    <button v-if="aviso.accion" type="button" data-prueba="aviso-deshacer" @click="hacerAccion">{{ aviso.accion.texto }}</button>
    <button type="button" aria-label="Cerrar aviso" @click="cerrarAviso">Cerrar</button>
  </div>
</template>

<script setup>
import { avisoFlotante as aviso, cerrarAviso } from "../../composables/ui/avisoFlotante.js"

// La accion del aviso («Deshacer»): se cierra y corre una sola vez.
const hacerAccion = () => {
  const accion = aviso.value?.accion
  cerrarAviso()
  accion?.alHacer?.()
}
</script>

<style scoped>
.aviso-flotante {
  position: fixed;
  z-index: var(--capa-aviso);
  top: 84px;
  right: 16px;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: min(420px, calc(100vw - 32px));
  border: 1px solid;
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
  box-shadow: 0 10px 28px rgb(15 23 42 / 18%);
}
.aviso-flotante span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.aviso-flotante button { flex-shrink: 0; font-weight: 800; text-decoration: underline; }
.aviso-aviso { border-color: #fcd34d; background: #fffbeb; color: #78350f; }
.aviso-exito { border-color: #86efac; background: #f0fdf4; color: #14532d; }
.aviso-error { border-color: #fca5a5; background: #fef2f2; color: #7f1d1d; }
@media (max-width: 639px) {
  .aviso-flotante { top: auto; bottom: max(16px, env(safe-area-inset-bottom, 0px)); left: 16px; right: 16px; width: auto; }
}
</style>
