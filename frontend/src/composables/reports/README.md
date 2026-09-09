# Report Composables

Estado Vue reutilizable para reportes.

## Archivos

- `useReportTemplates.js`: persistencia local y normalizacion de plantillas.
- `useReportEventRules.js`: persistencia local y normalizacion de reglas.
- `useReportEventRuleFormDraft.js`: estado editable del formulario de reglas, incluyendo condiciones, notificaciones, calendario, activacion y alcance por grupos de vehiculos. Ese alcance funciona como filtro de reglas/reportes sobre activos ya autorizados; no entrega ni quita permisos reales.
- `useReportBuilder.js`: estado de formulario para crear/editar plantillas.
  Normaliza presets por tipo de reporte, reglas, filtros obligatorios,
  columnas obligatorias, widgets, comportamiento especial y opciones de exportacion.
  Expone `availableFilters`, `selectedFiltersCount` y `selectedColumnsCount`
  para que el modal guiado muestre avances sin duplicar logica. Las vistas de
  resumen de `Vista` y `Exportacion` deben derivarse desde este borrador y no
  crear estados locales paralelos.
- `useAssetReportExecution.js`: seleccion de activos, ejecucion y exportacion de reportes.
- `useGeneratedReportEvents.js`: eventos calculados desde telemetria.
- `useRouteTripMapPreview.js`: generacion cancelable del preview de mapa para viajes y detenciones.

## Tests

- `useReportTemplates.test.js`
- `useGeneratedReportEvents.test.js`

## Criterio

Los composables pueden usar Vue. La logica sin estado Vue debe moverse a `../../utils/reports`.

El builder es la fuente del borrador editable de plantillas. Si se agrega un
paso visual nuevo al modal, primero revisar si realmente necesita nuevo estado;
si solo es presentacion, derivarlo desde `reportDraft` para no crear estados
paralelos que puedan guardar distinto entre crear y editar.

## De donde salen los datos

Plantillas, reglas y programaciones estan **en el servidor**
(`services/reports/apiReportsAdapter.js`), por empresa, con permisos y
auditoria. Hasta septiembre de 2026 vivian en localStorage: se perdian al
limpiar los datos del sitio, no las veia otro usuario ni el mismo usuario
desde otro equipo, y la lista era una sola para todas las empresas.

Las programaciones eran peor: vivian en un `ref` dentro de
`ReportSchedulesModal`, que se monta con v-if. Al cerrar el dialogo se
perdian todas, mientras la auditoria decia que se habian creado.

Lo de FABRICA no viaja. Las plantillas de `reportCatalog.js` y las reglas
semilla las define el producto; el servidor solo guarda las propias de la
empresa y las de fabrica que alguien edito u oculto. Una de fabrica
editada conserva el id del catalogo, que es como se la reconoce.

## El calculo lo hace el navegador

`utils/reports/execution` es el motor: miles de lineas con sus pruebas.
El servidor guarda y sirve las corridas (`/api/report-runs`), no las
genera. Portar ese calculo a Python seria mantener la misma logica dos
veces y arriesgar dos respuestas distintas para el mismo reporte.

## Los reportes programados

`useScheduledReportRuns.js` genera los que ya vencieron al entrar a la
vista de Reportes, y los deja guardados en `/api/report-runs` para
descargar.

Corre en el navegador porque ahi vive el motor. Como lo pedido es que el
reporte quede disponible en la plataforma y no que se envie por correo,
alcanza con generarlo cuando alguien entra: el reporte existe para que
una persona lo lea, y si nadie entro, nadie lo necesitaba todavia.

**LIMITE, y es real**: si nadie abre la plataforma no se genera nada. Una
programacion vencida hace tres dias se genera recien cuando alguien entra,
y cubre el rango relativo a ESE momento, no al que le tocaba.

Para independizarlo de que alguien entre hace falta un proceso del
servidor. El motor es JavaScript puro -- no toca document, window ni
fetch -- asi que un worker en Node podria importarlo tal cual, sin
reescribir nada. Lo que falta decidir es como se autentica ese worker
contra la API. El modelo de datos ya lo contempla:
`report_runs.estado = 'pendiente'`.

`reportScheduleRunUtils.js` calcula vencimiento y rango como funciones
puras, para que ese worker pueda usar las mismas reglas.
