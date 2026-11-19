<!--
  VISTA PREVIA DE VARIABLES CALCULADAS CON LA PANTALLA DE SEBASTIÁN
  (19-11-2026).

  Es el MISMO `FleetVariablesPanel` de Configuración en su variante
  «sebastian»: su cabecera, sus tarjetas con el script, su «Resumen global»
  y los «Pendientes de activar» (decisión 3). El editor es el nuestro --su
  diseño tiene los mismos tres pasos-- y las acciones (guardar, activar,
  pausar, historial, borrar) son las mismas funciones, así que lo que llega
  a la API es lo mismo por construcción; `variables_previa.mjs` lo mide.

  Sin la barra de solapas de Configuración: se llega por el menú lateral.

  `@container/panel` NO es decoración: el editor usa dieciséis clases
  `@…/panel:` y sin el contenedor ninguna se aplica (ver CLAUDE.md).
-->
<template>
  <section class="@container/panel flex h-full min-h-0 flex-col overflow-hidden bg-[#f5f7fb]">
    <FleetVariablesPanel variante="sebastian" />
  </section>
</template>

<script setup>
import FleetVariablesPanel from "../components/activos/fleet/FleetVariablesPanel.vue"
</script>
