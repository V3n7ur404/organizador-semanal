#!/bin/sh
# Roda o Playwright em WebKit dentro do podman. Uso, a partir da raiz: sh scripts/e2e.sh [argumentos do playwright]
# No terminal do VS Code (Flatpak): flatpak-spawn --host sh scripts/e2e.sh
# A versão da imagem tem de bater com @playwright/test (docs/pesquisa/tecnica-2026-11-06.md).
set -eu
cd "$(dirname "$0")/.."
exec podman run --rm --init --network=host --userns=keep-id --user "$(id -u):$(id -g)" \
  --env-file .env.local -e HOME=/tmp -v "$PWD":/work:Z -w /work \
  mcr.microsoft.com/playwright:v1.65.0-noble npx playwright test "$@"
