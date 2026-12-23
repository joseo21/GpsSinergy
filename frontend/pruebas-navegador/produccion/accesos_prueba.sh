#!/usr/bin/env bash
# Multiempresa parte 3: lo que ve la cuenta de prueba mientras le agregan,
# cambian y quitan el acceso a una empresa vacia. Ver accesos_prueba.mjs.
#
#     EMPRESA=company-NNN MODO=antes|con|quitar [ROL=Supervisor] ./pruebas-navegador/produccion/accesos_prueba.sh
#
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRED="${CRED:-$HOME/.config/gps-verificacion/prueba-suspension.env}"
SALIDA="${SALIDA:-$HOME/trabajo/verificacion-produccion}"
MARCA="accesos-$$"
[ -r "$CRED" ] || { echo "falta $CRED"; exit 1; }
[ "$(stat -c %a "$CRED")" = "600" ] || { echo "$CRED tiene que ser 600"; exit 1; }
mkdir -p "$SALIDA"

limpiar() { local c=$?; docker rm -f "$MARCA" >/dev/null 2>&1 || true; exit $c; }
trap limpiar EXIT INT TERM PIPE

docker run --rm --name "$MARCA" --env-file "$CRED" -e MODO="${MODO:-antes}" -e EMPRESA="${EMPRESA:-}" -e ROL="${ROL:-}" \
  -v "$AQUI":/prueba:ro -v "$SALIDA":/salida -w /trabajo --tmpfs /trabajo \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -e TZ=America/Santiago \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c "set -e; cp /prueba/accesos_prueba.mjs . \
    && npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null \
    && node accesos_prueba.mjs"
echo "Capturas en $SALIDA"
