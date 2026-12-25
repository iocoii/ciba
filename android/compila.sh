#!/usr/bin/env bash
# Compila l'interfaccia, la mette nell'APK e produce android/ciba.apk (firmato come l'app già installata).
set -euo pipefail; cd "$(dirname "$0")"; (cd .. && npx vite build)
rm -rf app/src/main/assets/web; mkdir -p app/src/main/assets; cp -r ../dist app/src/main/assets/web
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/jdk-21}" ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
# Il codice cresce a ogni compilazione: è così che il telefono capisce che c'è una versione nuova.
codice=$(( $(date +%s) / 60 ))
./gradlew --console=plain -q :app:assembleRelease -Pcodice=$codice "-Dorg.gradle.java.installations.paths=$JAVA_HOME"; cp app/build/outputs/apk/release/app-release.apk ciba.apk; echo $codice > ciba.apk.codice; ls -la ciba.apk
