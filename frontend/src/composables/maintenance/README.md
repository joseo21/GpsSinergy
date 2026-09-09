# Maintenance Composables

Estado y coordinacion del prototipo de mantenciones.

## Archivos

- `useMaintenanceModule.js`: orquesta el modulo completo desde Vue. Recibe `assets`, `companies` y `route`, arma vehiculos visibles por empresa, filtros, resumen, ordenes de trabajo, calendario, historial, costos, modales y acciones locales. No persiste en backend ni en `localStorage`; todo lo que se crea queda en refs temporales del prototipo.
- `useMaintenanceCompanyScope.js`: resuelve empresa actual, activos visibles por empresa y nombre de empresa para las filas.
- `useMaintenanceDerivedData.js`: agrupa datos derivados del modulo que no mutan estado principal: KPI de ordenes, KPI activo segun pestana, proximas ordenes, calendario visual, historial demo y costos/facturas visibles.
- `useMaintenanceFilters.js`: concentra busqueda, filtros, listas visibles y KPI del resumen y de ordenes de trabajo. Los buscadores de mantenciones y OT filtran con debounce para no recalcular tablas, KPI derivados y listas visibles en cada tecla.
- `useMaintenanceRouteTarget.js`: interpreta `route.query` para abrir mantenciones de un vehiculo desde el menu de activos.

## Criterio de uso

`useMaintenanceModule.js` sigue siendo el orquestador, pero no debe recuperar logica ya separada. Si vuelve a crecer, el siguiente corte natural es separar por dominio: `useMaintenanceVehicles`, `useMaintenanceWorkOrders`, `useMaintenancePlans` y `useMaintenanceModals`.

## No hay datos que inventar

Mantenciones **no tiene backend**: ni tablas ni endpoints. Lo unico real
son los planes y las ordenes que el propio usuario carga, guardados en el
navegador.

Hasta septiembre de 2026 el modulo rellenaba el hueco fabricando datos a
partir del indice de la fila, sobre vehiculos reales y con su patente al
lado:

- estado de mantencion ciclico, con vencimientos como "Vencida hace 8
  dias" o "En taller desde 15/08/2026"
- odometro `82000 + index * 18670`, horometro `6200 + index * 847`
- taller, responsable, VIN `VIN1001SG`, anio `2020 + index % 5`
- una orden de trabajo por cada activo sin plan, con numero de OT, costo
  estimado, fecha y hora de agenda, y hasta las tareas
- tres vehiculos de relleno cuando no habia flota, uno de ellos un
  "Camion Volvo FMX 440" patente RLSX67

Nada de eso se distinguia de un dato real. Alguien podia mandar un camion
a taller porque la pantalla decia que su mantencion estaba vencida.

Ahora un vehiculo sin plan cargado aparece como "Sin mantenciones
configuradas" y el resto de los campos en "-". La lista de ordenes de
trabajo arranca vacia.
