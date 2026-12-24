'use strict';
/* =====================================================================
   AYABRIQ — application de gestion de l'usine (flotte + production)
   Données : Supabase (sécurité par rôle côté serveur, RLS)
   Hors ligne : cache IndexedDB + file d'attente des saisies
   ===================================================================== */
const SUPA_URL = 'https://xcisrmaawbmpeugdznwo.supabase.co';
const SUPA_KEY = 'sb_publishable_TlmP9Lm6JTJ5Xyukcc9FoA_SJXl1oqp';
const DOMAINE = 'ayabriq.app';
const VERSION = '2.0.0';

const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, {auth: {persistSession: true, autoRefreshToken: true, storageKey: 'ayabriq-auth'}});

/* ---------- outils ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const isoDate = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoDate(new Date());
const dmy = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
const hm = s => { if (!s) return ''; const d = new Date(s); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const fmt = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString('fr-FR', {minimumFractionDigits: d, maximumFractionDigits: d});
const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : null; };
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const moisLbl = m => MOIS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); };
let garde = 0; // laisse le message de confirmation visible quand la saisie part au serveur
function say(el, t, ok) { const m = $(el); if (!m) return; m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); if (ok) garde = Date.now() + 4000; if (ok) setTimeout(() => { if (m.textContent === t) m.textContent = ''; }, 5000); }

/* ---------- rôles ---------- */
const ROLES = {
  admin: {l: 'Administrateur', tabs: ['accueil', 'production', 'lots', 'machines', 'demandes', 'stock', 'livraisons', 'commandes', 'clients', 'magasin', 'flotte', 'gazoil', 'frais', 'atelier', 'pneus', 'echeances', 'parc', 'rapports', 'couts', 'journal', 'reglages', 'comptes', 'sauvegarde']},
  patron: {l: 'Patron', tabs: ['accueil', 'production', 'lots', 'machines', 'stock', 'livraisons', 'commandes', 'magasin', 'flotte', 'gazoil', 'frais', 'atelier', 'pneus', 'echeances', 'parc', 'rapports', 'couts', 'journal'], ro: true},
  bureau: {l: 'Bureau', tabs: ['accueil', 'stock', 'livraisons', 'commandes', 'clients', 'magasin', 'flotte', 'gazoil', 'frais', 'atelier', 'pneus', 'echeances', 'parc', 'production', 'lots', 'machines', 'rapports', 'couts', 'journal', 'reglages']},
  chef_production: {l: 'Chef de production', tabs: ['accueil', 'production', 'lots', 'machines', 'demandes', 'stock', 'livraisons', 'rapports', 'reglages']},
  chef_equipe: {l: "Chef d'équipe", tabs: ['production', 'machines', 'demandes']},
  pompiste: {l: 'Pompiste', tabs: ['gazoil', 'parc']},
  magasinier: {l: 'Magasinier', tabs: ['magasin', 'machines', 'atelier', 'pneus', 'parc']}
};
const TABN = {accueil: 'Tableau de bord', flotte: 'Flotte', atelier: 'Atelier', pneus: 'Pneus', echeances: 'Échéances', production: 'Production', machines: 'Machines', demandes: 'Demandes de pièces', magasin: 'Magasin', gazoil: 'Gazoil', parc: 'Parc', reglages: 'Réglages', comptes: 'Comptes', lots: 'Lots', stock: 'Stocks', livraisons: 'Livraisons', commandes: 'Commandes', clients: 'Clients', frais: 'Dépenses', rapports: 'Rapports', couts: 'Coûts', journal: 'Historique', sauvegarde: 'Sauvegarde'};
const GROUPES = [['Accueil', ['accueil']], ['Usine', ['production', 'lots', 'machines', 'demandes']], ['Ventes', ['stock', 'livraisons', 'commandes', 'clients']], ['Magasin', ['magasin']], ['Flotte', ['flotte', 'gazoil', 'frais', 'atelier', 'pneus', 'echeances', 'parc']], ['Gestion', ['rapports', 'couts', 'journal', 'reglages', 'comptes', 'sauvegarde']]];
const PROD_LIRE = ['admin', 'bureau', 'patron', 'chef_production', 'chef_equipe'];
// tables lues selon le rôle (doit suivre les règles du serveur)
const LIRE = {
  reglages: Object.keys(ROLES),
  chauffeurs: ['admin', 'bureau', 'patron', 'pompiste', 'magasinier', 'chef_production'],
  vehicules: ['admin', 'bureau', 'patron', 'pompiste', 'magasinier', 'chef_production'],
  pleins: ['admin', 'bureau', 'patron', 'pompiste'],
  cuve_mouvements: ['admin', 'bureau', 'patron', 'pompiste'],
  pannes: ['admin', 'bureau', 'patron', 'magasinier'],
  pneus: ['admin', 'bureau', 'patron', 'magasinier'],
  documents: ['admin', 'bureau', 'patron'],
  produits: PROD_LIRE, equipes: [...PROD_LIRE, 'magasinier'], fours: PROD_LIRE,
  machines: [...PROD_LIRE, 'magasinier'],
  prod_argile: PROD_LIRE, prod_faconnage: PROD_LIRE, prod_sechage: PROD_LIRE, prod_cuisson: PROD_LIRE,
  prod_energie: PROD_LIRE, prod_arrets: [...PROD_LIRE, 'magasinier'],
  prod_stock: ['admin', 'bureau', 'patron', 'chef_production'],
  prod_controles: PROD_LIRE,
  clients: ['admin', 'bureau', 'patron', 'chef_production'], commandes: ['admin', 'bureau', 'patron', 'chef_production'],
  livraisons: ['admin', 'bureau', 'patron', 'chef_production', 'pompiste'],
  frais: ['admin', 'bureau', 'patron'], couts: ['admin', 'bureau', 'patron'],
  pieces: ['admin', 'bureau', 'patron', 'magasinier', 'chef_production', 'chef_equipe'],
  machine_pieces: ['admin', 'bureau', 'patron', 'magasinier', 'chef_production', 'chef_equipe'],
  stock_mouvements: ['admin', 'bureau', 'patron', 'magasinier'],
  demandes_pieces: ['admin', 'bureau', 'patron', 'magasinier', 'chef_production', 'chef_equipe']
};
const ECRIRE = {
  reglages: ['admin', 'bureau', 'chef_production'],
  chauffeurs: ['admin', 'bureau'], vehicules: ['admin', 'bureau'],
  pleins: ['admin', 'bureau', 'pompiste'], cuve_mouvements: ['admin', 'bureau', 'pompiste'],
  pannes: ['admin', 'bureau', 'magasinier'], pneus: ['admin', 'bureau', 'magasinier'], documents: ['admin', 'bureau'],
  produits: ['admin', 'chef_production'], equipes: ['admin', 'chef_production'], fours: ['admin', 'chef_production'], machines: ['admin', 'chef_production'],
  prod_argile: ['admin', 'chef_production', 'chef_equipe'], prod_faconnage: ['admin', 'chef_production', 'chef_equipe'],
  prod_sechage: ['admin', 'chef_production', 'chef_equipe'], prod_cuisson: ['admin', 'chef_production', 'chef_equipe'],
  prod_energie: ['admin', 'chef_production', 'chef_equipe'], prod_arrets: ['admin', 'chef_production', 'chef_equipe'],
  prod_stock: ['admin', 'chef_production'], prod_controles: ['admin', 'chef_production', 'chef_equipe'],
  clients: ['admin', 'bureau'], commandes: ['admin', 'bureau'], livraisons: ['admin', 'bureau', 'chef_production'], frais: ['admin', 'bureau'], couts: ['admin', 'bureau'],
  pieces: ['admin', 'bureau', 'magasinier'], stock_mouvements: ['admin', 'bureau', 'magasinier'],
  machine_pieces: ['admin', 'magasinier', 'chef_production'],
  demandes_pieces: ['admin', 'chef_production', 'chef_equipe']
};
// limitées aux 400 derniers jours ; tout ce qui sert à un stock ou à un historique est chargé en entier
const DATEES = ['prod_argile', 'prod_faconnage', 'prod_controles', 'demandes_pieces'];
const peutLire = t => (LIRE[t] || []).includes(S.role);
const peutEcrire = t => (ECRIRE[t] || []).includes(S.role);

/* ---------- état ---------- */
const S = {user: null, profil: null, role: null, d: {}, ops: [], echecs: [], tab: null, prodTab: 'faconnage', prodDate: today(), synchro: null};

/* ---------- stockage local (IndexedDB) ---------- */
const KV = {
  db: null,
  open() { return this.db || (this.db = new Promise((ok, ko) => { const r = indexedDB.open('ayabriq', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); })); },
  async get(k) { const db = await this.open(); return new Promise(ok => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); }); },
  async set(k, v) { const db = await this.open(); return new Promise(ok => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => ok(); }); },
  async clear() { const db = await this.open(); return new Promise(ok => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').clear(); tx.oncomplete = () => ok(); tx.onerror = () => ok(); }); }
};

/* ---------- données vues (serveur + saisies en attente) ---------- */
let VC = {};
function rows(t) {
  if (VC[t]) return VC[t];
  const m = new Map((S.d[t] || []).map(r => [r.id, r]));
  for (const o of S.ops) {
    if (o.t !== t) continue;
    if (o.op === 'insert') m.set(o.row.id, {saisi_le: new Date(o.le).toISOString(), saisi_par: S.user?.id, ...o.row, _attente: 1});
    else if (o.op === 'delete') m.delete(o.id);
    else if (m.has(o.id)) m.set(o.id, {...m.get(o.id), ...o.patch, _attente: 1});
  }
  return VC[t] = [...m.values()].filter(r => !r.supprime);
}
const byId = (t, id) => rows(t).find(r => r.id === id);
const actifs = t => rows(t).filter(r => r.actif !== false).sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0) || String(a.nom || a.code || a.matricule || '').localeCompare(String(b.nom || b.code || b.matricule || ''), 'fr', {numeric: true}));
const reglage = k => (S.d.reglages || []).find(r => r.cle === k)?.valeur || {};
const produitNom = id => { const p = byId('produits', id); return p ? p.code + ' · ' + p.dimensions : '?'; };
const nomDe = (t, id, champ = 'nom') => byId(t, id)?.[champ] || '';

/* ---------- écriture : locale d'abord, envoi ensuite ---------- */
async function ajouter(t, row) {
  row = {id: uuid(), ...row};
  S.ops.push({op: 'insert', t, row: {...row}, le: Date.now()});
  await apresEcriture();
  return row;
}
async function modifier(t, id, patch) {
  S.ops.push({op: 'update', t, id, patch, le: Date.now()});
  await apresEcriture();
}
async function effacer(t, id) {
  const qi = S.ops.findIndex(o => o.op === 'insert' && o.row.id === id);
  if (qi >= 0) S.ops.splice(qi, 1); else S.ops.push({op: 'delete', t, id, le: Date.now()});
  await apresEcriture();
}
async function apresEcriture() { VC = {}; await KV.set('ops', S.ops); render(); flush(); }
const estReseau = e => !e || !e.code || /fetch|network|timeout|Load failed/i.test(e.message || '');
let flushing = false;
async function flush() {
  if (flushing || !navigator.onLine || !S.user) return;
  flushing = true;
  try {
    while (S.ops.length) {
      const o = S.ops[0];
      let r;
      try {
        r = o.op === 'insert' ? await sb.from(o.t).insert(o.row) : o.op === 'delete' ? await sb.from(o.t).delete().eq('id', o.id) : await sb.from(o.t).update(o.patch).eq('id', o.id);
      } catch (e) { r = {error: {message: String(e?.message || e)}}; }
      if (r.error) {
        if (o.op === 'insert' && r.error.code === '23505' && /pkey/.test(r.error.message || '')) { /* déjà envoyé */ }
        else if (estReseau(r.error)) break;
        else { S.echecs.push({...o, err: r.error.message}); await KV.set('echecs', S.echecs); }
      } else {
        // reflète tout de suite dans les données serveur
        const arr = S.d[o.t] || (S.d[o.t] = []);
        if (o.op === 'insert') { if (!arr.some(x => x.id === o.row.id)) arr.push({...o.row, saisi_par: S.user.id, saisi_le: new Date().toISOString()}); }
        else if (o.op === 'delete') { const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr.splice(i, 1); }
        else { const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr[i] = {...arr[i], ...o.patch}; }
        if (o.t === 'demandes_pieces' && o.op === 'update') aRecharger = true;
      }
      S.ops.shift();
      await KV.set('ops', S.ops);
    }
  } finally { flushing = false; VC = {}; await KV.set('cache', S.d); netUI(); render(); if (aRecharger) { aRecharger = false; setTimeout(() => synchroniser(), 500); } }
}
let aRecharger = false;

/* ---------- chargement depuis le serveur ---------- */
async function tirer(t, depuis) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    let q = sb.from(t).select('*');
    if (depuis) q = q.gte('maj_le', depuis);
    if (DATEES.includes(t)) q = q.gte('date', daysAgo(400));
    const {data, error} = await q.order(t === 'reglages' ? 'cle' : 'id').range(i, i + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
// repère : dernière ligne reçue moins 2 minutes (une saisie peut arriver au serveur avec un léger retard)
const repere = L => { let m = ''; for (const r of L) if (r.maj_le > m) m = r.maj_le; return m ? new Date(new Date(m) - 12e4).toISOString() : null; };
let pulling = false;
async function synchroniser(complet) {
  if (pulling || !navigator.onLine || !S.user) return;
  pulling = true;
  let change = false;
  try {
    await flush();
    // une fois par jour (ou changement de rôle), tout est relu ; sinon seulement ce qui a changé
    const cle = today() + '|' + S.role + '|' + VERSION, tout = complet === true || S.complet !== cle, d = {};
    let ok = true;
    for (const t of Object.keys(LIRE)) if (peutLire(t)) {
      const cleL = t === 'reglages' ? 'cle' : 'id', avant = S.d[t] || [], dep = !tout && S.d[t] ? repere(avant) : null;
      try {
        const L = await tirer(t, dep);
        if (dep) { const m = new Map(avant.map(r => [r[cleL], r])); for (const r of L) { if (m.get(r[cleL])?.maj_le !== r.maj_le) change = true; m.set(r[cleL], r); } d[t] = [...m.values()]; }
        else { d[t] = L; if (L.length || avant.length) change = true; }
      } catch (e) { if (estReseau(e)) throw e; console.warn(t, e); d[t] = avant; ok = false; }
    }
    S.d = d; VC = {}; S.synchro = new Date().toISOString();
    if (tout && ok) { S.complet = cle; await KV.set('complet', cle); }
    if (change || tout) await KV.set('cache', S.d);
    await KV.set('synchro', S.synchro);
  } catch (e) { if (!estReseau(e)) console.warn(e); }
  finally { pulling = false; netUI(); render(); }
}

/* ---------- connexion ---------- */
const versEmail = s => { s = String(s || '').trim().toLowerCase(); return s.includes('@') ? s : s + '@' + DOMAINE; };
async function chargerProfil() {
  if (navigator.onLine) {
    const {data, error} = await sb.from('profils').select('*').eq('id', S.user.id).maybeSingle();
    if (!error) { S.profil = data; await KV.set('profil', data); }
    else S.profil = await KV.get('profil');
  } else S.profil = await KV.get('profil');
  if (S.profil && S.profil.id !== S.user.id) S.profil = null;
  S.role = S.profil?.actif ? S.profil.role : null;
}
async function demarrer(user) {
  S.user = user;
  const ancien = await KV.get('user');
  if (ancien && ancien !== user.id) await KV.clear(); // autre personne sur cet appareil
  await KV.set('user', user.id);
  S.d = (await KV.get('cache')) || {}; S.ops = (await KV.get('ops')) || []; S.echecs = (await KV.get('echecs')) || []; S.synchro = await KV.get('synchro'); S.complet = await KV.get('complet');
  await chargerProfil();
  if (!S.role) { await sb.auth.signOut().catch(() => {}); montrerLogin("Ce compte n'a pas accès à l'application (bloqué ou sans rôle). Contacte l'administrateur."); return; }
  $('#login').hidden = true; $('#hdr').hidden = false;
  $('#who').textContent = S.profil.nom + ' · ' + ROLES[S.role].l;
  
  VC = {}; route(); netUI();
  synchroniser();
}
function montrerLogin(m) {
  S.user = null; S.role = null;
  $('#hdr').hidden = true; $('#main').innerHTML = ''; $('#login').hidden = false;
  if (m) say('#loginMsg', m);
}
$('#loginF').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button');
  if (!navigator.onLine) return say('#loginMsg', "Il faut internet pour la première connexion sur cet appareil.");
  b.disabled = true; say('#loginMsg', 'Connexion…', 1);
  const {data, error} = await sb.auth.signInWithPassword({email: versEmail(f.ident.value), password: f.mdp.value});
  b.disabled = false;
  if (error) return say('#loginMsg', /invalid/i.test(error.message) ? 'Identifiant ou mot de passe incorrect.' : /banned/i.test(error.message) ? 'Ce compte est bloqué.' : 'Erreur : ' + error.message);
  f.mdp.value = '';
  say('#loginMsg', '', 1);
  demarrer(data.user);
});
async function deconnecter() {
  if (S.ops.length && !confirm(`${S.ops.length} saisie(s) ne sont pas encore envoyées. Si tu te déconnectes maintenant, elles seront perdues. Continuer ?`)) return;
  await sb.auth.signOut().catch(() => {});
  await KV.clear();
  S.d = {}; S.ops = []; VC = {};
  montrerLogin('Déconnecté.');
}

/* ---------- navigation ---------- */
function route() {
  if (!S.role) return;
  const tabs = ROLES[S.role].tabs;
  let t = location.hash.slice(1);
  if (!tabs.includes(t)) t = tabs[0];
  S.tab = t;
  dessinerMenu(tabs, t);
  render(true);
}
const GR = {}; // dernier onglet ouvert dans chaque groupe
function dessinerMenu(tabs, t) {
  const lien = (x, l, on) => `<a href="#${x}"${on ? ' aria-current="page"' : ''}>${esc(l)}</a>`;
  let h;
  if (tabs.length <= 5) h = `<div class="sub">${tabs.map(x => lien(x, TABN[x], x === t)).join('')}</div>`;
  else {
    const G = GROUPES.map(([n, L]) => [n, L.filter(x => tabs.includes(x))]).filter(g => g[1].length), g = G.find(x => x[1].includes(t));
    GR[g[0]] = t;
    h = `<div class="grp">${G.map(([n, L]) => lien(L.includes(GR[n]) ? GR[n] : L[0], n, n === g[0])).join('')}</div>${g[1].length > 1 ? `<div class="sub">${g[1].map(x => lien(x, TABN[x], x === t)).join('')}</div>` : ''}`;
  }
  const nav = $('#nav'); nav.innerHTML = h; nav.classList.toggle('groupes', tabs.length > 5); document.body.classList.toggle('bas', tabs.length > 5);
  for (const c of nav.querySelectorAll('[aria-current]')) { const p = c.parentElement; p.scrollLeft = c.offsetLeft - p.offsetLeft - (p.clientWidth - c.offsetWidth) / 2; }
}
addEventListener('hashchange', route);

/* ---------- réseau ---------- */
function netUI() {
  const b = $('#net'); if (!b) return;
  const off = !navigator.onLine, n = S.ops.length, ech = S.echecs.length;
  b.hidden = !off && !n && !ech;
  b.className = 'tag ' + (ech ? 'r' : off ? 'r' : 'o');
  b.textContent = ech ? `${ech} saisie(s) refusée(s)` : off ? `Hors ligne${n ? ' · ' + n + ' en attente' : ''}` : `${n} en attente d'envoi`;
}
addEventListener('online', () => { netUI(); synchroniser(); });
addEventListener('offline', netUI);
setInterval(() => { flush(); }, 30000);
setInterval(() => { if (document.visibilityState === 'visible') synchroniser(); }, 120000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') synchroniser(); });
$('#net').addEventListener('click', () => { if (S.echecs.length) montrerEchecs(); });

/* ---------- rendu ---------- */
let rq = 0, forcer = false;
function render(f) { VC = {}; if (f) forcer = true; if (rq) return; rq = requestAnimationFrame(() => { rq = 0; dessiner(); }); }
function dessiner() {
  if (!S.role) return;
  const main = $('#main');
  // ne pas redessiner pendant une saisie (sauf changement d'onglet)
  if (!forcer && (Date.now() < garde || (main.contains(document.activeElement) && document.activeElement.matches('input,select,textarea')) || $('#dF')?.machine_id.value || $('#pF')?.machine_id?.value)) { majListes(); return; }
  forcer = false;
  const vue = VUES[S.tab];
  main.innerHTML = (S.tab !== 'accueil' && S.tab === ROLES[S.role].tabs[0] ? carteATraiter() : '') + (vue ? vue.html() : '');
  vue?.lier?.();
  majListes();
}
function majListes() { const v = VUES[S.tab]; v?.listes?.(); etiquettes(); }
function etiquettes() { for (const c of $$('table.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }
const opts = (arr, val, lbl, vide = '— Choisir —') => (vide !== null ? `<option value="">${esc(vide)}</option>` : '') + arr.map(x => `<option value="${esc(val(x))}">${esc(lbl(x))}</option>`).join('');
const kpi = (c, t, v, i) => `<div class="kpi ${c}"><small>${esc(t)}</small><b>${esc(v)}</b>${i ? `<i>${esc(i)}</i>` : ''}</div>`;
const peutSuppr = (t, r) => S.role === 'admin' || (['bureau', 'chef_production'].includes(S.role) && peutEcrire(t)) || (peutEcrire(t) && r.saisi_par === S.user.id) || (r._attente && peutEcrire(t));
const btnSuppr = (t, r) => peutSuppr(t, r) ? `<button class="btn2 mini" type="button" data-suppr="${esc(t)}" data-id="${esc(r.id)}">Supprimer</button>` : '';
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-suppr]'); if (!b) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirmer ?'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Supprimer'; }, 3500); return; }
  const t = b.dataset.suppr, id = b.dataset.id;
  const qi = S.ops.findIndex(o => o.op === 'insert' && o.row.id === id);
  if (qi >= 0) { S.ops.splice(qi, 1); await apresEcriture(); return; }
  await modifier(t, id, {supprime: true});
});

/* =====================================================================
   CALCULS PRODUCTION
   ===================================================================== */
function sommer(t, filtre, champ = 'quantite') { return rows(t).filter(filtre).reduce((a, r) => a + (num(r[champ]) || 0), 0); }
// stock par produit et par qualité : défournement + inventaires − sorties − bons chargés + retours
function stockDetail() {
  const ev = [], s = {};
  for (const r of rows('prod_cuisson')) if (r.mouvement === 'defournement') {
    const de = r.declassees || 0;
    ev.push({d: r.date, at: r.saisi_le || '', p: r.produit_id, ql: 'conforme', k: 'in', q: (r.quantite || 0) - (r.casse || 0) - de});
    if (de) ev.push({d: r.date, at: r.saisi_le || '', p: r.produit_id, ql: 'declasse', k: 'in', q: de});
  }
  for (const r of rows('prod_stock')) ev.push({d: r.date, at: r.saisi_le || '', p: r.produit_id, ql: r.qualite || 'conforme', k: r.mouvement, q: r.quantite || 0});
  for (const b of rows('livraisons')) if (['charge', 'livre'].includes(b.statut)) for (const l of b.lignes || []) ev.push({d: b.date, at: b.charge_le || b.saisi_le || '', p: l.produit_id, ql: l.qualite || 'conforme', k: 'out', q: (l.q || 0) + (l.casse || 0) - (l.retour || 0)});
  ev.sort((a, b) => a.d.localeCompare(b.d) || String(a.at).localeCompare(String(b.at)));
  for (const e of ev) { const x = s[e.p] ??= {conforme: 0, declasse: 0}; if (e.k === 'in') x[e.ql] += e.q; else if (e.k === 'inventaire') x[e.ql] = e.q; else x[e.ql] -= e.q; }
  return s;
}
function stockFinis() { const o = {}; for (const [p, x] of Object.entries(stockDetail())) o[p] = x.conforme + x.declasse; return o; }
function enCours() {
  const sech = {}, four = {};
  for (const r of rows('prod_sechage')) { sech[r.produit_id] = (sech[r.produit_id] || 0) + (r.mouvement === 'entree' ? (r.quantite || 0) - (r.casse || 0) : -(r.quantite || 0) - (r.casse || 0)); }
  for (const r of rows('prod_cuisson')) { four[r.produit_id] = (four[r.produit_id] || 0) + (r.mouvement === 'enfournement' ? (r.quantite || 0) : -(r.quantite || 0)); }
  return {sech, four};
}
// pref : '2026-12', '2026-12-24' ou une fonction de filtre
function statsPeriode(pref) {
  const f = typeof pref === 'function' ? pref : r => r.date.startsWith(pref);
  const fac = sommer('prod_faconnage', f), facC = sommer('prod_faconnage', f, 'casse');
  const sechC = sommer('prod_sechage', f, 'casse');
  const enf = sommer('prod_cuisson', r => f(r) && r.mouvement === 'enfournement');
  const def = sommer('prod_cuisson', r => f(r) && r.mouvement === 'defournement');
  const cuiC = sommer('prod_cuisson', r => f(r), 'casse'), dec = sommer('prod_cuisson', f, 'declassees'), sechE = sommer('prod_sechage', r => f(r) && r.mouvement === 'entree'), sechS = sommer('prod_sechage', r => f(r) && r.mouvement === 'sortie');
  const kwh = sommer('prod_energie', r => f(r) && r.combustible === 'electricite' && r.mouvement === 'consommation', 'quantite_kg'), eau = sommer('prod_energie', r => f(r) && r.combustible === 'eau' && r.mouvement === 'consommation', 'quantite_kg');
  const coke = sommer('prod_energie', r => f(r) && r.combustible === 'coke' && r.mouvement === 'consommation', 'quantite_kg');
  const grig = sommer('prod_energie', r => f(r) && r.combustible === 'grignon' && r.mouvement === 'consommation', 'quantite_kg');
  const argT = sommer('prod_argile', f, 'tonnes'), argV = sommer('prod_argile', f, 'voyages');
  let arretMin = 0; const parMachine = {};
  for (const r of rows('prod_arrets')) { if (!f(r)) continue; const fin = r.fin ? new Date(r.fin) : null; const m = fin ? Math.max(0, (fin - new Date(r.debut)) / 60000) : 0; arretMin += m; parMachine[r.machine_id] = (parMachine[r.machine_id] || 0) + m; }
  const casseTot = facC + sechC + cuiC;
  const bonnes = def - cuiC;
  return {dec, sechE, sechS, kwh, eau, conformes: bonnes - dec, fac, facC, sechC, enf, def, cuiC, bonnes, coke, grig, argT, argV, arretMin, parMachine, casseTot, tauxCasse: fac + 0 > 0 ? casseTot / (fac + facC) : null, cokeParMille: bonnes > 0 ? coke / bonnes * 1000 : null};
}
const machineOpts = (vide = '— Choisir —') => `<option value="">${esc(vide)}</option>` + [...new Set(actifs('machines').map(m => m.etape || 'Autre'))].map(e => `<optgroup label="${esc(e)}">${actifs('machines').filter(m => (m.etape || 'Autre') === e).map(m => `<option value="${esc(m.id)}">${esc(m.nom)}</option>`).join('')}</optgroup>`).join('');
const duree = m => m >= 60 ? Math.floor(m / 60) + ' h ' + pad(Math.round(m % 60)) : Math.round(m) + ' min';

/* =====================================================================
   VUES
   ===================================================================== */
const VUES = {};

/* ---------- Tableau de bord ---------- */
VUES.accueil = {
  html() {
    const M = today().slice(0, 7), J = today();
    let h = carteATraiter(true);
    if (peutLire('prod_faconnage')) {
      const m = statsPeriode(M), j = statsPeriode(J), st = stockFinis(), stTot = Object.values(st).reduce((a, b) => a + b, 0);
      h += `<h2 style="margin:4px 0 12px">Production · ${esc(moisLbl(M))}</h2><div class="kpis">
        ${kpi('y', "Façonnées aujourd'hui", fmt(j.fac), 'briques vertes')}
        ${kpi('', 'Façonnées ce mois', fmt(m.fac), 'briques vertes')}
        ${kpi('t', 'Sorties du four (bonnes)', fmt(m.bonnes), 'ce mois')}
        ${kpi(m.tauxCasse != null && m.tauxCasse > .05 ? 'r' : '', 'Taux de casse', m.tauxCasse == null ? '—' : fmt(m.tauxCasse * 100, 1) + ' %', 'toutes étapes, ce mois')}
        ${kpi('', 'Stock produits finis', fmt(stTot), 'briques')}
        ${kpi('', 'Coke / 1000 briques', m.cokeParMille == null ? '—' : fmt(m.cokeParMille, 1) + ' kg', fmt(m.coke / 1000, 1) + ' t ce mois')}
        ${kpi('', 'Grignon séchoir', fmt(m.grig / 1000, 1) + ' t', 'ce mois')}
        ${kpi(m.arretMin > 0 ? 'r' : '', 'Arrêts machines', duree(m.arretMin), 'ce mois')}
      </div>
      ${carteObjectifs(M, m)}${carteFlux(m)}
      <div class="grid2"><div class="card"><h2>Par produit (ce mois)</h2><div class="scroll"><table class="stack"><thead><tr><th>Produit</th><th class="n">Façonnées</th><th class="n">Sorties four</th><th class="n">Casse four</th><th class="n">Stock</th></tr></thead><tbody>
      ${actifs('produits').map(p => { const f = r => r.date.startsWith(M) && r.produit_id === p.id; const fa = sommer('prod_faconnage', f), de = sommer('prod_cuisson', r => f(r) && r.mouvement === 'defournement'), ca = sommer('prod_cuisson', f, 'casse'); return `<tr><td><b>${esc(p.code)}</b> ${esc(p.dimensions)}</td><td class="n">${fmt(fa)}</td><td class="n">${fmt(de)}</td><td class="n">${de ? fmt(ca / de * 100, 1) + ' %' : '—'}</td><td class="n">${fmt(st[p.id] || 0)}</td></tr>`; }).join('')}
      </tbody></table></div></div>
      <div class="card"><h2>Arrêts par machine (ce mois)</h2>${(() => { const e = Object.entries(m.parMachine).sort((a, b) => b[1] - a[1]); const mx = e[0]?.[1] || 1; return e.length ? '<div class="bars">' + e.map(([id, v]) => `<div class="bar"><span>${esc(nomDe('machines', id) || '?')}</span><div><span style="width:${v / mx * 100}%;background:var(--r)"></span></div><span>${duree(v)}</span></div>`).join('') + '</div>' : '<p class="empty">Aucun arrêt ce mois-ci.</p>'; })()}</div></div>${carteEquipes()}`;
    }
    if (peutLire('pleins')) {
      const P = rows('pleins').filter(r => r.date.startsWith(M)), L = P.reduce((a, r) => a + (r.litres || 0), 0), DH = P.reduce((a, r) => a + (r.litres || 0) * (r.prix_litre || 0), 0);
      const ext = P.filter(r => r.exterieur_nom).reduce((a, r) => a + (r.litres || 0), 0), auj = rows('pleins').filter(r => r.date === J);
      h += `<h2 style="margin:8px 0 12px">Flotte · ${esc(moisLbl(M))}</h2><div class="kpis">
        ${kpi('y', 'Gazoil ce mois', fmt(L) + ' L', fmt(DH) + ' DH')}
        ${kpi('', "Pleins aujourd'hui", fmt(auj.length), fmt(auj.reduce((a, r) => a + (r.litres || 0), 0)) + ' L')}
        ${kpi('', 'Gazoil extérieur', fmt(ext) + ' L', 'sur ordre du patron')}
        ${kpi(cuveStock() < (reglage('cuve').seuil ?? 2000) ? 'r' : 't', 'Stock cuve estimé', fmt(cuveStock()) + ' L', '')}
      </div>`;
    }
    h += `<p class="hint">Dernière mise à jour : ${S.synchro ? dmy(S.synchro.slice(0, 10)) + ' ' + hm(S.synchro) : 'jamais'}${navigator.onLine ? '' : ' · hors ligne'}</p>`;
    return h || '<p class="empty">Rien à afficher.</p>';
  }
};
// comparaison des équipes sur un mois
function statsEquipes(M) {
  const G = new Map(), g = id => G.get(id || '') || G.set(id || '', {id: id || '', fac: 0, cas: 0, jours: new Set(), casSuite: 0, arrets: 0, min: 0}).get(id || '');
  for (const e of actifs('equipes')) g(e.id);
  const f = r => r.date.startsWith(M);
  for (const r of rows('prod_faconnage')) if (f(r)) { const x = g(r.equipe_id); x.fac += num(r.quantite) || 0; x.cas += num(r.casse) || 0; x.jours.add(r.date); }
  for (const t of ['prod_sechage', 'prod_cuisson']) for (const r of rows(t)) if (f(r) && num(r.casse)) g(r.equipe_id).casSuite += num(r.casse);
  for (const r of rows('prod_arrets')) if (f(r)) { const x = g(r.equipe_id); x.arrets++; x.min += minutesArret(r); }
  return [...G.values()].map(x => ({...x, nom: nomDe('equipes', x.id) || 'Sans équipe', moy: x.jours.size ? x.fac / x.jours.size : null, taux: x.fac + x.cas ? x.cas / (x.fac + x.cas) * 100 : null})).sort((a, b) => (b.moy || 0) - (a.moy || 0));
}
function carteEquipes() {
  const M = S.eqM || today().slice(0, 7), E = statsEquipes(M), T = E.filter(x => x.id && x.moy != null), mx = Math.max(1, ...E.map(x => x.moy || 0));
  const vide = !E.some(x => x.fac || x.cas || x.casSuite || x.arrets);
  return `<div class="card"><div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Comparaison des équipes</h2><select id="eqM" style="max-width:200px" aria-label="Mois">${moisOpts(M)}</select></div>
  ${vide ? '<p class="empty">Aucune saisie des équipes ce mois-là.</p>' : `<h3>Briques façonnées par jour travaillé</h3><div class="bars" style="margin-bottom:16px">${E.filter(x => x.moy != null).map(x => `<div class="bar"><span>${esc(x.nom)}</span><div><span style="width:${x.moy / mx * 100}%;background:var(--y)"></span></div><span>${fmt(x.moy)}${byId('equipes', x.id)?.objectif_jour ? ` / ${fmt(byId('equipes', x.id).objectif_jour)}` : ''}</span></div>`).join('') || '<p class="empty">Aucun façonnage saisi.</p>'}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Équipe</th><th class="n">Façonnées</th><th class="n">Jours</th><th class="n">Casse façonnage</th><th class="n">Casse séchage et four</th><th class="n">Arrêts</th><th class="n">Temps d'arrêt</th></tr></thead><tbody>${E.map(x => `<tr><td><b>${esc(x.nom)}</b>${T.length > 1 && x === T[0] ? ' <span class="tag t">1re</span>' : ''}</td><td class="n">${fmt(x.fac)}</td><td class="n">${x.jours.size}</td><td class="n">${fmt(x.cas)}${x.taux != null ? ` (${fmt(x.taux, 1)} %)` : ''}</td><td class="n">${fmt(x.casSuite)}</td><td class="n">${x.arrets}</td><td class="n">${dureeL(x.min)}</td></tr>`).join('')}</tbody></table></div>
  <p class="hint" style="margin-top:12px">La casse et les arrêts sont comptés pour l'équipe qui les a saisis, même si la cause vient d'une autre équipe.</p>`}</div>`;
}
document.addEventListener('change', e => { if (e.target.id === 'eqM') { S.eqM = e.target.value; render(true); } });
function cuveStock() {
  const c = reglage('cuve'), d0 = c.date_depart || '0000';
  const ev = [];
  for (const r of rows('cuve_mouvements')) if (r.type === 'jaugeage' || r.date >= d0) ev.push({d: r.date, at: r.saisi_le || '', k: r.type, l: r.litres || 0});
  for (const r of rows('pleins')) if (r.source === 'Cuve usine' && r.date >= d0) ev.push({d: r.date, at: r.saisi_le || '', k: 'out', l: r.litres || 0});
  ev.sort((a, b) => a.d.localeCompare(b.d) || String(a.at).localeCompare(String(b.at)));
  let s = num(c.stock_depart) || 0;
  for (const e of ev) { if (e.k === 'reception') s += e.l; else if (e.k === 'out') s -= e.l; else s = e.l; }
  return s;
}

/* ---------- Production ---------- */
const CAUSES = ['Panne mécanique', 'Panne électrique', "Manque d'argile", 'Coupure de courant', 'Entretien', 'Réglage', 'Autre'];
const ETAPES_Q = ['Argile', 'Mélange', 'Façonnage', 'Séchage', 'Cuisson', 'Produit fini'];
const DEFAUTS = ['Fissure', 'Déformation', 'Éclat', 'Cassure', 'Mauvaises dimensions', 'Mal cuite', 'Trop cuite', 'Humidité trop forte', 'Autre'];
const UNITE_E = {coke: 'kg', grignon: 'kg', electricite: 'kWh', eau: 'm³'}, NOM_E = {coke: 'Coke', grignon: 'Grignon', electricite: 'Électricité', eau: 'Eau'};
const PTABS = [['faconnage', 'Façonnage'], ['sechage', 'Séchage'], ['cuisson', 'Four'], ['energie', 'Énergie'], ['arrets', 'Arrêts'], ['controles', 'Qualité'], ['argile', 'Argile'], ['stock', 'Stock']];
function equipeDuMoment() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), mn = t => { if (!t) return null; const [h, mi] = t.split(':').map(Number); return h * 60 + mi; };
  for (const e of actifs('equipes')) { const a = mn(e.debut), b = mn(e.fin); if (a == null || b == null) continue; if (a <= b ? (m >= a && m < b) : (m >= a || m < b)) return e.id; }
  return actifs('equipes')[0]?.id || '';
}
const equipeOpts = () => { const eq = actifs('equipes'); if (S.role === 'chef_equipe') return opts(eq.filter(e => e.id === S.profil.equipe_id), e => e.id, e => e.nom, null); return opts(eq, e => e.id, e => e.nom); };
const produitOpts = () => opts(actifs('produits'), p => p.id, p => p.code + ' · ' + p.dimensions);
VUES.production = {
  html() {
    const tabs = PTABS.filter(([k]) => k !== 'stock' || peutLire('prod_stock'));
    if (!tabs.some(([k]) => k === S.prodTab)) S.prodTab = tabs[0][0];
    const k = S.prodTab, t = 'prod_' + k, ecr = peutEcrire(t);
    if (S.role === 'chef_equipe' && !S.profil.equipe_id) return '<p class="hint"><b>Aucune équipe n’est liée à ton compte.</b> Demande à l’administrateur de te mettre dans une équipe.</p>';
    const champDate = `<label>Date<input name="date" type="date" required value="${today()}"></label>`;
    const champEq = `<label>Équipe<select name="equipe_id" ${S.role === 'chef_equipe' ? '' : ''} required>${equipeOpts()}</select></label>`;
    const champLot = `<label>Lot (facultatif)<select name="lot"><option value="">— Non précisé —</option></select></label>`;
    const champProd = `<label>Produit<select name="produit_id" required>${produitOpts()}</select></label>`;
    const F = {
      faconnage: `${champDate}${champEq}${champProd}<label>Briques façonnées<input name="quantite" type="number" min="0" step="1" inputmode="numeric" required></label><label>Casse<input name="casse" type="number" min="0" step="1" inputmode="numeric" value="0"></label><label>Lot<input name="lot" maxlength="40" placeholder="Rempli tout seul"></label><label class="full">Remarque<input name="remarque"></label>`,
      sechage: `${champDate}${champEq}<label>Mouvement<select name="mouvement"><option value="entree">Entrée au séchoir</option><option value="sortie">Sortie du séchoir</option></select></label>${champProd}<label>Quantité<input name="quantite" type="number" min="0" step="1" inputmode="numeric" required></label><label>Casse<input name="casse" type="number" min="0" step="1" inputmode="numeric" value="0"></label>${champLot}<label class="full">Remarque<input name="remarque"></label>`,
      cuisson: `${champDate}${champEq}<label>Four<select name="four_id">${opts(actifs('fours'), f => f.id, f => f.nom, null)}</select></label><label>Mouvement<select name="mouvement"><option value="enfournement">Enfournement</option><option value="defournement">Défournement</option></select></label>${champProd}<label>Quantité<input name="quantite" type="number" min="0" step="1" inputmode="numeric" required></label><label>Casse<input name="casse" type="number" min="0" step="1" inputmode="numeric" value="0"></label><label class="defOnly" hidden>2e choix (déclassées)<input name="declassees" type="number" min="0" step="1" inputmode="numeric" value="0"></label>${champLot}<label>Température (°C)<input name="temperature" type="number" step="1" inputmode="numeric"></label><label class="full">Remarque<input name="remarque"></label>`,
      energie: `${champDate}${champEq}<label>Combustible<select name="combustible"><option value="coke">Coke (four)</option><option value="grignon">Grignon (chaudière séchoir)</option><option value="electricite">Électricité</option><option value="eau">Eau</option></select></label><label>Mouvement<select name="mouvement"><option value="consommation">Consommation</option><option value="reception">Réception (livraison)</option><option value="inventaire">Inventaire (quantité mesurée)</option></select></label><label><span id="enU">Quantité (kg)</span><input name="quantite_kg" type="number" min="0" step="1" inputmode="numeric" required></label><label class="recOnly" hidden>Prix (DH / tonne)<input name="prix_tonne" type="number" min="0" step="0.01" inputmode="decimal"></label><label class="recOnly" hidden>Fournisseur<input name="fournisseur"></label><label class="recOnly" hidden>N° bon<input name="bon"></label><label class="full">Remarque<input name="remarque"></label>`,
      arrets: `${champDate}${champEq}<label>Machine<select name="machine_id" required><option value="">— Choisir —</option>${[...new Set(actifs('machines').map(m => m.etape || 'Autre'))].map(e => `<optgroup label="${esc(e)}">${actifs('machines').filter(m => (m.etape || 'Autre') === e).map(m => `<option value="${esc(m.id)}">${esc(m.nom)}</option>`).join('')}</optgroup>`).join('')}</select></label><label>Début<input name="debut" type="time" required></label><label>Fin<input name="fin" type="time"></label><label>Cause<select name="cause">${CAUSES.map(c => `<option>${esc(c)}</option>`).join('')}</select></label><label class="full">Quelle panne ?<input name="panne" maxlength="80" placeholder="Ex : courroie cassée"></label><div class="full aide" id="pH"></div><label class="full">Description<input name="description"></label>`,
      argile: `${champDate}${champEq}<label>Carrière<input name="carriere" list="carL"></label><label>Camion<select name="vehicule_id">${opts(actifs('vehicules').filter(v => ['camion', 'tracteur'].includes(v.type)), v => v.id, v => v.matricule, '— Aucun / inconnu —')}</select></label><label>Voyages<input name="voyages" type="number" min="0" step="1" inputmode="numeric"></label><label>Tonnes<input name="tonnes" type="number" min="0" step="0.1" inputmode="decimal"></label><label class="full">Remarque<input name="remarque"></label><datalist id="carL">${[...new Set(rows('prod_argile').map(r => r.carriere).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>`,
      stock: `${champDate}<label>Mouvement<select name="mouvement"><option value="sortie">Sortie sans bon de livraison</option><option value="casse">Casse au stock</option><option value="inventaire">Inventaire (quantité comptée)</option></select></label>${champProd}<label>Qualité<select name="qualite"><option value="conforme">1er choix</option><option value="declasse">2e choix</option></select></label><label>Quantité<input name="quantite" type="number" min="0" step="1" inputmode="numeric" required></label><label class="full">Motif<input name="motif"></label>`,
      controles: `${champDate}${champEq}<label>Étape<select name="etape">${ETAPES_Q.map(x => `<option>${x}</option>`).join('')}</select></label><label>Produit<select name="produit_id">${opts(actifs('produits'), p => p.id, p => p.code + ' · ' + p.dimensions, '— Aucun —')}</select></label>${champLot}<label>Température (°C)<input name="temperature" type="number" step="0.1" inputmode="decimal"></label><label>Humidité (%)<input name="humidite" type="number" min="0" max="100" step="0.1" inputmode="decimal"></label><label>Briques contrôlées<input name="nb_controles" type="number" min="0" step="1" inputmode="numeric"></label><label>Avec défaut<input name="nb_defauts" type="number" min="0" step="1" inputmode="numeric"></label><label>Défaut principal<select name="defaut">${opts(DEFAUTS, x => x, x => x, '— Aucun —')}</select></label><label>Résultat<select name="conforme"><option value="oui">Conforme</option><option value="non">Non conforme</option></select></label><label class="full">Action corrective<input name="action" placeholder="Ce qui a été fait ou réglé"></label>`
    };
    return `<div class="seg">${tabs.map(([kk, l]) => `<button type="button" data-ptab="${kk}" aria-pressed="${kk === k}">${l}</button>`).join('')}</div>
      <div class="kpis" id="pK"></div>
      <div class="grid2">
        ${ecr ? `<div class="card"><h2>${esc(PTABS.find(x => x[0] === k)[1])} : nouvelle saisie</h2><form class="form" id="pF" autocomplete="off">${F[k]}<div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="pMsg"></p></div>` : ''}
        <div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Saisies du</h2><input type="date" id="pDate" value="${esc(S.prodDate)}" style="max-width:180px" aria-label="Jour affiché"></div><div class="scroll" id="pL"></div></div>
      </div>`;
  },
  lier() {
    $$('[data-ptab]').forEach(b => b.onclick = () => { S.prodTab = b.dataset.ptab; render(true); });
    const pd = $('#pDate'); if (pd) pd.onchange = () => { S.prodDate = pd.value || today(); majListes(); };
    const f = $('#pF'); if (!f) return;
    if (f.equipe_id) f.equipe_id.value = S.profil.equipe_id || equipeDuMoment() || '';
    if (f.debut && !f.debut.value) f.debut.value = pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
    if (S.prodTab === 'arrets') brancherPanne(f, $('#pH'));
    const rec = () => $$('#pF .recOnly').forEach(x => x.hidden = f.mouvement?.value !== 'reception');
    if (S.prodTab === 'energie') {
      const en = () => { const res = ['electricite', 'eau'].includes(f.combustible.value); $('#enU').textContent = `Quantité (${UNITE_E[f.combustible.value]})`; for (const o of f.mouvement.options) o.hidden = o.disabled = res && o.value !== 'consommation'; if (res) f.mouvement.value = 'consommation'; rec(); };
      f.mouvement.onchange = en; f.combustible.onchange = en; en();
    }
    if (S.prodTab === 'faconnage') { const lot = () => { if (!f.lot.dataset.main) f.lot.value = codeLot(f.produit_id.value, f.date.value); }; f.lot.oninput = () => { f.lot.dataset.main = f.lot.value ? '1' : ''; }; f.produit_id.onchange = f.date.onchange = lot; lot(); }
    if (['sechage', 'cuisson', 'controles'].includes(S.prodTab)) {
      const lots = () => { const m = f.mouvement?.value, L = lotsOuverts(f.produit_id.value, S.prodTab, m), v = f.lot.value; f.lot.innerHTML = '<option value="">— Non précisé —</option>' + L.map(x => `<option value="${esc(x.lot)}">${esc(x.lot)}${x.reste != null ? ' · ' + fmt(x.reste) : ''}</option>`).join(''); f.lot.value = L.some(x => x.lot === v) ? v : ''; $$('#pF .defOnly').forEach(x => x.hidden = m !== 'defournement'); };
      f.produit_id.onchange = lots; if (f.mouvement) f.mouvement.onchange = lots; lots();
    }
    f.onsubmit = async e => {
      e.preventDefault();
      const k = S.prodTab, t = 'prod_' + k, v = n => f[n]?.value?.trim() ?? '';
      const row = {date: v('date')};
      if (f.equipe_id) row.equipe_id = v('equipe_id') || null;
      if (k === 'faconnage') Object.assign(row, {produit_id: v('produit_id'), quantite: num(v('quantite')), casse: num(v('casse')) || 0, lot: v('lot').toUpperCase(), remarque: v('remarque')});
      if (k === 'sechage') Object.assign(row, {mouvement: v('mouvement'), produit_id: v('produit_id'), quantite: num(v('quantite')), casse: num(v('casse')) || 0, lot: v('lot'), remarque: v('remarque')});
      if (k === 'cuisson') Object.assign(row, {four_id: v('four_id') || null, mouvement: v('mouvement'), produit_id: v('produit_id'), quantite: num(v('quantite')), casse: num(v('casse')) || 0, declassees: v('mouvement') === 'defournement' ? num(v('declassees')) || 0 : 0, lot: v('lot'), temperature: num(v('temperature')), remarque: v('remarque')});
      if (k === 'controles') Object.assign(row, {etape: v('etape'), produit_id: v('produit_id') || null, lot: v('lot'), temperature: num(v('temperature')), humidite: num(v('humidite')), nb_controles: num(v('nb_controles')), nb_defauts: num(v('nb_defauts')), defaut: v('defaut'), conforme: v('conforme') === 'oui', action: v('action')});
      if (k === 'energie') Object.assign(row, {combustible: v('combustible'), usage: {coke: 'four', grignon: 'sechoir'}[v('combustible')] || 'usine', mouvement: v('mouvement'), quantite_kg: num(v('quantite_kg')), prix_tonne: num(v('prix_tonne')), fournisseur: v('fournisseur'), bon: v('bon'), remarque: v('remarque')});
      if (k === 'arrets') {
        const d = v('date'), deb = new Date(d + 'T' + v('debut')), fin = v('fin') ? new Date(d + 'T' + v('fin')) : null;
        if (fin && fin < deb) fin.setDate(fin.getDate() + 1); // arrêt qui passe minuit
        Object.assign(row, {machine_id: v('machine_id'), debut: deb.toISOString(), fin: fin ? fin.toISOString() : null, cause: v('cause'), panne: /^Panne/.test(v('cause')) ? v('panne') : null, description: v('description'), pieces: []});
      }
      if (k === 'argile') Object.assign(row, {carriere: v('carriere'), vehicule_id: v('vehicule_id') || null, voyages: num(v('voyages')), tonnes: num(v('tonnes')), remarque: v('remarque')});
      if (k === 'stock') Object.assign(row, {mouvement: v('mouvement'), produit_id: v('produit_id'), qualite: v('qualite'), quantite: num(v('quantite')), motif: v('motif')});
      // contrôles
      if (!row.date) return say('#pMsg', 'Indique la date.');
      if (f.equipe_id && !row.equipe_id && k === 'faconnage') return say('#pMsg', "Choisis l'équipe.");
      if ('produit_id' in row && !row.produit_id && k !== 'controles') return say('#pMsg', 'Choisis le produit.');
      if ('quantite' in row && (row.quantite == null || row.quantite < 0)) return say('#pMsg', 'Indique la quantité.');
      if ('quantite_kg' in row && (row.quantite_kg == null || row.quantite_kg < 0)) return say('#pMsg', 'Indique la quantité.');
      if (k === 'arrets' && !row.machine_id) return say('#pMsg', 'Choisis la machine.');
      if (k === 'arrets' && /^Panne/.test(row.cause) && !row.panne) return say('#pMsg', 'Écris quelle panne.');
      if ('casse' in row && row.quantite != null && row.casse > row.quantite && k !== 'faconnage') return say('#pMsg', 'La casse ne peut pas dépasser la quantité.');
      if (k === 'cuisson' && row.casse + row.declassees > row.quantite) return say('#pMsg', 'Casse et 2e choix ne peuvent pas dépasser la quantité.');
      if (k === 'controles' && row.nb_defauts > (row.nb_controles || 0)) return say('#pMsg', 'Il y a plus de défauts que de briques contrôlées.');
      if (k === 'controles' && !row.conforme && !row.defaut) return say('#pMsg', 'Choisis le défaut principal.');
      { const j = rows(t).find(x => ['date', 'equipe_id', 'produit_id', 'mouvement', 'machine_id', 'quantite', 'quantite_kg', 'combustible', 'lot', 'tonnes', 'voyages', 'vehicule_id', 'debut', 'etape', 'qualite', 'nb_controles', 'temperature'].every(c => String(x[c] ?? '') === String(row[c] ?? '')) && Math.abs(Date.now() - new Date(x.saisi_le || Date.now())) < 432e5); if (j && !confirm('Une saisie identique existe déjà ce jour. Enregistrer quand même ?')) return; }
      if (k === 'sechage' && row.mouvement === 'sortie') { const ec = enCours().sech[row.produit_id] || 0; if (row.quantite + row.casse > ec && !confirm(`Le séchoir ne contient que ${fmt(ec)} ${produitNom(row.produit_id)} d'après les saisies. Enregistrer quand même ?`)) return; }
      if (k === 'cuisson' && row.mouvement === 'defournement') { const ec = enCours().four[row.produit_id] || 0; if (row.quantite > ec && !confirm(`Le four ne contient que ${fmt(ec)} ${produitNom(row.produit_id)} d'après les saisies. Enregistrer quand même ?`)) return; }
      for (const x of Object.keys(row)) if (row[x] === '') row[x] = null;
      await ajouter(t, row);
      S.prodDate = row.date;
      const keep = {date: f.date.value, equipe_id: f.equipe_id?.value, mouvement: f.mouvement?.value, four_id: f.four_id?.value, combustible: f.combustible?.value, machine_id: f.machine_id?.value, etape: f.etape?.value};
      render(true);
      requestAnimationFrame(() => { const g = $('#pF'); if (!g) return; for (const [n, val] of Object.entries(keep)) if (g[n] && val != null) g[n].value = val; if (S.prodTab === 'energie') g.mouvement.dispatchEvent(new Event('change')); if (['sechage', 'cuisson'].includes(S.prodTab)) g.mouvement.dispatchEvent(new Event('change')); if (S.prodTab === 'arrets') g.machine_id.dispatchEvent(new Event('change')); say('#pMsg', 'Enregistré.' + (navigator.onLine ? '' : ' Gardé sur ce téléphone, envoi dès le retour d’internet.'), 1); });
    };
  },
  listes() {
    const el = $('#pL'); if (!el) return;
    const k = S.prodTab, t = 'prod_' + k, D = S.prodDate;
    const L = rows(t).filter(r => r.date === D).sort((a, b) => String(b.saisi_le || '').localeCompare(String(a.saisi_le || '')));
    const eq = r => esc(nomDe('equipes', r.equipe_id));
    const att = r => r._attente ? ' <span class="tag o">en attente</span>' : '';
    const lot = r => r.lot ? `<br><small style="color:var(--mut)">Lot ${esc(r.lot)}</small>` : '';
    let H = '', B = '';
    if (k === 'faconnage') { H = '<th>Équipe</th><th>Produit</th><th class="n">Façonnées</th><th class="n">Casse</th><th></th>'; B = L.map(r => `<tr><td>${eq(r)}${att(r)}</td><td>${esc(produitNom(r.produit_id))}${lot(r)}</td><td class="n">${fmt(r.quantite)}</td><td class="n">${fmt(r.casse)}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'sechage') { H = '<th>Équipe</th><th>Mouvement</th><th>Produit</th><th class="n">Quantité</th><th class="n">Casse</th><th></th>'; B = L.map(r => `<tr><td>${eq(r)}${att(r)}</td><td>${r.mouvement === 'entree' ? 'Entrée' : 'Sortie'}</td><td>${esc(produitNom(r.produit_id))}${lot(r)}</td><td class="n">${fmt(r.quantite)}</td><td class="n">${fmt(r.casse)}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'cuisson') { H = '<th>Équipe</th><th>Mouvement</th><th>Produit</th><th class="n">Quantité</th><th class="n">Casse</th><th class="n">2e choix</th><th class="n">°C</th><th></th>'; B = L.map(r => `<tr><td>${eq(r)}${att(r)}</td><td>${r.mouvement === 'enfournement' ? 'Enfournement' : 'Défournement'}</td><td>${esc(produitNom(r.produit_id))}${lot(r)}</td><td class="n">${fmt(r.quantite)}</td><td class="n">${fmt(r.casse)}</td><td class="n">${fmt(r.declassees)}</td><td class="n">${fmt(r.temperature)}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'energie') { H = '<th>Équipe</th><th>Combustible</th><th>Mouvement</th><th class="n">Quantité</th><th></th>'; B = L.map(r => `<tr><td>${eq(r)}${att(r)}</td><td>${NOM_E[r.combustible]}</td><td>${{reception: 'Réception', consommation: 'Consommation', inventaire: 'Inventaire'}[r.mouvement]}</td><td class="n">${fmt(r.quantite_kg)} ${UNITE_E[r.combustible]}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'arrets') { H = '<th>Machine</th><th>Début</th><th>Fin</th><th class="n">Durée</th><th>Cause</th><th></th>'; B = L.map(r => `<tr><td><b>${esc(nomDe('machines', r.machine_id))}</b>${att(r)}<br><small style="color:var(--mut)">${eq(r)}</small></td><td>${hm(r.debut)}</td><td>${r.fin ? hm(r.fin) : '<span class="tag r">en cours</span>'}</td><td class="n">${r.fin ? duree((new Date(r.fin) - new Date(r.debut)) / 60000) : '—'}</td><td>${esc(r.cause)}${r.panne ? ' : <b>' + esc(r.panne) + '</b>' : ''}${r.description ? ' · ' + esc(r.description) : ''}</td><td>${peutModifArret(r) ? `<button class="${r.fin ? 'btn2' : 'btn'} mini" type="button" data-arret="${esc(r.id)}">${r.fin ? 'Compléter' : 'Terminer'}</button> ` : ''}${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'argile') { H = '<th>Équipe</th><th>Carrière</th><th>Camion</th><th class="n">Voyages</th><th class="n">Tonnes</th><th></th>'; B = L.map(r => `<tr><td>${eq(r)}${att(r)}</td><td>${esc(r.carriere)}</td><td>${esc(nomDe('vehicules', r.vehicule_id, 'matricule'))}</td><td class="n">${fmt(r.voyages)}</td><td class="n">${fmt(r.tonnes, 1)}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'controles') { H = '<th>Étape</th><th>Produit</th><th class="n">Mesures</th><th class="n">Défauts</th><th>Résultat</th><th></th>'; B = L.map(r => `<tr><td><b>${esc(r.etape)}</b>${att(r)}<br><small style="color:var(--mut)">${eq(r)}</small></td><td>${r.produit_id ? esc(produitNom(r.produit_id)) : '—'}${lot(r)}</td><td class="n">${[r.temperature != null ? fmt(r.temperature, 1) + ' °C' : '', r.humidite != null ? fmt(r.humidite, 1) + ' %' : ''].filter(Boolean).join(' · ') || '—'}</td><td class="n">${r.nb_controles ? fmt(r.nb_defauts || 0) + ' / ' + fmt(r.nb_controles) : '—'}</td><td><span class="tag ${r.conforme ? 't' : 'r'}">${r.conforme ? 'Conforme' : 'Non conforme'}</span>${r.defaut ? '<br>' + esc(r.defaut) : ''}${r.action ? '<br><small>' + esc(r.action) + '</small>' : ''}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    if (k === 'stock') { H = '<th>Mouvement</th><th>Produit</th><th class="n">Quantité</th><th>Motif</th><th></th>'; B = L.map(r => `<tr><td>${{sortie: 'Sortie', casse: 'Casse', inventaire: 'Inventaire'}[r.mouvement]}${att(r)}</td><td>${esc(produitNom(r.produit_id))}${r.qualite === 'declasse' ? ' <span class="tag o">2e choix</span>' : ''}</td><td class="n">${fmt(r.quantite)}</td><td>${esc(r.motif)}</td><td>${btnSuppr(t, r)}</td></tr>`).join(''); }
    el.innerHTML = `<table class="stack"><thead><tr>${H}</tr></thead><tbody>${B || `<tr><td colspan="7" class="empty">Aucune saisie le ${dmy(D)}.</td></tr>`}</tbody></table>`;
    // indicateurs de l'onglet
    const pk = $('#pK'); if (!pk) return;
    const j = statsPeriode(D), ec = enCours(), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
    const K = {
      faconnage: [kpi('y', 'Façonnées ce jour', fmt(j.fac)), kpi(j.facC ? 'r' : '', 'Casse façonnage', fmt(j.facC), j.fac ? fmt(j.facC / (j.fac + j.facC) * 100, 1) + ' %' : '')],
      sechage: [kpi('', 'Dans le séchoir', fmt(sum(ec.sech)), 'briques (toutes saisies)'), kpi(j.sechC ? 'r' : '', 'Casse séchage ce jour', fmt(j.sechC))],
      cuisson: [kpi('', 'Dans le four', fmt(sum(ec.four)), 'briques (toutes saisies)'), kpi('t', 'Défournées ce jour', fmt(j.def)), kpi(j.cuiC ? 'r' : '', 'Casse four ce jour', fmt(j.cuiC)), kpi(j.dec ? 'y' : '', '2e choix ce jour', fmt(j.dec))],
      energie: [kpi('', 'Coke ce jour', fmt(j.coke) + ' kg'), kpi('', 'Grignon ce jour', fmt(j.grig) + ' kg'), kpi('', 'Électricité ce jour', fmt(j.kwh) + ' kWh'), kpi('', 'Eau ce jour', fmt(j.eau, 1) + ' m³')],
      controles: (() => { const C = L.filter(r => r.nb_controles), n = C.reduce((a, r) => a + r.nb_controles, 0), d = C.reduce((a, r) => a + (r.nb_defauts || 0), 0); return [kpi('', 'Contrôles ce jour', fmt(L.length)), kpi(d ? 'y' : 't', 'Taux de défaut', n ? fmt(d / n * 100, 1) + ' %' : '—', 'défauts / briques contrôlées'), kpi(L.some(r => !r.conforme) ? 'r' : 't', 'Non conformes', fmt(L.filter(r => !r.conforme).length))]; })(),
      arrets: [kpi(j.arretMin ? 'r' : '', 'Arrêts ce jour', duree(j.arretMin))],
      argile: [kpi('', 'Argile ce jour', fmt(j.argT, 1) + ' t', fmt(j.argV) + ' voyage(s)')],
      stock: (() => { const s = stockFinis(); return actifs('produits').map(p => kpi('', p.code + ' ' + p.dimensions, fmt(s[p.id] || 0), 'en stock')); })()
    };
    pk.innerHTML = (K[k] || []).join('');
  }
};

/* ---------- Gazoil ---------- */
const GTYPES = [['camion', 'Camion'], ['trax', 'Trax'], ['poclain', 'Poclain'], ['pickup', 'Pick-up'], ['potchar', 'Porte-char (potchar)'], ['clark', 'Clark'], ['voiture', 'Voiture'], ['engin', 'Autre engin']];
const USAGES = {camion: ['Livraison', 'Carrière'], trax: ['Usine', 'Carrière'], poclain: ['Usine', 'Carrière'], pickup: ['Usine'], voiture: ['Commercial', 'Agent de livraison', 'Comptable', 'Chef de production', 'Responsable usine', 'Patron', 'Extérieur']};
const VTYPES = {camion: 'Camion porteur', tracteur: 'Tracteur routier', semi: 'Semi-remorque', remorque: 'Remorque', trax: 'Chargeuse / Trax', poclain: 'Pelle (Poclain)', clark: 'Chariot (Clark)', pickup: 'Pick-up', potchar: 'Porte-char (potchar)', voiture: 'Voiture', engin: 'Autre engin'};
const gtOf = v => v.type === 'tracteur' ? 'camion' : v.type;
const unite = v => ['trax', 'poclain', 'clark', 'engin'].includes(v?.type) ? 'h' : 'km';
const aCarburant = v => !['semi', 'remorque'].includes(v.type) && !['Électrique', 'Aucune'].includes(v.energie);
function pleinsCalc() {
  const m = {};
  for (const p of rows('pleins')) if (p.vehicule_id) (m[p.vehicule_id] ??= []).push(p);
  for (const [id, arr] of Object.entries(m)) {
    arr.sort((a, b) => a.date.localeCompare(b.date) || (a.compteur || 0) - (b.compteur || 0));
    const h = unite(byId('vehicules', id)) === 'h';
    arr.forEach((p, i) => { const pr = arr[i - 1]; p._dkm = pr && p.compteur != null && pr.compteur != null ? p.compteur - pr.compteur : null; p._conso = p._dkm > 0 ? (h ? p.litres / p._dkm : p.litres / p._dkm * 100) : null; });
  }
  return m;
}
VUES.gazoil = {
  html() {
    const ecr = peutEcrire('pleins');
    return `<div class="kpis" id="gK"></div><div class="grid2">
      ${ecr ? `<div class="card"><h2>Nouveau plein</h2><form class="form" id="gF" autocomplete="off">
        <label>Type de véhicule<select name="gtype" required>${opts(GTYPES, x => x[0], x => x[1])}</select></label>
        <label id="gUseL" hidden>Affectation<select name="affectation"></select></label>
        <label class="full" id="gVehL">Véhicule<select name="vehicule_id"><option value="">— Choisis d'abord le type —</option></select></label>
        <label id="gExtN" hidden>Nom de la personne<input name="ext_nom"></label>
        <label id="gExtM" hidden>Matricule (facultatif)<input name="ext_mat"></label>
        <p class="full hint" id="gExtH" hidden>Personne qui ne travaille pas à l'usine : gazoil donné <b>sur ordre du patron</b>.</p>
        <label><span id="gDestT">Destination (facultatif)</span><input name="destination" list="destL" placeholder="Ville, client ou carrière"></label>
        <label><span id="gBlT">N° BL (facultatif)</span><input name="bl"></label>
        <label>Date<input name="date" type="date" required value="${today()}"></label>
        <label id="gChfL">Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), c => c.id, c => c.nom, '— Aucun —')}</select></label>
        <label><span id="gKmL">Compteur (km)</span><input name="compteur" type="number" min="0" step="1" inputmode="numeric"></label>
        <label>Litres<input name="litres" type="number" min="0.1" step="0.01" inputmode="decimal" required></label>
        <label>Prix / litre (DH)<input name="prix_litre" type="number" min="0" step="0.01" inputmode="decimal" required value="${esc(reglage('gazoil').prix ?? '')}"></label>
        <label>Source<select name="source"><option>Cuve usine</option><option>Station</option></select></label>
        <label class="full chk"><input type="checkbox" name="force"> Compteur changé / chiffre inhabituel confirmé</label>
        <p class="full hint" id="gPrev">Choisis un véhicule pour voir son dernier plein.</p>
        <div class="full row"><button class="btn" type="submit">Enregistrer le plein</button></div>
      </form><p class="msg" id="gMsg"></p><datalist id="destL">${[...new Set(rows('pleins').map(p => p.destination).filter(Boolean))].sort().map(d => `<option value="${esc(d)}">`).join('')}</datalist></div>
      <div class="card"><h2>Cuve de l'usine</h2><div class="kpis" id="cK"></div>
        <form class="form" id="cF" autocomplete="off"><label>Type<select name="type"><option value="reception">Réception citerne</option><option value="jaugeage">Jaugeage (mesure réelle)</option></select></label><label>Date<input name="date" type="date" required value="${today()}"></label><label>Litres<input name="litres" type="number" min="0" step="1" inputmode="numeric" required></label><label class="recOnly">Fournisseur<input name="fournisseur"></label><label class="recOnly">N° bon<input name="bon"></label><div class="full row"><button class="btn2" type="submit">Enregistrer</button></div></form><p class="msg" id="cMsg"></p></div>` : ''}
    </div>
    <div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Derniers pleins</h2><input type="search" id="gS" placeholder="Chercher matricule, destination, BL" style="max-width:300px"></div><div class="scroll" id="gL"></div></div>`;
  },
  lier() {
    const f = $('#gF');
    const cf = $('#cF');
    if (cf) { const rec = () => $$('#cF .recOnly').forEach(x => x.hidden = cf.type.value !== 'reception'); cf.type.onchange = rec; rec();
      cf.onsubmit = async e => { e.preventDefault(); const l = num(cf.litres.value); if (l == null) return say('#cMsg', 'Indique les litres.'); await ajouter('cuve_mouvements', {type: cf.type.value, date: cf.date.value, litres: l, fournisseur: cf.fournisseur.value.trim() || null, bon: cf.bon.value.trim() || null}); say('#cMsg', 'Enregistré.', 1); cf.litres.value = ''; }; }
    $('#gS').oninput = () => majListes();
    if (!f) return;
    const maj = () => {
      const k = f.gtype.value, us = USAGES[k] || [], u = f.affectation;
      const uh = '<option value="">— Choisir —</option>' + us.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
      if (u.dataset.h !== uh) { u.innerHTML = uh; u.dataset.h = uh; u.value = us.length === 1 ? us[0] : ''; }
      $('#gUseL').hidden = !us.length;
      const ext = k === 'voiture' && u.value === 'Extérieur', liv = k === 'camion' && u.value === 'Livraison';
      $('#gVehL').hidden = ext; $('#gChfL').hidden = ext; $('#gExtN').hidden = $('#gExtM').hidden = $('#gExtH').hidden = !ext;
      const L = actifs('vehicules').filter(v => aCarburant(v) && (!k || gtOf(v) === k));
      const vh = (L.length ? '<option value="">— Choisir —</option>' : `<option value="">${k ? 'Aucun véhicule de ce type (à ajouter dans Parc)' : "— Choisis d'abord le type —"}</option>`) + L.map(v => `<option value="${esc(v.id)}">${esc(v.matricule)}${v.marque ? ' · ' + esc(v.marque) : ''}</option>`).join('');
      if (f.vehicule_id.dataset.h !== vh) { const old = f.vehicule_id.value; f.vehicule_id.innerHTML = vh; f.vehicule_id.dataset.h = vh; f.vehicule_id.value = old; }
      $('#gDestT').textContent = liv ? 'Destination' : 'Destination (facultatif)'; $('#gBlT').textContent = liv ? 'N° BL' : 'N° BL (facultatif)';
      const v = byId('vehicules', f.vehicule_id.value);
      $('#gKmL').textContent = ext ? 'Compteur (facultatif)' : unite(v || {type: k}) === 'h' ? 'Compteur (heures)' : 'Compteur (km)';
      const arr = v ? (pleinsCalc()[v.id] || []) : [], last = arr[arr.length - 1];
      $('#gPrev').innerHTML = !v ? 'Choisis un véhicule pour voir son dernier plein.' : last ? `Dernier plein : <b>${dmy(last.date)}</b> à <b>${fmt(last.compteur)} ${unite(v)}</b> (${fmt(last.litres, 1)} L).` : `Premier plein. Compteur de départ : ${fmt(v.compteur_depart)} ${unite(v)}.`;
    };
    f.gtype.onchange = () => { f.affectation.value = ''; f.vehicule_id.value = ''; maj(); };
    f.affectation.onchange = maj;
    f.vehicule_id.onchange = () => {
      const v = byId('vehicules', f.vehicule_id.value);
      if (v?.chauffeur_id) f.chauffeur_id.value = v.chauffeur_id;
      const bon = v && rows('livraisons').filter(b => b.vehicule_id === v.id && ['prevu', 'charge'].includes(b.statut) && !rows('pleins').some(p => (p.bl || '').toUpperCase() === b.numero.toUpperCase())).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (bon && !f.bl.value) { f.affectation.value = 'Livraison'; f.bl.value = bon.numero; f.destination.value = bon.destination || ''; if (bon.chauffeur_id) f.chauffeur_id.value = bon.chauffeur_id; }
      if (v && !f.affectation.value) { const last = rows('pleins').filter(p => p.vehicule_id === v.id && p.affectation).sort((a, b) => String(b.saisi_le).localeCompare(String(a.saisi_le)))[0]; if (last && [...f.affectation.options].some(o => o.value === last.affectation)) f.affectation.value = last.affectation; }
      maj();
    };
    maj();
    f.onsubmit = async e => {
      e.preventDefault();
      const k = f.gtype.value, us = f.affectation.value, ext = k === 'voiture' && us === 'Extérieur', liv = k === 'camion' && us === 'Livraison';
      const v = byId('vehicules', f.vehicule_id.value), km = num(f.compteur.value), l = num(f.litres.value), pr = num(f.prix_litre.value);
      const dest = f.destination.value.trim().replace(/\s+/g, ' '), bl = f.bl.value.trim().toUpperCase();
      if (!k) return say('#gMsg', 'Choisis le type de véhicule.');
      if ((USAGES[k] || []).length && !us) return say('#gMsg', "Choisis l'affectation.");
      if (ext && !f.ext_nom.value.trim()) return say('#gMsg', 'Écris le nom de la personne extérieure.');
      if (!ext && (!v || km == null)) return say('#gMsg', 'Choisis le véhicule et écris le compteur.');
      if (!l || pr == null) return say('#gMsg', 'Écris les litres et le prix.');
      if (liv && (!dest || !bl)) return say('#gMsg', 'Pour une livraison, la destination et le N° BL sont obligatoires.');
      if (bl && rows('pleins').some(p => (p.bl || '').toUpperCase() === bl)) return say('#gMsg', `Le BL ${bl} est déjà saisi.`);
      if (!ext) {
        const arr = pleinsCalc()[v.id] || [], last = arr[arr.length - 1];
        if (last && km <= last.compteur && !f.force.checked) return say('#gMsg', `Compteur ${fmt(km)} ≤ dernier plein (${fmt(last.compteur)}). Vérifie, ou coche la case.`);
        if (last && km - last.compteur > (unite(v) === 'h' ? 300 : 3000) && !f.force.checked) return say('#gMsg', `${fmt(km - last.compteur)} ${unite(v)} depuis le dernier plein : ça paraît trop. Vérifie, ou coche la case.`);
      }
      await ajouter('pleins', {date: f.date.value, vehicule_id: ext ? null : v.id, type_vehicule: k, affectation: us || null, exterieur_nom: ext ? f.ext_nom.value.trim() : null, exterieur_matricule: ext ? f.ext_mat.value.trim().toUpperCase() || null : null, chauffeur_id: ext ? null : f.chauffeur_id.value || null, destination: dest || null, bl: bl || null, compteur: km, litres: l, prix_litre: pr, source: f.source.value});
      const keep = {gtype: k, date: f.date.value, source: f.source.value, prix_litre: f.prix_litre.value};
      render(true);
      requestAnimationFrame(() => { const g = $('#gF'); if (!g) return; for (const [n, val] of Object.entries(keep)) g[n].value = val; g.gtype.dispatchEvent(new Event('change')); say('#gMsg', `Plein enregistré : ${ext ? f.ext_nom.value : v.matricule} · ${fmt(l, 1)} L.` + (navigator.onLine ? '' : ' Gardé sur ce téléphone.'), 1); });
    };
  },
  listes() {
    const q = ($('#gS')?.value || '').trim().toLowerCase(), PB = pleinsCalc();
    const all = rows('pleins').filter(p => !q || [nomDe('vehicules', p.vehicule_id, 'matricule'), p.destination, p.bl, p.exterieur_nom, p.affectation].join(' ').toLowerCase().includes(q)).sort((a, b) => b.date.localeCompare(a.date) || String(b.saisi_le || '').localeCompare(String(a.saisi_le || ''))).slice(0, q ? 200 : 50);
    const el = $('#gL');
    if (el) el.innerHTML = `<table class="stack"><thead><tr><th>Date</th><th>Véhicule</th><th>Destination</th><th>BL</th><th class="n">Compteur</th><th class="n">Litres</th><th class="n">Conso</th><th></th></tr></thead><tbody>${all.map(p => { const c = p.vehicule_id ? (PB[p.vehicule_id] || []).find(x => x.id === p.id) : null; return `<tr><td>${dmy(p.date)}${p._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${p.exterieur_nom ? '<span class="tag o">Ext.</span> ' + esc(p.exterieur_nom) : '<b>' + esc(nomDe('vehicules', p.vehicule_id, 'matricule')) + '</b>'}${p.affectation && !p.exterieur_nom ? '<br><small style="color:var(--mut)">' + esc(p.affectation) + '</small>' : ''}</td><td>${esc(p.destination)}</td><td>${esc(p.bl)}</td><td class="n">${fmt(p.compteur)}</td><td class="n">${fmt(p.litres, 1)}</td><td class="n">${c?._conso ? fmt(c._conso, 1) : '—'}</td><td>${btnSuppr('pleins', p)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">Aucun plein.</td></tr>'}</tbody></table>`;
    const M = today().slice(0, 7), P = rows('pleins').filter(r => r.date.startsWith(M)), J = rows('pleins').filter(r => r.date === today());
    const gk = $('#gK'); if (gk) gk.innerHTML = kpi('y', "Aujourd'hui", fmt(J.length) + ' plein(s)', fmt(J.reduce((a, r) => a + r.litres, 0)) + ' L') + kpi('', 'Ce mois', fmt(P.reduce((a, r) => a + r.litres, 0)) + ' L', fmt(P.reduce((a, r) => a + r.litres * (r.prix_litre || 0), 0)) + ' DH');
    const ck = $('#cK'); if (ck) { const s = cuveStock(); ck.innerHTML = kpi(s < (reglage('cuve').seuil ?? 2000) ? 'r' : 't', 'Stock estimé', fmt(s) + ' L'); }
  }
};

/* ---------- Parc ---------- */
VUES.parc = {
  html() {
    const ecr = peutEcrire('vehicules');
    return `<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Véhicules et engins</h2><input type="search" id="vS" placeholder="Chercher" style="max-width:260px"></div><div class="scroll" id="vL"></div></div>
    ${ecr ? `<div class="grid2"><div class="card"><h2>Ajouter un véhicule</h2><form class="form" id="vF" autocomplete="off">
      <label>Matricule<input name="matricule" required></label>
      <label>Type<select name="type">${opts(Object.entries(VTYPES), x => x[0], x => x[1], null)}</select></label>
      <label>Marque / modèle<input name="marque"></label>
      <label>Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), c => c.id, c => c.nom, '— Aucun —')}</select></label>
      <label>Compteur actuel<input name="compteur_depart" type="number" min="0" step="1" inputmode="numeric"></label>
      <label>Conso normale (L/100 ou L/h)<input name="conso_norme" type="number" min="0" step="0.1" inputmode="decimal"></label>
      <label>Essieux<select name="essieux"><option value="2">2 essieux</option><option value="3">3 essieux</option></select></label>
      <label>Charge utile (kg)<input name="charge_utile_kg" type="number" min="1" step="1" inputmode="numeric"></label>
      <label>Fin assurance<input name="fin_assurance" type="date"></label>
      <label>Fin visite technique<input name="fin_visite" type="date"></label>
      <label>Fin agrément<input name="fin_agrement" type="date"></label>
      <label>Fin autorisation (zone interdite)<input name="fin_autorisation" type="date"></label>
      <div class="full row"><button class="btn" type="submit">Ajouter</button></div></form><p class="msg" id="vMsg"></p></div>
    <div class="card"><h2>Chauffeurs</h2><div class="scroll" id="chL"></div><h3 style="margin-top:14px">Ajouter un chauffeur</h3><form class="form" id="chF" autocomplete="off"><label>Nom<input name="nom" required></label><label>Téléphone<input name="tel" type="tel" inputmode="tel"></label><label>Permis<input name="permis" placeholder="C, EC…"></label><label>Fin du permis<input name="permis_fin" type="date"></label><label>Fin visite médicale<input name="visite_fin" type="date"></label><div class="full row"><button class="btn2" type="submit">Ajouter</button></div></form><p class="msg" id="chMsg"></p></div></div>` : ''}`;
  },
  lier() {
    $('#vS').oninput = () => majListes();
    const f = $('#vF');
    if (f) f.onsubmit = async e => {
      e.preventDefault();
      const mat = f.matricule.value.trim().toUpperCase();
      if (!mat) return say('#vMsg', 'Écris le matricule.');
      if (rows('vehicules').some(v => v.matricule === mat)) return say('#vMsg', 'Ce matricule existe déjà.');
      await ajouter('vehicules', {charge_utile_kg: num(f.charge_utile_kg.value), matricule: mat, type: f.type.value, marque: f.marque.value.trim() || null, chauffeur_id: f.chauffeur_id.value || null, compteur_depart: num(f.compteur_depart.value) || 0, conso_norme: num(f.conso_norme.value), fin_assurance: f.fin_assurance.value || null, fin_visite: f.fin_visite.value || null, fin_agrement: f.fin_agrement.value || null, fin_autorisation: f.fin_autorisation.value || null, essieux: +f.essieux.value || 2});
      render(true); requestAnimationFrame(() => say('#vMsg', mat + ' ajouté.', 1));
    };
    const c = $('#chF');
    if (c) c.onsubmit = async e => {
      e.preventDefault();
      const nom = c.nom.value.trim().replace(/\s+/g, ' ').toUpperCase();
      if (!nom) return;
      if (rows('chauffeurs').some(x => x.nom.toUpperCase() === nom && x.actif !== false)) return say('#chMsg', 'Ce chauffeur existe déjà.');
      await ajouter('chauffeurs', {nom, tel: c.tel.value.trim() || null, permis: c.permis.value.trim().toUpperCase() || null, permis_fin: c.permis_fin.value || null, visite_fin: c.visite_fin.value || null});
      render(true); requestAnimationFrame(() => say('#chMsg', nom + ' ajouté.', 1));
    };
  },
  listes() {
    const q = ($('#vS')?.value || '').trim().toLowerCase(), PB = peutLire('pleins') ? pleinsCalc() : {};
    const V = actifs('vehicules').filter(v => !q || [v.matricule, v.marque, nomDe('chauffeurs', v.chauffeur_id)].join(' ').toLowerCase().includes(q));
    const t = today(), dt = d => { if (!d) return '<span class="tag g">—</span>'; const j = Math.round((new Date(d) - new Date(t)) / 864e5); return `<span class="tag ${j < 0 ? 'r' : j <= 7 ? 'o' : 't'}">${dmy(d)}</span>`; };
    const el = $('#vL');
    if (el) el.innerHTML = `<table class="stack"><thead><tr><th>Matricule</th><th>Type</th><th>Chauffeur</th><th class="n">Compteur</th><th>Assurance</th><th>Visite</th><th></th></tr></thead><tbody>${V.map(v => { const arr = PB[v.id] || [], last = arr[arr.length - 1]; return `<tr><td><a href="#" data-fiche="${esc(v.id)}" style="color:var(--ink);font-weight:700">${esc(v.matricule)}</a>${v._attente ? ' <span class="tag o">en attente</span>' : ''}${v.marque ? '<br><small style="color:var(--mut)">' + esc(v.marque) + '</small>' : ''}</td><td>${esc(VTYPES[v.type] || v.type)}</td><td>${esc(nomDe('chauffeurs', v.chauffeur_id))}</td><td class="n">${fmt(Math.max(v.compteur_depart || 0, last?.compteur || 0))} ${unite(v)}</td><td>${dt(v.fin_assurance)}</td><td>${dt(v.fin_visite)}</td><td>${peutEcrire('vehicules') ? `<button class="btn2 mini" type="button" data-vedit="${esc(v.id)}">Modifier</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Aucun véhicule.</td></tr>'}</tbody></table>`;
    const ch = $('#chL');
    if (ch) ch.innerHTML = `<table class="stack"><thead><tr><th>Nom</th><th>Téléphone</th><th>Permis</th><th>Fin permis</th><th>Visite médicale</th><th></th></tr></thead><tbody>${actifs('chauffeurs').map(c => `<tr><td><b>${esc(c.nom)}</b></td><td>${esc(c.tel)}</td><td>${esc(c.permis)}</td><td>${dt(c.permis_fin)}</td><td>${dt(c.visite_fin)}</td><td>${peutEcrire('chauffeurs') ? `<button class="btn2 mini" type="button" data-chedit="${esc(c.id)}">Modifier</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Aucun chauffeur.</td></tr>'}</tbody></table>`;
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-vedit]'); if (!b) return;
  const v = byId('vehicules', b.dataset.vedit); if (!v) return;
  ouvrir(`<h2>${esc(v.matricule)}</h2><form class="form" id="veF" autocomplete="off">
    <label>Type<select name="type">${opts(Object.entries(VTYPES), x => x[0], x => x[1], null)}</select></label>
    <label>Marque / modèle<input name="marque" value="${esc(v.marque)}"></label>
    <label>Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), c => c.id, c => c.nom, '— Aucun —')}</select></label>
    <label>Conso normale<input name="conso_norme" type="number" step="0.1" value="${esc(v.conso_norme ?? '')}"></label>
    <label>Charge utile (kg)<input name="charge_utile_kg" type="number" min="1" step="1" value="${esc(v.charge_utile_kg ?? '')}"></label>
    <label>Fin assurance<input name="fin_assurance" type="date" value="${esc(v.fin_assurance || '')}"></label>
    <label>Fin visite<input name="fin_visite" type="date" value="${esc(v.fin_visite || '')}"></label>
    <label>Fin agrément<input name="fin_agrement" type="date" value="${esc(v.fin_agrement || '')}"></label>
    <label>Fin autorisation<input name="fin_autorisation" type="date" value="${esc(v.fin_autorisation || '')}"></label>
    <label>Essieux<select name="essieux"><option value="2">2 essieux</option><option value="3">3 essieux</option></select></label>
    <label>Compteur de départ<input name="compteur_depart" type="number" min="0" step="1" value="${esc(v.compteur_depart ?? '')}"></label>
    <div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button><button class="btnr" type="button" id="veOff">Retirer du parc</button></div></form><p class="msg" id="veMsg"></p>`);
  const f = $('#veF'); f.type.value = v.type; f.chauffeur_id.value = v.chauffeur_id || ''; f.essieux.value = String(v.essieux || 2);
  f.onsubmit = async ev => { ev.preventDefault(); await modifier('vehicules', v.id, {charge_utile_kg: num(f.charge_utile_kg.value), type: f.type.value, marque: f.marque.value.trim() || null, chauffeur_id: f.chauffeur_id.value || null, conso_norme: num(f.conso_norme.value), fin_assurance: f.fin_assurance.value || null, fin_visite: f.fin_visite.value || null, fin_agrement: f.fin_agrement.value || null, fin_autorisation: f.fin_autorisation.value || null, essieux: +f.essieux.value || 2, compteur_depart: num(f.compteur_depart.value) || 0}); fermer(); };
  $('#veOff').onclick = async ev => { const x = ev.target; if (x.dataset.sure !== '1') { x.dataset.sure = '1'; x.textContent = 'Confirmer le retrait ?'; return; } await modifier('vehicules', v.id, {actif: false}); fermer(); };
});

/* ---------- Réglages ---------- */
VUES.reglages = {
  html() {
    const prod = peutEcrire('equipes'), flotte = ['admin', 'bureau'].includes(S.role);
    const liste = (t, titre, cols, champs) => `<div class="card"><h2>${titre}</h2><div class="scroll"><table class="stack"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}<th></th></tr></thead><tbody>${actifs(t).map(r => `<tr>${champs.map(c => `<td>${esc(typeof c === 'function' ? c(r) : r[c] ?? '')}</td>`).join('')}<td><button class="btn2 mini" type="button" data-rgedit="${t}" data-id="${esc(r.id)}">Modifier</button></td></tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="empty">Rien.</td></tr>`}</tbody></table></div><div class="row" style="margin-top:10px"><button class="btn2 mini" type="button" data-rgadd="${t}">Ajouter</button></div></div>`;
    let h = '';
    if (flotte) { const g = reglage('gazoil'), c = reglage('cuve'); h += `<div class="card"><h2>Gazoil et cuve</h2><form class="form" id="rgG"><label>Prix gazoil par défaut (DH/L)<input name="prix" type="number" step="0.01" min="0" value="${esc(g.prix ?? '')}"></label><label>Stock cuve de départ (L)<input name="stock_depart" type="number" step="1" min="0" value="${esc(c.stock_depart ?? '')}"></label><label>Date du stock de départ<input name="date_depart" type="date" value="${esc(c.date_depart || '')}"></label><label>Alerte cuve sous (L)<input name="seuil" type="number" step="100" min="0" value="${esc(c.seuil ?? 2000)}"></label><div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="rgGMsg"></p></div>`; }
    if (prod) h += `<div class="grid2">${liste('equipes', 'Équipes', ['Nom', 'Début', 'Fin'], ['nom', r => (r.debut || '').slice(0, 5), r => (r.fin || '').slice(0, 5)])}${liste('fours', 'Fours', ['Nom'], ['nom'])}${liste('machines', 'Machines', ['Nom', 'Étape'], ['nom', 'etape'])}${liste('produits', 'Produits', ['Produit', 'Briques / palette', 'Poids (kg)', 'Alerte stock'], [r => r.code + ' · ' + r.dimensions, 'briques_par_palette', 'poids_kg', 'stock_min'])}</div>`;
    h += reglagesPlus();
    return h || '<p class="empty">Aucun réglage pour ce compte.</p>';
  },
  lier() {
    lierReglagesPlus();
    const g = $('#rgG');
    if (g) g.onsubmit = async e => {
      e.preventDefault();
      const up = async (cle, valeur) => { const ex = (S.d.reglages || []).find(r => r.cle === cle); const {error} = await sb.from('reglages').upsert({cle, valeur: {...(ex?.valeur || {}), ...valeur}, maj_le: new Date().toISOString()}); if (error) throw error; };
      try { await up('gazoil', {prix: num(g.prix.value)}); await up('cuve', {stock_depart: num(g.stock_depart.value) || 0, date_depart: g.date_depart.value || null, seuil: num(g.seuil.value) ?? 2000}); say('#rgGMsg', 'Enregistré.', 1); synchroniser(); }
      catch (er) { say('#rgGMsg', estReseau(er) ? 'Il faut internet pour changer les réglages.' : 'Erreur : ' + er.message); }
    };
  }
};
const RGF = {
  equipes: r => `<label>Nom<input name="nom" required value="${esc(r?.nom || '')}"></label><label>Début<input name="debut" type="time" value="${esc((r?.debut || '').slice(0, 5))}"></label><label>Fin<input name="fin" type="time" value="${esc((r?.fin || '').slice(0, 5))}"></label><label>Objectif par jour (briques)<input name="objectif_jour" type="number" min="0" step="1" value="${esc(r?.objectif_jour ?? '')}"></label>`,
  fours: r => `<label class="full">Nom<input name="nom" required value="${esc(r?.nom || '')}"></label>`,
  machines: r => `<label>Nom<input name="nom" required value="${esc(r?.nom || '')}"></label><label>Étape<select name="etape">${['Préparation', 'Façonnage', 'Séchage', 'Cuisson', 'Emballage', 'Utilités', 'Autre'].map(x => `<option${r?.etape === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`,
  produits: r => `<label>Code<input name="code" required value="${esc(r?.code || '')}" placeholder="B10"></label><label>Dimensions<input name="dimensions" required value="${esc(r?.dimensions || '')}" placeholder="25×20"></label><label>Briques / palette<input name="briques_par_palette" type="number" min="0" step="1" value="${esc(r?.briques_par_palette ?? '')}"></label><label>Briques / wagon<input name="briques_par_wagon" type="number" min="0" step="1" value="${esc(r?.briques_par_wagon ?? '')}"></label><label>Poids d'une brique cuite (kg)<input name="poids_kg" type="number" min="0.01" step="0.01" value="${esc(r?.poids_kg ?? '')}"></label><label>Alerte stock sous (briques)<input name="stock_min" type="number" min="0" step="1" value="${esc(r?.stock_min ?? '')}"></label>`
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rgedit],[data-rgadd]'); if (!b) return;
  const t = b.dataset.rgedit || b.dataset.rgadd, r = b.dataset.id ? byId(t, b.dataset.id) : null;
  ouvrir(`<h2>${r ? 'Modifier' : 'Ajouter'}</h2><form class="form" id="rgF">${RGF[t](r)}<div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button>${r ? '<button class="btnr" type="button" id="rgOff">Retirer</button>' : ''}</div></form><p class="msg" id="rgMsg"></p>`);
  const f = $('#rgF');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = {}; for (const el of f.elements) if (el.name) d[el.name] = el.type === 'number' ? num(el.value) : (el.value.trim() || null);
    if (r) await modifier(t, r.id, d); else await ajouter(t, d);
    fermer();
  };
  const off = $('#rgOff'); if (off) off.onclick = async () => { await modifier(t, r.id, {actif: false}); fermer(); };
});

/* ---------- Comptes (administrateur) ---------- */
let COMPTES = null;
async function fn(body) {
  const {data, error} = await sb.functions.invoke('comptes', {body});
  if (error) { let m = error.message; try { const j = await error.context?.json?.(); if (j?.erreur) m = j.erreur; } catch (_) {} throw new Error(m); }
  if (data?.erreur) throw new Error(data.erreur);
  return data;
}
VUES.comptes = {
  html() {
    return `<div class="grid2"><div class="card"><h2>Les comptes</h2><p class="hint" style="margin-bottom:10px">Chacun se connecte avec son <b>identifiant</b> et son mot de passe. Personne ne peut créer de compte à part l'administrateur.</p><div class="scroll" id="aL"><p class="empty">${navigator.onLine ? 'Chargement…' : 'Il faut internet pour gérer les comptes.'}</p></div></div>
    <div class="card"><h2>Nouveau compte</h2><form class="form" id="aF" autocomplete="off">
      <label>Nom complet<input name="nom" required></label>
      <label>Identifiant<input name="identifiant" required autocapitalize="none" placeholder="ex : pompiste1"></label>
      <label>Rôle<select name="role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v.l}</option>`).join('')}</select></label>
      <label>Équipe<select name="equipe_id">${opts(actifs('equipes'), e => e.id, e => e.nom, '— Aucune —')}</select></label>
      <label class="full">Mot de passe (8 caractères minimum)<input name="mot_de_passe" type="password" autocomplete="new-password" required minlength="8"></label>
      <div class="full row"><button class="btn" type="submit">Créer le compte</button></div></form><p class="msg" id="aMsg"></p>
      <p class="hint">Donne l'identifiant et le mot de passe à la personne. Le chef d'équipe doit avoir une équipe.</p></div></div>`;
  },
  lier() {
    chargerComptes();
    const f = $('#aF');
    f.onsubmit = async e => {
      e.preventDefault();
      if (f.role.value === 'chef_equipe' && !f.equipe_id.value) return say('#aMsg', "Un chef d'équipe doit avoir une équipe.");
      const b = f.querySelector('button'); b.disabled = true;
      try { await fn({action: 'creer', nom: f.nom.value.trim(), identifiant: f.identifiant.value.trim(), role: f.role.value, equipe_id: f.equipe_id.value || null, mot_de_passe: f.mot_de_passe.value}); say('#aMsg', `Compte ${f.identifiant.value.trim()} créé.`, 1); f.reset(); chargerComptes(); }
      catch (er) { say('#aMsg', er.message); }
      b.disabled = false;
    };
  }
};
async function chargerComptes() {
  const el = $('#aL'); if (!el || !navigator.onLine) return;
  try { COMPTES = (await fn({action: 'liste'})).comptes; } catch (er) { el.innerHTML = `<p class="msg err">${esc(er.message)}</p>`; return; }
  COMPTES.sort((a, b) => a.role.localeCompare(b.role) || a.nom.localeCompare(b.nom));
  el.innerHTML = `<table class="stack"><thead><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th>État</th><th></th></tr></thead><tbody>${COMPTES.map(a => `<tr><td><b>${esc(a.nom)}</b>${a.id === S.user.id ? ' <span class="tag t">toi</span>' : ''}</td><td>${esc(a.identifiant)}</td><td>${esc(ROLES[a.role]?.l || a.role)}${a.equipe_id ? ' · ' + esc(nomDe('equipes', a.equipe_id)) : ''}</td><td>${a.actif ? '<span class="tag t">Actif</span>' : '<span class="tag r">Bloqué</span>'}</td><td><button class="btn2 mini" type="button" data-cedit="${esc(a.id)}">Modifier</button></td></tr>`).join('')}</tbody></table>`;
  etiquettes();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cedit]'); if (!b) return;
  const a = (COMPTES || []).find(x => x.id === b.dataset.cedit); if (!a) return;
  const moi = a.id === S.user.id;
  ouvrir(`<h2>${esc(a.nom)}</h2><form class="form" id="ceF" autocomplete="off">
    <label>Nom<input name="nom" value="${esc(a.nom)}"></label>
    <label>Rôle<select name="role" ${moi ? 'disabled' : ''}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}"${a.role === k ? ' selected' : ''}>${v.l}</option>`).join('')}</select></label>
    <label>Équipe<select name="equipe_id">${opts(actifs('equipes'), e => e.id, e => e.nom, '— Aucune —')}</select></label>
    ${moi ? '' : `<label class="chk full"><input type="checkbox" name="actif" ${a.actif ? 'checked' : ''}> Compte actif (décoche pour bloquer l'accès)</label>`}
    <div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form>
    <h3>Nouveau mot de passe</h3><form class="form" id="cpF" autocomplete="off"><label class="full">Mot de passe (8 caractères minimum)<input name="mdp" type="password" autocomplete="new-password" minlength="8" required></label><div class="full row"><button class="btn2" type="submit">Changer le mot de passe</button></div></form><p class="msg" id="ceMsg"></p>`);
  const f = $('#ceF'); f.equipe_id.value = a.equipe_id || '';
  f.onsubmit = async ev => { ev.preventDefault(); try { await fn({action: 'modifier', id: a.id, nom: f.nom.value.trim(), ...(moi ? {} : {role: f.role.value, actif: f.actif.checked}), equipe_id: f.equipe_id.value || null}); fermer(); chargerComptes(); } catch (er) { say('#ceMsg', er.message); } };
  const p = $('#cpF');
  p.onsubmit = async ev => { ev.preventDefault(); try { await fn({action: 'mot_de_passe', id: a.id, mot_de_passe: p.mdp.value}); p.reset(); say('#ceMsg', 'Mot de passe changé.', 1); } catch (er) { say('#ceMsg', er.message); } };
});

/* ---------- Magasin : pièces de rechange ---------- */
const PCAT = ['Roulement', 'Courroie', 'Chaîne / pignon', 'Filtre', 'Huile / graisse', 'Électricité', 'Moteur / réducteur', 'Hydraulique', 'Usure (filière, couteau, fil…)', 'Visserie', 'Outillage', 'Autre'];
const PUNIT = ['pièce', 'litre', 'kg', 'mètre', 'jeu', 'boîte'];
const MVT = {entree: 'Entrée', sortie: 'Sortie', retour: 'Retour', inventaire: 'Inventaire'};
const STATUT = {en_attente: ['o', 'En attente'], livree: ['t', 'Livrée'], refusee: ['r', 'Refusée'], annulee: ['g', 'Annulée']};
const pieceNom = id => { const p = byId('pieces', id); return p ? p.nom + (p.reference ? ' (' + p.reference + ')' : '') : '?'; };
function stockPieces() {
  const R = {};
  for (const p of rows('pieces')) R[p.id] = {q: 0, cmup: num(p.prix) || 0};
  const mv = rows('stock_mouvements').slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.saisi_le || '').localeCompare(String(b.saisi_le || '')));
  for (const x of mv) {
    const r = R[x.piece_id] ??= {q: 0, cmup: 0}, q = num(x.quantite) || 0;
    if (x.type === 'entree') { const pr = num(x.prix_unitaire); if (pr != null) r.cmup = r.q > 0 ? (r.q * r.cmup + q * pr) / (r.q + q) : pr; r.q += q; }
    else if (x.type === 'retour') r.q += q;
    else if (x.type === 'sortie') r.q -= q;
    else if (x.type === 'inventaire') r.q = q;
  }
  return R;
}
const piecesMachine = mid => rows('machine_pieces').filter(l => l.machine_id === mid && byId('pieces', l.piece_id)?.actif !== false && byId('pieces', l.piece_id)).sort((a, b) => (a.ordre ?? 1e6) - (b.ordre ?? 1e6));
const sansAccent = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cherche = (q, ...champs) => { const t = sansAccent(champs.join(' ')); return sansAccent(q).split(/\s+/).every(m => t.includes(m)); };
const itEs = p => [p.nom_it && 'IT : ' + p.nom_it, p.nom_es && 'ES : ' + p.nom_es].filter(Boolean).join(' · ');
// liste déroulante des articles, rangée par machine (les mêmes noms existent sur plusieurs machines)
function optsPieces() {
  const mach = new Map(rows('machine_pieces').map(l => [l.piece_id, l.machine_id])), G = new Map([['Magasin général', []]]);
  for (const m of actifs('machines')) G.set(m.nom, []);
  for (const p of actifs('pieces')) { const n = nomDe('machines', mach.get(p.id)); (G.get(n) || G.get('Magasin général')).push(p); }
  return '<option value="">— Choisir —</option>' + [...G].filter(([, L]) => L.length).map(([n, L]) => `<optgroup label="${esc(n)}">${L.map(p => `<option value="${esc(p.id)}">${esc(p.nom + (p.reference ? ' (' + p.reference + ')' : ''))}</option>`).join('')}</optgroup>`).join('');
}
// catalogue de départ (catalogue.json) : n'ajoute que ce qui manque, ne modifie jamais un article existant
async function chargerCatalogue(btn) {
  if (!navigator.onLine) return say('#catMsg', 'Il faut internet pour charger le catalogue.');
  btn.disabled = true; say('#catMsg', 'Chargement…');
  try {
    const rep = await fetch('catalogue.json'); if (!rep.ok) throw new Error('catalogue introuvable');
    const cat = await rep.json(), P = [], L = [];
    for (const m of rows('machines')) (cat[m.nom] || []).forEach(([id, groupe, usure, nom, nom_it, nom_es, categorie, unite], i) => {
      if (byId('pieces', id)) return;
      P.push({id, nom, nom_it, nom_es, categorie, unite}); L.push({machine_id: m.id, piece_id: id, quantite: null, groupe, usure: !!usure, ordre: i + 1});
    });
    for (const [t, R, c] of [['pieces', P, 'id'], ['machine_pieces', L, 'machine_id,piece_id']]) for (let i = 0; i < R.length; i += 200) {
      const {error} = await sb.from(t).upsert(R.slice(i, i + 200), {onConflict: c, ignoreDuplicates: true}); if (error) throw error;
    }
    await synchroniser(); render(true);
  } catch (e) { btn.disabled = false; say('#catMsg', 'Catalogue non chargé : ' + (e.message || e) + '. Réessaie.'); }
}
document.addEventListener('click', e => { const b = e.target.closest('#catBtn'); if (b) chargerCatalogue(b); });
const urgOrd = {'Machine arrêtée': 0, 'Urgente': 1, 'Normale': 2};
const tagUrg = u => `<span class="tag ${u === 'Machine arrêtée' ? 'r' : u === 'Urgente' ? 'o' : 'g'}">${esc(u)}</span>`;
const quand = s => s ? dmy(s.slice(0, 10)) + ' ' + hm(s) : '';

VUES.magasin = {
  html() {
    const ecr = peutEcrire('stock_mouvements'), traite = ['admin', 'magasinier'].includes(S.role);
    return `<div class="kpis" id="mK"></div>
    ${peutLire('demandes_pieces') ? `<div class="card"><h2>Demandes de pièces ${traite ? 'à traiter' : 'en attente'}</h2><div class="scroll" id="mD"></div></div>` : ''}
    <div class="grid2">
      ${ecr ? `<div class="card"><h2>Mouvement de stock</h2><form class="form" id="mF" autocomplete="off">
        <label>Mouvement<select name="type"><option value="entree">Entrée (achat reçu)</option><option value="sortie">Sortie (pièce donnée)</option><option value="retour">Retour au magasin</option><option value="inventaire">Inventaire (quantité comptée)</option></select></label>
        <label class="full">Article<select name="piece_id" required>${optsPieces()}</select></label>
        <label>Quantité<input name="quantite" type="number" min="0" step="0.01" inputmode="decimal" required></label>
        <label>Date<input name="date" type="date" required value="${today()}"></label>
        <label data-m="entree">Prix unitaire (DH)<input name="prix_unitaire" type="number" min="0" step="0.01" inputmode="decimal"></label>
        <label data-m="entree">Fournisseur<input name="fournisseur" list="fourL"></label>
        <label data-m="entree">N° facture / BL<input name="bon"></label>
        <label data-m="sortie retour" class="full">Machine<select name="machine_id">${machineOpts('— Aucune machine —')}</select></label>
        <label data-m="sortie retour" class="full">Véhicule<select name="vehicule_id">${opts(actifs('vehicules'), v => v.id, v => v.matricule, '— Aucun véhicule —')}</select></label>
        <label data-m="sortie retour inventaire" class="full">Motif / remarque<input name="motif"></label>
        <p class="full hint" id="mPrev">Choisis un article pour voir son stock.</p>
        <div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="mMsg"></p>
        <datalist id="fourL">${[...new Set(rows('stock_mouvements').map(x => x.fournisseur).filter(Boolean))].sort().map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>` : ''}
      <div class="card"><h2>Pièces par machine</h2>${['admin', 'magasinier'].includes(S.role) && !rows('machine_pieces').some(l => l.groupe) ? `<p class="hint">Catalogue de départ : les pièces de rechange de toutes les machines, avec les noms italien et espagnol.</p><div class="row" style="margin:8px 0 12px"><button class="btn" type="button" id="catBtn">Charger le catalogue des pièces</button></div>` : ''}<p class="msg" id="catMsg"></p><select id="pmM" aria-label="Machine">${machineOpts('— Choisis une machine —')}</select><div class="scroll" id="pmL" style="margin-top:10px"></div></div>
    </div>
    <div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Articles</h2><input type="search" id="aS" placeholder="Chercher un article" style="max-width:240px">${ecr ? '<button class="btn2 mini" type="button" id="artAdd">Nouvel article</button>' : ''}</div><div class="scroll" id="artL"></div></div>
    <div class="card"><h2>Derniers mouvements</h2><div class="scroll" id="mvL"></div></div>`;
  },
  lier() {
    $('#aS').oninput = () => majListes();
    $('#pmM').onchange = () => majListes();
    const a = $('#artAdd'); if (a) a.onclick = () => ficheArticle(null);
    const f = $('#mF'); if (!f) return;
    const mode = () => { $$('#mF [data-m]').forEach(el => el.hidden = !el.dataset.m.split(' ').includes(f.type.value)); prev(); };
    const prev = () => { const p = byId('pieces', f.piece_id.value), r = p ? stockPieces()[p.id] || {q: 0, cmup: 0} : null; $('#mPrev').innerHTML = p ? `Stock : <b>${fmt(r.q, 2)} ${esc(p.unite || '')}</b> · prix moyen <b>${fmt(r.cmup, 2)} DH</b>${p.emplacement ? ' · ' + esc(p.emplacement) : ''}` : 'Choisis un article pour voir son stock.'; };
    f.type.onchange = mode; f.piece_id.onchange = prev; mode();
    f.onsubmit = async e => {
      e.preventDefault();
      const t = f.type.value, p = byId('pieces', f.piece_id.value), q = num(f.quantite.value);
      if (!p) return say('#mMsg', "Choisis l'article.");
      if (q == null || q < 0 || (t !== 'inventaire' && q === 0)) return say('#mMsg', 'Indique la quantité.');
      const R = stockPieces()[p.id] || {q: 0, cmup: 0};
      if (t === 'entree' && num(f.prix_unitaire.value) == null) return say('#mMsg', 'Indique le prix unitaire.');
      if (t === 'sortie' && q > R.q + 1e-9 && !confirm(`Le stock n'est que de ${fmt(R.q, 2)}. Enregistrer quand même ?`)) return;
      const row = {type: t, piece_id: p.id, quantite: q, date: f.date.value};
      if (t === 'entree') Object.assign(row, {prix_unitaire: num(f.prix_unitaire.value), fournisseur: f.fournisseur.value.trim() || null, bon: f.bon.value.trim() || null});
      if (t === 'sortie' || t === 'retour') Object.assign(row, {machine_id: f.machine_id.value || null, vehicule_id: f.vehicule_id.value || null, cout: t === 'sortie' ? Math.round(q * R.cmup * 100) / 100 : null});
      if (t !== 'entree') row.motif = f.motif.value.trim() || null;
      await ajouter('stock_mouvements', row);
      const keep = {type: t, date: f.date.value};
      render(true); requestAnimationFrame(() => { const g = $('#mF'); if (!g) return; g.type.value = keep.type; g.date.value = keep.date; g.type.dispatchEvent(new Event('change')); say('#mMsg', `${MVT[t]} enregistrée : ${p.nom} × ${fmt(q, 2)}.`, 1); });
    };
  },
  listes() {
    const R = stockPieces(), P = actifs('pieces'), traite = ['admin', 'magasinier'].includes(S.role);
    const val = P.reduce((a, p) => a + Math.max(0, R[p.id]?.q || 0) * (R[p.id]?.cmup || 0), 0);
    const bas = P.filter(p => num(p.stock_min) != null && (R[p.id]?.q || 0) <= num(p.stock_min));
    const att = rows('demandes_pieces').filter(d => d.statut === 'en_attente');
    const mk = $('#mK'); if (mk) mk.innerHTML = kpi(att.length ? 'r' : 't', 'Demandes en attente', fmt(att.length), att.filter(d => d.urgence === 'Machine arrêtée').length + ' machine(s) arrêtée(s)') + kpi('', 'Articles', fmt(P.length)) + kpi('t', 'Valeur du stock', fmt(val) + ' DH') + kpi(bas.length ? 'y' : '', 'À commander', fmt(bas.length), 'sous le minimum');
    const md = $('#mD');
    if (md) {
      const L = att.sort((a, b) => (urgOrd[a.urgence] ?? 9) - (urgOrd[b.urgence] ?? 9) || String(a.saisi_le).localeCompare(String(b.saisi_le)));
      md.innerHTML = `<table class="stack"><thead><tr><th>Demandé le</th><th>Par</th><th>Machine</th><th>Pièce</th><th class="n">Qté</th><th>Motif</th><th>Urgence</th><th></th></tr></thead><tbody>${L.map(d => { const st = d.piece_id ? R[d.piece_id]?.q ?? 0 : null; return `<tr><td>${quand(d.saisi_le)}${d._attente ? ' <span class="tag o">envoi…</span>' : ''}</td><td>${esc(d.demandeur_nom || '')}${d.equipe_id ? '<br><small style="color:var(--mut)">' + esc(nomDe('equipes', d.equipe_id)) + '</small>' : ''}</td><td><b>${esc(nomDe('machines', d.machine_id))}</b></td><td>${d.piece_id ? esc(pieceNom(d.piece_id)) + `<br><small style="color:${st < d.quantite ? '#ff8a73' : 'var(--mut)'}">stock ${fmt(st, 2)}</small>` : '<span class="tag o">Hors catalogue</span> ' + esc(d.piece_libre)}</td><td class="n">${fmt(d.quantite, 2)}</td><td>${esc(d.motif)} · ${esc(d.description)}</td><td>${tagUrg(d.urgence)}</td><td>${traite && !d._attente ? `<div class="row" style="gap:6px"><button class="btn mini" type="button" data-livrer="${esc(d.id)}">Livrer</button><button class="btn2 mini" type="button" data-refuser="${esc(d.id)}">Refuser</button></div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">Aucune demande en attente.</td></tr>'}</tbody></table>`;
    }
    const q = ($('#aS')?.value || '').trim().toLowerCase(), ecr = peutEcrire('pieces');
    const al = $('#artL');
    const mNoms = id => rows('machine_pieces').filter(l => l.piece_id === id).map(l => nomDe('machines', l.machine_id)).join(' ');
    const PF = P.filter(p => !q || cherche(q, p.nom, p.nom_it, p.nom_es, p.reference, p.categorie, p.emplacement, mNoms(p.id)));
    if (al) al.innerHTML = `<table class="stack"><thead><tr><th>Article</th><th>Catégorie</th><th class="n">Stock</th><th class="n">Minimum</th><th>Emplacement</th><th class="n">Prix moyen</th><th>Machines</th><th></th></tr></thead><tbody>${PF.slice(0, 100).map(p => { const r = R[p.id] || {q: 0, cmup: 0}, mn = num(p.stock_min), ms = rows('machine_pieces').filter(l => l.piece_id === p.id).map(l => nomDe('machines', l.machine_id)).filter(Boolean); return `<tr><td><b>${esc(p.nom)}</b>${p.reference ? '<br><small style="color:var(--mut)">' + esc(p.reference) + '</small>' : ''}</td><td>${esc(p.categorie)}</td><td class="n"><span class="tag ${r.q <= 0 ? 'r' : mn != null && r.q <= mn ? 'o' : 't'}">${fmt(r.q, 2)} ${esc(p.unite || '')}</span></td><td class="n">${mn != null ? fmt(mn) : '—'}</td><td>${esc(p.emplacement)}</td><td class="n">${fmt(r.cmup, 2)}</td><td>${esc(ms.join(', '))}</td><td>${ecr ? `<button class="btn2 mini" type="button" data-art="${esc(p.id)}">Modifier</button>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="8" class="empty">${P.length ? 'Aucun résultat.' : 'Aucun article. Crée-les avec « Nouvel article ».'}</td></tr>`}</tbody></table>${PF.length > 100 ? `<p class="hint">100 articles affichés sur ${fmt(PF.length)}. Écris un nom de pièce ou de machine pour trouver les autres.</p>` : ''}`;
    const pm = $('#pmL'), mid = $('#pmM')?.value;
    if (pm) {
      const L = mid ? piecesMachine(mid) : [], edit = peutEcrire('machine_pieces');
      pm.innerHTML = !mid ? '<p class="empty">Choisis une machine pour voir ses pièces de rechange.</p>' : `<table class="stack"><thead><tr><th>Pièce</th><th class="n">Qté montée</th><th class="n">Stock</th><th></th></tr></thead><tbody>${L.map(l => { const r = R[l.piece_id] || {q: 0}; return `<tr><td>${esc(pieceNom(l.piece_id))}${l.usure ? ' <span class="tag o">usure</span>' : ''}<br><small style="color:var(--mut)">${esc([l.groupe, itEs(byId('pieces', l.piece_id))].filter(Boolean).join(' · '))}</small>${l.remarque ? '<br><small style="color:var(--mut)">' + esc(l.remarque) + '</small>' : ''}</td><td class="n">${fmt(l.quantite, 2)}</td><td class="n"><span class="tag ${r.q <= 0 ? 'r' : 't'}">${fmt(r.q, 2)}</span></td><td>${edit ? `<button class="btn2 mini" type="button" data-pmdel="${esc(l.id)}">Retirer</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">Aucune pièce liée à cette machine.</td></tr>'}</tbody></table>${edit ? `<div class="row" style="margin-top:10px"><select id="pmP" style="flex:2;min-width:180px" aria-label="Pièce">${optsPieces()}</select><input id="pmQ" type="number" min="0" step="1" value="1" style="max-width:90px" aria-label="Quantité montée"><button class="btn2 mini" type="button" id="pmAdd">Ajouter</button></div>` : ''}`;
      const add = $('#pmAdd'); if (add) add.onclick = async () => { const pid = $('#pmP').value; if (!pid || L.some(l => l.piece_id === pid)) return; await ajouter('machine_pieces', {machine_id: mid, piece_id: pid, quantite: num($('#pmQ').value) || 1}); };
    }
    const mv = $('#mvL');
    if (mv) mv.innerHTML = `<table class="stack"><thead><tr><th>Date</th><th>Type</th><th>Article</th><th class="n">Quantité</th><th>Machine / fournisseur</th><th>Motif / bon</th><th></th></tr></thead><tbody>${rows('stock_mouvements').slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.saisi_le || '').localeCompare(String(a.saisi_le || ''))).slice(0, 60).map(x => `<tr><td>${dmy(x.date)}${x._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td><span class="tag ${x.type === 'sortie' ? 'o' : x.type === 'inventaire' ? 'y' : 't'}">${MVT[x.type]}</span>${x.demande_id ? ' <span class="tag g">demande</span>' : ''}</td><td>${esc(pieceNom(x.piece_id))}</td><td class="n">${x.type === 'sortie' ? '−' : x.type === 'inventaire' ? '=' : '+'} ${fmt(x.quantite, 2)}</td><td>${esc(x.machine_id ? nomDe('machines', x.machine_id) : x.vehicule_id ? nomDe('vehicules', x.vehicule_id, 'matricule') : x.fournisseur || '')}</td><td>${esc(x.bon || x.motif || '')}</td><td>${x.demande_id ? '' : btnSuppr('stock_mouvements', x)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Aucun mouvement.</td></tr>'}</tbody></table>`;
  }
};
document.addEventListener('click', async e => {
  const d = e.target.closest('[data-pmdel]'); if (d) { await effacer('machine_pieces', d.dataset.pmdel); return; }
  const a = e.target.closest('[data-art]'); if (a) { ficheArticle(byId('pieces', a.dataset.art)); return; }
  const l = e.target.closest('[data-livrer],[data-refuser]'); if (!l) return;
  const id = l.dataset.livrer || l.dataset.refuser, dm = byId('demandes_pieces', id); if (!dm) return;
  const liv = !!l.dataset.livrer, st = dm.piece_id ? (stockPieces()[dm.piece_id]?.q ?? 0) : null;
  ouvrir(`<h2>${liv ? 'Livrer' : 'Refuser'} la demande</h2><p class="hint"><b>${esc(nomDe('machines', dm.machine_id))}</b> · ${esc(dm.piece_id ? pieceNom(dm.piece_id) : dm.piece_libre)} × ${fmt(dm.quantite, 2)}<br>Demandé par ${esc(dm.demandeur_nom || '')} le ${quand(dm.saisi_le)} · ${esc(dm.motif)} : ${esc(dm.description)}</p>
  <form class="form" id="trF">${liv ? `<label>Quantité livrée<input name="q" type="number" min="0.01" step="0.01" value="${esc(dm.quantite)}" required></label>${st != null ? `<p class="hint">Stock actuel : <b>${fmt(st, 2)}</b>. La sortie de stock est enregistrée automatiquement au nom de la machine.</p>` : '<p class="hint">Pièce hors catalogue : aucune sortie de stock automatique.</p>'}` : ''}<label class="full">${liv ? 'Remarque (facultatif)' : 'Raison du refus'}<input name="r" ${liv ? '' : 'required'}></label><div class="full row"><button class="${liv ? 'btn' : 'btnr'}" type="submit">${liv ? 'Confirmer la livraison' : 'Refuser'}</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form>`);
  $('#trF').onsubmit = async ev => { ev.preventDefault(); const f = ev.target; await modifier('demandes_pieces', dm.id, liv ? {statut: 'livree', quantite_livree: num(f.q.value), reponse: f.r.value.trim() || null} : {statut: 'refusee', reponse: f.r.value.trim()}); fermer(); };
});
function ficheArticle(p) {
  ouvrir(`<h2>${p ? 'Modifier : ' + esc(p.nom) : 'Nouvel article'}</h2><form class="form" id="arF" autocomplete="off">
    <label>Nom<input name="nom" required value="${esc(p?.nom || '')}"></label>
    <label>Référence<input name="reference" value="${esc(p?.reference || '')}"></label>
    <label>Catégorie<select name="categorie">${PCAT.map(c => `<option${p?.categorie === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Unité<select name="unite">${PUNIT.map(c => `<option${p?.unite === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Stock minimum (alerte)<input name="stock_min" type="number" min="0" step="1" value="${esc(p?.stock_min ?? '')}"></label>
    <label>Emplacement<input name="emplacement" value="${esc(p?.emplacement || '')}" placeholder="Rayon, étagère…"></label>
    <label>Prix d'achat (DH)<input name="prix" type="number" min="0" step="0.01" value="${esc(p?.prix ?? '')}"></label>
    ${p ? '' : `<label>Quantité en stock aujourd'hui<input name="depart" type="number" min="0" step="0.01" placeholder="0"></label>`}
    <div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button>${p ? '<button class="btnr" type="button" id="arOff">Retirer</button>' : ''}</div></form><p class="msg" id="arMsg"></p>`);
  const f = $('#arF');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const ref = f.reference.value.trim().toUpperCase() || null, nom = f.nom.value.trim().replace(/\s+/g, ' ');
    if (ref && rows('pieces').some(x => x.id !== p?.id && (x.reference || '').toUpperCase() === ref)) return say('#arMsg', 'Cette référence existe déjà.');
    const d = {nom, reference: ref, categorie: f.categorie.value, unite: f.unite.value, stock_min: num(f.stock_min.value), emplacement: f.emplacement.value.trim() || null, prix: num(f.prix.value)};
    if (p) await modifier('pieces', p.id, d);
    else { const r = await ajouter('pieces', d); const q = num(f.depart.value); if (q) await ajouter('stock_mouvements', {type: 'inventaire', piece_id: r.id, quantite: q, date: today(), motif: 'Stock de départ'}); }
    fermer();
  };
  const off = $('#arOff'); if (off) off.onclick = async ev => { const x = ev.target; if (x.dataset.sure !== '1') { x.dataset.sure = '1'; x.textContent = 'Confirmer ?'; return; } await modifier('pieces', p.id, {actif: false}); fermer(); };
}

/* ---------- Demandes de pièces (chef d'équipe / production) ---------- */
VUES.demandes = {
  html() {
    const ecr = peutEcrire('demandes_pieces');
    if (S.role === 'chef_equipe' && !S.profil.equipe_id) return '<p class="hint"><b>Aucune équipe n’est liée à ton compte.</b> Demande à l’administrateur de te mettre dans une équipe.</p>';
    return `<div class="grid2">${ecr ? `<div class="card"><h2>Nouvelle demande de pièce</h2>
      <p class="hint" style="margin-bottom:12px">La demande est enregistrée avec ton nom, la date et l'heure. Le magasinier la livre ou la refuse, et sa réponse est enregistrée aussi.</p>
      <form class="form" id="dF" autocomplete="off">
        <label class="full">Machine<select name="machine_id" required>${machineOpts()}</select></label>
        <div class="full choixp"><input type="hidden" name="piece_id"><label>Pièce<input id="dQ" type="search" placeholder="Chercher : hélice, camicia, correa…" hidden></label><div id="dP" class="plist"><p class="empty">Choisis d'abord la machine.</p></div></div>
        <label class="full" id="dLib" hidden>Pièce (hors catalogue)<input name="piece_libre" placeholder="Nom et référence de la pièce"></label>
        <label>Quantité<input name="quantite" type="number" min="0.01" step="0.01" value="1" required></label>
        <label>Motif<select name="motif"><option>Panne</option><option>Usure</option><option>Entretien</option><option>Casse</option><option>Autre</option></select></label>
        <label>Urgence<select name="urgence"><option>Normale</option><option>Urgente</option><option>Machine arrêtée</option></select></label>
        <label>Équipe<select name="equipe_id">${equipeOpts()}</select></label>
        <label class="full">Ce qui s'est passé<textarea name="description" rows="2" required placeholder="Ex : roulement du moteur cassé, la machine fait du bruit"></textarea></label>
        <div class="full row"><button class="btn" type="submit">Envoyer au magasin</button></div></form><p class="msg" id="dMsg"></p></div>` : ''}
      <div class="card"><h2>${S.role === 'chef_equipe' ? 'Mes demandes' : 'Demandes'}</h2><div class="scroll" id="dL"></div></div></div>`;
  },
  lier() {
    const f = $('#dF'); if (!f) return;
    if (f.equipe_id) f.equipe_id.value = S.profil.equipe_id || equipeDuMoment() || '';
    const ligne = (id, nom, sous, usure) => `<button type="button" class="pch" data-p="${esc(id)}" aria-pressed="${f.piece_id.value === id}"><span><b>${esc(nom)}</b>${sous ? `<small>${esc(sous)}</small>` : ''}</span>${usure ? '<i class="tag o">usure</i>' : ''}</button>`;
    const dessiner = () => {
      const mid = f.machine_id.value, box = $('#dP'), q = $('#dQ').value.trim(), sel = f.piece_id.value;
      $('#dQ').hidden = !mid || !!sel;
      $('#dLib').hidden = sel !== '__libre';
      if (!mid) { box.innerHTML = '<p class="empty">Choisis d\'abord la machine.</p>'; return; }
      const lbl = p => p.nom + (p.reference ? ' (' + p.reference + ')' : ''), L = piecesMachine(mid);
      if (sel) {
        const p = byId('pieces', sel), l = L.find(x => x.piece_id === sel);
        box.innerHTML = ligne(sel, p ? lbl(p) : 'Autre pièce (pas dans la liste)', p ? itEs(p) : '', l?.usure) + '<button type="button" class="btn2 mini" data-p="">Changer de pièce</button>';
        return;
      }
      const G = new Map();
      for (const l of L) { const p = byId('pieces', l.piece_id); if (q && !cherche(q, p.nom, p.nom_it, p.nom_es, p.reference, l.groupe)) continue; const g = l.groupe || 'Pièces de cette machine'; if (!G.has(g)) G.set(g, []); G.get(g).push(ligne(p.id, lbl(p), itEs(p), l.usure)); }
      const ids = new Set(L.map(l => l.piece_id)), liees = new Set(rows('machine_pieces').map(l => l.piece_id));
      const autres = actifs('pieces').filter(p => !ids.has(p.id) && !liees.has(p.id) && (!q || cherche(q, p.nom, p.nom_it, p.nom_es, p.reference)));
      if (autres.length) G.set('Magasin général', autres.slice(0, 40).map(p => ligne(p.id, lbl(p), itEs(p))));
      box.innerHTML = ([...G].map(([g, h]) => `<h3>${esc(g)}</h3>${h.join('')}`).join('') || `<p class="empty">${q ? 'Aucune pièce trouvée.' : 'Aucune pièce enregistrée pour cette machine.'}</p>`) + ligne('__libre', 'Autre pièce (pas dans la liste)');
    };
    f.machine_id.onchange = () => { f.piece_id.value = ''; $('#dQ').value = ''; dessiner(); };
    $('#dQ').oninput = dessiner;
    $('#dQ').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
    $('#dP').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; f.piece_id.value = b.dataset.p; dessiner(); $('#dP').scrollTop = 0; };
    f.onsubmit = async e => {
      e.preventDefault();
      const lib = f.piece_id.value === '__libre', q = num(f.quantite.value), desc = f.description.value.trim();
      if (!f.machine_id.value) return say('#dMsg', 'Choisis la machine.');
      if (!f.piece_id.value || (lib && !f.piece_libre.value.trim())) return say('#dMsg', 'Choisis ou écris la pièce.');
      if (!q || q <= 0) return say('#dMsg', 'Indique la quantité.');
      if (!desc) return say('#dMsg', "Explique ce qui s'est passé.");
      await ajouter('demandes_pieces', {date: today(), equipe_id: f.equipe_id.value || null, machine_id: f.machine_id.value, piece_id: lib ? null : f.piece_id.value, piece_libre: lib ? f.piece_libre.value.trim() : null, quantite: q, motif: f.motif.value, urgence: f.urgence.value, description: desc, demandeur_nom: S.profil.nom, statut: 'en_attente'});
      render(true); requestAnimationFrame(() => say('#dMsg', 'Demande envoyée au magasin.' + (navigator.onLine ? '' : ' Gardée sur ce téléphone, envoi dès le retour d’internet.'), 1));
    };
  },
  listes() {
    const el = $('#dL'); if (!el) return;
    const L = rows('demandes_pieces').slice().sort((a, b) => String(b.saisi_le || '').localeCompare(String(a.saisi_le || ''))).slice(0, 80);
    el.innerHTML = `<table class="stack"><thead><tr><th>Demandé le</th><th>Machine</th><th>Pièce</th><th class="n">Qté</th><th>État</th><th>Réponse du magasin</th><th></th></tr></thead><tbody>${L.map(d => { const [c, l] = STATUT[d.statut] || ['g', d.statut]; return `<tr><td>${quand(d.saisi_le) || dmy(d.date)}${d._attente ? ' <span class="tag o">envoi…</span>' : ''}<br><small style="color:var(--mut)">${esc(d.demandeur_nom || '')}</small></td><td><b>${esc(nomDe('machines', d.machine_id))}</b><br><small style="color:var(--mut)">${esc(d.motif)} · ${esc(d.description)}</small></td><td>${esc(d.piece_id ? pieceNom(d.piece_id) : d.piece_libre)}</td><td class="n">${fmt(d.quantite, 2)}</td><td><span class="tag ${c}">${l}</span> ${tagUrg(d.urgence)}</td><td>${d.traite_le ? `${esc(d.traite_nom || '')} · ${quand(d.traite_le)}${d.statut === 'livree' ? '<br>Livré : ' + fmt(d.quantite_livree, 2) : ''}${d.reponse ? '<br>' + esc(d.reponse) : ''}` : '—'}</td><td>${d.statut === 'en_attente' && d.saisi_par === S.user.id && !d._attente ? `<button class="btn2 mini" type="button" data-annuler="${esc(d.id)}">Annuler</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Aucune demande.</td></tr>'}</tbody></table>`;
  }
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-annuler]'); if (!b) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirmer ?'; return; }
  await modifier('demandes_pieces', b.dataset.annuler, {statut: 'annulee'});
});

/* ---------- dialogue ---------- */
function ouvrir(html) { $('#dlgBody').innerHTML = html; const d = $('#dlg'); if (!d.open) d.showModal(); etiquettes(); }
function fermer() { const d = $('#dlg'); if (d.open) d.close(); }
document.addEventListener('click', e => { if (e.target.closest('[data-fermer]')) fermer(); });
function montrerEchecs() {
  ouvrir(`<h2>Saisies refusées par le serveur</h2><p class="hint">Ces saisies n'ont pas été enregistrées (droits ou données invalides). Note-les et refais-les si besoin.</p><ul class="alerts">${S.echecs.map(o => `<li style="--c:var(--r)"><b>${esc(o.t)} · ${esc(o.row?.date || '')}</b>${esc(o.err)}</li>`).join('')}</ul><div class="row"><button class="btn2" type="button" id="echOk">Vider la liste</button><button class="btn2" type="button" data-fermer>Fermer</button></div>`);
  $('#echOk').onclick = async () => { S.echecs = []; await KV.set('echecs', []); netUI(); fermer(); };
}
$('#menuBtn').addEventListener('click', () => {
  ouvrir(`<h2>${esc(S.profil?.nom || '')}</h2><p class="hint">${esc(ROLES[S.role]?.l || '')}${S.profil?.equipe_id ? ' · ' + esc(nomDe('equipes', S.profil.equipe_id)) : ''}<br>Dernière mise à jour : ${S.synchro ? dmy(S.synchro.slice(0, 10)) + ' ' + hm(S.synchro) : 'jamais'} · ${S.ops.length} saisie(s) en attente · version ${VERSION}</p>
  <div class="row"><button class="btn2" type="button" id="syncBtn">Mettre à jour maintenant</button><button class="btnr" type="button" id="outBtn">Se déconnecter</button><button class="btn2" type="button" data-fermer>Fermer</button></div>`);
  $('#syncBtn').onclick = () => { fermer(); synchroniser(true); };
  $('#outBtn').onclick = () => { fermer(); deconnecter(); };
});

/* ---------- démarrage ---------- */
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('DOMContentLoaded', async () => { // après le chargement de tous les modules
  const {data} = await sb.auth.getSession();
  if (data?.session?.user) demarrer(data.session.user); else montrerLogin();
  sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT' && S.user) montrerLogin('Session terminée. Reconnecte-toi.'); });
});
