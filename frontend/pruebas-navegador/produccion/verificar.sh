#!/usr/bin/env bash
#
# Verificacion en produccion con el usuario de solo lectura. Ver
# verificar.mjs. La clave entra por --env-file y no pasa por la linea de
# comandos ni por el log.
#
#     ./pruebas-navegador/produccion/verificar.sh            capturas en $SALIDA
#
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRED="${CRED:-$HOME/.config/gps-verificacion/verificador.env}"
SALIDA="${SALIDA:-$HOME/trabajo/verificacion-produccion}"
MARCA="verif-$$"
[ -r "$CRED" ] || { echo "falta $CRED"; exit 1; }
[ "$(stat -c %a "$CRED")" = "600" ] || { echo "$CRED tiene que ser 600"; exit 1; }
mkdir -p "$SALIDA"
docker run --rm -v "$SALIDA":/x alpine sh -c 'rm -rf /x/*.png' >/dev/null

limpiar() { local c=$?; docker rm -f "$MARCA" >/dev/null 2>&1 || true; exit $c; }
trap limpiar EXIT INT TERM PIPE

docker run --rm --name "$MARCA" --env-file "$CRED" \
  -v "$AQUI":/prueba:ro -v "$AQUI/../recorridoDeEmpresa.mjs":/comun/recorridoDeEmpresa.mjs:ro -v "$AQUI/../leerXlsx.mjs":/comun/leerXlsx.mjs:ro \
  -v "$SALIDA":/salida -w /trabajo --tmpfs /trabajo -e EMPRESA="${EMPRESA:-}" \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -e TZ=America/Santiago -e BASE_URL="${BASE_URL:-}" -e INFORMES="${INFORMES:-}" -e EXIGIR="${EXIGIR:-}" \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c "set -e; cp /prueba/${GUION:-verificar.mjs} /comun/recorridoDeEmpresa.mjs /comun/leerXlsx.mjs . \
    && npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null \
    && node ${GUION:-verificar.mjs}"
echo "Capturas en $SALIDA"
