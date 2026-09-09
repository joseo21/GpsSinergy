# Itinerario Composables

Estado y datos derivados de itinerarios.

## Archivos

- `useItineraryAssets.js`: seleccion y preparacion de activos para itinerarios.
  Normaliza los activos que entrega la vista y nada mas: ya no cae en una lista
  de demo cuando no hay activos, ni mezcla datos de demo sobre los reales.
- `useItineraryFilters.js`: filtros de consulta. Soporta rangos rapidos de hoy,
  ayer, esta semana, ultima semana, este mes y ultimo mes, ademas de fecha
  personalizada. `Esta semana` usa la semana calendario vigente desde lunes
  hasta la fecha actual; `Ultima semana` usa la semana calendario anterior
  completa.
- `useItineraryRoute.js`: calculo y estado de ruta de itinerario. El historial
  se trae de `/api/history` (`apiHistoryService`) antes de armar la ruta, con
  cache por activo y rango. `filterItineraryPoints` sigue siendo un parametro
  inyectable y `allowFallbackPoints` sigue existiendo, pero ya no se le pasa
  ninguna implementacion real: el generador de recorridos inventados se
  elimino. Un rango sin datos sale vacio. Busca historial usando todos los
  identificadores del activo disponibles, como `id`, `deviceId`, IMEI o patente.
- `useItineraryAssets.test.js`: fija que sin activos la lista quede vacia en vez
  de caer en datos de demo, que un equipo sin telemetria no aparezca con
  posicion ni odometro inventados, y que se conserven las variables del equipo.
- `useItineraryFilters.test.js`: pruebas de los rangos rapidos de fechas,
  especialmente semanas calendario.
- `useItineraryRoute.test.js`: pruebas de ruta de itinerario.
- `useItineraryTableRows.js`: filas visibles de la tabla.

## Regla de mantenimiento

Estos composables preparan datos para componentes. Exportaciones y formatos de archivo deben vivir en `services/itinerarios`.
