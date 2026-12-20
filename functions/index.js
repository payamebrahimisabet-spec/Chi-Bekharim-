// Funzione cloud (HTTP): l'app la chiama quando premi «Invia notifica».
// Controlla che la richiesta venga dall'app (accesso Firebase) e manda la
// notifica push ai telefoni registrati della persona destinataria.
const functions = require("@google-cloud/functions-framework");
const admin = require("firebase-admin");
admin.initializeApp({ projectId: "chibekharim" });

const ORIGINE = "https://payamebrahimisabet-spec.github.io";
const DISPOSITIVI = "liste/lista_famiglia/dispositivi";
const TOKEN_MORTI = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

functions.http("inviaAvviso", async (req, res) => {
  res.set("Access-Control-Allow-Origin", ORIGINE);
  res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).send("");
  if (req.method !== "POST") return res.status(405).json({ stato: "metodo non permesso" });

  try {
    const token = String(req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    await admin.auth().verifyIdToken(token);
  } catch (e) {
    return res.status(401).json({ stato: "non autorizzato" });
  }

  const { a, da, testo } = req.body || {};
  const q = await admin.firestore().collection(DISPOSITIVI).where("persona", "==", String(a || "")).get();
  const disp = q.docs.filter((d) => d.get("token"));
  if (!disp.length) return res.json({ stato: "nessun dispositivo" });

  const r = await admin.messaging().sendEachForMulticast({
    tokens: disp.map((d) => d.get("token")),
    data: {
      title: "🛒 ChiBekharim?!",
      body: String(testo || "Ci sono aggiornamenti sulla lista.").slice(0, 1000),
      da: String(da || ""),
    },
    webpush: { headers: { Urgency: "high", TTL: "86400" } },
  });

  await Promise.all(r.responses.map((x, i) =>
    !x.success && x.error && TOKEN_MORTI.has(x.error.code) ? disp[i].ref.delete() : null));

  const err = r.responses.find((x) => !x.success);
  res.json({ stato: r.successCount ? `inviata a ${r.successCount}/${disp.length}` : `errore: ${err && err.error ? err.error.code : "sconosciuto"}` });
});
