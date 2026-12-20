#!/bin/bash
# Pubblica la funzione cloud che invia le notifiche di ChiBekharim?!
# Da lanciare in Cloud Shell (console Firebase/Google Cloud).
set -e
cd "$(dirname "$0")"
echo "==> Installo le dipendenze della funzione…"
(cd functions && npm install --no-audit --no-fund --loglevel=error)
FB="npx -y firebase-tools@13"
if ! $FB projects:list >/dev/null 2>&1; then
  echo "==> Serve l'accesso a Firebase: apri il link che compare, accedi e incolla qui il codice."
  $FB login --no-localhost
fi
echo "==> Pubblico la funzione (può richiedere qualche minuto)…"
$FB deploy --only functions --project chibekharim --force
echo ""
echo "✅ Fatto! Le notifiche di ChiBekharim?! sono attive."
