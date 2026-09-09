# Report Services

Servicios de reportes.

## Archivos

- `useReportsService.js`: empresas y activos reales para armar una ejecucion
  (via `apiCompaniesAdapter`) y el catalogo de tipos de reporte
  (`data/reportTypeCatalog.js`).

## Regla de mantenimiento

Los tipos de reporte NO son dato de servidor: son las capacidades del producto y
cambian con el codigo que las calcula. Plantillas, reglas de evento y
programaciones siguen sin endpoint.
