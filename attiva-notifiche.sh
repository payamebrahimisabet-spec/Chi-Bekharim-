#!/bin/bash
# Pubblica la funzione cloud che invia le notifiche di ChiBekharim?!
# Da lanciare in Cloud Shell aperta dalla console (usa il tuo account, niente login).
set -e
cd "$(dirname "$0")"
P=chibekharim
gcloud config set project $P --quiet
echo "==> Attivo i servizi necessari (la prima volta richiede un minuto)…"
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com logging.googleapis.com fcm.googleapis.com aiplatform.googleapis.com cloudscheduler.googleapis.com --quiet
echo "==> Do i permessi necessari all'account di servizio…"
PN=$(gcloud projects describe $P --format='value(projectNumber)')
SA="serviceAccount:${PN}-compute@developer.gserviceaccount.com"
for R in roles/cloudbuild.builds.builder roles/datastore.user roles/firebasecloudmessaging.admin roles/firebaseauth.viewer roles/logging.logWriter roles/artifactregistry.writer roles/aiplatform.user; do
  gcloud projects add-iam-policy-binding $P --member="$SA" --role="$R" --condition=None --quiet >/dev/null || echo "   (permesso $R non aggiunto, continuo)"
done
echo "==> Pubblico la funzione (qualche minuto)…"
gcloud functions deploy inviaAvviso --gen2 --region=europe-west1 --runtime=nodejs22 \
  --source=functions --entry-point=inviaAvviso --trigger-http --allow-unauthenticated --quiet
echo "==> Pubblico la lista per il widget…"
gcloud functions deploy listaWidget --gen2 --region=europe-west1 --runtime=nodejs22 \
  --source=functions --entry-point=listaWidget --trigger-http --allow-unauthenticated --quiet
echo "==> Pubblico la funzione «comprato» per il widget…"
gcloud functions deploy marcaComprato --gen2 --region=europe-west1 --runtime=nodejs22 \
  --source=functions --entry-point=marcaComprato --trigger-http --allow-unauthenticated --quiet
echo "==> Pubblico la lettura dello scontrino…"
gcloud functions deploy leggiScontrino --gen2 --region=europe-west1 --runtime=nodejs22 \
  --source=functions --entry-point=leggiScontrino --trigger-http --allow-unauthenticated --memory=512Mi --timeout=60s --quiet
echo "==> Pubblico l'anteprima dei link per i desideri…"
gcloud functions deploy anteprimaLink --gen2 --region=europe-west1 --runtime=nodejs22 \
  --source=functions --entry-point=anteprimaLink --trigger-http --allow-unauthenticated --memory=512Mi --timeout=60s --quiet
echo "==> Pubblico il controllo dei prezzi dei desideri…"
gcloud functions deploy controllaPrezzi --gen2 --region=europe-west1 --runtime=nodejs22 \
  --source=functions --entry-point=controllaPrezzi --trigger-http --no-allow-unauthenticated --memory=512Mi --timeout=540s --quiet
SAE="${PN}-compute@developer.gserviceaccount.com"
gcloud run services add-iam-policy-binding controllaprezzi --region=europe-west1 --member="serviceAccount:$SAE" --role=roles/run.invoker --quiet >/dev/null
URI=$(gcloud functions describe controllaPrezzi --gen2 --region=europe-west1 --format='value(serviceConfig.uri)')
echo "==> Programmo il controllo ogni mattina alle 8:37…"
if gcloud scheduler jobs describe controlla-prezzi --location=europe-west1 >/dev/null 2>&1; then
  gcloud scheduler jobs update http controlla-prezzi --location=europe-west1 --schedule="37 8 * * *" --time-zone="Europe/Rome" \
    --uri="$URI" --http-method=POST --oidc-service-account-email="$SAE" --oidc-token-audience="$URI" --attempt-deadline=540s --quiet >/dev/null
else
  gcloud scheduler jobs create http controlla-prezzi --location=europe-west1 --schedule="37 8 * * *" --time-zone="Europe/Rome" \
    --uri="$URI" --http-method=POST --oidc-service-account-email="$SAE" --oidc-token-audience="$URI" --attempt-deadline=540s --quiet >/dev/null
fi
echo "==> Primo controllo dei prezzi adesso…"
gcloud scheduler jobs run controlla-prezzi --location=europe-west1 --quiet || true
echo ""
echo "✅ Fatto! Le notifiche di ChiBekharim?! sono attive."
