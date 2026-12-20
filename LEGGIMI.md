# ChiBekharim?! — web app

Lista della spesa condivisa di Payam e Lena. Usa lo stesso database Firestore della vecchia app iPhone (`liste/lista_famiglia/articoli`), quindi gli articoli già salvati ricompaiono.

## 1. Firebase (una volta sola)

1. Apri https://console.firebase.google.com e scegli il progetto di ChiBekharim.
2. **Aggiungi l'app web:** ⚙️ Impostazioni progetto → «Le tue app» → Aggiungi app → icona `</>` (Web) → nome «ChiBekharim web» → Registra. Copia il blocco `firebaseConfig` e incollalo in `firebase-config.js`.
3. **Accesso anonimo:** Authentication → Inizia → Metodo di accesso → «Anonimo» → Attiva → Salva.
4. **Regole:** Firestore Database → Regole → incolla il contenuto di `firestore.rules` → Pubblica.

## 2. Pubblicazione su GitHub Pages (gratis)

1. Metti questi file in un repository GitHub (per esempio `chibekharim`).
2. Settings → Pages → Source «Deploy from a branch» → Branch `main`, cartella `/ (root)` → Save.
3. Dopo un minuto l'app è su `https://<tuo-utente>.github.io/chibekharim/`.

## 3. Sul telefono

Apri l'indirizzo in Safari → Condividi → «Aggiungi alla schermata Home». Si apre a tutto schermo con l'icona del dinosauro e funziona anche offline: le modifiche partono appena torna la connessione.

## Aggiornare l'app

Quando cambi i file, aumenta `VERSIONE` in `sw.js` (es. `chibekharim-v2`), così i telefoni scaricano la versione nuova.

## Note

- La lista è protetta dalle regole: serve aprirla dall'app. Chi però ha l'indirizzo dell'app può usarla, quindi non condividerlo in giro.
- La configurazione Firebase web non è una password: è normale che stia nei file pubblici.

## Notifiche push

1. Firebase: passa al piano **Blaze** (serve per le funzioni cloud; per due persone il costo resta a zero).
2. Impostazioni progetto → **Cloud Messaging** → «Certificati push web» → **Genera coppia di chiavi**; la chiave va in `vapidKey` dentro `firebase-config.js`.
3. In **Cloud Shell** (aperta dalla console): `git clone https://github.com/payamebrahimisabet-spec/Chi-Bekharim- cb` e poi `bash cb/n.sh`
4. Su ogni iPhone: apri l'app **dall'icona sulla schermata Home** → Impostazioni → **Attiva notifiche**.
