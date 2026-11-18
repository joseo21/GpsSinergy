#!/usr/bin/env bash
#
# La empresa de prueba, suspendida o activa, vista en produccion. Ver
# suspension.mjs. La clave entra por --env-file y no se imprime.
#
#     MODO=suspendida ./pruebas-navegador/produccion/suspension.sh
#     MODO=activa     ./pruebas-navegador/produccion/suspension.sh
#
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRED="${CRED:-$HOME/.config/gps-verificacion/prueba-suspension.env}"
SALIDA="${SALIDA:-$HOME/trabajo/verificacion-produccion}"
MARCA="susp-$$"
[ -r "$CRED" ] || { echo "falta $CRED"; exit 1; }
[ "$(stat -c %a "$CRED")" = "600" ] || { echo "$CRED tiene que ser 600"; exit 1; }
mkdir -p "$SALIDA"

limpiar() { local c=$?; docker rm -f "$MARCA" >/dev/null 2>&1 || true; exit $c; }
trap limpiar EXIT INT TERM PIPE

docker run --rm --name "$MARCA" --env-file "$CRED" -e MODO="${MODO:-suspendida}" \
  -v "$AQUI":/prueba:ro -v "$SALIDA":/salida -w /trabajo --tmpfs /trabajo \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -e TZ=America/Santiago \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c "set -e; cp /prueba/suspension.mjs . \
    && npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null \
    && node suspension.mjs"
echo "Capturas en $SALIDA"
