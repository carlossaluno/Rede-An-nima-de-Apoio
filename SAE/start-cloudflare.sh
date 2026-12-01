#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  cp .env.cloudflare.example .env
  echo 'Preencha .env com a URL pública e as credenciais TURN. Consulte PUBLICACAO.md.'
  exit 1
fi
export HOST=127.0.0.1 PROXY_LOOPBACK=1 CLOUDFLARE_TUNNEL=1
exec sh start.sh
