#!/usr/bin/env bash
# Prepara la versione pubblica in una cartella a parte, con la sua storia. Non pubblica niente: il push lo fa una persona.
# Copia solo i file già committati, e si ferma se trova qualcosa di personale.
set -euo pipefail; cd "$(dirname "$0")/.."; dove="${1:?dove mettere la versione pubblica?}"; mkdir -p "$dove"
[ -d "$dove/.git" ] || git init -q -b main "$dove"
trova() { grep -rnIE "/home/[a-z]|$(id -un)|$(hostname)|sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30,}|BEGIN [A-Z ]*PRIVATE KEY|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]+\.[0-9]+${PERSONALI:+|$PERSONALI}" "$1" --exclude-dir=.git --exclude=package-lock.json; }
nuovo="$(mktemp -d)"; trap 'rm -rf "$nuovo"' EXIT; git archive HEAD . | tar -x -C "$nuovo"
if trova "$nuovo" | cut -c1-200; then echo "Fermo: qui sopra c'è qualcosa di personale."; exit 1; fi
rsync -a --delete --exclude=.git --exclude=node_modules --exclude=dist --exclude=dist-web --exclude=rilascio --exclude=/android/ciba.apk* --exclude=/android/.gradle --exclude=/android/app/build --exclude=/android/build --exclude=/android/.kotlin --exclude=/android/app/src/main/assets "$nuovo/" "$dove/"; git -C "$dove" add -A; git -C "$dove" status --short | wc -l | xargs echo "File cambiati nella versione pubblica:"
