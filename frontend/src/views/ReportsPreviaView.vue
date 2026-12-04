<!--
  INFORMES, VISTA PREVIA DEL CUADRO «EJECUTAR INFORME» EN DOS PASOS
  (04-12-2026): la MISMA biblioteca que /informes, que abre el cuadro nuevo
  (`EjecutarInforme.vue`) y el «Programar» nuevo. La pantalla de Informes no
  cambia hasta que el usuario lo apruebe.
-->
<template>
  <BibliotecaDeInformes previa />
</template>

<script setup>
import BibliotecaDeInformes from "../components/reports/BibliotecaDeInformes.vue"
</script>
