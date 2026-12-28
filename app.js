import { firebaseConfig } from "./config.js";
const V = "https://www.gstatic.com/firebasejs/13.5.1";
const $ = id => document.getElementById(id);

if (firebaseConfig.apiKey === "INCOLLA_QUI") {
  $("avviso").textContent = "Manca la configurazione: incolla i dati di Firebase nel file config.js.";
  throw new Error("config mancante");
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

const { initializeApp } = await import(`${V}/firebase-app.js`);
const A = await import(`${V}/firebase-auth.js`);
const F = await import(`${V}/firebase-firestore.js`);

const app = initializeApp(firebaseConfig);
const auth = A.getAuth(app);
const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });

let utente, ferma, giorni = {}, allineato = false, aperto;
let mese = new Date(); mese.setDate(1);

const FASCE = [["m", "Mattina"], ["p", "Pomeriggio"], ["s", "Sera"]];
const COLORI = [["", "Nessuno"], ["#ff8000", "Arancione"], ["#800080", "Viola"], ["#3465a4", "Blu"], ["#2a6099", "Blu intenso"], ["#355269", "Petrolio"], ["#00a933", "Verde"], ["#ff0000", "Rosso"], ["#ffbf00", "Ambra"], ["#ffff00", "Giallo"], ["#000000", "Nero"]];
const scritta = c => c === "#ffff00" || c === "#ffbf00" || !c ? "#000" : "#fff";
const colora = (el, c) => { el.style.background = c || ""; el.style.color = c ? scritta(c) : ""; };
const nome = t => t.toUpperCase().replace(/^[\d:./\s]+/, "").replace(/\s*\?$/, "");
// vecchio formato (solo testo): finisce nella mattina
const leggi = g => g?.testo ? { m: g.testo.split("\n").map(t => ({ t, c: "" })) } : g || {};

// colore già usato per lo stesso nome (es. "20:30 FAMA" -> arancione)
function coloreNoto(t) {
  const n = nome(t);
  if (!n) return "";
  for (const g of Object.values(giorni).reverse())
    for (const [f] of FASCE)
      for (const r of leggi(g)[f] || [])
        if (r.c && nome(r.t) === n) return r.c;
  return "";
}

function nuovaRiga(riga = { t: "", c: "" }) {
  const div = document.createElement("div"), t = document.createElement("input"), c = document.createElement("select");
  div.className = "riga";
  t.value = riga.t;
  t.placeholder = "es. 21:00 PROVE";
  t.setAttribute("aria-label", "Impegno");
  c.setAttribute("aria-label", "Colore");
  c.append(...COLORI.map(([v, n]) => new Option(n, v)));
  c.value = riga.c || "";
  colora(c, c.value);
  let scelto = false, prima = nome(riga.t);
  c.onchange = () => { scelto = true; colora(c, c.value); };
  t.onchange = () => {
    if (!scelto && nome(t.value) !== prima) { c.value = coloreNoto(t.value); colora(c, c.value); }
    prima = nome(t.value);
  };
  div.append(t, c);
  return div;
}

function apri(k, d) {
  aperto = k;
  $("data").textContent = d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const g = leggi(giorni[k]);
  $("fasce").replaceChildren(...FASCE.map(([f, titolo]) => {
    const box = document.createElement("fieldset"), l = document.createElement("legend"), piu = document.createElement("button");
    box.className = f;
    box.dataset.f = f;
    l.textContent = titolo;
    piu.type = "button";
    piu.textContent = "+ riga";
    piu.onclick = () => { const r = nuovaRiga(); piu.before(r); r.firstChild.focus(); };
    const righe = g[f] || [];
    box.append(l, ...Array.from({ length: Math.max(3, righe.length) }, (_, i) => nuovaRiga(righe[i])), piu);
    return box;
  }));
  $("editor").returnValue = "";
  $("editor").showModal();
}

const chiave = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const rif = k => F.doc(db, "users", utente.uid, "days", k);
const errore = e => { $("stato").textContent = e.code === "permission-denied" ? "Accesso negato" : "Errore: " + (e.code || e.message); };

$("entra").onclick = () => A.signInWithPopup(auth, new A.GoogleAuthProvider())
  .catch(e => $("avviso").textContent = "Accesso non riuscito (" + e.code + ")");

A.onAuthStateChanged(auth, u => {
  utente = u;
  ferma?.();
  giorni = {}; allineato = false;
  $("app").hidden = !u;
  $("accesso").hidden = !!u;
  $("entra").hidden = !!u;
  if (!u) return;
  disegna();
  ferma = F.onSnapshot(F.collection(db, "users", u.uid, "days"), { includeMetadataChanges: true }, s => {
    giorni = {};
    s.forEach(d => giorni[d.id] = d.data());
    if (!s.metadata.fromCache) allineato = true;
    $("stato").textContent = s.metadata.hasPendingWrites ? "Da sincronizzare…" : s.metadata.fromCache ? "Offline" : "Sincronizzato";
    disegna();
  }, errore);
});

function disegna() {
  $("titolo").textContent = mese.toLocaleDateString("it-IT", { month: "long", year: "numeric" }).replace(/^./, c => c.toUpperCase());
  const y = mese.getFullYear(), m = mese.getMonth();
  const vuote = (mese.getDay() + 6) % 7;
  const totale = Math.ceil((vuote + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  const oggi = chiave(new Date());
  $("griglia").replaceChildren(...Array.from({ length: totale }, (_, i) => {
    const d = new Date(y, m, i - vuote + 1), k = chiave(d);
    const c = document.createElement("button");
    c.className = "giorno" + (k < oggi ? " passato" : "") + (k === oggi ? " oggi" : "");
    // come nel documento: le caselle degli altri mesi restano vuote
    if (d.getMonth() !== m) { c.className = "giorno fuori"; c.disabled = true; c.append(...FASCE.map(() => Object.assign(document.createElement("span"), { className: "banda" }))); return c; }
    const n = document.createElement("b");
    n.textContent = d.getDate();
    c.append(n, ...FASCE.map(([f, titolo]) => {
      const banda = document.createElement("span");
      banda.className = "banda " + f;
      banda.title = titolo;
      banda.append(...(leggi(giorni[k])[f] || []).map(r => {
        const riga = document.createElement("span"), voce = document.createElement("span");
        voce.textContent = r.t || "\u00a0"; // una riga vuota occupa comunque il suo spazio
        colora(voce, r.c);
        riga.append(voce);
        return riga;
      }));
      return banda;
    }));
    c.onclick = () => apri(k, d);
    return c;
  }));
}

$("editor").onclose = () => {
  if ($("editor").returnValue !== "salva") return;
  const dati = {};
  for (const box of $("fasce").children)
    dati[box.dataset.f] = [...box.querySelectorAll(".riga")]
      .map(r => { const t = r.children[0].value.trim(); return { t, c: t ? r.children[1].value : "" }; });
  // si tolgono solo le righe vuote in fondo: quelle in mezzo mantengono la posizione
  for (const righe of Object.values(dati))
    while (righe.length && !righe.at(-1).t) righe.pop();
  // senza await: offline la promessa si chiude solo al ritorno della rete
  (FASCE.some(([f]) => dati[f].length) ? F.setDoc(rif(aperto), dati) : F.deleteDoc(rif(aperto))).catch(errore);
};

const sposta = n => { mese = new Date(mese.getFullYear(), mese.getMonth() + n, 1); disegna(); };
$("prima").onclick = () => sposta(-1);
$("dopo").onclick = () => sposta(1);
$("oggi").onclick = () => { mese = new Date(); mese.setDate(1); disegna(); };

$("importa").onchange = async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!allineato) return alert("Aspetta la scritta «Sincronizzato» e riprova.");
  try {
    const nuovi = Object.entries(JSON.parse(await file.text()).days)
      .filter(([k, t]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && t && FASCE.some(([f]) => Array.isArray(t[f])) && (!giorni[k] || giorni[k].testo));
    for (let i = 0; i < nuovi.length; i += 400) {
      const b = F.writeBatch(db);
      nuovi.slice(i, i + 400).forEach(([k, g]) => b.set(rif(k), g));
      await b.commit();
    }
    alert(`Importati ${nuovi.length} giorni. Quelli già compilati non sono stati toccati.`);
  } catch (err) { alert("Importazione non riuscita: " + err.message); }
};

$("esporta").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ days: giorni }, null, 1)], { type: "application/json" }));
  a.download = `calendario-${chiave(new Date())}.json`;
  a.click();
};

// grandezza del testo, ricordata separatamente su ogni dispositivo
let scala = 1;
try { scala = Number(localStorage.getItem("scala")) || 1; } catch {}
function ridimensiona(passo) {
  scala = Math.min(1.6, Math.max(0.7, Math.round((scala + passo) * 10) / 10));
  document.documentElement.style.setProperty("--scala", scala);
  try { localStorage.setItem("scala", scala); } catch {}
}
ridimensiona(0);
$("piccolo").onclick = () => ridimensiona(-0.1);
$("grande").onclick = () => ridimensiona(0.1);

$("stampa").onclick = () => { $("menu").open = false; print(); };

$("esci").onclick = async () => {
  if (!navigator.onLine) return alert("Per uscire serve la connessione.");
  await F.waitForPendingWrites(db);
  ferma?.();
  await A.signOut(auth);
  await F.terminate(db);
  await F.clearIndexedDbPersistence(db).catch(() => {});  // cancella la copia locale
  location.reload();
};
