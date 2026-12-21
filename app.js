// ChiBekharim?! — web app (PWA) con Firebase Firestore
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, Timestamp, deleteField, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getMessaging, getToken, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import { firebaseConfig, vapidKey } from "./firebase-config.js";

// Stesso percorso dati della vecchia app iPhone
const LISTA_ID = "lista_famiglia";

const CATS=[["frutta","🍎","Frutta e Verdura"],["carne","🥩","Carne e Pesce"],["latticini","🧀","Latticini"],["pane","🍞","Pane e Cereali"],["bevande","🥤","Bevande"],["dolci","🍫","Dolci"],["pulizia","🧹","Pulizia"],["casa","🍳","Utensili di casa"],["altro","📦","Altro"]];
const SUP=["Lidl","Esselunga","IperLaGrande","Carrefour","Famila","Iperal","Action","Amazon","Ikea","Altri","Qualsiasi"];
// Valori salvati come nella vecchia app (rawValue degli enum Swift)
const SUPRAW={"Qualsiasi":"🛒 Qualsiasi","Lidl":"🟡 Lidl","Esselunga":"🔴 Esselunga","IperLaGrande":"🟣 IperLaGrande","Carrefour":"🩵 Carrefour","Famila":"🩷 Famila","Iperal":"🟠 Iperal","Action":"🟢 Action","Amazon":"📦 Amazon","Ikea":"🔷 Ikea","Altri":"🟤 Altri"};
// Colori dei supermercati (colore principale del marchio) e colore del testo sopra
const SUPCOL={"Lidl":["#0b2a6f","#ffffff"],"Esselunga":["#ffd200","#14213d"],"IperLaGrande":["#e30613","#ffffff"],"Carrefour":["#00b3ad","#062b2a"],"Famila":["#e6007e","#ffffff"],"Iperal":["#ffbe5c","#2a1600"],"Action":["#1f9a4a","#ffffff"],"Amazon":["#ff9900","#1a1200"],"Ikea":["#5ec4f2","#062a44"],"Altri":["#8b5a2b","#ffffff"],"Qualsiasi":["#7a4fd6","#ffffff"],"Tutti":["#7a4fd6","#ffffff"]};
const supStyle=s=>{const c=SUPCOL[s]||SUPCOL.Qualsiasi;return `--c:${c[0]};--t:${c[1]}`};
const catRaw=k=>{const c=CATS.find(c=>c[0]===k)||CATS[7];return c[1]+" "+c[2]};

const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const eur=n=>(+n||0).toLocaleString("it-IT",{style:"currency",currency:"EUR"});
const num=v=>{const n=parseFloat(String(v||"").replace(",","."));return isFinite(n)?n:0};
const ls={get(k,d){try{return localStorage.getItem(k)??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const catOf=k=>CATS.find(c=>c[0]===k)||CATS[7];
const ms=t=>t==null?null:typeof t==="number"?t:t.toMillis?t.toMillis():t.seconds!=null?t.seconds*1000:null;

// Converte un documento Firestore (vecchio o nuovo formato) in un articolo
function fromDoc(d){
  const x=d.data();const cs=String(x.categoria||"");const ss=String(x.supermercato||"");
  return{id:d.id,nome:x.nome||"",quantita:x.quantita||1,prezzoStimato:+x.prezzoStimato||0,
    prezzoReale:x.prezzoReale==null?null:+x.prezzoReale,completato:!!x.completato,
    categoria:(CATS.find(c=>cs===c[0]||cs.includes(c[2]))||CATS[7])[0],
    supermercato:ss.includes("Vicino")?"Carrefour":SUP.find(s=>ss===s||ss.includes(s))||"Qualsiasi",
    dataAggiunta:ms(x.dataAggiunta),dataAcquisto:ms(x.dataAcquisto),aggiuntoDa:x.aggiuntoDa||"",archiviato:!!x.archiviato,note:x.note||"",_raw:x};
}

let col=null,authRef=null,fbApp=null,fdb=null,devices=[],items=[],loaded=false,tab="lista",editId=null,priceId=null,openModal=null;
let me=ls.get("cb_me",""),filter=ls.get("cb_sup","Tutti");if(filter==="Vicino Casa")filter="Carrefour";
let view=new Date();view=new Date(view.getFullYear(),view.getMonth(),1);

// toast(testo) oppure toast(testo,{label:"Annulla",fn}) per un pulsante di azione
function toast(t,act){const e=$("toast");e.textContent="";const s=document.createElement("span");s.textContent=t;e.append(s);
  if(act){const b=document.createElement("button");b.textContent=act.label;b.onclick=()=>{e.classList.add("hidden");act.fn()};e.append(b)}
  e.classList.remove("hidden");clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.add("hidden"),act?6000:2600)}
const setSync=t=>$("sync").textContent=t;
const partner=()=>me==="Lena"?"Payam":"Lena";
const ref=id=>doc(col,id);

async function save(fn){
  if(!col){toast("Non sono ancora connesso, riprova tra poco");return false}
  try{await fn();return true}catch(e){console.error(e);toast(e&&e.code==="permission-denied"?"Permesso negato: controlla le regole Firestore":"Salvataggio non riuscito, riprova");return false}
}

/* ---------- Lista ---------- */
function renderChips(){
  $("chips").innerHTML=["Tutti",...SUP.filter(s=>s!=="Qualsiasi")].map(s=>`<button data-sup="${esc(s)}" aria-pressed="${s===filter}" style="${supStyle(s)}">${s!=="Tutti"?"<i></i>":""}${esc(s)}</button>`).join("");
  document.querySelector(".sum").setAttribute("style",supStyle(filter));
}
const pen='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
function rowHtml(i){
  const est=i.prezzoStimato*i.quantita;
  const price=i.completato&&i.prezzoReale!=null?eur(i.prezzoReale):(est?"~"+eur(est):"");
  const tag=i.supermercato!=="Qualsiasi"?`<span class="tag" style="${supStyle(i.supermercato)}">${esc(i.supermercato)}</span>`:"";
  const meta=[i.quantita+"×",i.aggiuntoDa?"da "+i.aggiuntoDa:""].filter(Boolean).join(" · ");
  return `<div class="row${i.completato?" done":""}" data-drag="${esc(i.id)}"><button class="chk" data-act="toggle" data-id="${esc(i.id)}" aria-label="${i.completato?"Rimetti in lista":"Segna come comprato"}: ${esc(i.nome)}"><span>${i.completato?"✓":""}</span></button><div class="tx"><div class="nm" dir="auto">${esc(i.nome)}</div><div class="mt">${tag}${esc(meta)}</div>${i.note?`<div class="note" dir="auto">${esc(i.note)}</div>`:""}</div><div class="pr">${esc(price)}</div><button class="edit" data-act="edit" data-id="${esc(i.id)}" aria-label="Modifica ${esc(i.nome)}">${pen}</button></div>`;
}
function renderList(){
  for(const id of["btn-notify","btn-notify-w"])if(!$(id).classList.contains("ok")&&!$(id).disabled)$(id).textContent="Avvisa "+partner();
  const vis=items.filter(i=>!i.archiviato&&(filter==="Tutti"||i.supermercato===filter||i.supermercato==="Qualsiasi"));
  const todo=vis.filter(i=>!i.completato).sort((a,b)=>(a.dataAggiunta||0)-(b.dataAggiunta||0));
  const done=vis.filter(i=>i.completato).sort((a,b)=>(b.dataAcquisto||0)-(a.dataAcquisto||0));
  $("cnt").textContent=todo.length+(todo.length===1?" articolo":" articoli");
  const tot=todo.reduce((s,i)=>s+i.prezzoStimato*i.quantita,0);
  $("est").textContent=tot?"Stima "+eur(tot):"";
  let h="";
  if(!loaded&&!items.length)h='<div class="empty"><b>Carico la lista…</b></div>';
  else if(!todo.length&&!done.length)h=`<div class="empty"><b>Lista vuota</b>${filter==="Tutti"?"Tocca + per aggiungere il primo articolo.":"Niente da comprare da "+esc(filter)+"."}</div>`;
  else{
    for(const c of ordineCat()){const g=todo.filter(i=>i.categoria===c[0]);if(g.length)h+=`<div class="cat">${c[1]} ${c[2]}</div>`+g.map(rowHtml).join("")}
    if(!todo.length)h+='<div class="empty"><b>Tutto comprato!</b>Bravi 🦖</div>';
    if(done.length)h+=`<div class="donehd"><div class="cat" style="margin:0">Nel carrello (${done.length})</div><button id="archive">Svuota carrello</button></div>`+done.map(rowHtml).join("");
  }
  $("list").innerHTML=h;
}
$("chips").addEventListener("click",e=>{const b=e.target.closest("[data-sup]");if(!b)return;filter=b.dataset.sup;renderChips();renderList()});
$("list").addEventListener("click",async e=>{
  if(e.target.closest("#archive")){
    const ids=items.filter(i=>i.completato&&!i.archiviato).map(i=>i.id);
    for(const id of ids){if(!await save(()=>updateDoc(ref(id),{archiviato:true})))return}
    toast("Carrello svuotato",{label:"Annulla",fn:async()=>{for(const id of ids)await save(()=>updateDoc(ref(id),{archiviato:false}))}});return;
  }
  const b=e.target.closest("[data-act]");if(!b)return;
  const it=items.find(x=>x.id===b.dataset.id);if(!it)return;
  if(b.dataset.act==="edit")openItem(it);
  else if(it.completato)save(()=>updateDoc(ref(it.id),{completato:false,prezzoReale:deleteField(),dataAcquisto:deleteField()}));
  else openPrice(it);
});

/* ---------- Categoria automatica ---------- */
// Parole chiave (italiano e persiano) → categoria. Vincono le parole più lunghe.
const PAROLE={
 frutta:"frutta verdur mela mele banan arancia arance mandarin pomodor insalat lattuga rucola zucchin patat cipoll carot limon aglio peperon melanzan spinac fragol uva pere pera kiwi pesche ananas avocado finocch cavol broccol funghi fagiolini sedano prezzemol basilico zucca cetriol melone anguria ciliegie piselli lenticchie ceci fagioli میوه سیب موز پرتقال نارنگی گوجه خیار پیاز سیب‌زمینی سیب_زمینی هویج لیمو سبزی کاهو بادمجان کدو فلفل سیر قارچ انگور هندوانه خربزه توت کیوی گلابی هلو اسفناج جعفری ریحان نعناع لوبیا عدس نخود",
 carne:"carne pollo manzo maiale vitello tacchino agnello prosciutto salame salsicc wurstel bresaola mortadella speck macinat bistecc cotolett pesce tonno salmone gamber merluzzo orata branzino calamar cozze vongole acciugh hamburger گوشت مرغ ماهی میگو کالباس سوسیس ژامبون همبرگر قیمه چرخ‌کرده بوقلمون",
 latticini:"latte yogurt yoghurt formagg mozzarell burro panna parmigian grana ricotta uova uovo stracchino mascarpone gorgonzola scamorza kefir شیر ماست پنیر کره خامه دوغ تخم‌مرغ تخم_مرغ تخم مرغ کشک",
 pane:"pane pasta riso farina cereali crackers grissini fette_biscottate fette biscottate spaghetti penne fusilli rigatoni lasagne cous piadin tortill gnocchi pangrattato avena muesli lievito نان برنج ماکارونی پاستا آرد جو اسپاگتی بلغور",
 bevande:"acqua vino birra succo coca aranciata caffè caffe tè tisana spremuta bibita sprite fanta energy آب نوشابه آبمیوه چای قهوه دلستر",
 dolci:"cioccolat biscott nutella gelato torta caramell merendin dolc marmellat miele crostat brioche cornetti wafer snack patatine شکلات بیسکویت کیک شیرینی بستنی آبنبات عسل مربا پفک چیپس",
 casa:"padell pentol coltell forchett cucchia bicchier tazz piatto piatti_piani tagliere mestol teglia teglie scolapasta apribottigl contenitor barattol vasett tovagli asciugaman lampadin pile batteri scotch forbic grattugi caraff bollitor moka frullator posate stendibianch appendiabit ماهیتابه قابلمه چاقو قاشق چنگال لیوان بشقاب کاسه سینی",
 pulizia:"detersiv sapone shampoo carta_igienica carta igienica scottex spugn candeggina ammorbident sacchetti dentifricio bagnoschiuma guanti lavastoviglie pattumiera ammoniaca sgrassatore deodorante assorbenti pannolini شامپو صابون مایع دستمال پودر خمیردندان کیسه زباله سفیدکننده"
};
const KW=Object.entries(PAROLE).flatMap(([c,s])=>s.split(" ").filter(Boolean).map(w=>[w.replace(/_/g," ").toLowerCase(),c])).sort((x,y)=>y[0].length-x[0].length);
const norm=s=>String(s||"").toLowerCase().replace(/\u200c/g," ").replace(/\s+/g," ").trim();
function stimaCategoria(nome){
  const n=norm(nome);if(n.length<2)return null;
  // 1) stesso articolo già usato in passato → stessa categoria (e prezzo)
  const prec=items.filter(i=>norm(i.nome)===n).sort((a,b)=>(b.dataAggiunta||0)-(a.dataAggiunta||0))[0];
  if(prec)return{cat:prec.categoria,prezzo:prec.prezzoStimato};
  // 2) parole chiave
  const pad=" "+n.replace(/\u200c/g," ")+" ";
  for(const [w,c] of KW){
    const fa=/[\u0600-\u06FF]/.test(w);
    // persiano: parola intera; italiano: inizio di parola (mele, pomodori, ...)
    if(fa?pad.includes(" "+w+" "):(" "+n).includes(" "+w))return{cat:c};
  }
  return null;
}
let catToccata=false;
$("f-nome").addEventListener("input",()=>{
  if(catToccata||editId)return;
  const s=stimaCategoria($("f-nome").value);
  if(s){$("f-cat").value=s.cat;$("cat-hint").classList.remove("hidden");if(s.prezzo&&!$("f-prezzo").value)$("f-prezzo").value=String(s.prezzo).replace(".",",")}
  else $("cat-hint").classList.add("hidden");
});
$("f-cat").addEventListener("change",()=>{catToccata=true;$("cat-hint").classList.add("hidden")});
$("f-nome").addEventListener("input",()=>renderStorico($("f-nome").value));

/* ---------- Finestre ---------- */
function show(id){document.querySelectorAll(".ov").forEach(o=>o.classList.add("hidden"));if(id)$(id).classList.remove("hidden");openModal=id}
document.querySelectorAll(".ov").forEach(o=>o.addEventListener("click",e=>{if(e.target===o&&o.id!=="ov-who")show(null)}));
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>show(null)));

$("f-cat").innerHTML=CATS.map(c=>`<option value="${c[0]}">${c[1]} ${c[2]}</option>`).join("");
function setSup(s){$("f-sup").value=s;$("f-sup-g").innerHTML=SUP.map(x=>`<button type="button" role="radio" data-s="${esc(x)}" aria-pressed="${x===s}" aria-checked="${x===s}" style="${supStyle(x)}"><i></i>${esc(x)}</button>`).join("")}
$("f-sup-g").addEventListener("click",e=>{const b=e.target.closest("[data-s]");if(b)setSup(b.dataset.s)});
$("s-sup").innerHTML=["Tutti",...SUP.filter(s=>s!=="Qualsiasi")].map(s=>`<option>${s}</option>`).join("");

function openItem(it){
  editId=it?it.id:null;catToccata=false;$("cat-hint").classList.add("hidden");
  $("f-nome").value=it?it.nome:"";$("f-qta").value=it?it.quantita:1;
  $("f-prezzo").value=it&&it.prezzoStimato?String(it.prezzoStimato).replace(".",","):"";
  $("f-note").value=it?it.note:"";renderFreq();renderStorico(it?it.nome:"");
  $("f-cat").value=it?it.categoria:"frutta";setSup(it?it.supermercato:(filter!=="Tutti"?filter:"Qualsiasi"));
  $("item-title").textContent=editId?"Modifica articolo":"Nuovo articolo";
  $("item-save").textContent=editId?"Salva":"Aggiungi";
  $("item-del").classList.toggle("hidden",!editId);
  show("ov-item");if(!editId)setTimeout(()=>$("f-nome").focus(),50);
}
$("fab").addEventListener("click",()=>openItem(null));
$("q-minus").addEventListener("click",()=>$("f-qta").value=Math.max(1,(parseInt($("f-qta").value)||1)-1));
$("q-plus").addEventListener("click",()=>$("f-qta").value=(parseInt($("f-qta").value)||0)+1);
$("form-item").addEventListener("submit",async e=>{
  e.preventDefault();const nome=$("f-nome").value.trim();if(!nome)return;
  const data={nome,quantita:Math.max(1,parseInt($("f-qta").value)||1),prezzoStimato:num($("f-prezzo").value),categoria:catRaw($("f-cat").value),supermercato:SUPRAW[$("f-sup").value],note:$("f-note").value.trim()};
  const id=editId;
  // addDoc/updateDoc: con la cache offline la modifica appare subito; non aspettiamo il server
  const p=id?save(()=>updateDoc(ref(id),data)):save(()=>addDoc(col,{...data,completato:false,dataAggiunta:Timestamp.now(),aggiuntoDa:me||"",archiviato:false}));
  show(null);toast(id?"Articolo aggiornato":nome+" aggiunto");await p;
});
$("item-del").addEventListener("click",()=>{const id=editId;if(!id)return;const it=items.find(x=>x.id===id);const raw=it&&it._raw;
  save(()=>deleteDoc(ref(id)));show(null);
  toast((it?it.nome:"Articolo")+" eliminato",raw?{label:"Annulla",fn:()=>save(()=>setDoc(ref(id),raw))}:null)});

/* ---------- Prodotti frequenti ---------- */
function frequenti(){
  const inLista=new Set(items.filter(i=>!i.archiviato&&!i.completato).map(i=>norm(i.nome)));
  const m=new Map();
  for(const i of items){const k=norm(i.nome);if(!k||inLista.has(k))continue;
    const e=m.get(k)||{n:0,last:null};e.n++;if(!e.last||(i.dataAggiunta||0)>(e.last.dataAggiunta||0))e.last=i;m.set(k,e)}
  return[...m.values()].filter(e=>e.n>=2).sort((x,y)=>y.n-x.n).slice(0,12).map(e=>e.last);
}
function renderFreq(){
  const f=editId?[]:frequenti();
  $("freq-w").classList.toggle("hidden",!f.length);
  $("freq").innerHTML=f.map(i=>`<button type="button" data-fid="${esc(i.id)}" dir="auto">${esc(catOf(i.categoria)[1])} ${esc(i.nome)}</button>`).join("");
}
$("freq").addEventListener("click",e=>{
  const b=e.target.closest("[data-fid]");if(!b||b.classList.contains("ok"))return;
  const i=items.find(x=>x.id===b.dataset.fid);if(!i)return;
  save(()=>addDoc(col,{nome:i.nome,quantita:i.quantita||1,prezzoStimato:i.prezzoStimato||0,categoria:catRaw(i.categoria),supermercato:SUPRAW[i.supermercato],note:i.note||"",completato:false,dataAggiunta:Timestamp.now(),aggiuntoDa:me||"",archiviato:false}));
  b.classList.add("ok");b.textContent="✓ "+i.nome;
});

function openPrice(it){
  priceId=it.id;const est=it.prezzoStimato*it.quantita;
  $("price-info").textContent=`${it.nome} · ${it.quantita}×`+(est?` · stima ${eur(est)}`:"");
  $("p-reale").value=est?est.toFixed(2).replace(".",","):"";
  show("ov-price");
}
function buy(withPrice){
  const id=priceId,v=$("p-reale").value.trim();
  const data={completato:true,dataAcquisto:Timestamp.now()};
  data.prezzoReale=withPrice&&v?num(v):deleteField();
  save(()=>updateDoc(ref(id),data));show(null);
  setTimeout(controllaBudget,1500);
}
$("form-price").addEventListener("submit",e=>{e.preventDefault();buy(true)});
$("price-skip").addEventListener("click",()=>buy(false));

/* ---------- Avviso (notifica push) ---------- */
const sub=n=>collection(fdb,"liste",LISTA_ID,n);
const FUNZIONE="https://europe-west1-chibekharim.cloudfunctions.net/inviaAvviso";
// Due coppie di pulsanti: lista della spesa e desideri, ognuna col suo messaggio
const AVVISI={lista:{b:"btn-notify",r:"btn-resend",t:"Amore, ho aggiornato la lista. Gu!"},wish:{b:"btn-notify-w",r:"btn-resend-w",t:"Amore, ho aggiornato la lista dei desideri. Gu!"}};
const avvisoT={};
// Stato del pulsante: normale, in invio, inviata (verde con ✓ e «Rimanda»)
function statoAvviso(s,k="lista"){
  const A=AVVISI[k],b=$(A.b),r=$(A.r),p=partner();
  b.classList.toggle("ok",s==="ok");b.disabled=s==="busy";
  b.textContent=s==="busy"?"Invio…":s==="ok"?"✓ Notifica inviata":"Avvisa "+p;
  r.classList.toggle("hidden",s!=="ok");
  clearTimeout(avvisoT[k]);if(s==="ok")avvisoT[k]=setTimeout(()=>statoAvviso("",k),120000);
}
async function inviaAvviso(k="lista"){
  if(!me){show("ov-who");return}
  if(!authRef||!authRef.currentUser){toast("Non sono ancora connesso, riprova tra poco");return}
  const p=partner();statoAvviso("busy",k);
  const st=await notifica(p,AVVISI[k].t);
  if(st.startsWith("inviata"))statoAvviso("ok",k);
  else{statoAvviso("",k);esitoNotifica(p,st)}
}
for(const k of Object.keys(AVVISI)){
  $(AVVISI[k].b).addEventListener("click",()=>{if(!$(AVVISI[k].b).classList.contains("ok"))inviaAvviso(k)});
  $(AVVISI[k].r).addEventListener("click",()=>inviaAvviso(k));
}
async function notifica(a,testo){
  try{
    const tok=await authRef.currentUser.getIdToken();
    const r=await fetch(FUNZIONE,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:JSON.stringify({a,da:me,testo})});
    const j=await r.json().catch(()=>({}));return j.stato||("errore "+r.status);
  }catch(e){console.error(e);return "server non raggiungibile"}
}
function esitoNotifica(p,st){toast(st.startsWith("inviata")?"Notifica inviata a "+p+" ✓":st==="nessun dispositivo"?p+" non ha ancora attivato le notifiche":"Notifica non inviata: "+st)}

/* ---------- Vado a fare la spesa ---------- */
let spesa=null;
const spesaRef=()=>doc(sub("stato"),"spesa");
const minuti=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?"adesso":m<60?`da ${m} min`:`da ${Math.floor(m/60)} h ${m%60} min`};
function renderSpesa(){
  const b=$("shop-banner");const attiva=spesa&&spesa.chi&&Date.now()-spesa.t<4*3600e3;
  b.classList.toggle("hidden",!attiva);$("btn-shop").classList.toggle("hidden",!!attiva);
  if(!attiva)return;
  b.setAttribute("style",supStyle(spesa.dove));
  const io=spesa.chi===me;
  b.innerHTML=`<span>🛒 ${io?"Sei":esc(spesa.chi)+" è"} ${spesa.dove==="Qualsiasi"?"a fare la spesa":"da "+esc(spesa.dove)} · ${minuti(spesa.t)}</span>${io?'<button id="shop-end">Ho finito</button>':""}`;
}
setInterval(renderSpesa,60000);
$("btn-shop").addEventListener("click",()=>{
  if(!me){show("ov-who");return}
  $("shop-hint").textContent=`Avviso ${partner()}, così può aggiungere quello che manca.`;
  $("shop-g").innerHTML=SUP.map(x=>`<button type="button" data-shop="${esc(x)}" style="${supStyle(x)}"><i></i>${x==="Qualsiasi"?"Altro":esc(x)}</button>`).join("");
  show("ov-shop");
});
$("shop-g").addEventListener("click",async e=>{
  const b=e.target.closest("[data-shop]");if(!b)return;const dove=b.dataset.shop;show(null);
  if(!await save(()=>setDoc(spesaRef(),{chi:me,dove,da:Timestamp.now()})))return;
  if(dove!=="Qualsiasi"){filter=dove;renderChips();renderList()}
  const p=partner();toast("Avviso "+p+"…");
  esitoNotifica(p,await notifica(p,`${me} sta andando a fare la spesa${dove==="Qualsiasi"?"":" da "+dove}. Ti serve qualcosa? Aggiungilo alla lista!`));
});
$("shop-banner").addEventListener("click",e=>{if(e.target.closest("#shop-end"))save(()=>deleteDoc(spesaRef()))});

/* ---------- Attiva notifiche su questo telefono ---------- */
const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
function notifState(t){$("s-notif-st").textContent=t}
function refreshNotif(){
  const mine=ls.get("cb_devid","");const on=typeof Notification!=="undefined"&&Notification.permission==="granted"&&mine&&devices.some(d=>d.id===mine&&d.persona===me);
  $("s-notif").textContent=on?"Notifiche attive ✓ (tocca per aggiornare)":"Attiva notifiche";
}
$("s-notif").addEventListener("click",async()=>{
  if(!me){show("ov-who");return}
  if(!("Notification" in window)||!("serviceWorker" in navigator)){notifState(/iPhone|iPad/.test(navigator.userAgent)&&!standalone()?"Apri ChiBekharim dall'icona sulla schermata Home (non da Safari) e riprova.":"Questo browser non supporta le notifiche.");return}
  if(!fbApp||!vapidKey||vapidKey.startsWith("INCOLLA")){notifState("Manca ancora la chiave delle notifiche nella configurazione.");return}
  try{
    if(!(await isSupported())){notifState("Questo browser non supporta le notifiche push.");return}
    const perm=await Notification.requestPermission();
    if(perm!=="granted"){notifState("Permesso negato. Puoi riattivarlo da Impostazioni iPhone → Notifiche → ChiBekharim.");return}
    notifState("Registro questo telefono…");
    const reg=await navigator.serviceWorker.ready;
    const token=await getToken(getMessaging(fbApp),{vapidKey,serviceWorkerRegistration:reg});
    const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
    const id=[...new Uint8Array(buf)].slice(0,16).map(b=>b.toString(16).padStart(2,"0")).join("");
    await setDoc(doc(sub("dispositivi"),id),{persona:me,token,aggiornato:serverTimestamp(),ua:navigator.userAgent.slice(0,120)});
    ls.set("cb_devid",id);
    notifState(`Fatto! Questo telefono riceverà gli avvisi per ${me}.`);refreshNotif();
  }catch(e){console.error(e);notifState("Non sono riuscito ad attivarle: "+(e.code||e.message||e))}
});

/* ---------- Spese ---------- */
const sameM=(t,d)=>{if(!t)return false;const x=new Date(t);return x.getFullYear()===d.getFullYear()&&x.getMonth()===d.getMonth()};
const est=i=>i.prezzoStimato*i.quantita;
const val=i=>i.prezzoReale!=null?i.prezzoReale:est(i);
function bars(rows,col){const max=Math.max(0,...rows.map(r=>r.v));return rows.map(r=>`<div class="bar"><div class="lb"><span>${esc(r.l)}</span><b>${eur(r.v)}</b></div><div class="tr"><i style="width:${max?Math.round(r.v/max*100):0}%;${col?"background:"+(SUPCOL[r.l]||SUPCOL.Qualsiasi)[0]:""}"></i></div></div>`).join("")||'<p class="hint">Nessun acquisto questo mese.</p>'}
function renderSpese(){
  $("m-title").textContent=view.toLocaleDateString("it-IT",{month:"long",year:"numeric"});
  const b=items.filter(i=>i.completato&&sameM(i.dataAcquisto,view));
  const S=b.reduce((s,i)=>s+est(i),0),R=b.reduce((s,i)=>s+(i.prezzoReale??0),0);
  const miss=b.filter(i=>i.prezzoReale==null).length,d=R-S;
  $("k-real").textContent=eur(R);$("k-est").textContent=eur(S);
  $("k-diff").textContent=b.length?`${b.length} articoli comprati · ${d>0?"hai speso "+eur(d)+" più del previsto":d<0?"hai risparmiato "+eur(-d)+" sulla stima":"in linea con la stima"}`+(miss?` · ${miss} senza prezzo reale`:""):"Ancora nessun acquisto in questo mese.";
  const group=(key,lab)=>{const m={};b.forEach(i=>{const k=key(i);m[k]=(m[k]||0)+val(i)});return Object.entries(m).map(([k,v])=>({l:lab(k),v})).sort((a,b)=>b.v-a.v)};
  renderBudget(R+b.filter(i=>i.prezzoReale==null).reduce((s,i)=>s+est(i),0));
  $("by-cat").innerHTML=bars(group(i=>i.categoria,k=>{const c=catOf(k);return c[1]+" "+c[2]}));
  $("by-sup").innerHTML=bars(group(i=>i.supermercato,k=>k),true);
  const hs=[];for(let k=5;k>=0;k--){const m=new Date(view.getFullYear(),view.getMonth()-k,1);const x=items.filter(i=>i.completato&&sameM(i.dataAcquisto,m));hs.push({m,r:x.reduce((s,i)=>s+(i.prezzoReale??0),0),e:x.reduce((s,i)=>s+est(i),0)})}
  const mx=Math.max(1,...hs.map(h=>Math.max(h.r,h.e)));
  $("hist").innerHTML=hs.map(h=>`<div class="bar"><div class="lb"><span style="text-transform:capitalize">${esc(h.m.toLocaleDateString("it-IT",{month:"short",year:"2-digit"}))}</span><span><b>${eur(h.r)}</b> <span style="color:var(--mute)">/ ${eur(h.e)}</span></span></div><div class="tr"><i style="width:${Math.round(h.r/mx*100)}%"></i></div><div class="tr" style="margin-top:3px"><i class="e" style="width:${Math.round(h.e/mx*100)}%"></i></div></div>`).join("");
}
$("m-prev").addEventListener("click",()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);renderSpese()});
$("m-next").addEventListener("click",()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);renderSpese()});

/* ---------- Impostazioni ---------- */
function renderMe(){
  $("hello").textContent=me?`Ciao ${me}! La nostra lista della spesa`:"La nostra lista della spesa";
  document.querySelectorAll("#me-seg button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.me===me));
}
document.querySelectorAll("[data-me]").forEach(b=>b.addEventListener("click",()=>{me=b.dataset.me;ls.set("cb_me",me);renderMe();renderList();refreshNotif();renderSpesa();if(openModal==="ov-who")show(null)}));
$("s-sup").value=filter;$("s-sup").addEventListener("change",e=>{ls.set("cb_sup",e.target.value);filter=e.target.value;renderChips();renderList()});

/* ---------- Tab ---------- */
function go(t){tab=t;if(t==="wish")renderWish();for(const k of["lista","spese","wish","imp"])$("v-"+k).classList.toggle("hidden",k!==t);
  document.querySelectorAll("[data-tab]").forEach(b=>b.dataset.tab===t?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current"));
  $("fab").classList.toggle("hidden",t!=="lista");if(t==="spese")renderSpese();scrollTo(0,0)}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.tab)));
const render=()=>{renderList();if(tab==="spese")renderSpese()};

/* ---------- Trascina e rilascia: tieni premuto un articolo e spostalo ---------- */
// Tenendo premuto un articolo compare in alto un pannello con supermercati e categorie:
// rilascia sopra uno di questi per spostarlo. Funziona con il dito e con il mouse.
const drop=$("dropbar"),ghost=$("ghost");
drop.innerHTML=`<div class="dl">Sposta nel supermercato</div><div class="dg">${SUP.map(s=>`<div class="dt" data-dsup="${esc(s)}" style="${supStyle(s)}"><i></i>${esc(s)}</div>`).join("")}</div>
<div class="dl">o nella categoria</div><div class="dg">${CATS.map(c=>`<div class="dt dc" data-dcat="${c[0]}">${c[1]} ${c[2]}</div>`).join("")}</div>`;
let dr=null; // {id, timer, x, y, on}
function dragStart(e,x,y){
  const row=e.target.closest("[data-drag]");if(!row||e.target.closest("button"))return;
  const id=row.dataset.drag;
  dr={id,x,y,on:false,row,timer:setTimeout(()=>{
    const it=items.find(i=>i.id===id);if(!it){dr=null;return}
    dr.on=true;row.classList.add("lifted");
    ghost.textContent=it.nome;ghost.classList.remove("hidden");moveGhost(dr.x,dr.y);
    drop.querySelectorAll("[data-dsup]").forEach(t=>t.classList.toggle("cur",t.dataset.dsup===it.supermercato));
    drop.querySelectorAll("[data-dcat]").forEach(t=>t.classList.toggle("cur",t.dataset.dcat===it.categoria));
    drop.classList.remove("hidden");document.body.classList.add("dragging");
  },380)};
}
function moveGhost(x,y){ghost.style.transform=`translate(${x-ghost.offsetWidth/2}px,${y-34}px)`;
  const t=document.elementFromPoint(x,y);const over=t&&t.closest(".dt");
  drop.querySelectorAll(".dt").forEach(d=>d.classList.toggle("over",d===over))}
function dragMove(e,x,y){if(!dr)return;
  if(!dr.on){if(Math.hypot(x-dr.x,y-dr.y)>8){clearTimeout(dr.timer);dr=null}return}
  e.preventDefault();dr.x=x;dr.y=y;moveGhost(x,y)}
function dragEnd(){if(!dr)return;clearTimeout(dr.timer);
  const d=dr;dr=null;if(!d.on)return;
  const t=document.elementFromPoint(d.x,d.y);const over=t&&t.closest(".dt");
  drop.classList.add("hidden");ghost.classList.add("hidden");document.body.classList.remove("dragging");d.row.classList.remove("lifted");
  const it=items.find(i=>i.id===d.id);if(!over||!it)return;
  if(over.dataset.dsup&&over.dataset.dsup!==it.supermercato){const old=it.supermercato,s=over.dataset.dsup;
    save(()=>updateDoc(ref(d.id),{supermercato:SUPRAW[s]}));
    toast(`${it.nome} → ${s==="Qualsiasi"?"qualsiasi supermercato":s}`,{label:"Annulla",fn:()=>save(()=>updateDoc(ref(d.id),{supermercato:SUPRAW[old]}))})}
  else if(over.dataset.dcat&&over.dataset.dcat!==it.categoria){const old=it.categoria,c=over.dataset.dcat;
    save(()=>updateDoc(ref(d.id),{categoria:catRaw(c)}));
    toast(`${it.nome} → ${catOf(c)[2]}`,{label:"Annulla",fn:()=>save(()=>updateDoc(ref(d.id),{categoria:catRaw(old)}))})}
}
$("list").addEventListener("touchstart",e=>{const t=e.touches[0];dragStart(e,t.clientX,t.clientY)},{passive:true});
document.addEventListener("touchmove",e=>{if(!dr)return;const t=e.touches[0];dragMove(e,t.clientX,t.clientY)},{passive:false});
document.addEventListener("touchend",dragEnd);document.addEventListener("touchcancel",dragEnd);
$("list").addEventListener("mousedown",e=>dragStart(e,e.clientX,e.clientY));
document.addEventListener("mousemove",e=>dragMove(e,e.clientX,e.clientY));
document.addEventListener("mouseup",dragEnd);
$("list").addEventListener("contextmenu",e=>{if(e.target.closest("[data-drag]"))e.preventDefault()});

/* ---------- Impostazioni condivise: budget e ordine dei reparti ---------- */
let imp={budget:0,percorsi:{},avvisoBudget:""},routeSup="Esselunga";
const impRef=()=>doc(sub("stato"),"impostazioni");
const saveImp=d=>save(()=>setDoc(impRef(),d,{merge:true}));
function ordineCat(){
  const o=filter!=="Tutti"&&imp.percorsi[filter];
  if(!Array.isArray(o)||!o.length)return CATS;
  const pos=k=>{const x=o.indexOf(k);return x<0?99:x};
  return [...CATS].sort((p,q)=>pos(p[0])-pos(q[0]));
}
function renderImp(){
  if(document.activeElement!==$("s-budget"))$("s-budget").value=imp.budget?String(imp.budget).replace(".",","):"";
  $("route-g").innerHTML=SUP.filter(s=>s!=="Qualsiasi").map(s=>`<button type="button" data-rs="${esc(s)}" aria-pressed="${s===routeSup}" style="${supStyle(s)}"><i></i>${esc(s)}</button>`).join("");
  const o=Array.isArray(imp.percorsi[routeSup])?imp.percorsi[routeSup]:[];
  const pos=k=>{const x=o.indexOf(k);return x<0?99:x};
  const list=[...CATS].sort((p,q)=>pos(p[0])-pos(q[0]));
  $("route").innerHTML=list.map((c,i)=>`<div class="route-r"><b>${i+1}</b><span>${c[1]} ${c[2]}</span><button type="button" data-mv="${c[0]}" data-d="-1" ${i?"":"disabled"} aria-label="Su: ${c[2]}">↑</button><button type="button" data-mv="${c[0]}" data-d="1" ${i<list.length-1?"":"disabled"} aria-label="Giù: ${c[2]}">↓</button></div>`).join("");
}
$("route-g").addEventListener("click",e=>{const b=e.target.closest("[data-rs]");if(b){routeSup=b.dataset.rs;renderImp()}});
$("route").addEventListener("click",e=>{
  const b=e.target.closest("[data-mv]");if(!b)return;
  const o=Array.isArray(imp.percorsi[routeSup])?imp.percorsi[routeSup]:[];
  const pos=k=>{const x=o.indexOf(k);return x<0?99:x};
  const keys=[...CATS].sort((p,q)=>pos(p[0])-pos(q[0])).map(c=>c[0]);
  const i=keys.indexOf(b.dataset.mv),j=i+(+b.dataset.d);if(j<0||j>=keys.length)return;
  [keys[i],keys[j]]=[keys[j],keys[i]];
  imp.percorsi={...imp.percorsi,[routeSup]:keys};renderImp();renderList();
  saveImp({percorsi:{[routeSup]:keys}});
});
$("s-budget-save").addEventListener("click",async()=>{
  const v=num($("s-budget").value);
  if(await saveImp({budget:v>0?v:0}))toast(v>0?"Budget salvato: "+eur(v):"Budget tolto");
});

/* ---------- Budget del mese ---------- */
function renderBudget(speso){
  const B=imp.budget;
  $("budget-card").classList.toggle("hidden",!B);if(!B)return;
  const p=speso/B,rest=B-speso;
  $("budget").innerHTML=`<div class="bud${p>=1?" over":p>=.8?" warn":""}"><i style="width:${Math.min(100,Math.round(p*100))}%"></i></div>
  <div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span><b>${eur(speso)}</b> di ${eur(B)} · ${Math.round(p*100)}%</span><span style="font-weight:700;color:${p>=1?"#e2405a":p>=.8?"#f39200":"inherit"}">${rest>=0?"restano "+eur(rest):"oltre di "+eur(-rest)}</span></div>`;
}
function spesoMese(d){return items.filter(i=>i.completato&&sameM(i.dataAcquisto,d)).reduce((s,i)=>s+val(i),0)}
async function controllaBudget(){
  const B=imp.budget;if(!B||!me)return;
  const now=new Date(),speso=spesoMese(now),p=speso/B,lv=p>=1?100:p>=.8?80:0;if(!lv)return;
  const mese=now.getFullYear()+"-"+(now.getMonth()+1),gia=imp.avvisoBudget.startsWith(mese+":")?+imp.avvisoBudget.split(":")[1]:0;
  if(gia>=lv)return;
  imp.avvisoBudget=mese+":"+lv;await saveImp({avvisoBudget:imp.avvisoBudget});
  const msg=lv>=100?`Budget spesa superato: ${eur(speso)} su ${eur(B)}`:`Budget spesa all'${Math.round(p*100)}%: ${eur(speso)} su ${eur(B)}`;
  toast("⚠️ "+msg);notifica(partner(),msg);
}

/* ---------- Storico prezzi ---------- */
const dataBreve=t=>new Date(t).toLocaleDateString("it-IT",{day:"numeric",month:"short"});
function renderStorico(nome){
  const n=norm(nome),box=$("f-hist");
  const st=n.length<2?[]:items.filter(i=>norm(i.nome)===n&&i.completato&&i.prezzoReale!=null&&i.dataAcquisto).sort((x,y)=>y.dataAcquisto-x.dataAcquisto);
  if(!st.length){box.classList.add("hidden");return}
  const u=i=>i.prezzoReale/(i.quantita||1),last=st[0];
  const perSup={};for(const i of st)if(!(i.supermercato in perSup))perSup[i.supermercato]=u(i);
  const sup=Object.entries(perSup).sort((x,y)=>x[1]-y[1]);
  box.innerHTML=`Ultima volta <b>${eur(u(last))}</b>${last.quantita>1?" cad.":""} da ${esc(last.supermercato==="Qualsiasi"?"un supermercato":last.supermercato)} (${dataBreve(last.dataAcquisto)})`+
    (sup.length>1?`<br>${sup.map(([s,v],k)=>`<span class="${k?"":"best"}">${esc(s)} ${eur(v)}</span>`).join(" · ")}`:"");
  box.classList.remove("hidden");
}

/* ---------- Scontrino: foto → prezzi ---------- */
const SCONTRINO="https://europe-west1-chibekharim.cloudfunctions.net/leggiScontrino";
let rcRighe=[],rcAltre=[],rcSup="Qualsiasi";
async function riduci(file){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=url});
    const k=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement("canvas");
    c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);
    return c.toDataURL("image/jpeg",.82).split(",")[1];
  }finally{URL.revokeObjectURL(url)}
}
$("rc-file").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  if(!authRef||!authRef.currentUser){toast("Non sono ancora connesso, riprova tra poco");return}
  // Articoli ancora in lista + tutti quelli comprati negli ultimi 7 giorni (anche con prezzo già messo o carrello svuotato)
  const da=Date.now()-7*864e5;
  const cand=items.filter(i=>(!i.completato&&!i.archiviato)||(i.completato&&(i.dataAcquisto||0)>da));
  rcRighe=[];$("rc-list").innerHTML="";$("rc-st").textContent="Leggo lo scontrino… (qualche secondo)";$("rc-save").disabled=true;show("ov-rc");
  try{
    const image=await riduci(f),tok=await authRef.currentUser.getIdToken();
    const r=await fetch(SCONTRINO,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:JSON.stringify({image,items:cand.map(i=>({id:i.id,nome:i.nome,quantita:i.quantita}))})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error((j.errore||("errore "+r.status))+(j.dettaglio?" — "+j.dettaglio:""));
    rcRighe=(j.righe||[]).map(x=>({...x,it:items.find(i=>i.id===x.id)})).filter(x=>x.it);
    rcAltre=(j.altre||[]);rcSup=SUP.find(s=>s!=="Qualsiasi"&&String(j.supermercato||"").toLowerCase().includes(s.toLowerCase()))||(filter!=="Tutti"?filter:"Qualsiasi");
    if(!rcRighe.length&&!rcAltre.length){$("rc-st").textContent="Non sono riuscito a leggere le righe dello scontrino. Prova con una foto più nitida, dritta e ben illuminata.";return}
    $("rc-st").textContent=`${rcRighe.length===1?"1 articolo della lista":rcRighe.length+" articoli della lista"}${j.supermercato?" · "+j.supermercato:""}${j.totale?" · totale "+eur(j.totale):""}. Controlla e salva:`;
    const prima=x=>x.it.prezzoReale!=null&&Math.abs(x.it.prezzoReale-x.prezzo)>0.004?` · prima ${eur(x.it.prezzoReale)}`:"";
    $("rc-list").innerHTML=(rcRighe.length?rcRighe.map((x,k)=>`<label class="rrow"><input type="checkbox" checked data-k="${k}"><span class="rn"><b dir="auto">${esc(x.it.nome)} ${x.it.quantita>1?"×"+x.it.quantita:""}</b><small>${esc(x.riga||"")}${x.it.completato?"":" · da segnare comprato"}${prima(x)}</small></span><input class="rp" inputmode="decimal" data-p="${k}" value="${String(x.prezzo.toFixed(2)).replace(".",",")}" aria-label="Prezzo ${esc(x.it.nome)}"></label>`).join(""):'<p class="hint">Nessuna riga corrisponde agli articoli della lista.</p>')+
      (rcAltre.length?`<h3 style="margin:18px 0 4px;font-size:15px">Altri acquisti sullo scontrino</h3><p class="hint" style="margin:0 0 4px">Spunta quelli da aggiungere come comprati (${esc(rcSup)}), così contano nelle spese.</p>`+
      rcAltre.map((x,k)=>`<label class="rrow"><input type="checkbox" data-ak="${k}"><span class="rn"><b dir="auto">${esc(x.nome)}</b><small>${esc(x.riga||"")} · ${esc(catOf((stimaCategoria(x.nome)||{cat:"altro"}).cat)[2])}</small></span><input class="rp" inputmode="decimal" data-ap="${k}" value="${String(x.prezzo.toFixed(2)).replace(".",",")}" aria-label="Prezzo ${esc(x.nome)}"></label>`).join(""):"");
    $("rc-save").disabled=false;
  }catch(err){console.error(err);$("rc-st").textContent="Non sono riuscito a leggere lo scontrino ("+(err.message||err)+"). Riprova tra poco.";}
});
$("rc-save").addEventListener("click",async()=>{
  let n=0;
  for(const [k,x] of rcRighe.entries()){
    if(!document.querySelector(`[data-k="${k}"]`).checked)continue;
    const p=num(document.querySelector(`[data-p="${k}"]`).value);if(!(p>0))continue;
    const d={prezzoReale:p};if(!x.it.completato){d.completato=true;d.dataAcquisto=Timestamp.now()}
    if(await save(()=>updateDoc(ref(x.id),d)))n++;
  }
  let m=0;
  for(const [k,x] of rcAltre.entries()){
    if(!document.querySelector(`[data-ak="${k}"]`).checked)continue;
    const p=num(document.querySelector(`[data-ap="${k}"]`).value);if(!(p>0))continue;
    const cat=(stimaCategoria(x.nome)||{cat:"altro"}).cat;
    if(await save(()=>addDoc(col,{nome:x.nome,quantita:1,prezzoStimato:p,prezzoReale:p,categoria:catRaw(cat),supermercato:SUPRAW[rcSup],note:"",completato:true,dataAcquisto:Timestamp.now(),dataAggiunta:Timestamp.now(),aggiuntoDa:me||"",archiviato:false})))m++;
  }
  show(null);toast(n||m?[n?`Prezzi aggiornati: ${n}`:"",m?`aggiunti: ${m}`:""].filter(Boolean).join(" · "):"Nessun prezzo salvato");
  setTimeout(controllaBudget,1500);
});

/* ---------- Desideri: due liste, Payam e Lena ---------- */
const ANTEPRIMA="https://europe-west1-chibekharim.cloudfunctions.net/anteprimaLink";
let wish=[],wChi=null,wDraft=null,wEdit=null;
const wPer=p=>wish.filter(w=>w.chi===p).sort((x,y)=>(!!x.preso-!!y.preso)||(ms(y.aggiunto)||0)-(ms(x.aggiunto)||0));
const okImg=u=>/^https:\/\/|^data:image\/(jpeg|png|webp);base64,/.test(u||"");
function renderWishCounts(){for(const p of["Payam","Lena"]){const n=wPer(p).filter(w=>!w.preso).length;$("wc-"+p).textContent=n?n+(n===1?" desiderio":" desideri"):"vuota"}}
function renderWish(){
  wChi=wChi||me||"Payam";
  document.querySelectorAll("#wtabs [data-w]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.w===wChi));
  const l=wPer(wChi),aperti=l.filter(w=>!w.preso),tot=aperti.reduce((s,w)=>s+(+w.prezzo||0),0);
  $("w-tot").textContent=aperti.length?`${aperti.length} ${aperti.length===1?"desiderio":"desideri"}${tot?" · in tutto "+eur(tot):""}`:"";
  $("wlist").innerHTML=l.length?l.map(w=>{
    const img=okImg(w.immagine)?`<img class="wimg" src="${esc(w.immagine)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=&quot;wph&quot;>🎁</div>'">`:'<div class="wph">🎁</div>';
    const inner=`${img}<div class="wtx"><b dir="auto">${esc(w.nome||"Senza nome")}</b><div class="wm">${esc(w.negozio||"")}<span class="wchip">${esc(w.tipo||"Online")}</span></div><div class="wp">${w.prezzo?eur(w.prezzo)+(+w.prezzoPrima>+w.prezzo&&!w.preso?` <s class="wold">${eur(+w.prezzoPrima)}</s> <span class="wcalo">📉 −${Math.max(1,Math.round((1-w.prezzo/w.prezzoPrima)*100))}%</span>`:""):'<span style="color:var(--mute);font-size:14px;font-weight:600">prezzo non indicato</span>'}${w.preso?' · <span style="color:#2e9e4f;font-size:14px">acquistato ✓</span>':""}</div></div>`;
    const body=/^https?:\/\//.test(w.url||"")?`<a href="${esc(w.url)}" target="_blank" rel="noopener" style="display:contents;color:inherit;text-decoration:none">${inner}</a>`:`<div data-we="${esc(w.id)}" style="display:contents">${inner}</div>`;
    return `<div class="wcard${w.preso?" preso":""}">${body}<div class="wbtn"><button data-wp="${esc(w.id)}" aria-label="${w.preso?"Segna non acquistato":"Segna acquistato"}: ${esc(w.nome||"")}" style="${w.preso?"":"background:#2e9e4f;color:#fff"}">${w.preso?"↺":"✓"}</button><button data-we="${esc(w.id)}" aria-label="Modifica ${esc(w.nome||"")}">✏️</button></div></div>`}).join("")
    :`<div class="empty"><b>Lista di ${esc(wChi)} vuota</b>Incolla il link di un prodotto o tocca 📷 per uno screenshot: nome, foto, negozio e prezzo li trovo io.</div>`;
}
$("wtabs").addEventListener("click",e=>{const b=e.target.closest("[data-w]");if(b){wChi=b.dataset.w;renderWish()}});
$("wlist").addEventListener("click",e=>{
  const p=e.target.closest("[data-wp]"),ed=e.target.closest("[data-we]");
  if(p){const w=wish.find(x=>x.id===p.dataset.wp);if(w){save(()=>updateDoc(doc(sub("wishlist"),w.id),{preso:!w.preso}));if(!w.preso)toast(`${w.nome} acquistato`,{label:"Annulla",fn:()=>save(()=>updateDoc(doc(sub("wishlist"),w.id),{preso:false}))})}}
  else if(ed){const w=wish.find(x=>x.id===ed.dataset.we);if(w)apriWish(w)}
});
// Apre la scheda: nuovo (dati dall'anteprima) o modifica di un desiderio esistente
function apriWish(w,stato){
  wEdit=w&&w.id?w:null;wDraft={url:(w&&w.url)||"",immagine:(w&&w.immagine)||""};
  $("w-title").textContent=wEdit?"Modifica desiderio":"Nuovo desiderio";
  $("w-nome").value=(w&&w.nome)||"";$("w-neg").value=(w&&w.negozio)||"";$("w-prezzo").value=w&&w.prezzo?String((+w.prezzo).toFixed(2)).replace(".",","):"";
  $("w-tipo").value=(w&&w.tipo)||"Online";$("w-link").value=wDraft.url;$("w-preso").checked=!!(w&&w.preso);
  $("w-preso-row").classList.toggle("hidden",!wEdit);$("w-del").classList.toggle("hidden",!wEdit);
  const im=okImg(wDraft.immagine);$("w-img").classList.toggle("hidden",!im);$("w-noimg").classList.toggle("hidden",im);if(im)$("w-img").src=wDraft.immagine;
  $("w-host").textContent=wEdit?(wEdit.chi?"Lista di "+wEdit.chi:""):"Va nella lista di "+wChi;
  $("w-pz").textContent=!wDraft.url&&!wEdit?"":wEdit&&wEdit.prezzoLetto===false&&wEdit.url?"⚠️ Questo sito non mi fa leggere il prezzo, quindi niente avviso se scende"+(wEdit.prezzoMotivo?" ("+wEdit.prezzoMotivo+").":"."):"📉 Con il link controllo il prezzo ogni mattina e vi avviso se scende."+(wEdit&&wEdit.prezzoControllato?" Ultimo controllo: "+new Date(ms(wEdit.prezzoControllato)).toLocaleDateString("it-IT",{day:"numeric",month:"short"})+".":"");
  $("w-st").textContent=stato||"";$("w-prev").classList.remove("hidden");$("w-save").disabled=false;show("ov-wish");
}
function attesa(t){wEdit=null;wDraft=null;$("w-title").textContent="Nuovo desiderio";$("w-prev").classList.add("hidden");$("w-del").classList.add("hidden");$("w-save").disabled=true;$("w-st").textContent=t;show("ov-wish")}
async function chiamaAnteprima(body){
  if(!authRef||!authRef.currentUser)throw new Error("non ancora connesso, riprova tra poco");
  const tok=await authRef.currentUser.getIdToken();
  const r=await fetch(ANTEPRIMA,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.errore||("errore "+r.status));return j;
}
$("wform").addEventListener("submit",async e=>{
  e.preventDefault();let url=$("w-url").value.trim();
  const m=url.match(/https?:\/\/\S+/);if(m)url=m[0];   // dal testo condiviso tiene solo il link
  if(!/^https?:\/\//i.test(url)){toast("Incolla un link che inizia con https://, oppure usa 📷");return}
  attesa("Leggo la pagina del prodotto…");
  try{
    const j=await chiamaAnteprima({url});
    apriWish({url:j.url||url,immagine:j.immagine||"",nome:j.nome,negozio:j.negozio,prezzo:j.prezzo,tipo:j.tipo},
      j.letta?"Ecco cosa ho trovato: controlla e salva.":"Il sito non mi ha fatto leggere tutta la pagina: completa tu quello che manca.");
    $("w-url").value="";
  }catch(err){console.error(err);$("w-st").textContent="Non sono riuscito a leggere il link ("+(err.message||err)+"). Prova con uno screenshot 📷.";}
});
// Da screenshot: legge i dati e ritaglia la foto del prodotto dal riquadro indicato
async function caricaImg(file){const url=URL.createObjectURL(file);try{return await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=url})}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}}
function jpeg(img,sx,sy,sw,sh,max,q){const k=Math.min(1,max/Math.max(sw,sh)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));c.getContext("2d").drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);return c.toDataURL("image/jpeg",q)}
$("w-file").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  attesa("Leggo lo screenshot…");
  try{
    const img=await caricaImg(f),W=img.naturalWidth,H=img.naturalHeight;
    const j=await chiamaAnteprima({image:jpeg(img,0,0,W,H,1600,.82).split(",")[1]});
    let foto="";
    if(j.box){const [y0,x0,y1,x1]=j.box,sx=x0/1000*W,sy=y0/1000*H,sw=(x1-x0)/1000*W,sh=(y1-y0)/1000*H;if(sw>20&&sh>20)foto=jpeg(img,sx,sy,sw,sh,360,.78)}
    apriWish({url:j.url||"",immagine:foto,nome:j.nome,negozio:j.negozio,prezzo:j.prezzo,tipo:j.tipo},"Ecco cosa ho letto dallo screenshot: controlla e salva.");
  }catch(err){console.error(err);$("w-st").textContent="Non sono riuscito a leggere lo screenshot ("+(err.message||err)+").";}
});
$("w-img").addEventListener("error",()=>{$("w-img").classList.add("hidden");$("w-noimg").classList.remove("hidden");if(wDraft)wDraft.immagine=""});
$("wsave").addEventListener("submit",async e=>{
  e.preventDefault();if(!wDraft)return;
  const p=num($("w-prezzo").value);let link=$("w-link").value.trim();if(link&&!/^https?:\/\//i.test(link))link="https://"+link;
  const d={nome:$("w-nome").value.trim()||"Senza nome",negozio:$("w-neg").value.trim(),tipo:$("w-tipo").value,prezzo:p>0?p:null,url:link,immagine:wDraft.immagine||""};
  if(wEdit){d.preso=$("w-preso").checked;if(Math.abs((d.prezzo||0)-(+wEdit.prezzo||0))>0.004)d.prezzoPrima=deleteField();if(link!==(wEdit.url||"")){d.prezzoLetto=deleteField();d.prezzoMotivo=deleteField()}if(await save(()=>updateDoc(doc(sub("wishlist"),wEdit.id),d))){show(null);toast("Desiderio aggiornato")}}
  else if(await save(()=>addDoc(sub("wishlist"),{...d,chi:wChi,preso:false,aggiunto:Timestamp.now(),aggiuntoDa:me||""}))){show(null);toast("Aggiunto ai desideri di "+wChi)}
});
$("w-del").addEventListener("click",()=>{
  const w=wEdit;if(!w)return;const {id,...raw}=w;
  save(()=>deleteDoc(doc(sub("wishlist"),id)));show(null);
  toast("Desiderio eliminato",{label:"Annulla",fn:()=>save(()=>setDoc(doc(sub("wishlist"),id),raw))});
});

/* ---------- Tastiera: le finestre restano sopra la tastiera ---------- */
if(window.visualViewport){const vv=visualViewport;const kb=()=>{const h=Math.max(0,innerHeight-vv.height-vv.offsetTop);document.documentElement.style.setProperty("--kb",h+"px");document.querySelectorAll(".ov").forEach(o=>o.classList.toggle("kb",h>80))};vv.addEventListener("resize",kb);vv.addEventListener("scroll",kb)}

/* ---------- Avvio ---------- */
renderChips();renderMe();renderImp();go("lista");render();
if(!me)show("ov-who");

if(!firebaseConfig||!firebaseConfig.apiKey||firebaseConfig.apiKey.startsWith("INCOLLA")){
  setSync("Manca la configurazione Firebase");loaded=true;render();
}else{
  const app=fbApp=initializeApp(firebaseConfig);
  const db=fdb=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
  const auth=authRef=getAuth(app);
  const t=setTimeout(()=>setSync(loaded?"Offline: mostro l'ultima copia salvata":"Non riesco a raggiungere la lista…"),10000);
  onAuthStateChanged(auth,u=>{
    if(!u||col)return;
    col=collection(db,"liste",LISTA_ID,"articoli");
    onSnapshot(sub("wishlist"),s=>{wish=s.docs.map(d=>({id:d.id,...d.data()}));if(tab==="wish")renderWish();renderWishCounts()},()=>{});
    onSnapshot(impRef(),s=>{const d=(s.data&&s.data())||{};imp={budget:+d.budget||0,percorsi:d.percorsi||{},avvisoBudget:d.avvisoBudget||""};renderImp();render()},()=>{});
    onSnapshot(spesaRef(),s=>{const d=s.data&&s.data();spesa=d?{chi:d.chi,dove:d.dove,t:ms(d.da)||Date.now()}:null;renderSpesa()},()=>{});
    onSnapshot(sub("dispositivi"),s=>{devices=s.docs.map(d=>({id:d.id,persona:d.data().persona}));refreshNotif()},()=>{});
    onSnapshot(col,{includeMetadataChanges:true},s=>{
      items=s.docs.map(fromDoc);loaded=true;
      if(!s.metadata.fromCache){clearTimeout(t);setSync("● Sincronizzata")}else if(!navigator.onLine)setSync("Offline: le modifiche partiranno appena torni online");
      render();
    },err=>{clearTimeout(t);loaded=true;console.error(err);setSync(err.code==="permission-denied"?"Accesso negato: controlla le regole Firestore":"Sincronizzazione interrotta: riapri l'app");render()});
  });
  signInAnonymously(auth).catch(e=>{console.error(e);setSync(e.code==="auth/operation-not-allowed"?"Attiva l'accesso anonimo in Firebase":"Accesso non riuscito: riapri l'app")});
}

if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
