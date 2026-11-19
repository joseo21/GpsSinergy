#!/usr/bin/env bash
#
# Flota en produccion, con sesion real: cuantos activos dibuja y con que
# empresa se pidieron. Ver flota.mjs. Solo lee; la clave entra por
# --env-file y no se imprime.
#
#     ./pruebas-navegador/produccion/flota.sh
#     EMPRESA=company-002 ./pruebas-navegador/produccion/flota.sh
#
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRED="${CRED:-$HOME/.config/gps-verificacion/verificador.env}"
SALIDA="${SALIDA:-$HOME/trabajo/verificacion-produccion}"
MARCA="flota-$$"
[ -r "$CRED" ] || { echo "falta $CRED"; exit 1; }
[ "$(stat -c %a "$CRED")" = "600" ] || { echo "$CRED tiene que ser 600"; exit 1; }
mkdir -p "$SALIDA"

limpiar() { local c=$?; docker rm -f "$MARCA" >/dev/null 2>&1 || true; exit $c; }
trap limpiar EXIT INT TERM PIPE

docker run --rm --name "$MARCA" --env-file "$CRED" -e EMPRESA="${EMPRESA:-company-001}" \
  -v "$AQUI":/prueba:ro -v "$SALIDA":/salida -w /trabajo --tmpfs /trabajo \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -e TZ=America/Santiago \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c "set -e; cp /prueba/flota.mjs . \
    && npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null \
    && node flota.mjs"
echo "Capturas en $SALIDA"
