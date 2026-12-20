#!/bin/bash
# Pubblica la funzione cloud che invia le notifiche di ChiBekharim?!
# Da lanciare in Cloud Shell: usa l'account con cui sei già dentro (niente login).
set -e
cd "$(dirname "$0")"
P=chibekharim
gcloud config set project $P --quiet
echo "==> Attivo i servizi necessari (la prima volta richiede un minuto)…"
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com logging.googleapis.com --quiet
echo "==> Pubblico la funzione (qualche minuto)…"
gcloud functions deploy inviaAvviso --no-gen2 --region=europe-west1 --runtime=nodejs20 \
  --source=functions --entry-point=inviaAvviso \
  --trigger-event=providers/cloud.firestore/eventTypes/document.create \
  --trigger-resource="projects/$P/databases/(default)/documents/liste/lista_famiglia/avvisi/{id}" \
  --set-env-vars='GCLOUD_PROJECT=chibekharim,FIREBASE_CONFIG={"projectId":"chibekharim"}' \
  --quiet
echo ""
echo "✅ Fatto! Le notifiche di ChiBekharim?! sono attive."
