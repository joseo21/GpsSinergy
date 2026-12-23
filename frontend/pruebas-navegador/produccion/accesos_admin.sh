#!/usr/bin/env bash
#
# Multiempresa parte 3 en produccion, con la cuenta TEMPORAL prueba-admin (ver
# accesos_admin.mjs). Las dos claves entran por --env-file y no se imprimen.
#
#     ./pruebas-navegador/produccion/accesos_admin.sh
#
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ADMIN="$HOME/.config/gps-verificacion/prueba-admin.env"
PRUEBA="$HOME/.config/gps-verificacion/prueba-suspension.env"
SALIDA="${SALIDA:-$HOME/trabajo/verificacion-produccion}"
MARCA="accesos-admin-$$"
for f in "$ADMIN" "$PRUEBA"; do
  [ -r "$f" ] || { echo "falta $f"; exit 1; }
  [ "$(stat -c %a "$f")" = "600" ] || { echo "$f tiene que ser 600"; exit 1; }
done
mkdir -p "$SALIDA"
ENV=$(mktemp); chmod 600 "$ENV"
limpiar() { local c=$?; rm -f "$ENV"; docker rm -f "$MARCA" >/dev/null 2>&1 || true; exit $c; }
trap limpiar EXIT INT TERM PIPE
sed -e 's/^PRUEBA_EMAIL=/ADMIN_EMAIL=/' -e 's/^PRUEBA_PASSWORD=/ADMIN_PASSWORD=/' "$ADMIN" > "$ENV"
cat "$PRUEBA" >> "$ENV"

docker run --rm --name "$MARCA" --env-file "$ENV" \
  -v "$AQUI":/prueba:ro -v "$SALIDA":/salida -w /trabajo --tmpfs /trabajo \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -e TZ=America/Santiago \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c "set -e; cp /prueba/accesos_admin.mjs . \
    && npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null \
    && node accesos_admin.mjs"
echo "Capturas en $SALIDA"
