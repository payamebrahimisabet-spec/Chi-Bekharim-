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

// Sola lettura per il widget di Claude: gli articoli da comprare e chi sta facendo la spesa.
// Non modifica niente. Restituisce solo nome, quantità, supermercato, categoria e nota.
const SUP = ["Lidl", "Esselunga", "IperLaGrande", "Carrefour", "Famila", "Iperal", "Action", "Altri"];
const CAT = [["frutta", "Frutta"], ["carne", "Carne"], ["latticini", "Latticini"], ["pane", "Pane"], ["bevande", "Bevande"], ["dolci", "Dolci"], ["pulizia", "Pulizia"]];
const pulisci = (v, lista) => (String(v || "").includes("Vicino") ? "Carrefour" : lista.find((s) => String(v || "").includes(s))) || "";
const ms = (t) => (t && t.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);

functions.http("listaWidget", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ errore: "solo GET" });
  const db = admin.firestore();
  const [q, st] = await Promise.all([
    db.collection("liste/lista_famiglia/articoli").where("completato", "==", false).get(),
    db.doc("liste/lista_famiglia/stato/spesa").get(),
  ]);
  const items = q.docs.map((d) => ({ d: d.data(), id: d.id })).filter((x) => !x.d.archiviato)
    .sort((a, b) => ms(a.d.dataAggiunta) - ms(b.d.dataAggiunta)).slice(0, 40)
    .map(({ d, id }) => ({
      id, nome: String(d.nome || "").slice(0, 60), quantita: d.quantita || 1,
      supermercato: pulisci(d.supermercato, SUP) || "Qualsiasi",
      categoria: (CAT.find(([k, n]) => String(d.categoria || "").includes(n) || d.categoria === k) || ["altro"])[0],
      note: String(d.note || "").slice(0, 60),
      prezzo: Math.round((+d.prezzoStimato || 0) * (d.quantita || 1) * 100) / 100,
    }));
  const s = st.exists ? st.data() : null;
  const spesa = s && s.chi && Date.now() - ms(s.da) < 4 * 3600e3 ? { chi: s.chi, dove: pulisci(s.dove, SUP) || "Qualsiasi", da: ms(s.da) } : null;
  res.json({ items, spesa });
});

// Per il widget: segna un articolo come comprato (o lo rimette in lista).
// Accetta solo l'id di un articolo esistente; non legge né restituisce altro.
functions.http("marcaComprato", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ errore: "solo POST" });
  const { id, comprato } = req.body || {};
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res.status(400).json({ errore: "id non valido" });
  const ref = admin.firestore().doc(`liste/lista_famiglia/articoli/${id}`);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ errore: "articolo non trovato" });
  const del = admin.firestore.FieldValue.delete();
  await ref.update(comprato === false
    ? { completato: false, dataAcquisto: del, prezzoReale: del }
    : { completato: true, dataAcquisto: admin.firestore.Timestamp.now(), prezzoReale: del });
  res.json({ ok: true });
});
