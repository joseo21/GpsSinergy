# Activos Services

Servicios de datos de activos.

## Archivos

- `apiActivosAdapter.js`: alta, edicion y baja de activos contra `/api/assets`.
- `apiAssetTagsAdapter.js`: catalogo de etiquetas de flota contra `/api/asset-tags`.
  Es el mismo `asset_tags` con el que la base resuelve el alcance por etiquetas.
- `apiAssetTagsAdapter.test.js`: cubre que se pida una vez por empresa, que una
  empresa caida no vacie el catalogo de las demas, y que crear, renombrar y
  borrar no toquen la vista cuando el servidor rechaza o el nombre viene vacio.
- `apiHistoryService.js`: historial de posiciones desde `/api/history`, con cache
  por activo y rango. Alimenta reportes e itinerarios sin tocar el buffer del vivo.
- `apiIoDefinitionsService.js`: catalogo de variables por modelo de equipo.
- `useActivosService.js`: servicio reactivo de activos.

## Regla de mantenimiento

El servicio debe ocultar de donde viene el dato. Si un endpoint no existe, el
adaptador avisa en vez de fingir que guardo.
