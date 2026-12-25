#!/usr/bin/env bash
# Crea o aggiorna un nodo su un altro computer (server/porta-su.sh nome-ssh) e lo collega a questo.
set -euo pipefail; h="${1:?quale computer?}"; cd "$(dirname "$0")/.."
rsync -az --delete --relative ./dist ./nucleo ./server ./package.json ./android/ciba.apk ./android/ciba.apk.codice "$h:.local/share/ciba-app/"
ssh "$h" 'chmod +x ~/.local/share/ciba-app/server/*.sh && ~/.local/share/ciba-app/server/installa.sh'
link="$(ssh "$h" '~/.local/bin/ciba link')"; curl -fsS -X POST -H 'content-type: application/json' --data "$(node -e 'console.log(JSON.stringify({link:process.argv[1]}))' "$link")" http://127.0.0.1:8096/api/nodi > /dev/null && echo "$h è collegato a questo computer"
