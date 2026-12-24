'use strict';
/* =====================================================================
   AYABRIQ — gestion : lots, stocks, sorties (BL), dépenses,
   entretien préventif, coûts, objectifs, liste « À traiter ».
   ===================================================================== */
const QL = {conforme: '1er choix', declasse: '2e choix'};
const poidsDe = (pid, q) => { const k = num(byId('produits', pid)?.poids_kg); return k ? k * q : null; };
const palettesDe = (pid, q) => { const n = num(byId('produits', pid)?.briques_par_palette); return n ? q / n : null; };
// 12 000 → « 24 pal. · 30 t » selon ce qui est réglé pour le produit
const equiv = (pid, q) => [palettesDe(pid, q) != null ? fmt(palettesDe(pid, q), palettesDe(pid, q) % 1 ? 1 : 0) + ' pal.' : '', poidsDe(pid, q) != null ? fmt(poidsDe(pid, q) / 1000, 1) + ' t' : ''].filter(Boolean).join(' · ');
const petit = s => s ? `<br><small style="color:var(--mut)">${s}</small>` : '';
const vide = (n, t) => `<tr><td colspan="${n}" class="empty">${t}</td></tr>`;
const tableau = (heads, body, n, t) => `<table class="stack"><thead><tr>${heads.map(h => h[0] === '#' ? `<th class="n">${esc(h.slice(1))}</th>` : `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body || vide(heads.length, t)}</tbody></table>`;
const nBL = b => /^bl/i.test(b.numero) ? b.numero : 'BL ' + b.numero;
const horsLigne = () => navigator.onLine ? '' : ' Gardé sur cet appareil, envoi dès le retour d’internet.';

/* ---------- objectifs et flux du mois ---------- */
const barreObj = (n, v, o) => `<div class="bar"><span>${esc(n)}</span><div><span style="width:${Math.min(100, v / o * 100)}%;background:var(--${v >= o ? 't' : 'y'})"></span></div><span>${fmt(v)} / ${fmt(o)}</span></div>`;
function carteObjectifs(M, m) {
  const o = reglage('objectifs'), L = [];
  if (num(o.faconnage)) L.push(barreObj('Façonnage', m.fac, num(o.faconnage)));
  if (num(o.bonnes)) L.push(barreObj('Bonnes briques', m.bonnes, num(o.bonnes)));
  if (!L.length) return '';
  const [y, mo] = M.split('-').map(Number), nj = new Date(y, mo, 0).getDate(), j = new Date().getDate();
  return `<div class="card"><h2>Objectifs du mois</h2><div class="bars">${L.join('')}</div><p class="hint" style="margin-top:12px">${fmt(j / nj * 100)} % du mois est passé.</p></div>`;
}
function carteFlux(m) {
  const E = [['Façonnées', m.fac, m.facC], ['Entrées séchoir', m.sechE, 0], ['Sorties séchoir', m.sechS, m.sechC], ['Enfournées', m.enf, 0], ['Défournées', m.def, m.cuiC], ['1er choix', m.conformes, 0], ['2e choix', m.dec, 0]];
  if (!E.some(e => e[1])) return '';
  const mx = Math.max(...E.map(e => e[1]), 1);
  return `<div class="card"><h2>De la presse au stock (ce mois)</h2><div class="flux">${E.map(([n, v, c]) => `<div><i style="height:${Math.max(3, v / mx * 90)}px"></i><b>${fmt(v)}</b><small>${esc(n)}</small><em>${c ? fmt(c) + ' cassées' : '&nbsp;'}</em></div>`).join('')}</div></div>`;
}

/* ---------- lots ---------- */
const codeLot = (pid, d) => { const p = byId('produits', pid); return p && d ? `${p.code}-${String(p.dimensions).replace(/\D/g, '')}-${d.slice(2).replace(/-/g, '')}`.toUpperCase() : ''; };
function lotsCalc() {
  const L = new Map(), g = (l, pid) => { const k = l.toUpperCase(); return L.get(k) || L.set(k, {lot: k, pid, fac: 0, facC: 0, sE: 0, sS: 0, sC: 0, enf: 0, def: 0, cC: 0, dec: 0, ctl: 0, nc: 0, d0: '9999', ev: []}).get(k); };
  const ev = (x, d, t, s) => { x.ev.push({d, t, s}); if (d < x.d0) x.d0 = d; };
  for (const r of lire('prod_faconnage')) if (r.lot) { const x = g(r.lot, r.produit_id); x.fac += r.quantite || 0; x.facC += r.casse || 0; ev(x, r.date, 'Façonnage', `${fmt(r.quantite)} · ${nomDe('equipes', r.equipe_id)}`); }
  for (const r of lire('prod_sechage')) if (r.lot) { const x = g(r.lot, r.produit_id); if (r.mouvement === 'entree') x.sE += r.quantite || 0; else x.sS += r.quantite || 0; x.sC += r.casse || 0; ev(x, r.date, r.mouvement === 'entree' ? 'Entrée séchoir' : 'Sortie séchoir', `${fmt(r.quantite)}${r.casse ? ' · casse ' + fmt(r.casse) : ''}`); }
  for (const r of lire('prod_cuisson')) if (r.lot) { const x = g(r.lot, r.produit_id); if (r.mouvement === 'enfournement') x.enf += r.quantite || 0; else { x.def += r.quantite || 0; x.dec += r.declassees || 0; } x.cC += r.casse || 0; ev(x, r.date, r.mouvement === 'enfournement' ? 'Enfournement' : 'Défournement', `${fmt(r.quantite)}${r.casse ? ' · casse ' + fmt(r.casse) : ''}${r.declassees ? ' · 2e choix ' + fmt(r.declassees) : ''}${r.temperature ? ' · ' + fmt(r.temperature) + ' °C' : ''}`); }
  for (const r of lire('prod_controles')) if (r.lot) { const x = g(r.lot, r.produit_id); x.ctl++; if (!r.conforme) x.nc++; ev(x, r.date, 'Contrôle qualité', `${r.etape} · ${r.conforme ? 'Conforme' : 'Non conforme'}${r.defaut ? ' · ' + r.defaut : ''}`); }
  return L;
}
function lotsOuverts(pid, etape, m) {
  if (!pid) return [];
  const R = [...lotsCalc().values()].filter(x => x.pid === pid).map(x => ({lot: x.lot, d: x.d0, reste: etape === 'sechage' ? (m === 'entree' ? x.fac - x.sE : x.sE - x.sS - x.sC) : etape === 'cuisson' ? (m === 'enfournement' ? (x.sS || x.fac) - x.enf : x.enf - x.def) : null}));
  return R.filter(x => x.reste == null || x.reste > 0).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 40);
}
VUES.lots = {
  html() { return `<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Suivi des lots</h2><input type="search" id="loS" placeholder="Chercher un lot ou un produit" style="max-width:280px"></div><p class="hint" style="margin-bottom:12px">Le lot est créé au façonnage : produit et date. Choisis-le ensuite au séchoir et au four pour le suivre.</p><div class="scroll" id="loL"></div></div>`; },
  lier() { $('#loS').oninput = () => majListes(); },
  listes() {
    const q = $('#loS')?.value || '', L = [...lotsCalc().values()].filter(x => !q || cherche(q, x.lot, produitNom(x.pid))).sort((a, b) => b.d0.localeCompare(a.d0)).slice(0, 100);
    $('#loL').innerHTML = tableau(['Lot', '#Façonnées', '#Sorties séchoir', '#Défournées', '#Casse', '#2e choix', 'Qualité'], L.map(x => `<tr><td><a href="#" data-lot="${esc(x.lot)}" class="lien">${esc(x.lot)}</a>${petit(esc(produitNom(x.pid)))}</td><td class="n">${fmt(x.fac)}</td><td class="n">${fmt(x.sS)}</td><td class="n">${fmt(x.def)}</td><td class="n">${fmt(x.facC + x.sC + x.cC)}</td><td class="n">${fmt(x.dec)}</td><td>${x.ctl ? `<span class="tag ${x.nc ? 'r' : 't'}">${x.nc ? x.nc + ' non conforme(s)' : 'Conforme'}</span>` : '—'}</td></tr>`).join(''), 7, 'Aucun lot.');
  }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-lot]'); if (!a) return; e.preventDefault();
  const x = lotsCalc().get(a.dataset.lot); if (!x) return;
  ouvrir(`<div class="row"><h2 style="margin:0;margin-inline-end:auto">Lot ${esc(x.lot)}</h2><button class="btn2 mini" type="button" data-fermer>Fermer</button></div><div class="kpis">${kpi('', 'Façonnées', fmt(x.fac))}${kpi('t', 'Défournées', fmt(x.def))}${kpi('', '2e choix', fmt(x.dec))}</div><ul class="alerts">${x.ev.sort((a, b) => a.d.localeCompare(b.d)).map(e => `<li style="--c:var(--line)"><b>${esc(e.t)}</b>${dmy(e.d)} · ${esc(e.s)}</li>`).join('')}</ul>`);
});

/* ---------- stocks ---------- */
function stockMatieres() {
  const o = {};
  for (const c of ['coke', 'grignon']) {
    let s = 0, n = 0;
    for (const r of lire('prod_energie').filter(r => r.combustible === c).sort((a, b) => a.date.localeCompare(b.date) || String(a.saisi_le || '').localeCompare(String(b.saisi_le || '')))) { n++; const q = num(r.quantite_kg) || 0; if (r.mouvement === 'reception') s += q; else if (r.mouvement === 'inventaire') s = q; else s -= q; }
    o[c] = {kg: s, n};
  }
  return o;
}
VUES.stock = {
  html() { return `<div class="kpis" id="skK"></div><div class="card"><h2>Produits finis</h2><div class="scroll" id="skT"></div><p class="hint" style="margin-top:12px">Le stock monte avec la sortie de pince (Production → Four → Défournement) et baisse avec chaque sortie enregistrée.</p></div><div class="grid2"><div class="card"><h2>En cours de fabrication</h2><div class="scroll" id="skC"></div></div><div class="card"><h2>Combustible</h2><div class="scroll" id="skM"></div><p class="hint" style="margin-top:12px">Calculé avec les réceptions, les consommations et le dernier inventaire saisis dans Production → Énergie.</p></div></div>`; },
  listes() {
    const D = stockDetail(), P = actifs('produits'), T = {s: 0, t: 0}, J = {}, M0 = {}, t0 = today();
    for (const b of rows('livraisons')) if (sorti(b)) for (const l of b.lignes || []) { const k = cleRef(l); if (b.date === t0) J[k] = (J[k] || 0) + l.q; if (b.date.startsWith(t0.slice(0, 7))) M0[k] = (M0[k] || 0) + l.q; }
    const body = P.flatMap(p => ['conforme', 'declasse'].map(ql => { const k = p.id + '|' + ql, s = D[p.id]?.[ql] || 0; if (ql === 'declasse' && !s && !M0[k]) return ''; T.s += s; T.t += (poidsDe(p.id, s) || 0) / 1000; const bas = ql === 'conforme' && num(p.stock_min) && s < p.stock_min; return `<tr><td><b>${esc(p.code)}</b> ${esc(p.dimensions)}${ql === 'declasse' ? ' <span class="tag o">2e choix</span>' : ''}</td><td class="n"><span class="tag ${s < 0 ? 'r' : bas ? 'o' : 't'}">${fmt(s)}</span>${petit(equiv(p.id, s))}</td><td class="n">${fmt(J[k] || 0)}</td><td class="n">${fmt(M0[k] || 0)}</td><td class="n">${p.stock_min ? fmt(p.stock_min) : '—'}</td></tr>`; })).join('');
    $('#skT').innerHTML = tableau(['Référence', '#En stock', "#Sorties aujourd'hui", '#Sorties ce mois', '#Alerte sous'], body, 5, 'Aucun produit.');
    const {sech, four} = enCours(), M = stockMatieres(), som = o => Object.values(o).reduce((a, x) => a + x, 0), al = reglage('alertes');
    $('#skK').innerHTML = kpi('', 'Briques en stock', fmt(T.s), T.t ? fmt(T.t, 1) + ' t' : '') + kpi('y', "Sorties aujourd'hui", fmt(som(J))) + kpi('t', 'Sorties ce mois', fmt(som(M0)));
    $('#skC').innerHTML = tableau(['Produit', '#Dans le séchoir', '#Dans le four'], P.filter(p => sech[p.id] || four[p.id]).map(p => `<tr><td><b>${esc(p.code)}</b> ${esc(p.dimensions)}</td><td class="n">${fmt(sech[p.id] || 0)}</td><td class="n">${fmt(four[p.id] || 0)}</td></tr>`).join(''), 3, 'Rien en cours.');
    $('#skM').innerHTML = tableau(['Combustible', '#En stock', '#Alerte sous'], Object.entries(M).map(([c, x]) => { const min = num(al[c]) || 0; return `<tr><td><b>${NOM_E[c]}</b></td><td class="n">${x.n ? `<span class="tag ${x.kg < min || x.kg < 0 ? 'r' : 't'}">${fmt(x.kg / 1000, 1)} t</span>` : 'Pas encore saisi'}</td><td class="n">${min ? fmt(min / 1000, 1) + ' t' : '—'}</td></tr>`; }).join(''), 3, '');
  }
};


/* ---------- sorties : N° BL, référence, quantité ----------
   Les commandes et les clients sont dans le logiciel de gestion commerciale.
   Une sortie enregistrée est tout de suite déduite du stock (statut « charge »). */
const sorti = b => ['charge', 'livre'].includes(b.statut);
const cleRef = l => l.produit_id + '|' + (l.qualite || 'conforme');
const refNom = l => produitNom(l.produit_id) + (l.qualite === 'declasse' ? ' (2e choix)' : '');
const briquesDe = L => (L || []).reduce((a, l) => a + (l.q || 0) - (l.retour || 0), 0);
const NS = {numero: '', lignes: [{}]}; // sortie en cours de saisie, gardée si l'écran se redessine
// b : sortie à corriger (sinon nouvelle)
function formSortie(box, b) {
  const X = b ? {numero: b.numero, date: b.date, lignes: b.lignes.map(l => ({...l}))} : NS;
  // stock avant cette sortie, par référence
  const dispo = k => { const [p, q] = k.split('|'); return (stockDetail()[p]?.[q] || 0) + (b ? b.lignes.filter(l => cleRef(l) === k).reduce((a, l) => a + (l.q || 0) + (l.casse || 0) - (l.retour || 0), 0) : 0); };
  const refs = l => { const D = stockDetail(); return '<option value="">— Choisir —</option>' + actifs('produits').flatMap(p => ['conforme', 'declasse'].filter(q => q === 'conforme' || D[p.id]?.declasse > 0 || (l.produit_id === p.id && l.qualite === q)).map(q => { const r = {produit_id: p.id, qualite: q}; return `<option value="${cleRef(r)}">${esc(refNom(r))}</option>`; })).join(''); };
  const dess = () => {
    box.innerHTML = `<form class="form" autocomplete="off"><label${b ? '' : ' class="full"'}>N° BL<input name="numero" required maxlength="40" value="${esc(X.numero)}"></label>${b ? `<label>Date<input name="date" type="date" required value="${esc(X.date)}"></label>` : ''}
      ${X.lignes.map((l, i) => `<div class="lg full" data-i="${i}"><label>Référence<select data-c="ref" required>${refs(l)}</select></label><label>Quantité<input type="number" min="1" step="1" inputmode="numeric" data-c="q" required value="${esc(l.q || '')}"></label><div class="full row"><small class="inf" style="margin-inline-end:auto;color:var(--mut)"></small>${X.lignes.length > 1 ? '<button type="button" class="btn2 mini" data-lx>Enlever</button>' : ''}</div></div>`).join('')}
      <div class="full"><button type="button" class="btn2 mini" data-ladd>Ajouter une référence</button></div>
      <div class="full row"><button class="btn" type="submit">${b ? 'Enregistrer' : 'Enregistrer la sortie'}</button>${b ? '<button class="btn2" type="button" data-fermer>Fermer</button>' : ''}</div></form><p class="msg" id="${b ? 'soMb' : 'soM'}"></p>`;
    box.querySelectorAll('.lg').forEach(d => { const l = X.lignes[d.dataset.i]; d.querySelector('select').value = l.produit_id ? cleRef(l) : ''; });
    box.querySelector('form').onsubmit = envoyer; infos();
  };
  const infos = () => box.querySelectorAll('.lg').forEach(d => {
    const l = X.lignes[d.dataset.i], e = d.querySelector('.inf'); if (!l.produit_id) { e.textContent = ''; return; }
    const k = cleRef(l), s = dispo(k), r = s - X.lignes.filter(x => x.produit_id && cleRef(x) === k).reduce((a, x) => a + (x.q || 0), 0);
    e.innerHTML = `<span>En stock : ${fmt(s)}</span>${l.q ? ` · <span${r < 0 ? ' style="color:var(--r)"' : ''}>Reste : ${fmt(r)}</span>` : ''}`;
  });
  box.oninput = e => {
    if (e.target.name) { X[e.target.name] = e.target.value; return; }
    const d = e.target.closest('.lg'); if (!d) return; const l = X.lignes[d.dataset.i];
    if (e.target.dataset.c === 'q') l.q = Math.round(num(e.target.value) || 0); else [l.produit_id, l.qualite] = e.target.value ? e.target.value.split('|') : [null, 'conforme'];
    infos();
  };
  box.onclick = e => { const x = e.target.closest('[data-lx]'); if (x) X.lignes.splice(+x.closest('.lg').dataset.i, 1); else if (e.target.closest('[data-ladd]')) X.lignes.push({}); else return; dess(); };
  const envoyer = async e => {
    e.preventDefault(); const m = b ? '#soMb' : '#soM', no = X.numero.trim().toUpperCase(), bes = {};
    if (!no) return say(m, 'Écris le N° BL.');
    if (X.lignes.some(l => !l.produit_id || !(l.q > 0))) return say(m, 'Choisis la référence et la quantité de chaque ligne.');
    if (rows('livraisons').some(y => y.id !== b?.id && (y.numero || '').toUpperCase() === no)) return say(m, `${nBL({numero: no})} existe déjà.`);
    for (const l of X.lignes) bes[cleRef(l)] = (bes[cleRef(l)] || 0) + l.q;
    const P = Object.entries(bes).filter(([k, q]) => q > dispo(k)).map(([k, q]) => { const [p, ql] = k.split('|'); return `${refNom({produit_id: p, qualite: ql})} : ${fmt(q)} demandées, ${fmt(dispo(k))} en stock`; });
    if (P.length && !confirm(trad('Stock insuffisant') + '\n\n• ' + P.join('\n• ') + '\n\n' + trad('Enregistrer quand même ?'))) return;
    const lignes = X.lignes.map(l => ({...l, qualite: l.qualite || 'conforme'}));
    if (b) { await modifier('livraisons', b.id, {numero: no, date: X.date, lignes}); return fermer(); }
    NS.numero = ''; NS.lignes = [{}]; // vidé avant l'envoi : un double appui ne crée pas deux sorties
    dess(); say(m, `${nBL({numero: no})} enregistré.` + horsLigne(), 1);
    await ajouter('livraisons', {date: today(), numero: no, statut: 'charge', lignes});
  };
  dess();
  return infos;
}
let infosSortie = null;
VUES.livraisons = {
  html() { return `<div class="kpis" id="liK"></div><div class="grid2">${peutEcrire('livraisons') ? '<div class="card"><h2>Nouvelle sortie</h2><div id="liF"></div></div>' : ''}<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Sorties enregistrées</h2><input type="search" id="liS" placeholder="N° BL ou référence" style="max-width:260px"></div><div class="scroll" id="liL"></div></div></div>`; },
  lier() { $('#liS').oninput = () => majListes(); infosSortie = $('#liF') ? formSortie($('#liF')) : null; },
  listes() {
    const B = rows('livraisons').filter(sorti), t = today(), J = B.filter(b => b.date === t), M = B.filter(b => b.date.startsWith(t.slice(0, 7))), q = $('#liS')?.value || '', som = L => L.reduce((a, b) => a + briquesDe(b.lignes), 0);
    $('#liK').innerHTML = kpi('y', "Briques sorties aujourd'hui", fmt(som(J)), J.length + ' BL') + kpi('t', 'Briques sorties ce mois', fmt(som(M)), M.length + ' BL') + (peutLire('prod_stock') ? kpi('', 'Briques en stock', fmt(Object.values(stockFinis()).reduce((a, x) => a + x, 0))) : '');
    const L = B.filter(b => !q || cherche(q, b.numero, ...b.lignes.map(refNom))).sort((a, b) => b.date.localeCompare(a.date) || String(b.saisi_le || '').localeCompare(String(a.saisi_le || ''))).slice(0, q ? 200 : 60);
    $('#liL').innerHTML = tableau(['N° BL', 'Date', 'Référence', '#Quantité', ''], L.map(b => `<tr><td><b>${esc(b.numero)}</b>${b._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${dmy(b.date)}</td><td>${b.lignes.map(l => esc(refNom(l))).join('<br>')}</td><td class="n">${b.lignes.map(l => fmt(l.q)).join('<br>')}</td><td>${peutEcrire('livraisons') ? `<button class="btn2 mini" type="button" data-sortie="${esc(b.id)}">Modifier</button> ${btnSuppr('livraisons', b)}` : ''}</td></tr>`).join(''), 5, 'Aucune sortie.');
    infosSortie?.();
  }
};
document.addEventListener('click', e => {
  const h = (s, fn) => { const x = e.target.closest(`[${s}]`); if (!x) return false; e.preventDefault(); fn(x.getAttribute(s)); return true; };
  h('data-sortie', id => { const b = byId('livraisons', id); if (!b) return; ouvrir('<h2>Modifier la sortie</h2><div id="soB"></div>'); formSortie($('#soB'), b); }) || h('data-frais', id => saisirFrais(id)) || h('data-chedit', editerChauffeur);
});
function editerChauffeur(id) {
  const c = byId('chauffeurs', id); if (!c) return;
  ouvrir(`<h2>${esc(c.nom)}</h2><form class="form" id="cdF" autocomplete="off"><label class="full">Nom<input name="nom" required value="${esc(c.nom)}"></label><label>Téléphone<input name="tel" type="tel" value="${esc(c.tel)}"></label><label>Permis<input name="permis" value="${esc(c.permis)}"></label><label>Fin du permis<input name="permis_fin" type="date" value="${esc(c.permis_fin)}"></label><label>Fin visite médicale<input name="visite_fin" type="date" value="${esc(c.visite_fin)}"></label><div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button><button class="btnr" type="button" id="cdX">Retirer</button></div></form>`);
  const f = $('#cdF'), x = $('#cdX');
  f.onsubmit = async e => { e.preventDefault(); await modifier('chauffeurs', id, {nom: f.nom.value.trim(), tel: f.tel.value.trim() || null, permis: f.permis.value.trim().toUpperCase() || null, permis_fin: f.permis_fin.value || null, visite_fin: f.visite_fin.value || null}); fermer(); };
  x.onclick = async () => { if (x.dataset.sure !== '1') { x.dataset.sure = '1'; x.textContent = 'Confirmer ?'; return; } await modifier('chauffeurs', id, {actif: false}); fermer(); };
}

/* ---------- dépenses et avances ---------- */
const AVANCES = ['Avance donnée', 'Avance rendue'], FTYPES = ['Péage', 'Avance donnée', 'Avance rendue', 'Repas / hébergement', 'Réparation en route', 'Déchargement', 'Amende', 'Lavage', 'Autre'];
function soldesAvances() {
  const s = {};
  for (const x of rows('frais')) { if (!x.chauffeur_id) continue; const m = num(x.montant); if (x.type === 'Avance donnée') s[x.chauffeur_id] = (s[x.chauffeur_id] || 0) + m; else if (x.type === 'Avance rendue' || x.paye_avec === 'avance') s[x.chauffeur_id] = (s[x.chauffeur_id] || 0) - m; }
  return Object.entries(s).filter(x => Math.abs(x[1]) >= .01).sort((a, b) => b[1] - a[1]);
}
let FRM = today().slice(0, 7);
VUES.frais = {
  html() { return `<div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Dépenses de transport</h2><select id="frM" style="max-width:200px" aria-label="Mois">${moisOpts(FRM)}</select>${peutEcrire('frais') ? '<button class="btn" type="button" data-frais="">Nouvelle dépense</button>' : ''}</div><div class="kpis" id="frK"></div><div class="grid2"><div class="card"><h2>Avances à justifier</h2><div class="scroll" id="frA"></div><p class="hint" style="margin-top:12px">Solde = avances données − avances rendues − dépenses payées avec l'avance.</p></div><div class="card"><h2>Par type</h2><div class="bars" id="frT"></div></div></div><div class="card"><h2>Dépenses du mois</h2><div class="scroll" id="frL"></div></div>`; },
  lier() { $('#frM').onchange = e => { FRM = e.target.value; majListes(); }; },
  listes() {
    const L = rows('frais').filter(x => x.date.startsWith(FRM)).sort((a, b) => b.date.localeCompare(a.date)), dep = L.filter(x => !AVANCES.includes(x.type)), tot = dep.reduce((a, x) => a + num(x.montant), 0), S1 = soldesAvances();
    const T = {}; for (const x of dep) T[x.type] = (T[x.type] || 0) + num(x.montant);
    $('#frK').innerHTML = kpi('y', 'Dépenses du mois', fmt(tot) + ' DH') + kpi(S1.length ? 'r' : 't', 'Avances à justifier', fmt(S1.reduce((a, x) => a + x[1], 0)) + ' DH', S1.length + ' chauffeur(s)');
    $('#frA').innerHTML = tableau(['Chauffeur', '#Solde DH'], S1.map(([c, m]) => `<tr><td><b>${esc(nomDe('chauffeurs', c))}</b></td><td class="n"><span class="tag ${m > 0 ? 'o' : 'r'}">${fmt(m, 2)}</span></td></tr>`).join(''), 2, 'Aucune avance ouverte.');
    const mx = Math.max(1, ...Object.values(T)); $('#frT').innerHTML = Object.entries(T).sort((a, b) => b[1] - a[1]).map(([n, m]) => `<div class="bar"><span>${esc(n)}</span><div><span style="width:${m / mx * 100}%;background:var(--y)"></span></div><span>${fmt(m)} DH</span></div>`).join('') || '<p class="empty">Aucune dépense ce mois-ci.</p>';
    $('#frL').innerHTML = tableau(['Date', 'Type', 'Chauffeur', 'Camion', '#Montant DH', ''], L.map(x => `<tr><td>${dmy(x.date)}${x._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${esc(x.type)}${petit(esc([byId('livraisons', x.livraison_id) ? nBL(byId('livraisons', x.livraison_id)) : '', x.paye_avec === 'avance' ? 'Payé avec l’avance' : '', x.remarque].filter(Boolean).join(' · ')))}</td><td>${esc(nomDe('chauffeurs', x.chauffeur_id))}</td><td>${esc(nomDe('vehicules', x.vehicule_id, 'matricule'))}</td><td class="n">${fmt(x.montant, 2)}</td><td>${btnSuppr('frais', x)}</td></tr>`).join(''), 6, 'Aucune dépense ce mois-ci.');
  }
};
function saisirFrais(bid) {
  const b = byId('livraisons', bid);
  ouvrir(`<h2>Nouvelle dépense</h2><form class="form" id="fxF" autocomplete="off"><label>Type<select name="type">${FTYPES.map(x => `<option>${x}</option>`).join('')}</select></label><label>Montant (DH)<input name="montant" type="number" min="0.01" step="0.01" inputmode="decimal" required></label><label>Date<input name="date" type="date" required value="${esc(b?.date || today())}"></label><label id="fxP">Payé avec<select name="paye_avec"><option value="caisse">La caisse</option><option value="avance">L'avance du chauffeur</option></select></label><label class="full">N° BL<select name="livraison_id">${opts(rows('livraisons').filter(sorti).sort((a, c) => c.date.localeCompare(a.date)).slice(0, 80), x => x.id, x => `${x.numero} · ${dmy(x.date)}`, '— Aucun —')}</select></label><label>Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), x => x.id, x => x.nom, '— Aucun —')}</select></label><label>Véhicule<select name="vehicule_id">${opts(actifs('vehicules'), x => x.id, x => x.matricule, '— Aucun —')}</select></label><label class="full">Remarque<input name="remarque"></label><div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="fxM"></p>`);
  const f = $('#fxF');
  f.livraison_id.value = bid || ''; f.type.onchange = () => { $('#fxP').hidden = AVANCES.includes(f.type.value); };
  f.onsubmit = async e => { e.preventDefault(); const av = AVANCES.includes(f.type.value); if ((av || f.paye_avec.value === 'avance') && !f.chauffeur_id.value) return say('#fxM', 'Choisis le chauffeur.'); await ajouter('frais', {type: f.type.value, montant: num(f.montant.value), date: f.date.value, paye_avec: av ? 'caisse' : f.paye_avec.value, livraison_id: f.livraison_id.value || null, chauffeur_id: f.chauffeur_id.value || null, vehicule_id: f.vehicule_id.value || null, remarque: f.remarque.value.trim() || null}); fermer(); };
}

/* ---------- entretien préventif ---------- */
// intervalles de départ, à adapter dans Réglages selon le carnet de chaque constructeur
const PLANS = {km: [['vid', 'Vidange moteur', 10000], ['fgaz', 'Filtre à gazoil', 20000], ['fair', 'Filtre à air', 30000], ['graiss', 'Graissage', 5000], ['freins', 'Contrôle freins', 40000]], h: [['vid', 'Vidange moteur', 250], ['fgaz', 'Filtre à gazoil', 500], ['fair', 'Filtre à air', 500], ['graiss', 'Graissage', 50], ['hydr', 'Huile et filtre hydraulique', 1000]], j: [['graiss', 'Graissage', 30], ['freins', 'Contrôle freins', 90], ['gen', 'Contrôle général', 180]]};
const planUnite = v => ['semi', 'remorque'].includes(v.type) ? 'j' : unite(v);
const planDe = v => PLANS[planUnite(v)].map(([k, n, d]) => [k, n, num(reglage('entretien')[planUnite(v) + '_' + k]) ?? d]);
function entretienDe(v, PB) {
  const u = planUnite(v), E = lire('pannes').filter(p => p.vehicule_id === v.id && (p.operations || []).length).sort((a, b) => b.date.localeCompare(a.date)), c = u === 'j' ? null : Math.max(compteurActuel(v.id, PB), ...E.map(p => num(p.compteur) || 0));
  return planDe(v).map(([k, n, int]) => { const d = E.find(p => p.operations.includes(k)); if (!d || !int) return {k, n, u, reste: null}; const fait = u === 'j' ? -joursAvant(d.date) : num(d.compteur) == null ? null : c - d.compteur; return {k, n, u, int, d, reste: fait == null ? null : int - fait}; });
}
const uEnt = {km: 'km', h: 'h', j: 'j'};
function tableEntretien() {
  const PB = peutLire('pleins') ? pleinsCalc() : {}, V = actifs('vehicules').filter(v => v.type !== 'voiture');
  const R = V.map(v => ({v, E: entretienDe(v, PB)})), connus = R.filter(x => x.E.some(e => e.reste != null)).sort((a, b) => Math.min(...a.E.map(e => e.reste == null ? 1e9 : e.reste / e.int)) - Math.min(...b.E.map(e => e.reste == null ? 1e9 : e.reste / e.int)));
  return (connus.length ? tableau(['Véhicule', 'Entretiens'], connus.map(({v, E}) => `<tr><td>${lienV(v.id)}</td><td class="puces">${E.map(e => `<span class="tag ${e.reste == null ? 'g' : e.reste < 0 ? 'r' : e.reste < e.int * .1 ? 'o' : 't'}">${esc(e.n)} : ${e.reste == null ? 'pas saisi' : e.reste < 0 ? 'dépassé de ' + fmt(-e.reste) + ' ' + uEnt[e.u] : 'dans ' + fmt(e.reste) + ' ' + uEnt[e.u]}</span>`).join(' ')}</td></tr>`).join(''), 2, '') : '') + `<p class="hint" style="margin-top:10px">${V.length - connus.length} véhicule(s) sans entretien saisi. Pour lancer le calcul, enregistre le dernier entretien : type « Entretien / vidange », avec le compteur.</p>`;
}

/* ---------- coûts ---------- */
const CCH = [['argile_t', 'Argile (DH / tonne)'], ['coke_t', 'Coke (DH / tonne)'], ['grignon_t', 'Grignon (DH / tonne)'], ['kwh', 'Électricité (DH / kWh)'], ['eau_m3', 'Eau (DH / m³)'], ['main_oeuvre', 'Main d’œuvre du mois (DH)'], ['entretien', 'Entretien usine du mois (DH)'], ['autres', 'Autres charges du mois (DH)']];
let CM = today().slice(0, 7);
const coutsDe = M => rows('couts').filter(c => c.mois <= M).sort((a, b) => b.mois.localeCompare(a.mois))[0];
function calculCouts(M) {
  const c = coutsDe(M) || {}, m = statsPeriode(M), P = stockPieces(), f = r => r.date.startsWith(M), t = (q, p) => num(p) == null ? null : q * num(p);
  const pcs = lire('stock_mouvements').filter(r => f(r) && r.type === 'sortie' && r.machine_id).reduce((a, r) => a + (num(r.cout) ?? r.quantite * (P[r.piece_id]?.cmup || 0)), 0);
  const L = [['Argile', `${fmt(m.argT, 1)} t × ${fmt(c.argile_t, 2)} DH`, t(m.argT, c.argile_t)], ['Coke', `${fmt(m.coke / 1000, 1)} t × ${fmt(c.coke_t, 2)} DH`, t(m.coke / 1000, c.coke_t)], ['Grignon', `${fmt(m.grig / 1000, 1)} t × ${fmt(c.grignon_t, 2)} DH`, t(m.grig / 1000, c.grignon_t)], ['Électricité', `${fmt(m.kwh)} kWh × ${fmt(c.kwh, 2)} DH`, t(m.kwh, c.kwh)], ['Eau', `${fmt(m.eau, 1)} m³ × ${fmt(c.eau_m3, 2)} DH`, t(m.eau, c.eau_m3)], ['Main d’œuvre', 'Montant du mois', num(c.main_oeuvre)], ['Entretien usine', 'Montant du mois', num(c.entretien)], ['Pièces de rechange', 'Sorties du magasin pour les machines', pcs], ['Autres charges', 'Montant du mois', num(c.autres)]];
  const tot = L.reduce((a, x) => a + (x[2] || 0), 0), q = {};
  for (const r of rows('prod_cuisson')) if (f(r) && r.mouvement === 'defournement') q[r.produit_id] = (q[r.produit_id] || 0) + r.quantite - (r.casse || 0);
  const R = Object.entries(q).filter(x => x[1] > 0), poids = R.length && R.every(([p]) => poidsDe(p, 1) != null), base = R.reduce((a, [p, n]) => a + (poids ? poidsDe(p, n) : n), 0);
  return {c, L, tot, bonnes: m.bonnes, mille: m.bonnes > 0 ? tot / m.bonnes * 1000 : null, poids, manque: L.filter(x => x[2] == null).map(x => x[0]), ref: R.map(([p, n]) => ({p, n, mille: tot * (poids ? poidsDe(p, 1) : 1) / base * 1000}))};
}
VUES.couts = {
  html() {
    const c = rows('couts').find(x => x.mois === CM), av = c || coutsDe(CM), ec = peutEcrire('couts');
    return `<div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Coûts de production</h2><select id="cuM" style="max-width:200px" aria-label="Mois">${moisOpts(CM)}</select></div><div class="kpis" id="cuK"></div><div class="grid2"><div class="card"><h2>Calcul du mois</h2><div class="scroll" id="cuL"></div></div><div class="card"><h2>Par produit</h2><div class="scroll" id="cuR"></div><p class="hint" id="cuN" style="margin-top:12px"></p></div></div>${ec ? `<div class="card"><h2>Prix et charges · ${esc(moisLbl(CM))}</h2><p class="hint" style="margin-bottom:12px">${c ? 'Valeurs de ce mois.' : av ? `Repris de ${esc(moisLbl(av.mois))}. Enregistre pour fixer ce mois.` : 'Aucun prix saisi. Tant que c’est vide, le coût est incomplet.'}</p><form class="form" id="cuF">${CCH.map(([k, l]) => `<label>${esc(l)}<input name="${k}" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(av?.[k] ?? '')}"></label>`).join('')}<div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="cuMsg"></p></div>` : ''}`;
  },
  lier() {
    $('#cuM').onchange = e => { CM = e.target.value; render(true); };
    const f = $('#cuF'); if (f) f.onsubmit = async e => { e.preventDefault(); const c = rows('couts').find(x => x.mois === CM), d = {}; for (const [k] of CCH) d[k] = num(f[k].value); if (c) await modifier('couts', c.id, d); else await ajouter('couts', {mois: CM, ...d}); render(true); requestAnimationFrame(() => say('#cuMsg', 'Enregistré.' + horsLigne(), 1)); };
  },
  listes() {
    const R = calculCouts(CM);
    $('#cuK').innerHTML = kpi('y', 'Coût pour 1 000 briques', R.mille != null && R.tot ? fmt(R.mille) + ' DH' : '—', R.manque.length ? 'incomplet' : 'total ÷ bonnes briques × 1 000') + kpi('', 'Total du mois', fmt(R.tot) + ' DH') + kpi('t', 'Bonnes briques', fmt(R.bonnes), '1er et 2e choix');
    $('#cuL').innerHTML = tableau(['Poste', 'Calcul', '#DH', '#DH / 1000'], R.L.map(([n, c, v]) => `<tr><td><b>${esc(n)}</b></td><td>${esc(c)}</td><td class="n">${v == null ? '<span class="tag o">prix manquant</span>' : fmt(v)}</td><td class="n">${v != null && R.bonnes > 0 ? fmt(v / R.bonnes * 1000) : '—'}</td></tr>`).join(''), 4, '');
    $('#cuR').innerHTML = tableau(['Produit', '#Bonnes briques', '#DH / 1000'], R.ref.map(x => `<tr><td>${esc(produitNom(x.p))}</td><td class="n">${fmt(x.n)}</td><td class="n">${R.tot ? fmt(x.mille) : '—'}</td></tr>`).join(''), 3, 'Aucun défournement ce mois-ci.');
    $('#cuN').textContent = R.poids ? 'Le total est réparti selon le poids de chaque produit.' : 'Le total est réparti selon le nombre de briques. Pour une répartition plus juste, règle le poids de chaque brique dans Réglages → Produits.';
  }
};

/* ---------- réglages en plus ---------- */
const RGP = [
  ['societe', 'Société (en-tête des rapports)', ['admin', 'bureau'], [['nom', 'Nom', 'text'], ['adresse', 'Adresse', 'text'], ['tel', 'Téléphone', 'text']]],
  ['objectifs', 'Objectifs du mois', ['admin', 'chef_production'], [['faconnage', 'Briques façonnées', 'number'], ['bonnes', 'Bonnes briques sorties du four', 'number'], ['casse', 'Casse maximum (%)', 'number']]],
  ['alertes', 'Alertes', ['admin', 'bureau'], [['documents', 'Papiers des véhicules : jours avant', 'number', 7], ['chauffeurs', 'Permis et visite médicale : jours avant', 'number', 30], ['coke', 'Stock coke sous (kg)', 'number'], ['grignon', 'Stock grignon sous (kg)', 'number']]],
  ['entretien', 'Intervalles d’entretien', ['admin', 'bureau'], Object.entries(PLANS).flatMap(([u, P]) => P.map(([k, n, d]) => [u + '_' + k, `${{km: 'Camions', h: 'Engins', j: 'Remorques'}[u]} : ${n} (${{km: 'km', h: 'heures', j: 'jours'}[u]})`, 'number', d]))]
];
const reglagesPlus = () => `<div class="grid2">${RGP.filter(r => r[2].includes(S.role)).map(([cle, t, , C]) => `<div class="card"><h2>${esc(t)}</h2><form class="form" data-rgp="${cle}">${C.map(([k, l, ty, d]) => `<label>${esc(l)}<input name="${k}" type="${ty}"${ty === 'number' ? ' min="0" step="any" inputmode="decimal"' : ''} value="${esc(reglage(cle)[k] ?? d ?? '')}"></label>`).join('')}<div class="full row"><button class="btn" type="submit">Enregistrer</button></div></form><p class="msg" id="rgp_${cle}"></p></div>`).join('')}</div>`;
function lierReglagesPlus() {
  $$('[data-rgp]').forEach(f => f.onsubmit = async e => {
    e.preventDefault(); const cle = f.dataset.rgp, C = RGP.find(r => r[0] === cle)[3], v = {...reglage(cle)}; for (const [k, , ty] of C) v[k] = ty === 'number' ? num(f[k].value) : f[k].value.trim();
    try { await ecrireReglage(cle, v); say('#rgp_' + cle, 'Enregistré.', 1); } catch (er) { say('#rgp_' + cle, estReseau(er) ? 'Il faut internet pour changer les réglages.' : 'Erreur : ' + er.message); }
  });
}
async function ecrireReglage(cle, valeur) {
  const {error} = await sb.from('reglages').upsert({cle, valeur}); if (error) throw error;
  const L = S.d.reglages || (S.d.reglages = []), x = L.find(r => r.cle === cle); if (x) x.valeur = valeur; else L.push({cle, valeur}); await KV.set('cache', S.d);
}

/* ---------- à traiter ---------- */
function aTraiter() {
  const A = [], t = today(), M = t.slice(0, 7), al = reglage('alertes'), add = (c, ti, d, o) => A.push({c, t: ti, d, o}), noms = (L, n = 4) => L.slice(0, n).join(', ') + (L.length > n ? ` et ${L.length - n} autre(s)` : '');
  if (ROLES[S.role].tabs.includes('machines')) { const O = lire('prod_arrets').filter(r => !r.fin); if (O.length) add('r', `${O.length} machine(s) arrêtée(s)`, noms(O.map(r => nomDe('machines', r.machine_id))), 'machines'); }
  if (['admin', 'magasinier', 'chef_production'].includes(S.role)) { const D = lire('demandes_pieces').filter(d => d.statut === 'en_attente'), u = D.filter(d => d.urgence !== 'Normale').length; if (D.length) add(u ? 'r' : 'o', `${D.length} demande(s) de pièces en attente`, u ? `${u} urgente(s)` : 'À livrer ou refuser', S.role === 'chef_production' ? 'demandes' : 'magasin'); }
  if (peutLire('stock_mouvements')) { const R = stockPieces(), B = actifs('pieces').filter(p => num(p.stock_min) > 0 && (R[p.id]?.q || 0) < p.stock_min); if (B.length) add('o', `${B.length} article(s) sous le minimum`, noms(B.map(p => p.nom)), 'magasin'); }
  if (peutLire('prod_stock')) {
    const D = stockDetail(), P = actifs('produits'), neg = P.filter(p => (D[p.id]?.conforme || 0) < 0 || (D[p.id]?.declasse || 0) < 0), bas = P.filter(p => num(p.stock_min) && (D[p.id]?.conforme || 0) < p.stock_min);
    if (neg.length) add('r', 'Stock de briques négatif', `${noms(neg.map(p => p.code + ' ' + p.dimensions))}. Il manque des saisies : fais un inventaire.`, 'stock');
    if (bas.length) add('o', 'Stock de briques bas', noms(bas.map(p => p.code + ' ' + p.dimensions)), 'stock');
    const mx = num(reglage('objectifs').casse), s = statsPeriode(M); if (mx && s.tauxCasse != null && s.tauxCasse * 100 > mx) add('r', `Casse à ${fmt(s.tauxCasse * 100, 1)} % ce mois`, `Maximum fixé : ${fmt(mx, 1)} %`, 'production');
  }
  if (peutLire('prod_energie') && S.role !== 'chef_equipe') for (const [c, x] of Object.entries(stockMatieres())) if (x.n && (x.kg < 0 || (num(al[c]) && x.kg < al[c]))) add('r', `Stock ${NOM_E[c].toLowerCase()} : ${fmt(x.kg / 1000, 1)} t`, x.kg < 0 ? 'Il manque des réceptions ou un inventaire.' : 'Commander.', 'stock');
  if (ROLES[S.role].tabs.includes('echeances')) {
    const E = echeancesListe();
    for (const [, , n] of DOCS) { const X = E.filter(x => x.n === n && x.j != null && x.j <= alerteJ()).sort((a, b) => a.j - b.j); if (X.length) { const ex = X.filter(x => x.j < 0).length; add(ex ? 'r' : 'o', `${n} : ${X.length} véhicule(s)`, `${ex ? ex + ' expirée(s). ' : ''}${noms(X.map(x => `${x.v.matricule} (${dmy(x.d).slice(0, 5)})`))}`, 'echeances'); } }
    const cj = num(al.chauffeurs) ?? 30; for (const [ch, n] of [['permis_fin', 'Permis'], ['visite_fin', 'Visite médicale']]) { const X = actifs('chauffeurs').filter(c => c[ch] && joursAvant(c[ch]) <= cj); if (X.length) add(X.some(c => joursAvant(c[ch]) < 0) ? 'r' : 'o', `${n} : ${X.length} chauffeur(s)`, noms(X.map(c => `${c.nom} (${dmy(c[ch])})`)), 'parc'); }
  }
  if (peutLire('pannes')) {
    const P = lire('pannes').filter(p => p.statut === 'En cours'); if (P.length) add('r', `${P.length} véhicule(s) en panne`, noms(P.map(p => vmat(p.vehicule_id))), 'atelier');
    const PB = peutLire('pleins') ? pleinsCalc() : {}, X = actifs('vehicules').flatMap(v => entretienDe(v, PB).filter(e => e.reste != null && e.reste < 0).map(e => `${v.matricule} (${e.n})`)); if (X.length) add('o', `${X.length} entretien(s) dépassé(s)`, noms(X), 'atelier');
  }
  if (S.role === 'admin') { const l = reglage('sauvegarde').le, j = l ? -joursAvant(l) : null; if (j == null || j > 7) add('o', l ? `Dernière sauvegarde il y a ${j} jours` : 'Aucune sauvegarde téléchargée', 'Télécharge une copie des données.', 'sauvegarde'); }
  return A.sort((a, b) => (a.c === 'r' ? 0 : 1) - (b.c === 'r' ? 0 : 1));
}
function carteATraiter(toujours) {
  const A = aTraiter();
  if (!A.length) return toujours ? '<div class="card"><h2>À traiter</h2><p class="empty" style="margin:0">Rien d’urgent.</p></div>' : '';
  return `<div class="card"><h2>À traiter</h2><div class="atr">${A.map(a => `<a href="#${a.o}" style="--c:var(--${a.c})"><b>${esc(a.t)}</b><span>${esc(a.d)}</span></a>`).join('')}</div></div>`;
}
