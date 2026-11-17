# Data

Configuraciones estaticas. **Ya no queda ningun dato de demo aca**, y la
version anterior de este archivo decia lo contrario: nombraba
`mockPlannedRoutes.js`, `mockReportTemplates.js` y
`reportEventRuleConfig.js`, que **no existen desde hace semanas** --las
rutas planificadas viven en `planned_routes` desde que salieron de
`localStorage`, las plantillas son `reportCatalog.js` y las reglas de
evento se rehicieron contra la API el 21-10-2026--. Un README que
inventa archivos es del mismo tipo de problema que una pantalla que
inventa datos.

## Archivos

- `apiTelemetryStream.js`: stream de telemetria en vivo por WebSocket.
  Traduce cada posicion del servidor a la forma que consumen el mapa, la
  tabla, el historial y el terminal (`mapearUpdate`, `mapearPosicion`), y
  aplana las variables del equipo como `io:<nombre>`. **Es el UNICO punto
  de traduccion**: si cambia el contrato de la API se corrige aca.
  Reemplazo del antiguo `mockTelemetryStream.js`, que inventaba
  posiciones cada intervalo.
- `itineraryData.js`: calculo de itinerarios. `buildItineraryResult` es
  puro sobre los puntos que reciba, y los recibe de `/api/history`. Se
  llamaba `mockItineraryData.js` mientras convivia con un generador que
  inventaba recorridos completos; ese generador ya no existe.
- `reportCatalog.js`: el catalogo de informes de fabrica. Son plantillas
  --nombre, columnas, parametros-- y no datos: lo que muestran sale
  siempre de la API.
- `reportTypeCatalog.js`: catalogo de tipos de informe del producto. No
  es dato de servidor: cambia con el codigo que calcula cada informe.

## Regla de mantenimiento

Empresas, usuarios, accesos, activos, etiquetas de flota, auditoria,
geocercas, rutas planificadas, informes, reglas de evento y alertas
vienen todos de la API: no volver a modelarlos aca. **Y nada en el
frontend fabrica datos que una persona pueda confundir con reales.** Lo
ultimo que lo hacia era `createSimulatedHistory` del terminal, que se
fue el 26-10-2026: ver CLAUDE.md, «EL TERMINAL MUESTRA LO GUARDADO, Y NO
INVENTA NADA».

Los datos de demostracion que SI existen viven fuera del frontend, en
`db/demo/` y detras de `./demo.sh`, marcados con
`devices.metadata->>'demo' = 'true'` y un IMEI que empieza con `999`.
