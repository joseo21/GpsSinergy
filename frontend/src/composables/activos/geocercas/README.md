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

## Geocercas de ruta

Una ruta ya no es una polilinea con un pasillo fijo. Ver
`utils/activos/routeGeofenceUtils.js`:

- **Sigue las calles.** Al cerrar el dibujo se pide el trazado real entre
  los puntos marcados (OSRM). Antes eran rectas entre clic y clic, que en
  un camino con curvas cortan las curvas: para que el corredor no
  reportara desvios falsos habia que agrandarlo tanto que dejaba de
  vigilar nada. Si el servicio de ruteo no responde en 8 segundos se
  guarda con los puntos marcados, como antes.
- **El corredor se configura.** Estaba fijo en 100 m sin forma de
  cambiarlo desde la interfaz.
- **Sabe por donde va.** Proyectar la posicion sobre la ruta da dos
  distancias: la transversal dice si esta dentro del corredor, y la
  longitudinal cuanto lleva recorrido sobre el camino. De ahi salen
  avance, distancia restante y sentido de marcha.
- **Los desvios son episodios.** `analizarRecorrido` agrupa los puntos
  fuera del corredor en tramos continuos, con entrada, salida, duracion y
  alejamiento maximo. Contar puntos sueltos daria "47 desvios" para lo
  que la persona vio como uno.

Retroceder no se trata como infraccion: muchas operaciones son de ida y
vuelta por el mismo camino, y un recorrido asi se informa como "mixto".

**Limite conocido:** el trazado usa el proxy `/api/rutas` de la API, que hoy reenvia al servidor
publico de demostracion, que no garantiza disponibilidad ni admite uso
intensivo. Para produccion conviene apuntar `VITE_OSRM_BASE_URL` a un
OSRM propio.

**Sin backend todavia:** la evaluacion en vivo con alertas. Requiere
correr en el servidor; hacerla en el navegador repetiria el problema de
las geocercas guardadas en localStorage.

## Historial de una geocerca

`useGeofenceHistory.js` arma quien entro, quien salio y quien se desvio, a
partir de las posiciones de `/api/history`. El panel que lo muestra
(`GeofenceHistoryModal`) ya estaba construido entero y no lo abria nadie:
su unica fuente era `buildMockGeofenceHistory`, que inventaba seis
eventos con vehiculos al azar y fecha fija de mayo.

Que se detecta, en `utils/activos/geofenceEventUtils.js`:

- **circulo y poligono**: entradas y salidas, con el tiempo que estuvo
  adentro. El evento sale en el CAMBIO de estado, no en cada posicion: un
  vehiculo estacionado adentro reportando cada 15 segundos generaria
  cientos de entradas.
- **ruta**: los tramos de desvio, uno por episodio y no uno por posicion
  fuera del corredor, con duracion y alejamiento maximo.

**LIMITE: no es evaluacion continua.** Muestra lo que paso en el rango que
se consulta. Los eventos en vivo tienen que calcularse en el servidor: la
tabla `geofence_events` esta declarada en `schema_plataforma.sql` pero
nadie la escribe todavia.
