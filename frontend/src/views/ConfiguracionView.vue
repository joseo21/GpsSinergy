<!--
  CONFIGURACION: las cinco pantallas que no son operacion.

  DESDE EL 19-11-2026 SON LAS PANTALLAS DE SEBASTIAN (aprobadas): Límites,
  Etiquetas, Alertas y reglas (su asistente), Variables y Avanzado, cada
  una en `views/configuracion/`. **Sin la barra de solapas ni la volanta
  «Configuración · Empresa»**, como en su diseño (decisión del usuario): se
  llega a cada una por el menú lateral.

  Esta vista NO dibuja nada propio: resuelve qué sección pide la ruta
  (`meta.seccionConfiguracion`) y si el usuario la tiene permitida. Las
  rutas, los guards y la lista de secciones siguen donde estaban
  (`useConfiguracionSections.js`), así que quién ve qué no cambió.

  Y el candado no está acá: está en la API.
-->
<template>
  <section class="h-full min-h-0 overflow-hidden bg-[#f5f8fc]">
    <LimitesView v-if="seccionAbierta === 'limites'" />
    <EtiquetasView v-else-if="seccionAbierta === 'etiquetas'" />
    <ReglasView v-else-if="seccionAbierta === 'alertas'" />
    <VariablesView v-else-if="seccionAbierta === 'variables'" />
    <AvanzadoView v-else-if="seccionAbierta === 'avanzado'" />
    <div v-else class="flex h-full min-h-0 items-center justify-center p-6 text-center">
      <p class="text-[11px] font-black text-[#102372]">Sin funciones habilitadas</p>
    </div>
  </section>
</template>

<script setup>
import { computed } from "vue"
import { useRoute } from "vue-router"

import AvanzadoView from "./configuracion/AvanzadoView.vue"
import EtiquetasView from "./configuracion/EtiquetasView.vue"
import LimitesView from "./configuracion/LimitesView.vue"
import ReglasView from "./configuracion/ReglasView.vue"
import VariablesView from "./configuracion/VariablesView.vue"

const route = useRoute()
// El guard de la ruta ya decidió si la sección está permitida (la misma
// lista que el menú, `useConfiguracionSections.js`).
const seccionAbierta = computed(() => String(route.meta?.seccionConfiguracion || ""))

</script>
