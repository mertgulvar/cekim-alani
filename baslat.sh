#!/usr/bin/env bash
# ÇEKİM ALANI — Linux/macOS başlatıcı. İlk çalıştırmada bağımlılıkları kurar, sonra tarayıcıyı açar.
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js bulunamadı. https://nodejs.org adresinden Node 20 veya üstünü kurun, sonra bu dosyayı yeniden çalıştırın."
  exit 1
fi
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Node $NODE_MAJOR bulundu; en az Node 20 gerekir."
  exit 1
fi
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  echo "İlk kurulum: bağımlılıklar yükleniyor (bir kez, internet gerekir)…"
  npm ci --no-audit --no-fund
fi
command -v ffprobe >/dev/null 2>&1 || echo "Not: ffmpeg/ffprobe bulunamadı — video süresi ve kare işlemleri kapalı olur. (macOS: brew install ffmpeg · Linux: apt install ffmpeg)"
exec node server/index.js "$@"
