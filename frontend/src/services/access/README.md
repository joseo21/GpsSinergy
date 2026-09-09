# Access Services

Servicios de acceso y permisos.

## Archivos

- `apiAccessAdapter.js`: empresas, aplicaciones, activos y funciones de modulo
  desde `/api/catalog`, `/api/companies` y `/api/assets`. Refs compartidos a
  nivel de modulo; la carga la ordena `useAuthSession`, no el adaptador.
- `accessScopeMapping.js`: traduccion entre el alcance de la API y el del frontend.
- `useAccessService.js`: servicio reactivo para consultar accesos y empresas disponibles.

## Regla de mantenimiento

`/api/assets` ya viene filtrado por permisos resueltos en SQL. El filtro del
frontend es cosmetico sobre un conjunto ya autorizado: la seguridad va en el
servidor.
