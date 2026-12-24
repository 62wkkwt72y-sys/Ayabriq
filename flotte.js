'use strict';
/* =====================================================================
   AYABRIQ — suivi de la flotte : tableau, atelier (pannes), pneus,
   échéances, fiche véhicule. Données dans Supabase (tables pannes,
   pneus, documents, vehicules, pleins), saisie hors ligne comme le reste.
   ===================================================================== */

const DOCS = [['assurance', 'fin_assurance', 'Assurance'], ['visite', 'fin_visite', 'Visite technique'], ['agrement', 'fin_agrement', 'Agrément'], ['autorisation', 'fin_autorisation', 'Autorisation zone interdite']];
const alerteJ = () => num(reglage('alertes').documents) ?? 7; // jours avant l'échéance
const ROUTIERS = ['camion', 'tracteur', 'semi', 'remorque', 'potchar'];
function docsOf(v) {
  if (ROUTIERS.includes(v.type)) return DOCS;
  if (['voiture', 'pickup'].includes(v.type)) return DOCS.slice(0, 2);
  return DOCS.slice(0, 1); // engins : assurance seulement
}
const joursAvant = d => d ? Math.round((new Date(d + 'T12:00') - new Date(today() + 'T12:00')) / 864e5) : null;
const tagDate = (d, vide = '—') => { const j = joursAvant(d); return d ? `<span class="tag ${j < 0 ? 'r' : j <= alerteJ() ? 'o' : 't'}">${dmy(d)}</span>` : `<span class="tag g">${vide}</span>`; };
const vmat = id => nomDe('vehicules', id, 'matricule') || '?';
const lienV = id => `<a href="#" data-fiche="${esc(id)}" style="color:var(--ink);font-weight:700">${esc(vmat(id))}</a>`;
const coutPanne = p => (num(p.cout_pieces) || 0) + (num(p.cout_main_oeuvre) || 0);
const lire = t => peutLire(t) ? rows(t) : [];
const vehOpts = (filtre = () => true, vide = '— Choisir —') => opts(actifs('vehicules').filter(filtre), v => v.id, v => v.matricule + (v.marque ? ' · ' + v.marque : '') + ' (' + (VTYPES[v.type] || v.type) + ')', vide);
const compteurActuel = (id, PB) => { const v = byId('vehicules', id), arr = (PB || pleinsCalc())[id] || []; return Math.max(num(v?.compteur_depart) || 0, ...arr.map(p => num(p.compteur) || 0)); };
const moisOpts = sel => { const out = []; let [y, m] = today().slice(0, 7).split('-').map(Number); for (let i = 0; i < 13; i++) { const k = y + '-' + pad(m); out.push(`<option value="${k}"${k === sel ? ' selected' : ''}>${moisLbl(k)}</option>`); m--; if (m < 1) { m = 12; y--; } } return out.join(''); };

/* ---------- échéances : liste de tout ce qui expire ---------- */
function echeancesListe() {
  const out = [];
  for (const v of actifs('vehicules')) for (const [k, champ, n] of docsOf(v)) { const d = v[champ]; out.push({v, k, champ, n, d, j: joursAvant(d)}); }
  return out;
}

/* ---------- pneus : état de chaque position ---------- */
const MONTAGE = ['Changement neuf', 'Occasion / rechapé'];
const POS_AV = ['AV gauche', 'AV droite'], POS_AR = ['AR gauche ext.', 'AR gauche int.', 'AR droite int.', 'AR droite ext.'], POS_E3 = ['Essieu 3 gauche ext.', 'Essieu 3 gauche int.', 'Essieu 3 droite int.', 'Essieu 3 droite ext.'];
function positionsDe(v) {
  if (!v) return [...POS_AV, ...POS_AR, 'Roue de secours'];
  const sans = ['semi', 'remorque'].includes(v.type) ? [] : POS_AV;
  return [...sans, ...POS_AR, ...((v.essieux || 2) >= 3 ? POS_E3 : []), 'Roue de secours'];
}
function etatPneus() {
  const T = {}, vies = [];
  const ev = lire('pneus').filter(x => (MONTAGE.includes(x.operation) && x.compteur != null) || x.operation === 'Permutation')
    .sort((a, b) => a.date.localeCompare(b.date) || (num(a.compteur) || 0) - (num(b.compteur) || 0) || String(a.saisi_le || '').localeCompare(String(b.saisi_le || '')));
  const slot = (v, pos) => ((T[v] ??= {})[pos] ??= {p: null, j: null});
  for (const x of ev) {
    const ks = x.objet === 'Pneu + jante' ? ['p', 'j'] : x.objet === 'Jante' ? ['j'] : ['p'];
    for (const k of ks) {
      if (x.operation === 'Permutation') { if (!x.vers_position) continue; const a = slot(x.vehicule_id, x.position), b = slot(x.vehicule_id, x.vers_position), t = a[k]; a[k] = b[k]; b[k] = t; continue; }
      const s = slot(x.vehicule_id, x.position), prev = s[k];
      if (prev && k === 'p') { const vie = num(x.compteur) - num(prev.compteur); if (vie > 0) vies.push({marque: prev.marque || '?', dim: prev.dimension || '', vie, cout: num(prev.cout) || 0}); }
      s[k] = x;
    }
  }
  return {T, vies};
}
const vieDe = c => c.operation === 'Changement neuf' ? (num(reglage('pneus').vie_neuf) || 80000) : (num(reglage('pneus').vie_rechape) || 50000);
const usure = (c, km) => c ? Math.max(0, (km - (num(c.compteur) || 0)) / vieDe(c)) : null;

/* ---------- calcul par véhicule pour une période ---------- */
function statsFlotte(M) {
  const PB = peutLire('pleins') ? pleinsCalc() : {}, S2 = {};
  const st = id => S2[id] ??= {km: 0, L: 0, Lc: 0, dh: 0, pn: 0, pu: 0, n: 0};
  for (const [id, arr] of Object.entries(PB)) for (const p of arr) { if (!p.date.startsWith(M)) continue; const s = st(id); s.n++; s.L += p.litres || 0; s.dh += (p.litres || 0) * (p.prix_litre || 0); if (p._dkm > 0) { s.km += p._dkm; s.Lc += p.litres || 0; } }
  for (const p of lire('pannes')) if (p.date.startsWith(M)) st(p.vehicule_id).pn += coutPanne(p);
  for (const p of lire('pneus')) if (p.date.startsWith(M)) st(p.vehicule_id).pu += num(p.cout) || 0;
  return {PB, S: S2};
}
const consoDe = (s, v) => s && s.km > 0 ? (unite(v) === 'h' ? s.Lc / s.km : s.Lc / s.km * 100) : null;
const consoU = v => unite(v) === 'h' ? 'L/h' : 'L/100';

/* =====================================================================
   TABLEAU FLOTTE
   ===================================================================== */
let FM = today().slice(0, 7);
VUES.flotte = {
  html() {
    return `<div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Suivi de la flotte</h2><label style="display:flex;align-items:center;gap:8px">Mois<select id="fM" style="width:auto">${moisOpts(FM)}</select></label></div>
    <div class="kpis" id="fK"></div>
    <div class="grid2"><div class="card"><h2>Alertes</h2><ul class="alerts" id="fA"></ul></div>
    <div class="card"><h2>Coût par véhicule</h2><p style="margin:0 0 10px;color:var(--mut);font-size:14px"><span style="color:var(--y)">●</span> Gazoil &nbsp; <span style="color:var(--r)">●</span> Pannes &nbsp; <span style="color:var(--o)">●</span> Pneus</p><div class="bars" id="fB"></div></div></div>
    <div class="card"><h2>Consommation et coûts par véhicule</h2><div class="scroll" id="fT"></div></div>
    <div class="grid2"><div class="card"><h2>Gazoil par destination</h2><div class="scroll" id="fD"></div></div>
    <div class="card"><h2>Gazoil par chauffeur</h2><div class="scroll" id="fC"></div></div></div>`;
  },
  lier() { $('#fM').onchange = e => { FM = e.target.value; majListes(); }; },
  listes() {
    const M = FM, {PB, S: ST} = statsFlotte(M), V = actifs('vehicules');
    let L = 0, DH = 0, PN = 0, PU = 0, km = 0, Lc = 0;
    for (const [id, s] of Object.entries(ST)) { L += s.L; DH += s.dh; PN += s.pn; PU += s.pu; const v = byId('vehicules', id); if (v && unite(v) === 'km' && gtOf(v) === 'camion') { km += s.km; Lc += s.Lc; } }
    const ext = lire('pleins').filter(p => p.date.startsWith(M) && p.exterieur_nom).reduce((a, p) => a + (p.litres || 0), 0);
    const ouvertes = lire('pannes').filter(p => p.statut === 'En cours'), E = echeancesListe(), exp = E.filter(x => x.j != null && x.j < 0), bient = E.filter(x => x.j != null && x.j >= 0 && x.j <= alerteJ());
    const moy = km ? Lc / km * 100 : null;
    $('#fK').innerHTML = kpi('y', 'Gazoil', fmt(L) + ' L', fmt(DH) + ' DH' + (ext ? ' · dont ' + fmt(ext) + ' L extérieur' : '')) +
      (peutLire('pannes') ? kpi('r', 'Pannes', fmt(PN) + ' DH', lire('pannes').filter(p => p.date.startsWith(M)).length + ' intervention(s)') : '') +
      (peutLire('pneus') ? kpi('', 'Pneus et jantes', fmt(PU) + ' DH', lire('pneus').filter(p => p.date.startsWith(M) && p.operation !== 'Permutation').length + ' opération(s)') : '') +
      kpi('', 'Coût total', fmt(DH + PN + PU) + ' DH', 'gazoil + pannes + pneus') +
      kpi('t', 'Conso moyenne camions', moy ? fmt(moy, 1) + ' L/100' : '—', fmt(km) + ' km suivis') +
      (peutLire('pannes') ? kpi(ouvertes.length ? 'r' : 't', 'Immobilisés', fmt(new Set(ouvertes.map(p => p.vehicule_id)).size), 'panne en cours') : '') +
      kpi(exp.length ? 'r' : bient.length ? 'y' : 't', 'Échéances', fmt(exp.length + bient.length), exp.length + ' expirée(s), ' + bient.length + ' dans ' + alerteJ() + ' j');
    // alertes
    const A = [];
    for (const x of exp) A.push({c: 'var(--r)', id: x.v.id, t: `${x.v.matricule} — ${x.n} expiré(e)`, d: `Depuis ${-x.j} jour(s), le ${dmy(x.d)}.`});
    for (const x of bient) A.push({c: 'var(--o)', id: x.v.id, t: `${x.v.matricule} — ${x.n}`, d: x.j === 0 ? "Expire aujourd'hui." : `Expire dans ${x.j} jour(s), le ${dmy(x.d)}.`});
    for (const p of ouvertes) A.push({c: 'var(--r)', id: p.vehicule_id, t: `${vmat(p.vehicule_id)} — en panne`, d: `${p.categorie} : ${p.description} (depuis ${-joursAvant(p.date)} j)`});
    for (const v of V) { const s = ST[v.id], c = consoDe(s, v), n = num(v.conso_norme); if (c && n && c > n * 1.15) A.push({c: 'var(--y)', id: v.id, t: `${v.matricule} — consommation élevée`, d: `${fmt(c, 1)} ${consoU(v)} ce mois pour ${fmt(n, 1)} normalement.`}); }
    if (peutLire('pneus')) { const {T} = etatPneus(); for (const v of V) { const k = compteurActuel(v.id, PB); for (const [pos, s] of Object.entries(T[v.id] || {})) { const w = usure(s.p, k); if (w != null && w >= 1) A.push({c: 'var(--o)', id: v.id, t: `${v.matricule} — pneu ${pos} usé`, d: `${fmt(k - num(s.p.compteur))} km faits sur ${fmt(vieDe(s.p))} prévus.`}); } } }
    $('#fA').innerHTML = A.length ? A.slice(0, 40).map(a => `<li style="--c:${a.c}" data-fiche="${esc(a.id)}" role="button" tabindex="0"><b>${esc(a.t)}</b>${esc(a.d)}</li>`).join('') : '<li style="--c:var(--t)"><b>Aucune alerte</b>Tout est en ordre.</li>';
    // barres
    const top = Object.entries(ST).map(([id, s]) => ({id, s, t: s.dh + s.pn + s.pu})).filter(x => x.t > 0 && byId('vehicules', x.id)).sort((a, b) => b.t - a.t).slice(0, 12), mx = top[0]?.t || 1;
    $('#fB').innerHTML = top.map(({id, s, t}) => `<div class="bar"><span>${esc(vmat(id))}</span><div style="display:flex"><span style="width:${s.dh / mx * 100}%;background:var(--y)"></span><span style="width:${s.pn / mx * 100}%;background:var(--r)"></span><span style="width:${s.pu / mx * 100}%;background:var(--o)"></span></div><span>${fmt(t)} DH</span></div>`).join('') || '<p class="empty">Rien ce mois-ci.</p>';
    // tableau
    const R = V.map(v => ({v, s: ST[v.id]})).filter(x => x.s).sort((a, b) => (b.s.dh + b.s.pn + b.s.pu) - (a.s.dh + a.s.pn + a.s.pu));
    $('#fT').innerHTML = `<table class="stack"><thead><tr><th>Véhicule</th><th>Chauffeur</th><th class="n">Parcouru</th><th class="n">Litres</th><th class="n">Conso</th><th class="n">Normale</th><th class="n">Gazoil DH</th><th class="n">Pannes DH</th><th class="n">Pneus DH</th><th class="n">DH / km</th></tr></thead><tbody>${R.map(({v, s}) => { const c = consoDe(s, v), n = num(v.conso_norme), hi = c && n && c > n * 1.15, tot = s.dh + s.pn + s.pu; return `<tr><td>${lienV(v.id)}<br><small style="color:var(--mut)">${esc(VTYPES[v.type] || v.type)}</small></td><td>${esc(nomDe('chauffeurs', v.chauffeur_id))}</td><td class="n">${fmt(s.km)} ${unite(v)}</td><td class="n">${fmt(s.L)}</td><td class="n">${c ? `<span class="tag ${hi ? 'r' : 't'}">${fmt(c, 1)} ${consoU(v)}</span>` : '—'}</td><td class="n">${n ? fmt(n, 1) : '—'}</td><td class="n">${fmt(s.dh)}</td><td class="n">${fmt(s.pn)}</td><td class="n">${fmt(s.pu)}</td><td class="n">${s.km && unite(v) === 'km' ? fmt(tot / s.km, 2) : '—'}</td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">Pas encore de saisie ce mois-ci.</td></tr>'}</tbody></table>`;
    // destinations & chauffeurs
    const D = {}, C = {};
    for (const p of lire('pleins')) {
      if (!p.date.startsWith(M)) continue;
      const d = D[p.destination || '(sans destination)'] ??= {n: 0, L: 0, dh: 0, v: new Set()}; d.n++; d.L += p.litres || 0; d.dh += (p.litres || 0) * (p.prix_litre || 0); d.v.add(p.vehicule_id || p.exterieur_nom);
      if (!p.vehicule_id) continue;
      const cid = p.chauffeur_id || byId('vehicules', p.vehicule_id)?.chauffeur_id || '', c = C[cid] ??= {n: 0, L: 0, km: 0, Lc: 0}; c.n++; c.L += p.litres || 0;
      const x = (PB[p.vehicule_id] || []).find(y => y.id === p.id); if (x?._dkm > 0 && unite(byId('vehicules', p.vehicule_id)) === 'km') { c.km += x._dkm; c.Lc += p.litres || 0; }
    }
    $('#fD').innerHTML = `<table class="stack"><thead><tr><th>Destination</th><th class="n">Pleins</th><th class="n">Litres</th><th class="n">DH</th><th class="n">Véhicules</th></tr></thead><tbody>${Object.entries(D).sort((a, b) => b[1].L - a[1].L).map(([k, d]) => `<tr><td>${esc(k)}</td><td class="n">${d.n}</td><td class="n">${fmt(d.L)}</td><td class="n">${fmt(d.dh)}</td><td class="n">${d.v.size}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Rien ce mois-ci.</td></tr>'}</tbody></table>`;
    $('#fC').innerHTML = `<table class="stack"><thead><tr><th>Chauffeur</th><th class="n">Pleins</th><th class="n">Km</th><th class="n">Litres</th><th class="n">L/100</th></tr></thead><tbody>${Object.entries(C).sort((a, b) => b[1].L - a[1].L).map(([k, c]) => { const x = c.km ? c.Lc / c.km * 100 : null, hi = x && moy && x > moy * 1.15; return `<tr><td>${esc(nomDe('chauffeurs', k) || '(inconnu)')}</td><td class="n">${c.n}</td><td class="n">${fmt(c.km)}</td><td class="n">${fmt(c.L)}</td><td class="n">${x ? `<span class="tag ${hi ? 'r' : 't'}">${fmt(x, 1)}</span>` : '—'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">Rien ce mois-ci.</td></tr>'}</tbody></table>`;
  }
};

/* =====================================================================
   ATELIER : PANNES
   ===================================================================== */
const PCATS = ['Moteur', 'Boîte / embrayage', 'Freins', 'Électricité', 'Hydraulique', 'Suspension / direction', 'Pont / transmission', 'Refroidissement', 'Carrosserie / cabine', 'Entretien / vidange', 'Autre'];
VUES.atelier = {
  html() {
    const ecr = peutEcrire('pannes');
    return `<div class="kpis" id="aK"></div>
    <div class="card"><h2>Véhicules immobilisés</h2><div class="scroll" id="aO"></div></div>
    ${ecr ? `<div class="card"><h2>Déclarer une panne ou un entretien</h2><form class="form" id="pF" autocomplete="off">
      <label class="full">Véhicule<select name="vehicule_id" required>${vehOpts()}</select></label>
      <label>Date<input name="date" type="date" required value="${today()}"></label>
      <label><span id="pKmL">Compteur</span><input name="compteur" type="number" min="0" step="1" inputmode="numeric"></label>
      <label>Type<select name="categorie" required>${opts(PCATS, x => x, x => x, null)}</select></label>
      <label>Lieu<input name="lieu" placeholder="Garage usine, route, garage extérieur…"></label>
      <div class="full" id="pOps" hidden></div>
      <label class="full">Description<textarea name="description" rows="2" required placeholder="Ce qui ne va pas, ce qui a été fait"></textarea></label>
      <label>Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), c => c.id, c => c.nom, '— Aucun —')}</select></label>
      <label>État<select name="statut"><option value="En cours">En cours (véhicule immobilisé)</option><option value="Réparé">Déjà réparé</option></select></label>
      <label>Coût pièces (DH)<input name="cout_pieces" type="number" min="0" step="0.01" inputmode="decimal"></label>
      <label>Main d'œuvre (DH)<input name="cout_main_oeuvre" type="number" min="0" step="0.01" inputmode="decimal"></label>
      <p class="full hint" id="pPrev">Choisis un véhicule.</p>
      <div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="pMsg"></p></div>` : ''}
    <div class="card"><h2>Entretien préventif</h2><div class="scroll" id="aE"></div></div>
    <div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Historique des pannes</h2><input type="search" id="pS" placeholder="Chercher matricule, type, description" style="max-width:300px"></div><div class="scroll" id="pL"></div></div>`;
  },
  lier() {
    $('#pS').oninput = () => majListes();
    const f = $('#pF'); if (!f) return;
    const ops = () => { const v = byId('vehicules', f.vehicule_id.value), on = f.categorie.value === 'Entretien / vidange' && v; $('#pOps').hidden = !on; $('#pOps').innerHTML = on ? `<small style="color:var(--mut)">Ce qui a été fait :</small><div class="chips">${planDe(v).map(([k, n]) => `<label class="chip ck"><input type="checkbox" value="${k}"> ${esc(n)}</label>`).join('')}</div>` : ''; if (on) f.statut.value = 'Réparé'; };
    f.categorie.onchange = ops;
    const maj = () => { ops(); const v = byId('vehicules', f.vehicule_id.value); $('#pKmL').textContent = v ? `Compteur (${unite(v)})` : 'Compteur';
      if (v?.chauffeur_id && !f.chauffeur_id.value) f.chauffeur_id.value = v.chauffeur_id;
      const der = lire('pannes').filter(p => p.vehicule_id === v?.id).sort((a, b) => b.date.localeCompare(a.date))[0];
      $('#pPrev').innerHTML = !v ? 'Choisis un véhicule.' : `Compteur connu : <b>${fmt(compteurActuel(v.id))} ${unite(v)}</b>.` + (der ? ` Dernière panne : ${dmy(der.date)} · ${esc(der.categorie)} (${esc(der.description)}).` : ' Aucune panne enregistrée.'); };
    f.vehicule_id.onchange = () => { f.chauffeur_id.value = ''; maj(); };
    f.onsubmit = async e => {
      e.preventDefault();
      const v = byId('vehicules', f.vehicule_id.value), d = f.description.value.trim();
      if (!v || !d) return say('#pMsg', 'Choisis le véhicule et écris la description.');
      const st = f.statut.value, fait = $$('#pOps input:checked').map(x => x.value);
      if (f.categorie.value === 'Entretien / vidange' && !fait.length) return say('#pMsg', 'Coche ce qui a été fait.');
      if (fait.length && planUnite(v) !== 'j' && num(f.compteur.value) == null) return say('#pMsg', 'Écris le compteur : il sert à calculer le prochain entretien.');
      await ajouter('pannes', {operations: fait, date: f.date.value, vehicule_id: v.id, compteur: num(f.compteur.value), categorie: f.categorie.value, description: d, lieu: f.lieu.value.trim() || null, chauffeur_id: f.chauffeur_id.value || null, cout_pieces: num(f.cout_pieces.value) || 0, cout_main_oeuvre: num(f.cout_main_oeuvre.value) || 0, statut: st, date_fin: st === 'Réparé' ? f.date.value : null});
      render(true); requestAnimationFrame(() => say('#pMsg', `Panne enregistrée pour ${v.matricule}.` + (navigator.onLine ? '' : ' Gardée sur cet appareil.'), 1));
    };
    maj();
  },
  listes() {
    const P = lire('pannes'), Y = today().slice(0, 4), M = today().slice(0, 7), ouv = P.filter(p => p.statut === 'En cours').sort((a, b) => a.date.localeCompare(b.date));
    const ecr = peutEcrire('pannes');
    $('#aK').innerHTML = kpi(ouv.length ? 'r' : 't', 'Immobilisés', fmt(new Set(ouv.map(p => p.vehicule_id)).size), 'en ce moment') + kpi('', 'Pannes ce mois', fmt(P.filter(p => p.date.startsWith(M)).length), fmt(P.filter(p => p.date.startsWith(M)).reduce((a, p) => a + coutPanne(p), 0)) + ' DH') + kpi('', 'Pannes ' + Y, fmt(P.filter(p => p.date.startsWith(Y)).length), fmt(P.filter(p => p.date.startsWith(Y)).reduce((a, p) => a + coutPanne(p), 0)) + ' DH');
    $('#aO').innerHTML = `<table class="stack"><thead><tr><th>Depuis</th><th>Véhicule</th><th>Type</th><th>Description</th><th>Lieu</th><th class="n">Jours</th><th></th></tr></thead><tbody>${ouv.map(p => `<tr><td>${dmy(p.date)}${p._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${lienV(p.vehicule_id)}</td><td>${esc(p.categorie)}</td><td>${esc(p.description)}</td><td>${esc(p.lieu)}</td><td class="n"><span class="tag r">${-joursAvant(p.date)}</span></td><td>${ecr ? `<button class="btn mini" type="button" data-repare="${esc(p.id)}">Réparé</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Aucun véhicule immobilisé.</td></tr>'}</tbody></table>`;
    $('#aE').innerHTML = tableEntretien();
    const q = ($('#pS')?.value || '').trim().toLowerCase();
    const H = P.filter(p => !q || [vmat(p.vehicule_id), p.categorie, p.description, p.lieu].join(' ').toLowerCase().includes(q)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, q ? 200 : 50);
    $('#pL').innerHTML = `<table class="stack"><thead><tr><th>Date</th><th>Véhicule</th><th>Type</th><th>Description</th><th class="n">Compteur</th><th class="n">Pièces</th><th class="n">M.O.</th><th>État</th><th></th></tr></thead><tbody>${H.map(p => `<tr><td>${dmy(p.date)}</td><td>${lienV(p.vehicule_id)}</td><td>${esc(p.categorie)}</td><td>${esc(p.description)}${p.lieu ? '<br><small style="color:var(--mut)">' + esc(p.lieu) + '</small>' : ''}</td><td class="n">${fmt(p.compteur)}</td><td class="n">${fmt(p.cout_pieces)}</td><td class="n">${fmt(p.cout_main_oeuvre)}</td><td>${p.statut === 'En cours' ? '<span class="tag r">En cours</span>' : '<span class="tag t">Réparé' + (p.date_fin ? ' ' + dmy(p.date_fin) : '') + '</span>'}</td><td>${btnSuppr('pannes', p)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">Aucune panne.</td></tr>'}</tbody></table>`;
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-repare]'); if (!b) return;
  const p = byId('pannes', b.dataset.repare); if (!p) return;
  ouvrir(`<h2>Réparation · ${esc(vmat(p.vehicule_id))}</h2><p class="hint">${esc(p.categorie)} : ${esc(p.description)} (depuis le ${dmy(p.date)})</p><form class="form" id="rF"><label>Date de fin<input name="date_fin" type="date" required value="${today()}"></label><label>Lieu<input name="lieu" value="${esc(p.lieu)}"></label><label>Coût pièces (DH)<input name="cout_pieces" type="number" min="0" step="0.01" value="${esc(p.cout_pieces || '')}"></label><label>Main d'œuvre (DH)<input name="cout_main_oeuvre" type="number" min="0" step="0.01" value="${esc(p.cout_main_oeuvre || '')}"></label><div class="full row"><button class="btn" type="submit">Marquer réparé</button><button class="btn2" type="button" data-fermer>Annuler</button></div></form>`);
  $('#rF').onsubmit = async ev => { ev.preventDefault(); const f = ev.target; if (f.date_fin.value < p.date) return; await modifier('pannes', p.id, {statut: 'Réparé', date_fin: f.date_fin.value, lieu: f.lieu.value.trim() || null, cout_pieces: num(f.cout_pieces.value) || 0, cout_main_oeuvre: num(f.cout_main_oeuvre.value) || 0}); fermer(); };
});

/* =====================================================================
   PNEUS ET JANTES
   ===================================================================== */
const POPS = [...MONTAGE, 'Permutation', 'Réparation'];
const PMOTIFS = ['Usure', 'Crevaison', 'Éclatement', 'Coupure / choc', 'Jante fissurée / voilée', 'Autre'];
let PSEL = '';
VUES.pneus = {
  html() {
    const ecr = peutEcrire('pneus');
    return `<div class="kpis" id="nK"></div>
    <div class="grid2"><div class="card"><h2>Pneus d'un véhicule</h2><select id="nV">${vehOpts(v => !['voiture'].includes(v.type), '— Choisir un véhicule —')}</select><div class="scroll" id="nP" style="margin-top:12px"></div></div>
    ${ecr ? `<div class="card"><h2>Saisir un changement</h2><form class="form" id="nF" autocomplete="off">
      <label class="full">Véhicule<select name="vehicule_id" required>${vehOpts(v => !['voiture'].includes(v.type))}</select></label>
      <label>Date<input name="date" type="date" required value="${today()}"></label>
      <label>Compteur (km)<input name="compteur" type="number" min="0" step="1" inputmode="numeric"></label>
      <label>Pièce<select name="objet"><option>Pneu</option><option>Jante</option><option>Pneu + jante</option></select></label>
      <label>Opération<select name="operation">${opts(POPS, x => x, x => x, null)}</select></label>
      <label>Position<select name="position" required></select></label>
      <label class="permOnly" hidden>Vers la position<select name="vers_position"></select></label>
      <label class="montOnly">Motif<select name="motif">${opts(PMOTIFS, x => x, x => x, null)}</select></label>
      <label class="montOnly">Marque<input name="marque" list="nMarq"></label>
      <label class="montOnly">Dimension<input name="dimension" list="nDim" placeholder="315/80 R22.5"></label>
      <label class="montOnly">N° de série<input name="serie"></label>
      <label class="montOnly">Fournisseur<input name="fournisseur"></label>
      <label class="montOnly">Coût (DH)<input name="cout" type="number" min="0" step="0.01" inputmode="decimal"></label>
      <p class="full hint" id="nPrev"></p>
      <div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="nMsg"></p>
      <datalist id="nMarq">${[...new Set(lire('pneus').map(x => x.marque).filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist><datalist id="nDim">${[...new Set(lire('pneus').map(x => x.dimension).filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>` : ''}</div>
    <div class="grid2"><div class="card"><h2>Pneus à surveiller</h2><div class="scroll" id="nW"></div></div>
    <div class="card"><h2>Comparaison des marques</h2><div class="scroll" id="nB"></div></div></div>
    <div class="card"><h2>Derniers changements</h2><div class="scroll" id="nL"></div></div>`;
  },
  lier() {
    const sv = $('#nV'); sv.value = PSEL; sv.onchange = () => { PSEL = sv.value; majListes(); };
    const f = $('#nF'); if (!f) return;
    const maj = () => {
      const v = byId('vehicules', f.vehicule_id.value), P = positionsDe(v), perm = f.operation.value === 'Permutation';
      const ph = opts(P, x => x, x => x);
      for (const s of [f.position, f.vers_position]) if (s.dataset.h !== ph) { const o = s.value; s.innerHTML = ph; s.dataset.h = ph; s.value = o; }
      $$('#nF .permOnly').forEach(x => x.hidden = !perm); $$('#nF .montOnly').forEach(x => x.hidden = perm);
      const s = v && etatPneus().T[v.id]?.[f.position.value], c = s?.p;
      $('#nPrev').innerHTML = !v ? 'Choisis un véhicule et une position.' : `Compteur connu : <b>${fmt(compteurActuel(v.id))} km</b>.` + (c ? ` Pneu actuel à cette position : ${esc(c.marque || '?')} posé le ${dmy(c.date)} à ${fmt(c.compteur)} km.` : f.position.value ? ' Aucun pneu saisi à cette position.' : '');
    };
    f.vehicule_id.onchange = maj; f.operation.onchange = maj; f.position.onchange = maj; f.objet.onchange = maj;
    if (PSEL) f.vehicule_id.value = PSEL;
    maj();
    f.onsubmit = async e => {
      e.preventDefault();
      const v = byId('vehicules', f.vehicule_id.value), op = f.operation.value, perm = op === 'Permutation', km = num(f.compteur.value);
      if (!v || !f.position.value) return say('#nMsg', 'Choisis le véhicule et la position.');
      if (perm && (!f.vers_position.value || f.vers_position.value === f.position.value)) return say('#nMsg', 'Choisis deux positions différentes pour la permutation.');
      if (MONTAGE.includes(op) && km == null) return say('#nMsg', 'Écris le compteur : il sert à calculer la durée de vie du pneu.');
      await ajouter('pneus', {date: f.date.value, vehicule_id: v.id, compteur: km, objet: f.objet.value, position: f.position.value, vers_position: perm ? f.vers_position.value : null, operation: op, motif: perm ? 'Permutation' : f.motif.value, marque: perm ? null : f.marque.value.trim().toUpperCase() || null, dimension: perm ? null : f.dimension.value.trim() || null, serie: perm ? null : f.serie.value.trim() || null, fournisseur: perm ? null : f.fournisseur.value.trim() || null, cout: perm ? 0 : num(f.cout.value) || 0});
      PSEL = v.id; render(true); requestAnimationFrame(() => say('#nMsg', `Enregistré pour ${v.matricule}.`, 1));
    };
  },
  listes() {
    const N = lire('pneus'), {T, vies} = etatPneus(), PB = peutLire('pleins') ? pleinsCalc() : {}, Y = today().slice(0, 4), yN = N.filter(x => x.date.startsWith(Y));
    const W = [];
    for (const v of actifs('vehicules')) { const k = compteurActuel(v.id, PB); for (const [pos, s] of Object.entries(T[v.id] || {})) { const w = usure(s.p, k); if (w != null && w >= .75) W.push({v, pos, c: s.p, w, k}); } }
    W.sort((a, b) => b.w - a.w);
    const moyV = vies.length ? vies.reduce((a, l) => a + l.vie, 0) / vies.length : null;
    $('#nK').innerHTML = kpi('r', 'À changer', fmt(W.filter(x => x.w >= 1).length), 'durée de vie dépassée') + kpi('y', 'À surveiller', fmt(W.filter(x => x.w < 1).length), 'plus de 75 %') + kpi('t', "Durée moyenne d'un pneu", moyV ? fmt(moyV) + ' km' : '—', vies.length + ' pneu(s) remplacé(s)') + kpi('', 'Pneus et jantes ' + Y, fmt(yN.reduce((a, x) => a + (num(x.cout) || 0), 0)) + ' DH', yN.filter(x => ['Crevaison', 'Éclatement'].includes(x.motif)).length + ' crevaison(s) / éclatement(s)');
    // véhicule choisi
    const v = byId('vehicules', PSEL), el = $('#nP');
    if (!v) el.innerHTML = '<p class="empty">Choisis un véhicule pour voir chaque roue : marque, date de pose et usure.</p>';
    else { const k = compteurActuel(v.id, PB), S3 = T[v.id] || {};
      el.innerHTML = `<p class="hint" style="margin-top:0">${esc(v.matricule)} · ${fmt(k)} km</p><table class="stack"><thead><tr><th>Position</th><th>Pneu</th><th>Posé le</th><th class="n">Km faits</th><th class="n">Usure</th><th>Jante</th></tr></thead><tbody>${positionsDe(v).map(pos => { const c = S3[pos]?.p, j = S3[pos]?.j, w = usure(c, k); return `<tr><td><b>${esc(pos)}</b></td><td>${c ? esc(c.marque || '?') + (c.dimension ? ' · ' + esc(c.dimension) : '') : '<span style="color:var(--mut)">Pas saisi</span>'}</td><td>${c ? dmy(c.date) : ''}</td><td class="n">${c ? fmt(k - num(c.compteur)) : ''}</td><td class="n">${w == null ? '—' : `<span class="tag ${w >= 1 ? 'r' : w >= .75 ? 'o' : 't'}">${fmt(Math.min(w, 9) * 100)} %</span>`}</td><td>${j ? dmy(j.date) : '—'}</td></tr>`; }).join('')}</tbody></table>`; }
    $('#nW').innerHTML = `<table class="stack"><thead><tr><th>Véhicule</th><th>Position</th><th>Marque</th><th>Posé le</th><th class="n">Km faits</th><th class="n">Usure</th></tr></thead><tbody>${W.slice(0, 60).map(x => `<tr><td>${lienV(x.v.id)}</td><td>${esc(x.pos)}</td><td>${esc(x.c.marque)}</td><td>${dmy(x.c.date)}</td><td class="n">${fmt(x.k - num(x.c.compteur))}</td><td class="n"><span class="tag ${x.w >= 1 ? 'r' : 'o'}">${fmt(x.w * 100)} %</span></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Aucun pneu en fin de vie.</td></tr>'}</tbody></table>`;
    const B = {}; for (const l of vies) { const k = l.marque + '|' + l.dim, b = B[k] ??= {m: l.marque, d: l.dim, n: 0, km: 0, c: 0}; b.n++; b.km += l.vie; b.c += l.cout; }
    const BL = Object.values(B).map(b => ({...b, pk: b.km ? b.c / b.km * 1000 : null})).sort((a, b) => (a.pk ?? 1e12) - (b.pk ?? 1e12));
    $('#nB').innerHTML = `<table class="stack"><thead><tr><th>Marque</th><th>Dimension</th><th class="n">Pneus</th><th class="n">Km moyen</th><th class="n">DH / 1000 km</th></tr></thead><tbody>${BL.map((b, i) => `<tr><td><b>${esc(b.m)}</b>${i === 0 && b.pk ? ' <span class="tag t">meilleur</span>' : ''}</td><td>${esc(b.d)}</td><td class="n">${b.n}</td><td class="n">${fmt(b.km / b.n)}</td><td class="n">${b.pk ? fmt(b.pk, 1) : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Il faut au moins un pneu remplacé (avec compteur et prix) pour comparer.</td></tr>'}</tbody></table>`;
    $('#nL').innerHTML = `<table class="stack"><thead><tr><th>Date</th><th>Véhicule</th><th>Opération</th><th>Position</th><th>Motif</th><th>Marque</th><th class="n">Compteur</th><th class="n">Coût</th><th></th></tr></thead><tbody>${[...N].sort((a, b) => b.date.localeCompare(a.date) || String(b.saisi_le || '').localeCompare(String(a.saisi_le || ''))).slice(0, 50).map(p => `<tr><td>${dmy(p.date)}${p._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${lienV(p.vehicule_id)}</td><td>${esc(p.objet)} · ${esc(p.operation)}</td><td>${esc(p.position)}${p.vers_position ? ' → ' + esc(p.vers_position) : ''}</td><td>${esc(p.motif)}</td><td>${esc(p.marque)}</td><td class="n">${fmt(p.compteur)}</td><td class="n">${fmt(p.cout)}</td><td>${btnSuppr('pneus', p)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">Rien pour l\'instant.</td></tr>'}</tbody></table>`;
  }
};

/* =====================================================================
   ÉCHÉANCES (assurance, visite, agrément, autorisation)
   ===================================================================== */
VUES.echeances = {
  html() {
    const ecr = peutEcrire('documents') && peutEcrire('vehicules');
    return `<div class="kpis" id="eK"></div>
    <div class="grid2"><div class="card"><h2>À renouveler</h2><ul class="alerts" id="eA"></ul></div>
    ${ecr ? `<div class="card" id="eCard"><h2>Renouveler un document</h2><form class="form" id="eF" autocomplete="off">
      <label class="full">Véhicule<select name="vehicule_id" required>${vehOpts()}</select></label>
      <label>Document<select name="type">${opts(DOCS, d => d[0], d => d[2], null)}</select></label>
      <label>Date du renouvellement<input name="date" type="date" required value="${today()}"></label>
      <label>Nouvelle date de fin<input name="fin" type="date" required></label>
      <label>N° (police, PV…)<input name="numero"></label>
      <label>Organisme<input name="organisme" placeholder="Assureur, centre de visite…"></label>
      <label>Coût (DH)<input name="cout" type="number" min="0" step="0.01" inputmode="decimal"></label>
      <p class="full hint" id="ePrev"></p>
      <div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="eMsg"></p></div>` : ''}</div>
    <div class="card"><h2>Tous les véhicules</h2><p class="hint" style="margin-top:0">Rouge : expiré · orange : moins de ${alerteJ()} jours · vert : en règle${ecr ? ' · clique une date pour la renouveler' : ''}.</p><div class="scroll" id="eT"></div></div>
    ${peutLire('documents') ? '<div class="card"><h2>Historique des renouvellements</h2><div class="scroll" id="eH"></div></div>' : ''}`;
  },
  lier() {
    const f = $('#eF'); if (!f) return;
    const maj = () => { const v = byId('vehicules', f.vehicule_id.value), d = DOCS.find(x => x[0] === f.type.value), cur = v?.[d[1]];
      $('#ePrev').innerHTML = !v ? 'Choisis un véhicule et un document.' : cur ? `${esc(d[2])} actuel : fin le <b>${dmy(cur)}</b> (${joursAvant(cur) < 0 ? 'expiré' : joursAvant(cur) + ' j restants'}).` : `Aucune date enregistrée pour ${esc(d[2])}.`;
      if (!f.fin.value && cur) { const x = new Date(cur + 'T12:00'); x.setFullYear(x.getFullYear() + 1); f.fin.value = isoDate(x); } };
    f.vehicule_id.onchange = f.type.onchange = () => { f.fin.value = ''; maj(); };
    maj();
    f.onsubmit = async e => {
      e.preventDefault();
      const v = byId('vehicules', f.vehicule_id.value), d = DOCS.find(x => x[0] === f.type.value);
      if (!v || !f.fin.value) return say('#eMsg', 'Choisis le véhicule et la nouvelle date de fin.');
      await ajouter('documents', {date: f.date.value, vehicule_id: v.id, type: d[0], fin: f.fin.value, numero: f.numero.value.trim() || null, organisme: f.organisme.value.trim() || null, cout: num(f.cout.value) || 0});
      await modifier('vehicules', v.id, {[d[1]]: f.fin.value});
      render(true); requestAnimationFrame(() => say('#eMsg', `${d[2]} de ${v.matricule} valable jusqu'au ${dmy(f.fin.value)}.`, 1));
    };
  },
  listes() {
    const E = echeancesListe(), exp = E.filter(x => x.j != null && x.j < 0), sem = E.filter(x => x.j != null && x.j >= 0 && x.j <= alerteJ()), mois = E.filter(x => x.j != null && x.j > alerteJ() && x.j <= 30), manq = E.filter(x => x.j == null);
    $('#eK').innerHTML = kpi('r', 'Expirés', fmt(exp.length), 'véhicule en infraction') + kpi('y', `Dans les ${alerteJ()} jours`, fmt(sem.length), 'à renouveler maintenant') + kpi('', 'Dans le mois', fmt(mois.length), 'à prévoir') + kpi('', 'Dates manquantes', fmt(manq.length), 'à compléter');
    const ecr = !!$('#eF');
    $('#eA').innerHTML = [...exp, ...sem, ...mois].sort((a, b) => a.j - b.j).map(x => `<li style="--c:${x.j < 0 ? 'var(--r)' : x.j <= alerteJ() ? 'var(--o)' : 'var(--t)'}"${ecr ? ` data-renouv="${esc(x.v.id)}" data-rk="${x.k}" role="button" tabindex="0"` : ''}><b>${esc(x.v.matricule)} — ${esc(x.n)}</b>${x.j < 0 ? `Expiré depuis ${-x.j} j (${dmy(x.d)})` : x.j === 0 ? "Expire aujourd'hui" : `Expire dans ${x.j} j, le ${dmy(x.d)}`}</li>`).join('') || '<li style="--c:var(--t)"><b>Rien à renouveler ce mois-ci</b>Tous les documents saisis sont en règle.</li>';
    $('#eT').innerHTML = `<table class="stack"><thead><tr><th>Véhicule</th>${DOCS.map(d => `<th>${esc(d[2])}</th>`).join('')}</tr></thead><tbody>${actifs('vehicules').map(v => `<tr><td>${lienV(v.id)}</td>${DOCS.map(([k, champ]) => !docsOf(v).some(x => x[0] === k) ? '<td style="color:var(--mut)">—</td>' : `<td>${ecr ? `<button type="button" data-renouv="${esc(v.id)}" data-rk="${k}" style="background:none;border:0;padding:0;min-height:0">${tagDate(v[champ], 'À saisir')}</button>` : tagDate(v[champ], 'À saisir')}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="5" class="empty">Aucun véhicule.</td></tr>'}</tbody></table>`;
    const h = $('#eH'); if (h) h.innerHTML = `<table class="stack"><thead><tr><th>Date</th><th>Véhicule</th><th>Document</th><th>Nouvelle fin</th><th>N°</th><th>Organisme</th><th class="n">Coût</th><th></th></tr></thead><tbody>${[...lire('documents')].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60).map(x => `<tr><td>${dmy(x.date)}</td><td>${lienV(x.vehicule_id)}</td><td>${esc(DOCS.find(d => d[0] === x.type)?.[2] || x.type)}</td><td>${dmy(x.fin)}</td><td>${esc(x.numero)}</td><td>${esc(x.organisme)}</td><td class="n">${fmt(x.cout)}</td><td>${btnSuppr('documents', x)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Aucun renouvellement enregistré.</td></tr>'}</tbody></table>`;
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-renouv]'); if (!b) return;
  e.preventDefault();
  const go = () => { const f = $('#eF'); if (!f) return; f.vehicule_id.value = b.dataset.renouv; f.type.value = b.dataset.rk; f.fin.value = ''; f.vehicule_id.dispatchEvent(new Event('change')); $('#eCard').scrollIntoView({behavior: 'smooth', block: 'start'}); f.fin.focus({preventScroll: true}); };
  if (S.tab !== 'echeances') { location.hash = 'echeances'; setTimeout(go, 80); } else go();
});

/* =====================================================================
   FICHE VÉHICULE (clic sur un matricule)
   ===================================================================== */
function ouvrirFiche(id) {
  const v = byId('vehicules', id); if (!v) return;
  const PB = peutLire('pleins') ? pleinsCalc() : {}, arr = PB[id] || [], Y = today().slice(0, 4), u = unite(v);
  const pn = lire('pannes').filter(x => x.vehicule_id === id), pu = lire('pneus').filter(x => x.vehicule_id === id), dc = lire('documents').filter(x => x.vehicule_id === id);
  const sm = lire('stock_mouvements').filter(x => x.vehicule_id === id && x.type === 'sortie');
  const ev = [
    ...arr.map(p => ({d: p.date, t: 'Gazoil', s: `${fmt(p.litres, 1)} L${p.destination ? ' → ' + p.destination : ''}${p.bl ? ' (BL ' + p.bl + ')' : ''} à ${fmt(p.compteur)} ${u}${p._conso ? ' · ' + fmt(p._conso, 1) + ' ' + consoU(v) : ''}`, v: (p.litres || 0) * (p.prix_litre || 0)})),
    ...pn.map(p => ({d: p.date, t: 'Panne', s: `${p.categorie} : ${p.description}${p.statut === 'En cours' ? ' (en cours)' : ''}`, v: coutPanne(p)})),
    ...pu.map(p => ({d: p.date, t: p.objet, s: `${p.operation} · ${p.position}${p.vers_position ? ' → ' + p.vers_position : ''}${p.marque ? ' · ' + p.marque : ''}`, v: num(p.cout) || 0})),
    ...dc.map(x => ({d: x.date, t: 'Document', s: `${DOCS.find(d => d[0] === x.type)?.[2] || x.type} jusqu'au ${dmy(x.fin)}`, v: num(x.cout) || 0})),
    ...sm.map(x => ({d: x.date, t: 'Pièce', s: `${nomDe('pieces', x.piece_id) || 'Pièce'} × ${fmt(x.quantite, 2)}`, v: num(x.cout) || 0}))
  ].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 60);
  const mois = []; { let [y, m] = today().slice(0, 7).split('-').map(Number); for (let i = 0; i < 6; i++) { mois.unshift(y + '-' + pad(m)); m--; if (m < 1) { m = 12; y--; } } }
  const mc = mois.map(M => { let k = 0, l = 0; for (const p of arr) if (p.date.startsWith(M) && p._dkm > 0) { k += p._dkm; l += p.litres || 0; } return {M, c: k ? (u === 'h' ? l / k : l / k * 100) : null}; }), mx = Math.max(1, ...mc.map(x => x.c || 0));
  const gY = arr.filter(p => p.date.startsWith(Y)).reduce((a, p) => a + (p.litres || 0) * (p.prix_litre || 0), 0), pY = pn.filter(p => p.date.startsWith(Y)).reduce((a, p) => a + coutPanne(p), 0), uY = pu.filter(p => p.date.startsWith(Y)).reduce((a, p) => a + (num(p.cout) || 0), 0);
  ouvrir(`<div class="row" style="align-items:flex-start"><div style="margin-inline-end:auto"><h2 style="margin:0">${esc(v.matricule)}</h2><p class="hint" style="margin:4px 0 0">${esc(VTYPES[v.type] || v.type)}${v.marque ? ' · ' + esc(v.marque) : ''}${v.chauffeur_id ? ' · ' + esc(nomDe('chauffeurs', v.chauffeur_id)) : ''}</p></div><button class="btn2 mini" type="button" data-fermer>Fermer</button></div>
  <div class="kpis" style="margin-top:12px">${kpi('', u === 'h' ? 'Heures au compteur' : 'Km actuel', fmt(compteurActuel(id, PB)))}${kpi('y', 'Gazoil ' + Y, fmt(gY) + ' DH')}${peutLire('pannes') ? kpi('r', 'Pannes ' + Y, fmt(pY) + ' DH', pn.filter(p => p.date.startsWith(Y)).length + ' intervention(s)') : ''}${peutLire('pneus') ? kpi('', 'Pneus ' + Y, fmt(uY) + ' DH') : ''}</div>
  <p class="row" style="gap:6px;margin:0 0 12px">${docsOf(v).map(([, champ, n]) => `<span>${esc(n)} : ${tagDate(v[champ])}</span>`).join(' ')}</p>
  ${arr.length ? `<h3>Consommation (${consoU(v)}), 6 derniers mois</h3><div class="bars" style="margin-bottom:14px">${mc.map(x => `<div class="bar"><span>${MOIS[+x.M.slice(5) - 1].slice(0, 4)}. ${x.M.slice(2, 4)}</span><div><span style="width:${(x.c || 0) / mx * 100}%;background:var(--t)"></span></div><span>${x.c ? fmt(x.c, 1) : '—'}</span></div>`).join('')}</div>` : ''}
  <h3>Historique</h3><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Quoi</th><th>Détail</th><th class="n">DH</th></tr></thead><tbody>${ev.map(e => `<tr><td>${dmy(e.d)}</td><td>${esc(e.t)}</td><td>${esc(e.s)}</td><td class="n">${fmt(e.v)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Aucun historique.</td></tr>'}</tbody></table></div>`);
}
document.addEventListener('click', e => { const a = e.target.closest('[data-fiche]'); if (!a) return; e.preventDefault(); ouvrirFiche(a.dataset.fiche); });
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const a = e.target.closest?.('[data-fiche],[data-renouv]'); if (a) { e.preventDefault(); a.click(); } });
addEventListener('hashchange', () => fermer());
