# Company Services

Servicios de empresas.

## Archivos

- `apiCompaniesAdapter.js`: empresas contra `/api/companies`, enriquecidas con
  conteos de flota y de usuarios. Documenta en su cabecera que operaciones no
  tienen endpoint todavia (editar empresa, sucursales, datos de contacto).
- `useCompaniesService.js`: servicio reactivo de empresas.

## Regla de mantenimiento

Mantener normalizada la salida del servicio para que `components/companies` no
dependan del formato de la API.
