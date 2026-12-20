// Funzione cloud: quando l'app scrive un nuovo "avviso", manda la notifica
// push ai telefoni registrati della persona destinataria.
const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
admin.initializeApp();

const LISTA = "liste/lista_famiglia";
const TOKEN_MORTI = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

exports.inviaAvviso = functions
  .region("europe-west1")
  .firestore.document(`${LISTA}/avvisi/{id}`)
  .onCreate(async (snap) => {
    const avviso = snap.data() || {};
    const db = admin.firestore();
    const q = await db.collection(`${LISTA}/dispositivi`).where("persona", "==", String(avviso.a || "")).get();
    const disp = q.docs.filter((d) => d.get("token"));
    if (!disp.length) return snap.ref.update({ stato: "nessun dispositivo" });

    const res = await admin.messaging().sendEachForMulticast({
      tokens: disp.map((d) => d.get("token")),
      data: {
        title: "🛒 ChiBekharim?!",
        body: String(avviso.testo || "Ci sono aggiornamenti sulla lista.").slice(0, 1000),
        da: String(avviso.da || ""),
      },
      webpush: { headers: { Urgency: "high", TTL: "86400" } },
    });

    // Elimina i telefoni che non sono più registrati
    const morti = [];
    res.responses.forEach((r, i) => {
      if (!r.success && r.error && TOKEN_MORTI.has(r.error.code)) morti.push(disp[i].ref.delete());
    });
    await Promise.all(morti);

    const errore = res.responses.find((r) => !r.success);
    return snap.ref.update({
      stato: res.successCount ? `inviata a ${res.successCount}/${disp.length}` : `errore: ${errore && errore.error ? errore.error.code : "sconosciuto"}`,
    });
  });
