# Data

Configuraciones estaticas y lo que queda de datos de demo.

## Archivos

- `apiTelemetryStream.js`: stream de telemetria en vivo por WebSocket. Traduce
  cada posicion del servidor a la forma que consumen mapa y tabla (`mapearUpdate`,
  `mapearPosicion`), y aplana las variables del equipo como `io:<nombre>`.
  Reemplazo del antiguo `mockTelemetryStream.js`, que inventaba posiciones.
- `reportTypeCatalog.js`: catalogo de tipos de reporte del producto. No es dato
  de servidor: cambia con el codigo que calcula cada reporte.
- `reportEventRuleConfig.js`: configuracion base de reglas de evento.
- `itineraryData.js`: calculo de itinerarios. `buildItineraryResult` es puro
  sobre los puntos que reciba, y hoy los recibe de `/api/history`. Se llamaba
  `mockItineraryData.js` mientras convivia con un generador que inventaba
  recorridos completos; ese generador ya no existe.
- `mockGeofenceHistoryData.js`: historial de geocercas de demo.
- `mockPlannedRoutes.js`: rutas planificadas de demo.
- `mockReportTemplates.js`: plantillas de reportes. Sin endpoint todavia: la
  plantilla de detenciones incluye columnas de ubicacion y coordenadas para
  generar mapa en preview/PDF/Excel, y la de geocercas horas de entrada y salida.

## Regla de mantenimiento

Empresas, usuarios, accesos, activos, etiquetas de flota, auditoria y geocercas
ya vienen de la API: no volver a modelarlos aca. Lo que queda con prefijo `mock`
es demo o carece de endpoint, y cada archivo dice cual de las dos cosas es.
