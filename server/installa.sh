#!/usr/bin/env bash
# Mette in servizio questo nodo di Ciba sul computer in cui gira (servizio utente, niente root).
set -euo pipefail; qui="$(cd "$(dirname "$0")/.." && pwd)"; nodo="$(command -v "$HOME/.local/bin/node" || command -v node)"
"$nodo" -e 'const [a,b]=process.versions.node.split(".").map(Number); if(a<22||(a===22&&b<18)){console.error("Serve Node 22.18 o più recente");process.exit(1)}'
mkdir -p ~/.config/systemd/user ~/.local/bin
cat > ~/.config/systemd/user/ciba-app.service <<U
[Unit]
Description=Ciba — diario alimentare (nodo indipendente)
After=network.target

[Service]
ExecStart="$nodo" "$qui/server/server.ts"
WorkingDirectory=$qui
Environment=PATH=%h/.local/bin:/usr/local/bin:/usr/bin:/bin NODE_NO_WARNINGS=1
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=yes

[Install]
WantedBy=default.target
U
printf '#!/bin/sh\nexec "%s" --no-warnings "%s/server/ciba.ts" "$@"\n' "$nodo" "$qui" > ~/.local/bin/ciba; chmod +x ~/.local/bin/ciba
systemctl --user daemon-reload; systemctl --user enable --now ciba-app.service; systemctl --user restart ciba-app.service; sleep 1.5; ~/.local/bin/ciba oggi > /dev/null && echo "Ciba è in servizio: http://127.0.0.1:8096"
