# Geocerca Composables

Estado de geocercas.

## Archivos

- `useGeofenceHistoryRows.js`: construye filas visibles del historial.
- `useGeofences.js`: CRUD, importacion por lote, grupos y estado de geocercas.
  Normaliza `groupName` desde geocercas creadas, editadas o importadas y ademas
  persiste grupos propios por empresa. Acepta el formato anterior de storage y
  guarda el formato actual con `{ geofences, groups }`. Borrar un grupo no borra
  geocercas: solo limpia su `groupName` para dejarlas `Sin grupo`. Renombrar un
  grupo actualiza el registro del grupo y todas las geocercas que apuntaban al
  nombre anterior. `deleteGeofences` permite eliminar varias geocercas en una
  sola operacion, pero solo dentro de las geocercas visibles para la empresa
  activa.
- `useGeofences.test.js`: pruebas del composable de geocercas, incluyendo
  creacion, borrado simple y multiple, renombrado de grupos e importacion.

## Regla de mantenimiento

La geometria pura debe quedar en `utils/geofenceUtils.js` o `utils/geofenceMapUtils.js`.

## Origen de los datos

Las geocercas viven en el servidor (`/api/geofences` y
`/api/geofence-groups`), no en el navegador. Hasta septiembre de 2026
`useGeofences.js` las guardaba en localStorage bajo la clave
`sinergy-activos-geofences` y nunca llamaba a la API: lo que alguien
dibujaba quedaba solo en su maquina, no lo veia nadie mas y el calculo de
eventos de geocerca del servidor no tenia contra que comparar.

Lo que queda en el composable es presentacion: normalizar la geometria y
armar los grupos con su conteo y su color. Todas las operaciones son
asincronas porque cada una es una peticion.

Borrar un grupo NO borra sus geocercas: quedan sin grupo.
