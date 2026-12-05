#!/usr/bin/env bash
# macOS: Finder'da çift tıklayın. İlk açılışta “tanımlanmamış geliştirici” uyarısı çıkarsa: sağ tık → Aç.
cd "$(dirname "$0")"
exec ./baslat.sh "$@"
