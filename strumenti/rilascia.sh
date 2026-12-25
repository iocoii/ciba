#!/usr/bin/env bash
# Il rilascio, dalla cartella della versione pubblica.
#   strumenti/rilascia.sh prova                   controlla e prepara tutto in rilascio/, senza rete
#   strumenti/rilascia.sh pubblica utente/nome    rifà i controlli e mette tutto su GitHub, visibile a chiunque
set -euo pipefail; cd "$(dirname "$0")/.."; che="${1:-prova}"; repo="${2:-}"
radice="$(git rev-parse --show-toplevel)"; [ "$radice" = "$PWD" ] || { echo "Va lanciato nella versione pubblica, che ha un repository suo."; exit 1; }
v="v$(node -p 'require("./package.json").version')"
if [ "$che" = pubblica ]; then
  [[ "$repo" =~ ^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$ ]] || { echo "Dove? Scrivi utente/nome."; exit 1; }
  [ -z "$(git status --porcelain)" ] || { echo "Ci sono modifiche non committate."; exit 1; }
  gh auth status >/dev/null
  if gh release view "$v" -R "$repo" >/dev/null 2>&1; then echo "$v è già uscita: alza la versione in package.json."; exit 1; fi
  utente="${repo%/*}"; nome="${repo#*/}"
  sed -i "s#UTENTE\.github\.io/NOME#${utente,,}.github.io/$nome#g; s#UTENTE/NOME#$repo#g" README.md
  git diff --quiet || git commit -qam "Link della pagina"
fi
chiavi="$HOME/.config/ciba-diario"; export CIBA_FIRMA="$chiavi/pubblica.keystore" CIBA_REPO="$repo"
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/jdk-21}" ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
if [ ! -f "$CIBA_FIRMA" ]; then
  mkdir -p "$chiavi"; (umask 077; head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > "$chiavi/pubblica.password"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$CIBA_FIRMA" -storetype PKCS12 -storepass:file "$chiavi/pubblica.password" -alias ciba -keyalg RSA -keysize 4096 -validity 18250 -dname "CN=Ciba" 2>/dev/null)
  echo "Creata la chiave dei rilasci: $CIBA_FIRMA"
fi
CIBA_FIRMA_PASSWORD="$(cat "$chiavi/pubblica.password")"; export CIBA_FIRMA_PASSWORD
[ -d node_modules ] || npm ci --silent
npm run -s tipi; npm test 2>&1 | grep -E "^ℹ (pass|fail)"; npm run -s pagina >/dev/null; android/compila.sh >/dev/null
mkdir -p rilascio; apk="rilascio/ciba-${v#v}.apk"; cp android/ciba.apk "$apk"
firma="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)/apksigner"
chi="$("$firma" verify --print-certs "$apk")"; grep -q "CN=Ciba" <<<"$chi" || { echo "L'APK non ha la firma pubblica."; exit 1; }
(cd rilascio && sha256sum "ciba-${v#v}.apk" > SHA256SUMS && cat SHA256SUMS)
[ "$che" = pubblica ] || { echo "Pronto: $apk. Non è uscito niente."; exit 0; }

pagina="https://${utente,,}.github.io/$nome/"
if ! gh repo view "$repo" >/dev/null 2>&1; then
  gh repo create "$repo" --public --homepage "$pagina" --description "Write what you ate, Ciba does the maths. Local-first food diary, no account. Works with ChatGPT by copy and paste or with your own API key."
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$repo.git"
git push -u origin main
gh repo edit "$repo" --add-topic food-diary,calorie-tracker,nutrition,local-first,privacy,llm,android,pwa,health-connect,self-hosted
gh api "repos/$repo/pages" >/dev/null 2>&1 || gh api -X POST "repos/$repo/pages" -f build_type=workflow >/dev/null
gh workflow run pagina.yml -R "$repo" --ref main || { sleep 10; gh workflow run pagina.yml -R "$repo" --ref main; }
gh release create "$v" "$apk" rilascio/SHA256SUMS -R "$repo" --target main --title "Ciba ${v#v}" --generate-notes
echo "Fuori: https://github.com/$repo · fra un paio di minuti anche $pagina"
