# UI Components

Componentes genericos de interfaz.

## Archivos

- `SegmentedTabs.vue`: la barra de solapas de la plataforma. La usan
  Flota, Configuracion y Mantenciones; hasta el 20-10-2026 era una copia
  en cada una y las tres se veian distinto. Reparte las solapas en
  partes iguales, deja 4 px de margen a la activa y usa el radio del
  contenedor menos ese margen (12 - 4 = 8). Declara su propio
  `@container/solapas`: el ancho que decide si entran los rotulos es el
  de la barra, no el de la pantalla. `pruebas-navegador/solapas.mjs` lo
  mide en las tres pantallas.
- `ColumnVisibilityMenu.vue`: selector de columnas visibles.
- `ConfirmDialog.vue`: dialogo de confirmacion reutilizable.
- `FloatingModalResizeHandles.vue`: manejadores visuales para redimensionar modales flotantes.

## Regla de mantenimiento

Estos componentes no deben conocer dominios como activos, usuarios o reportes. Deben funcionar con props y eventos genericos.
