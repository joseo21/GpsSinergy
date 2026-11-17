#!/usr/bin/env bash
#
# NUESTRA PLATAFORMA AL LADO DEL DISEÑO DE SEBASTIÁN (paquete 0 del
# rediseño, 10-11-2026). Captura las pantallas de `pantallas.json` en las
# dos, a 1.440 y a 390 px, y arma cada par en una imagen.
#
#     ./pruebas-navegador/comparar/correr.sh                 todas
#     SOLO=activos,informes ./pruebas-navegador/comparar/correr.sh
#     SALIDA=/ruta ./pruebas-navegador/comparar/correr.sh    dónde dejarlas
#     REAL=1 ./pruebas-navegador/comparar/correr.sh          la nuestra con los
#                                                            datos de produccion
#
# Con REAL=1 la nuestra es el bundle SIN DESPLEGAR con los datos de
# verdad: una copia del dist con la URL de produccion reescrita, un nginx
# que reenvia /api/ a produccion, y el verificador (solo lectura) por el
# formulario. La clave entra por --env-file y no pasa por el log.
#
# Necesita nuestro `dist/` AL DÍA (se niega si `src/` es más nuevo: una
# comparación contra otra versión del código es peor que no tenerla) y
# el repo de Sebastián en $SEBASTIAN (lo construye si le falta el dist).
# Borra sus contenedores solo, con trap, también si se corta.
#
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
SEBASTIAN="${SEBASTIAN:-/home/ubuntu/trabajo/sebastian/repo/frontend}"
SALIDA="${SALIDA:-$HOME/trabajo/comparar-diseno}"
MARCA="comparar-$$"

limpiar() {
  local c=$?
  docker rm -f "seb-$MARCA" >/dev/null 2>&1 || true
  rm -rf "${COPIA:-/nada}"
  exit $c
}
trap limpiar EXIT INT TERM PIPE

mas_nuevo=$(find "$RAIZ/src" -newer "$RAIZ/dist/index.html" -type f | head -1 || true)
if [ -n "$mas_nuevo" ]; then
  echo "dist/ es más viejo que $mas_nuevo: construí primero (npm run build por docker)"; exit 1
fi
[ -d "$SEBASTIAN/dist" ] || {
  echo "==> Construyendo el frontend de Sebastián"
  docker run --rm -e TZ=America/Santiago -v "$SEBASTIAN":/app -w /app node:22-alpine \
    sh -c "npm ci --no-audit --no-fund --loglevel=error >/dev/null && npx vite build >/dev/null; chown -R $(id -u):$(id -g) /app"
}
mkdir -p "$SALIDA"
docker run --rm -v "$SALIDA":/x alpine sh -c 'rm -rf /x/nuestra /x/suya /x/lado-a-lado' >/dev/null

echo "==> Nuestra"
if [ -z "${REAL:-}" ]; then
  SALIDA_DIR="$SALIDA" GUARDAR=1 SPEC=comparar_diseno.mjs SOLO="${SOLO:-}" \
    "$RAIZ/pruebas-navegador/correr_descarga_firefox.sh" 2>&1 | grep -vE "^Salida en|npm (notice|warn)" || true
fi

echo "==> La de Sebastián, y los pares"
docker run -d --name "seb-$MARCA" \
  -v "$SEBASTIAN/dist":/usr/share/nginx/html:ro \
  -v "$AQUI/nginx-sebastian.conf":/etc/nginx/conf.d/default.conf:ro nginx:alpine >/dev/null
if [ -n "${REAL:-}" ]; then
  CRED="${CRED:-$HOME/.config/gps-verificacion/verificador.env}"
  [ "$(stat -c %a "$CRED")" = "600" ] || { echo "$CRED tiene que ser 600"; exit 1; }
  COPIA="$(mktemp -d)"
  cp -r "$RAIZ/dist/." "$COPIA/"
  sed -i 's#https://gps.sinergychile.cl##g' "$COPIA"/assets/*.js
  if grep -lq "https://gps.sinergychile.cl" "$COPIA"/assets/*.js; then echo "quedó la URL de producción en la copia"; exit 1; fi
  docker cp "$COPIA/." "seb-$MARCA":/tmp/nuestra >/dev/null
  docker cp "$AQUI/nginx-real.conf" "seb-$MARCA":/etc/nginx/conf.d/real.conf >/dev/null
  docker exec "seb-$MARCA" sh -c 'sed -i "s#root /usr/share/nginx/html;#root /tmp/nuestra;#" /etc/nginx/conf.d/real.conf && chmod -R a+rX /tmp/nuestra && nginx -s reload' >/dev/null
  sleep 1
  docker run --rm --network "container:seb-$MARCA" --env-file "$CRED" -v "$AQUI":/comparar:ro -v "$SALIDA":/salida \
    -e SOLO="${SOLO:-}" -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -e TZ=America/Santiago --tmpfs /trabajo -w /trabajo \
    mcr.microsoft.com/playwright:v1.56.0-noble sh -c "set -e; \
      npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null 2>&1; \
      cp /comparar/nuestra_real.mjs .; node nuestra_real.mjs; chmod -R a+rwX /salida"
fi
docker run --rm --network "container:seb-$MARCA" -v "$AQUI":/comparar:ro -v "$SALIDA":/salida \
  -e SOLO="${SOLO:-}" -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 --tmpfs /trabajo -w /trabajo \
  mcr.microsoft.com/playwright:v1.56.0-noble sh -c "set -e; \
    npm install --no-audit --no-fund --loglevel=error playwright@1.56.0 >/dev/null 2>&1; \
    cp /comparar/sebastian.mjs /comparar/lado_a_lado.mjs .; \
    node sebastian.mjs; node lado_a_lado.mjs; node /comparar/comparar_estilos.mjs /salida; chmod -R a+rwX /salida"
echo "Listo: $SALIDA/lado-a-lado"
