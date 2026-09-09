# Route Composables

Estado y flujos de rutas planificadas.

## Archivos

- `usePlannedRouteCatalog.js`: catalogo de rutas planificadas.
- `usePlannedRouteCatalog.test.js`: pruebas del catalogo.
- `usePlannedRouteMapEditor.js`: estado del editor de ruta en mapa.
- `useRouteComparisonUiState.js`: estado visual de comparacion.
- `useRouteDeviationDocument.js`: generacion del documento de desvio.

## Regla de mantenimiento

Mantener aqui la coordinacion Vue. El HTML y SVG del documento viven en `utils/activos/routes`.

## Corredor y plan: dos cosas, un solo lugar donde se dibuja

Habia dos funcionalidades que al usuario le resultaban la misma: las
geocercas de tipo ruta y las rutas esperadas. Las dos trazaban un camino
por calles con un corredor de tolerancia en metros, en dos pantallas
distintas, y nada explicaba cual usar.

La diferencia real es esta:

- **Geocerca de ruta = un lugar.** Un corredor con nombre, permanente, de
  la empresa. Vive en el servidor (`geofences`), tiene permisos y queda
  auditada. Se dibuja en Activos, panel Geocercas.
- **Ruta esperada = un plan.** Que paradas, en que orden, con que
  vehiculo, y contra que recorrido real se compara.

Por eso el corredor dejo de duplicarse: una ruta esperada referencia una
geocerca por `geofenceId` y toma de ella la geometria y el ancho. Mover
una parada cambia el plan, no el camino; el camino se cambia editando la
geocerca.

Consecuencias en el modal:

- El campo "Corredor" es un selector de geocercas de ruta, no texto libre.
- La tolerancia se muestra pero no se edita cuando hay corredor: es la de
  la geocerca. Antes habia dos valores por defecto para la misma idea,
  300 m aca y 100 m alla.
- Las rutas guardadas antes del cambio no tienen `geofenceId` y siguen
  funcionando con su geometria propia. Se marcan como heredadas e invitan
  a elegir un corredor.

`companyId`: las rutas esperadas se guardan y se leen por empresa. Antes
la lista era una sola para todo el navegador, asi que quien operaba dos
empresas veia las de una mientras miraba la otra.

Guardar una lista vacia ahora la deja vacia. Antes se reemplazaba por tres
rutas de ejemplo de Santiago, de modo que borrarlas todas las resucitaba.

**Sigue sin endpoint** el plan en si -- paradas, vehiculo, recorridos
capturados -- y por eso vive en localStorage. El corredor, que es la parte
cara de dibujar y la que todos necesitan ver, ya no.
