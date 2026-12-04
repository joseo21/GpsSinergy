#!/usr/bin/env bash
#
# Aprieta EXPORTAR PDF y EXPORTAR EXCEL en FIREFOX DE VERDAD, sobre el
# bundle construido, y falla si algun archivo no baja.
#
# Levanta dos contenedores --un nginx con el dist y el Firefox de
# Playwright-- y LOS BORRA SOLOS con `trap EXIT`: tambien cuando la
# prueba falla o se la corta con Ctrl-C, que es justo cuando queda
# basura. Igual con la red y el directorio temporal.
#
#     ./pruebas-navegador/correr_descarga_firefox.sh
#
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(dirname "$AQUI")"
MARCA="descarga-ff-$$"
RED="red-$MARCA"
SALIDA="${SALIDA_DIR:-$(mktemp -d)}"
mkdir -p "$SALIDA"

limpiar() {
  local codigo=$?
  docker rm -f "web-$MARCA" >/dev/null 2>&1 || true
  docker network rm "$RED" >/dev/null 2>&1 || true
  # El borrado va DESDE UN CONTENEDOR y no desde el host: lo que la
  # prueba escribe en /salida lo escribe root dentro del contenedor de
  # Playwright, asi que `rm -rf` como ubuntu falla con "Permission
  # denied" y el directorio queda. No se veia porque solo pasa cuando la
  # prueba escribe ahi --`previa.mjs` guarda capturas-- y porque el
  # mensaje se perdia entre la salida del test.
  if [ -z "${GUARDAR:-}" ]; then
    docker run --rm -v "$SALIDA":/x alpine sh -c 'rm -rf /x/..?* /x/.[!.]* /x/*' \
      >/dev/null 2>&1 || true
    rmdir "$SALIDA" 2>/dev/null || true
  else
    echo "Salida en $SALIDA"
  fi
  exit $codigo
}
trap limpiar EXIT INT TERM PIPE

[ -d "$RAIZ/dist" ] || { echo "Falta dist/: corre el build primero"; exit 1; }

echo "==> Red y servidor del bundle"
docker network create "$RED" >/dev/null
docker run -d --name "web-$MARCA" --network "$RED" \
  -v "$RAIZ/dist":/usr/share/nginx/html:ro \
  -v "$RAIZ/../../spa.conf":/etc/nginx/conf.d/default.conf:ro \
  nginx:alpine >/dev/null

echo "==> Firefox"
# La imagen trae los NAVEGADORES pero no el paquete npm, asi que se
# instala en el contenedor efimero. `SKIP_BROWSER_DOWNLOAD` evita bajar
# otra vez los 300 MB que ya estan en /ms-playwright.
docker run --rm --network "$RED" \
  -v "$RAIZ/pruebas-navegador":/prueba:ro -v "$SALIDA":/salida -w /trabajo --tmpfs /trabajo \
  -v "$RAIZ/src/utils/ids.js":/compartido/ids.js:ro \
  -e BASE_URL="http://web-$MARCA" -e SPEC="${SPEC:-}" \
  -e PRESUPUESTO_S="${PRESUPUESTO_S:-}" -e ESCALA="${ESCALA:-}" \
  -e ESCALAS="${ESCALAS:-}" -e TECHO_S="${TECHO_S:-}" -e SOLO="${SOLO:-}" -e ANCHOS="${ANCHOS:-}" -e EXIGIR="${EXIGIR:-}" \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c "set -e; cd /trabajo \
    && cp /prueba/*.mjs . \
    && cp /compartido/ids.js . \
    && npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 \
    && node ${SPEC:-descarga_informes.spec.mjs}"
