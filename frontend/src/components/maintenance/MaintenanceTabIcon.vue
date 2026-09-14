<template>
  <!--
    Iconos propios, como los de Activos.
    Ese modulo dibuja su camion, su grafico y su pin a mano en el mismo
    SVG de la solapa. Un modulo sin un solo icono se lee como pantalla
    interna, por mas ordenada que este.
  -->
  <svg viewBox="0 0 24 24" class="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
    <!-- Tablero: barras -->
    <path
      v-if="name === 'dashboard'"
      d="M4 19V5m0 14h16M8 15v-4m4 4V7m4 8V9"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Flota: el mismo camion que usa Activos -->
    <path
      v-else-if="name === 'fleet'"
      d="M4.75 16.5h14.5M6.75 16.5l1.15-5.75A2.25 2.25 0 0 1 10.1 9h3.8a2.25 2.25 0 0 1 2.2 1.75l1.15 5.75M7.25 16.5v1.25M16.75 16.5v1.25M9 12.25h6"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Ordenes: llave de taller -->
    <path
      v-else-if="name === 'orders'"
      d="M15.5 7.5a3.5 3.5 0 0 1-4.6 3.32L6.6 15.13a1.75 1.75 0 1 0 2.47 2.47l4.3-4.3A3.5 3.5 0 1 1 15.5 7.5Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Tipos: lista con marca -->
    <path
      v-else-if="name === 'types'"
      d="M9 6.5h10M9 12h10M9 17.5h10M5 6.5l.9.9L7.5 5.6M5 17.5l.9.9 1.6-1.8M5 12h1.5"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Alta -->
    <path
      v-else-if="name === 'plus'"
      d="M12 5.5v13M5.5 12h13"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
    />

    <!-- Al dia: tilde -->
    <path
      v-else-if="name === 'check'"
      d="m5 12.5 4.5 4.5L19 7.5"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Proxima: reloj -->
    <path
      v-else-if="name === 'clock'"
      d="M12 7.5V12l3 1.75M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Lectura: aguja de tablero -->
    <path
      v-else-if="name === 'gauge'"
      d="M12 13.5 15.5 9M4.5 17.5a8.5 8.5 0 1 1 15 0M12 13.5a1 1 0 1 0 0 .01"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- En ruta: flecha de camino -->
    <path
      v-else-if="name === 'route'"
      d="M5 18c3.5 0 3.5-4 7-4s3.5-4 7-4M16 7l3 3-3 3"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Ver -->
    <path
      v-else-if="name === 'eye'"
      d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Descargar -->
    <path
      v-else-if="name === 'download'"
      d="M12 4.5v10m0 0 3.5-3.5M12 14.5 8.5 11M5 17.5v1.25A1.25 1.25 0 0 0 6.25 20h11.5A1.25 1.25 0 0 0 19 18.75V17.5"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Alerta, para lo vencido -->
    <path
      v-else
      d="M12 8.5v4.25M12 16.25h.01M10.3 4.6 3.4 16.5A2 2 0 0 0 5.1 19.5h13.8a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>

<script setup>
defineProps({
  name: {
    type: String,
    required: true,
  },
})
</script>
