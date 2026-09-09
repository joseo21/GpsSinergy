# Auth Services

Servicios de autenticacion.

## Archivos

- `apiAuthAdapter.js`: login, refresh, logout y `/api/auth/me`. Exporta
  `pedirAutenticado`, que reintenta una vez tras refrescar el token; el resto de
  los adaptadores pide por ahi.

## Regla de mantenimiento

La sesion vive en cookies httpOnly: el frontend no la lee ni la guarda. La
impersonacion esta deshabilitada hasta que exista un endpoint que emita el token
con su propia auditoria.
