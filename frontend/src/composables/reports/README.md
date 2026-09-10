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

## Que muestra cada reporte

Varios reportes volcaban una fila por cada posicion recibida -- 3097 para
un vehiculo en una semana -- repitiendo el mismo valor cientos de veces.
El nombre prometia una cosa y la tabla mostraba otra.

Cada reporte contiene lo suyo y NADA que le corresponda a otro. El
detalle punto a punto de los recorridos vive en Viajes; Kilometraje solo
totaliza.

| Reporte | Que muestra | Filas antes -> ahora |
|---|---|---|
| Kilometraje | una fila por vehiculo y dia, con los km recorridos | 1680 -> 6 |
| Horas motor | una fila por vehiculo y dia, con el tiempo de motor | 9221 -> 6 |
| Encendido | encendidos y apagados, con cuanto duro cada estado | 6124 -> 144 |
| Senal GPS | huecos sin reportar y caidas de satelites | 3097 -> 0 |
| Combustible | cargas y caidas bruscas, con el nivel resultante | 6194 -> 1 |
| Datos CAN | codigos de falla, bateria baja, temperatura alta | 6194 -> 0 |
| Viajes | el detalle por tramo: origen, destino, duracion | 260 |
| Detenciones, Ralenti, Excesos | el evento con su duracion | sin cambios |

Medido sobre un vehiculo real con 3097 posiciones en una semana. Los
ceros son correctos: ese equipo no tuvo problemas de senal y no reporta
datos de motor.

### Un reporte se arma con dos fuentes, y no siempre se suman

`buildAssetReportRows` junta las filas del historial con las de los
eventos generados por las reglas. Eso sirve cuando el reporte quiere el
detalle punto a punto, pero NO cuando ya resumio: a Kilometraje le
volvia a agregar los eventos de la regla `movement`, llenandolo de tramos
-- que es justo el detalle que le corresponde a Viajes. Los reportes que
ya dijeron lo suyo cortan con un `return` temprano.

Ver `utils/reports/execution/assetReportDailySummaryUtils.js` y
`assetReportEventUtils.js`. Los umbrales estan como constantes exportadas
al principio de cada modulo, con el motivo de cada valor.

### Un cero no es un dato

Muchos equipos no reportan ciertas variables y mandan 0 en su lugar. El
FMC130 de la flota manda 0 en temperatura de motor, presion de aceite y
codigos de falla, siempre. Tratar ese cero como lectura daria "presion de
aceite en cero" en cada punto: cientos de fallas graves inventadas.

Por eso una variable solo se evalua si el equipo la reporto distinta de
cero alguna vez en el periodo, y por eso `variablesNoReportadas()`
existe: un reporte vacio tiene dos causas muy distintas -- no ocurrio
nada, o el equipo no mide eso -- y la interfaz las separa. Sin la
distincion, alguien puede esperar meses una alerta de temperatura que su
equipo jamas va a mandar.

### La distancia se mide sumando posiciones

No restando odometros: el odometro se resetea, llega con huecos y a veces
no viene. Sumar posiciones da un numero que siempre existe y que se puede
explicar mirando el mapa. Se descartan los saltos imposibles -- mas de
5 km entre dos reportes separados por menos de 5 minutos -- porque un
rebote de GPS sumaria kilometros que el vehiculo no hizo.
