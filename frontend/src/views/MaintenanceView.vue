<template>
  <section class="flex h-full min-h-0 items-center justify-center bg-[#f5f8fc] px-6">
    <article
      class="max-w-[520px] rounded-xl border border-[#d8dee8] bg-white p-7 text-center shadow-sm"
    >
      <p class="text-[11px] font-black uppercase tracking-[0.18em] text-[#ff6600]">Mantenciones</p>

      <h1 class="mt-2 text-[20px] font-black leading-tight text-[#102372]">
        Módulo en reconstrucción
      </h1>

      <p class="mx-auto mt-3 max-w-[420px] text-[12px] font-semibold leading-5 text-slate-600">
        La versión anterior no guardaba nada: los planes y las órdenes de trabajo vivían en la
        memoria de la pestaña y se perdían al recargar. Se saca en vez de dejarla aparentando que
        registra el mantenimiento de la flota.
      </p>

      <p class="mx-auto mt-3 max-w-[420px] text-[11px] font-semibold leading-5 text-slate-500">
        Se está rehaciendo sobre la API, con los mismos permisos y auditoría que el resto de la
        plataforma.
      </p>
    </article>
  </section>
</template>

<script setup>
/*
 * Marcador, no un modulo.
 *
 * El modulo anterior eran 5.700 lineas de prototipo: `ref([])` en
 * memoria, sin API y sin localStorage siquiera. Todo lo que alguien
 * cargaba se perdia al recargar la pestana, y eso es peor que no
 * tenerlo, porque parece que quedo registrado.
 *
 * La ruta y la entrada del menu se conservan a proposito: sacarlas
 * tambien haria desaparecer el modulo de la navegacion y el permiso
 * `maintenance-view` dejaria de tener donde aplicarse. Esta pantalla
 * ocupa ese lugar y dice la verdad mientras se rehace.
 *
 * Lo borrado esta en git (commit anterior a este). De ahi sale el
 * conocimiento de dominio que vale la pena conservar: los tipos de plan
 * -- revision tecnica y permiso de circulacion por fecha, cambio de
 * aceite y frenos por odometro, filtros por horometro -- y los estados
 * de una orden de trabajo.
 */
</script>
