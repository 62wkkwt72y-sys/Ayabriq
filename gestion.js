'use strict';
/* =====================================================================
   AYABRIQ — gestion : lots, stocks, commandes, livraisons, dépenses,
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
  const L = new Map(), g = (l, pid) => { const k = l.toUpperCase(); return L.get(k) || L.set(k, {lot: k, pid, fac: 0, facC: 0, sE: 0, sS: 0, sC: 0, enf: 0, def: 0, cC: 0, dec: 0, liv: 0, ctl: 0, nc: 0, d0: '9999', ev: []}).get(k); };
  const ev = (x, d, t, s) => { x.ev.push({d, t, s}); if (d < x.d0) x.d0 = d; };
  for (const r of lire('prod_faconnage')) if (r.lot) { const x = g(r.lot, r.produit_id); x.fac += r.quantite || 0; x.facC += r.casse || 0; ev(x, r.date, 'Façonnage', `${fmt(r.quantite)} · ${nomDe('equipes', r.equipe_id)}`); }
  for (const r of lire('prod_sechage')) if (r.lot) { const x = g(r.lot, r.produit_id); if (r.mouvement === 'entree') x.sE += r.quantite || 0; else x.sS += r.quantite || 0; x.sC += r.casse || 0; ev(x, r.date, r.mouvement === 'entree' ? 'Entrée séchoir' : 'Sortie séchoir', `${fmt(r.quantite)}${r.casse ? ' · casse ' + fmt(r.casse) : ''}`); }
  for (const r of lire('prod_cuisson')) if (r.lot) { const x = g(r.lot, r.produit_id); if (r.mouvement === 'enfournement') x.enf += r.quantite || 0; else { x.def += r.quantite || 0; x.dec += r.declassees || 0; } x.cC += r.casse || 0; ev(x, r.date, r.mouvement === 'enfournement' ? 'Enfournement' : 'Défournement', `${fmt(r.quantite)}${r.casse ? ' · casse ' + fmt(r.casse) : ''}${r.declassees ? ' · 2e choix ' + fmt(r.declassees) : ''}${r.temperature ? ' · ' + fmt(r.temperature) + ' °C' : ''}`); }
  for (const r of lire('prod_controles')) if (r.lot) { const x = g(r.lot, r.produit_id); x.ctl++; if (!r.conforme) x.nc++; ev(x, r.date, 'Contrôle qualité', `${r.etape} · ${r.conforme ? 'Conforme' : 'Non conforme'}${r.defaut ? ' · ' + r.defaut : ''}`); }
  for (const b of lire('livraisons')) if (['charge', 'livre'].includes(b.statut)) for (const l of b.lignes || []) if (l.lot) { const x = g(l.lot, l.produit_id); x.liv += (l.q || 0) - (l.retour || 0); ev(x, b.date, 'Livraison', `${fmt(l.q)} · ${nBL(b)}${b.client_id ? ' · ' + nomDe('clients', b.client_id) : ''}`); }
  return L;
}
const stockLot = x => x.def - x.cC - x.liv;
function lotsOuverts(pid, etape, m) {
  if (!pid) return [];
  const R = [...lotsCalc().values()].filter(x => x.pid === pid).map(x => ({lot: x.lot, d: x.d0, reste: etape === 'sechage' ? (m === 'entree' ? x.fac - x.sE : x.sE - x.sS - x.sC) : etape === 'cuisson' ? (m === 'enfournement' ? (x.sS || x.fac) - x.enf : x.enf - x.def) : etape === 'stock' ? stockLot(x) : null}));
  return R.filter(x => x.reste == null || x.reste > 0).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 40);
}
VUES.lots = {
  html() { return `<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Suivi des lots</h2><input type="search" id="loS" placeholder="Chercher un lot ou un produit" style="max-width:280px"></div><p class="hint" style="margin-bottom:12px">Le lot est créé au façonnage : produit et date. Choisis-le ensuite au séchoir, au four et sur le bon de livraison pour le suivre jusqu'au client.</p><div class="scroll" id="loL"></div></div>`; },
  lier() { $('#loS').oninput = () => majListes(); },
  listes() {
    const q = $('#loS')?.value || '', L = [...lotsCalc().values()].filter(x => !q || cherche(q, x.lot, produitNom(x.pid))).sort((a, b) => b.d0.localeCompare(a.d0)).slice(0, 100);
    $('#loL').innerHTML = tableau(['Lot', '#Façonnées', '#Sorties séchoir', '#Défournées', '#Casse', '#2e choix', '#Livrées', 'Qualité'], L.map(x => `<tr><td><a href="#" data-lot="${esc(x.lot)}" class="lien">${esc(x.lot)}</a>${petit(esc(produitNom(x.pid)))}</td><td class="n">${fmt(x.fac)}</td><td class="n">${fmt(x.sS)}</td><td class="n">${fmt(x.def)}</td><td class="n">${fmt(x.facC + x.sC + x.cC)}</td><td class="n">${fmt(x.dec)}</td><td class="n">${fmt(x.liv)}</td><td>${x.ctl ? `<span class="tag ${x.nc ? 'r' : 't'}">${x.nc ? x.nc + ' non conforme(s)' : 'Conforme'}</span>` : '—'}</td></tr>`).join(''), 8, 'Aucun lot.');
  }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-lot]'); if (!a) return; e.preventDefault();
  const x = lotsCalc().get(a.dataset.lot); if (!x) return;
  ouvrir(`<div class="row"><h2 style="margin:0;margin-inline-end:auto">Lot ${esc(x.lot)}</h2><button class="btn2 mini" type="button" data-fermer>Fermer</button></div><div class="kpis">${kpi('', 'Façonnées', fmt(x.fac))}${kpi('t', 'Défournées', fmt(x.def))}${kpi('', 'Livrées', fmt(x.liv))}</div><ul class="alerts">${x.ev.sort((a, b) => a.d.localeCompare(b.d)).map(e => `<li style="--c:var(--line)"><b>${esc(e.t)}</b>${dmy(e.d)} · ${esc(e.s)}</li>`).join('')}</ul>`);
});

/* ---------- stocks ---------- */
const reste = (c, l) => (l.q || 0) - rows('livraisons').filter(b => b.commande_id === c.id && b.statut !== 'annule').flatMap(b => b.lignes || []).filter(x => x.produit_id === l.produit_id && (x.qualite || 'conforme') === (l.qualite || 'conforme')).reduce((a, x) => a + (x.q || 0) - (x.retour || 0), 0);
// réservé = bons prévus + ce qui reste à livrer sur les commandes ouvertes
function stockReserve(sauf) {
  const s = {}, add = (l, q) => { if (q > 0) (s[l.produit_id] ??= {conforme: 0, declasse: 0})[l.qualite || 'conforme'] += q; };
  for (const b of rows('livraisons')) if (b.statut === 'prevu' && b.id !== sauf) for (const l of b.lignes || []) add(l, l.q || 0);
  for (const c of rows('commandes')) if (c.statut === 'ouverte') for (const l of c.lignes || []) add(l, reste(c, l));
  return s;
}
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
  html() { return `<div class="kpis" id="skK"></div><div class="card"><h2>Produits finis</h2><div class="scroll" id="skT"></div><p class="hint" style="margin-top:12px">Disponible = en stock − réservé. Réservé = bons prévus et reste à livrer des commandes ouvertes.</p></div><div class="grid2"><div class="card"><h2>En cours de fabrication</h2><div class="scroll" id="skC"></div></div><div class="card"><h2>Combustible</h2><div class="scroll" id="skM"></div><p class="hint" style="margin-top:12px">Calculé avec les réceptions, les consommations et le dernier inventaire saisis dans Production → Énergie.</p></div></div>`; },
  listes() {
    const D = stockDetail(), R = stockReserve(), P = actifs('produits'), T = {s: 0, r: 0, t: 0};
    const body = P.flatMap(p => ['conforme', 'declasse'].map(ql => { const s = D[p.id]?.[ql] || 0, r = R[p.id]?.[ql] || 0; if (ql === 'declasse' && !s && !r) return ''; T.s += s; T.r += r; T.t += (poidsDe(p.id, s) || 0) / 1000; const bas = ql === 'conforme' && num(p.stock_min) && s - r < p.stock_min; return `<tr><td><b>${esc(p.code)}</b> ${esc(p.dimensions)}${ql === 'declasse' ? ' <span class="tag o">2e choix</span>' : ''}</td><td class="n">${fmt(s)}${petit(equiv(p.id, s))}</td><td class="n">${fmt(r)}</td><td class="n"><span class="tag ${s - r < 0 ? 'r' : bas ? 'o' : 't'}">${fmt(s - r)}</span></td><td class="n">${p.stock_min ? fmt(p.stock_min) : '—'}</td></tr>`; })).join('');
    $('#skT').innerHTML = tableau(['Produit', '#En stock', '#Réservé', '#Disponible', '#Alerte sous'], body, 5, 'Aucun produit.');
    const {sech, four} = enCours(), M = stockMatieres(), al = reglage('alertes');
    $('#skK').innerHTML = kpi('', 'Briques en stock', fmt(T.s), T.t ? fmt(T.t, 1) + ' t' : '') + kpi('y', 'Réservées', fmt(T.r)) + kpi(T.s - T.r < 0 ? 'r' : 't', 'Disponibles', fmt(T.s - T.r));
    $('#skC').innerHTML = tableau(['Produit', '#Dans le séchoir', '#Dans le four'], P.filter(p => sech[p.id] || four[p.id]).map(p => `<tr><td><b>${esc(p.code)}</b> ${esc(p.dimensions)}</td><td class="n">${fmt(sech[p.id] || 0)}</td><td class="n">${fmt(four[p.id] || 0)}</td></tr>`).join(''), 3, 'Rien en cours.');
    $('#skM').innerHTML = tableau(['Combustible', '#En stock', '#Alerte sous'], Object.entries(M).map(([c, x]) => { const min = num(al[c]) || 0; return `<tr><td><b>${NOM_E[c]}</b></td><td class="n">${x.n ? `<span class="tag ${x.kg < min || x.kg < 0 ? 'r' : 't'}">${fmt(x.kg / 1000, 1)} t</span>` : 'Pas encore saisi'}</td><td class="n">${min ? fmt(min / 1000, 1) + ' t' : '—'}</td></tr>`; }).join(''), 3, '');
  }
};

/* ---------- lignes de produits (commande, bon, retour) ---------- */
function editeurLignes(box, L, mode) {
  if (!L.length) L.push({qualite: 'conforme'});
  const dess = () => {
    box.innerHTML = L.map((l, i) => {
      const p = byId('produits', l.produit_id), pp = num(p?.briques_par_palette), lots = mode === 'bon' ? lotsOuverts(l.produit_id, 'stock') : [];
      if (mode === 'retour') return `<div class="lg" data-i="${i}"><b class="full">${esc(produitNom(l.produit_id))}${l.qualite === 'declasse' ? ' · 2e choix' : ''} : ${fmt(l.q)}</b><label>Retournées en bon état<input type="number" min="0" step="1" inputmode="numeric" data-c="retour" value="${esc(l.retour ?? 0)}"></label><label>Cassées ou manquantes<input type="number" min="0" step="1" inputmode="numeric" data-c="manque" value="${esc(l.manque ?? 0)}"></label></div>`;
      return `<div class="lg" data-i="${i}"><label>Produit<select data-c="produit_id">${opts(actifs('produits'), x => x.id, x => x.code + ' · ' + x.dimensions)}</select></label><label>Qualité<select data-c="qualite"><option value="conforme">1er choix</option><option value="declasse">2e choix</option></select></label><label>Briques<input type="number" min="1" step="1" inputmode="numeric" data-c="q" value="${esc(l.q ?? '')}"></label>${pp ? `<label>ou palettes<input type="number" min="0" step="any" inputmode="decimal" data-pal value="${l.q ? +(l.q / pp).toFixed(2) : ''}"></label>` : ''}${mode === 'bon' ? `<label>Lot<select data-c="lot"><option value="">— Non précisé —</option>${[...new Set([...lots.map(x => x.lot), l.lot].filter(Boolean))].map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label><label>Casse au chargement<input type="number" min="0" step="1" inputmode="numeric" data-c="casse" value="${esc(l.casse ?? 0)}"></label>` : ''}<div class="full row"><small class="inf" style="margin-inline-end:auto;color:var(--mut)"></small>${L.length > 1 ? '<button type="button" class="btn2 mini" data-lx>Enlever</button>' : ''}</div></div>`;
    }).join('') + (mode === 'retour' ? '' : '<button type="button" class="btn2 mini" data-ladd>Ajouter un produit</button>');
    if (mode !== 'retour') box.querySelectorAll('.lg').forEach(d => { const l = L[d.dataset.i]; d.querySelector('[data-c=produit_id]').value = l.produit_id || ''; d.querySelector('[data-c=qualite]').value = l.qualite || 'conforme'; const s = d.querySelector('[data-c=lot]'); if (s) s.value = l.lot || ''; });
    infos();
  };
  const infos = () => {
    if (mode === 'retour') return;
    const D = stockDetail();
    box.querySelectorAll('.lg').forEach(d => { const l = L[d.dataset.i]; d.querySelector('.inf').textContent = l.produit_id ? [equiv(l.produit_id, l.q || 0), 'En stock : ' + fmt(D[l.produit_id]?.[l.qualite || 'conforme'] || 0)].filter(Boolean).join(' · ') : ''; });
    box.dispatchEvent(new CustomEvent('lignes'));
  };
  box.oninput = e => {
    const d = e.target.closest('.lg'); if (!d) return; const l = L[d.dataset.i], c = e.target.dataset.c;
    if ('pal' in e.target.dataset) { l.q = Math.round((num(e.target.value) || 0) * byId('produits', l.produit_id).briques_par_palette); d.querySelector('[data-c=q]').value = l.q || ''; }
    else if (['q', 'casse', 'retour', 'manque'].includes(c)) { l[c] = num(e.target.value) || 0; if (c === 'q') { const p = d.querySelector('[data-pal]'); if (p) p.value = l.q ? +(l.q / byId('produits', l.produit_id).briques_par_palette).toFixed(2) : ''; } }
    else { l[c] = e.target.value || null; if (c === 'produit_id') { l.lot = null; return dess(); } }
    infos();
  };
  box.onclick = e => { if (e.target.closest('[data-ladd]')) { L.push({qualite: 'conforme'}); dess(); } const x = e.target.closest('[data-lx]'); if (x) { L.splice(+x.closest('.lg').dataset.i, 1); dess(); } };
  dess();
  return () => { const R = L.filter(l => l.produit_id && l.q > 0); return R.length && R.length === L.length ? R : null; };
}
const txtLignes = L => (L || []).map(l => `${fmt(l.q)} ${esc(produitNom(l.produit_id))}${l.qualite === 'declasse' ? ' (2e choix)' : ''}`).join('<br>');

/* ---------- clients ---------- */
const clientOpts = () => opts(actifs('clients'), c => c.id, c => c.nom + (c.ville ? ' · ' + c.ville : ''), '— Choisir —');
VUES.clients = {
  html() { return `<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Clients</h2><input type="search" id="clS" placeholder="Chercher" style="max-width:240px"><button class="btn mini" type="button" data-cl="">Nouveau client</button></div><div class="scroll" id="clL"></div></div>`; },
  lier() { $('#clS').oninput = () => majListes(); },
  listes() {
    const q = $('#clS')?.value || '', B = rows('livraisons').filter(b => ['charge', 'livre'].includes(b.statut));
    $('#clL').innerHTML = tableau(['Client', 'Téléphone', '#Livraisons', '#Briques livrées', 'Dernière', ''], actifs('clients').filter(c => !q || cherche(q, c.nom, c.ville, c.tel)).map(c => { const L = B.filter(b => b.client_id === c.id); return `<tr><td><b>${esc(c.nom)}</b>${petit(esc([c.ville, c.adresse].filter(Boolean).join(' · ')))}</td><td>${esc(c.tel)}</td><td class="n">${L.length}</td><td class="n">${fmt(L.flatMap(b => b.lignes || []).reduce((a, l) => a + (l.q || 0) - (l.retour || 0), 0))}</td><td>${dmy(L.map(b => b.date).sort().pop())}</td><td>${peutEcrire('clients') ? `<button class="btn2 mini" type="button" data-cl="${esc(c.id)}">Modifier</button>` : ''}</td></tr>`; }).join(''), 6, 'Aucun client.');
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cl]'); if (!b) return;
  const c = byId('clients', b.dataset.cl);
  ouvrir(`<h2>${c ? 'Modifier le client' : 'Nouveau client'}</h2><form class="form" id="clF" autocomplete="off"><label class="full">Nom<input name="nom" required value="${esc(c?.nom)}"></label><label>Téléphone<input name="tel" type="tel" value="${esc(c?.tel)}"></label><label>Ville<input name="ville" value="${esc(c?.ville)}"></label><label class="full">Adresse du chantier<input name="adresse" value="${esc(c?.adresse)}"></label><div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="clM"></p>`);
  const f = $('#clF');
  f.onsubmit = async ev => { ev.preventDefault(); const nom = f.nom.value.trim().replace(/\s+/g, ' '); if (!nom) return; if (actifs('clients').some(x => x.id !== c?.id && sansAccent(x.nom) === sansAccent(nom))) return say('#clM', 'Ce client existe déjà.'); const d = {nom, tel: f.tel.value.trim() || null, ville: f.ville.value.trim() || null, adresse: f.adresse.value.trim() || null}; if (c) await modifier('clients', c.id, d); else await ajouter('clients', d); fermer(); };
});

/* ---------- commandes ---------- */
const STC = {ouverte: ['y', 'Ouverte'], terminee: ['t', 'Terminée'], annulee: ['g', 'Annulée']};
VUES.commandes = {
  html() { return `<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Commandes</h2><select id="coS" style="max-width:180px" aria-label="État"><option value="ouverte">Ouvertes</option><option value="">Toutes</option></select>${peutEcrire('commandes') ? '<button class="btn mini" type="button" data-co="">Nouvelle commande</button>' : ''}</div><div id="coL"></div></div>`; },
  lier() { $('#coS').onchange = () => majListes(); },
  listes() {
    const f = $('#coS')?.value, L = rows('commandes').filter(c => !f || c.statut === f).sort((a, b) => String(a.date_souhaitee || '9999').localeCompare(String(b.date_souhaitee || '9999')));
    $('#coL').innerHTML = L.map(c => { const tot = (c.lignes || []).reduce((a, l) => a + (l.q || 0), 0), r = (c.lignes || []).reduce((a, l) => a + Math.max(0, reste(c, l)), 0), ec = peutEcrire('commandes'); return `<div class="fiche"><div class="row"><b style="margin-inline-end:auto">${esc(nomDe('clients', c.client_id))}${c.numero ? ' · ' + esc(c.numero) : ''}</b><span class="tag ${STC[c.statut][0]}">${STC[c.statut][1]}</span></div><small>${c.destination ? esc(c.destination) + ' · ' : ''}${c.date_souhaitee ? `Pour le ${dmy(c.date_souhaitee)}${c.statut === 'ouverte' && c.date_souhaitee < today() ? ' <span class="tag r">en retard</span>' : ''}` : ''}</small><div class="bars" style="margin:10px 0">${(c.lignes || []).map(l => barreObj(produitNom(l.produit_id) + (l.qualite === 'declasse' ? ' (2e)' : ''), l.q - reste(c, l), l.q)).join('')}</div>${c.remarque ? `<small>${esc(c.remarque)}</small>` : ''}${c.statut === 'ouverte' ? `<div class="row" style="margin-top:8px">${peutEcrire('livraisons') && r ? `<button class="btn mini" type="button" data-bon="" data-cde="${esc(c.id)}">Préparer un bon</button>` : ''}${ec ? `<button class="btn2 mini" type="button" data-co="${esc(c.id)}">Modifier</button><button class="btn2 mini" type="button" data-cofin="${esc(c.id)}">${r ? 'Clôturer' : 'Marquer terminée'}</button>` : ''}</div>` : ''}</div>`; }).join('') || '<p class="empty">Aucune commande.</p>';
  }
};
document.addEventListener('click', async e => {
  const fin = e.target.closest('[data-cofin]');
  if (fin) { if (fin.dataset.sure !== '1') { fin.dataset.sure = '1'; fin.textContent = 'Confirmer ?'; return; } return modifier('commandes', fin.dataset.cofin, {statut: 'terminee'}); }
  const b = e.target.closest('[data-co]'); if (!b) return;
  const c = byId('commandes', b.dataset.co);
  if (!actifs('clients').length) return ouvrir('<h2>Aucun client</h2><p class="hint">Ajoute d’abord le client dans Ventes → Clients.</p><div class="row"><button class="btn" type="button" data-cl="">Nouveau client</button><button class="btn2" type="button" data-fermer>Fermer</button></div>');
  ouvrir(`<h2>${c ? 'Modifier la commande' : 'Nouvelle commande'}</h2><form class="form" id="coF" autocomplete="off"><label class="full">Client<select name="client_id" required>${clientOpts()}</select></label><label>N° commande (facultatif)<input name="numero" value="${esc(c?.numero)}"></label><label>À livrer pour le<input name="date_souhaitee" type="date" value="${esc(c?.date_souhaitee)}"></label><label class="full">Destination<input name="destination" value="${esc(c?.destination)}"></label><div class="full" id="coLg"></div><label class="full">Remarque<input name="remarque" value="${esc(c?.remarque)}"></label><div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="coM"></p>`);
  const f = $('#coF'), lg = editeurLignes($('#coLg'), (c?.lignes || []).map(l => ({...l})), 'commande'); f.client_id.value = c?.client_id || '';
  f.client_id.onchange = () => { const x = byId('clients', f.client_id.value); if (!f.destination.value) f.destination.value = x?.adresse || x?.ville || ''; };
  f.onsubmit = async ev => { ev.preventDefault(); const L = lg(); if (!L) return say('#coM', 'Choisis le produit et la quantité de chaque ligne.'); const d = {client_id: f.client_id.value, numero: f.numero.value.trim() || null, date_souhaitee: f.date_souhaitee.value || null, destination: f.destination.value.trim() || null, lignes: L, remarque: f.remarque.value.trim() || null}; if (c) await modifier('commandes', c.id, d); else await ajouter('commandes', {date: today(), statut: 'ouverte', ...d}); fermer(); };
});

/* ---------- livraisons ---------- */
const STB = {prevu: ['y', 'Prévu'], charge: ['o', 'Chargé'], livre: ['t', 'Livré'], annule: ['g', 'Annulé']};
const poidsBon = L => { let t = 0; for (const l of L || []) { if (!l.produit_id || !l.q) continue; const p = poidsDe(l.produit_id, l.q); if (p == null) return null; t += p; } return t; };
const enPanne = id => lire('pannes').some(p => p.vehicule_id === id && p.statut === 'En cours');
const enVoyage = (id, champ, sauf) => rows('livraisons').find(b => b[champ] === id && b.statut === 'charge' && b.id !== sauf);
function etatVehicule(v, sauf) { return enPanne(v.id) ? 'en panne' : enVoyage(v.id, 'vehicule_id', sauf) ? 'en voyage' : ''; }
const numeroSuivant = () => { const N = rows('livraisons').map(b => /^(.*?)(\d+)$/.exec(b.numero || '')).filter(Boolean).sort((a, b) => b[2] - a[2])[0]; return N ? N[1] + String(+N[2] + 1).padStart(N[2].length, '0') : ''; };
let LJ = null;
VUES.livraisons = {
  html() {
    LJ ??= today();
    return `<div class="kpis" id="liK"></div><div class="card"><div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Planning des chargements</h2><button class="btn2 mini" type="button" data-lj="-7" aria-label="Semaine précédente">‹</button><button class="btn2 mini" type="button" data-lj="0">Aujourd'hui</button><button class="btn2 mini" type="button" data-lj="7" aria-label="Semaine suivante">›</button>${peutEcrire('livraisons') ? '<button class="btn mini" type="button" data-bon="">Nouveau bon</button>' : ''}</div><div class="sem" id="liP"></div></div>
    <div class="grid2"><div class="card"><h2>Camions disponibles</h2><div id="liV"></div></div><div class="card"><h2>Chauffeurs</h2><div id="liC"></div></div></div>
    <div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;margin-inline-end:auto">Bons de livraison</h2><input type="search" id="liS" placeholder="N°, client, camion, chauffeur, destination" style="max-width:320px"></div><div class="scroll" id="liL"></div></div>`;
  },
  lier() { $('#liS').oninput = () => majListes(); $$('[data-lj]').forEach(b => b.onclick = () => { const n = +b.dataset.lj; if (!n) LJ = today(); else { const d = new Date(LJ + 'T12:00'); d.setDate(d.getDate() + n); LJ = isoDate(d); } majListes(); }); },
  listes() {
    const B = rows('livraisons'), M = today().slice(0, 7), q = $('#liS')?.value || '', som = L => L.flatMap(b => b.lignes || []).reduce((a, l) => a + (l.q || 0) - (l.retour || 0), 0);
    const parti = B.filter(b => ['charge', 'livre'].includes(b.statut) && b.date.startsWith(M));
    $('#liK').innerHTML = kpi('y', "Prévus aujourd'hui", fmt(B.filter(b => b.statut === 'prevu' && b.date === today()).length)) + kpi('', 'En route', fmt(B.filter(b => b.statut === 'charge').length)) + kpi('t', 'Livraisons ce mois', fmt(parti.length)) + kpi('', 'Briques sorties ce mois', fmt(som(parti)));
    const J = []; for (let i = 0; i < 7; i++) { const d = new Date(LJ + 'T12:00'); d.setDate(d.getDate() + i); J.push(isoDate(d)); }
    $('#liP').innerHTML = J.map(j => `<div${j === today() ? ' class="auj"' : ''}><h3>${['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'][new Date(j + 'T12:00').getDay()]} ${j.slice(8)}/${j.slice(5, 7)}</h3>${B.filter(b => b.date === j && b.statut !== 'annule').map(b => `<button type="button" class="bon" data-voir="${esc(b.id)}" style="--c:var(--${STB[b.statut][0]})"><b>${esc(b.numero)}</b><span>${esc(nomDe('clients', b.client_id) || b.destination || '')}</span><small>${esc(nomDe('vehicules', b.vehicule_id, 'matricule') || 'Camion à choisir')}</small></button>`).join('') || '<small style="color:var(--mut)">—</small>'}</div>`).join('');
    const V = actifs('vehicules').filter(v => ['camion', 'tracteur'].includes(v.type)), libre = V.filter(v => !etatVehicule(v)), occ = V.filter(v => etatVehicule(v));
    $('#liV').innerHTML = `<p style="margin:0 0 8px"><b>${libre.length}</b> libres sur ${V.length}</p>` + (occ.length ? `<ul class="alerts">${occ.map(v => { const b = enVoyage(v.id, 'vehicule_id'), e = etatVehicule(v); return `<li style="--c:var(--${e === 'en panne' ? 'r' : 'o'})"><b>${esc(v.matricule)} · ${e}</b>${e === 'en voyage' ? esc([nBL(b), b.destination].filter(Boolean).join(' · ')) : ''}</li>`; }).join('')}</ul>` : '<p class="empty">Aucun camion occupé ou en panne.</p>');
    const C = actifs('chauffeurs'), oc = C.filter(c => enVoyage(c.id, 'chauffeur_id'));
    $('#liC').innerHTML = `<p style="margin:0 0 8px"><b>${C.length - oc.length}</b> libres sur ${C.length}</p>` + (oc.length ? `<ul class="alerts">${oc.map(c => { const b = enVoyage(c.id, 'chauffeur_id'); return `<li style="--c:var(--o)"><b>${esc(c.nom)}</b>${esc([nBL(b), b.destination].filter(Boolean).join(' · '))}</li>`; }).join('')}</ul>` : '');
    const L = B.filter(b => !q || cherche(q, b.numero, nomDe('clients', b.client_id), nomDe('vehicules', b.vehicule_id, 'matricule'), nomDe('chauffeurs', b.chauffeur_id), b.destination)).sort((a, b) => b.date.localeCompare(a.date) || String(b.numero).localeCompare(String(a.numero), 'fr', {numeric: true})).slice(0, q ? 200 : 60);
    $('#liL').innerHTML = tableau(['N°', 'Date', 'Client', 'Camion', 'Briques', 'État', ''], L.map(b => `<tr><td><a href="#" class="lien" data-voir="${esc(b.id)}">${esc(b.numero)}</a>${b._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${dmy(b.date)}</td><td>${esc(nomDe('clients', b.client_id))}${petit(esc(b.destination || ''))}</td><td>${esc(nomDe('vehicules', b.vehicule_id, 'matricule'))}${petit(esc(nomDe('chauffeurs', b.chauffeur_id)))}</td><td>${txtLignes(b.lignes)}</td><td><span class="tag ${STB[b.statut][0]}">${STB[b.statut][1]}</span></td><td>${boutonsBon(b)}</td></tr>`).join(''), 7, 'Aucun bon.');
  }
};
const boutonsBon = b => !peutEcrire('livraisons') ? '' : b.statut === 'prevu' ? `<button class="btn mini" type="button" data-charger="${esc(b.id)}">Charger</button> <button class="btn2 mini" type="button" data-bon="${esc(b.id)}">Modifier</button>` : b.statut === 'charge' ? `<button class="btn mini" type="button" data-livrer-bon="${esc(b.id)}">Retour du camion</button>` : '';
// contrôle avant chargement : liste des problèmes trouvés
function verifierBon(b, L) {
  const P = [], v = byId('vehicules', b.vehicule_id), kg = poidsBon(L), D = stockDetail(), bes = {};
  if (v && enPanne(v.id)) P.push(`${v.matricule} est en panne.`);
  const vo = v && enVoyage(v.id, 'vehicule_id', b.id); if (vo) P.push(`${v.matricule} est déjà en voyage (${nBL(vo)}).`);
  const co = b.chauffeur_id && enVoyage(b.chauffeur_id, 'chauffeur_id', b.id); if (co) P.push(`${nomDe('chauffeurs', b.chauffeur_id)} est déjà en voyage (${nBL(co)}).`);
  if (v) for (const [, ch, n] of docsOf(v)) if (v[ch] && v[ch] < b.date) P.push(`${n} de ${v.matricule} expirée depuis le ${dmy(v[ch])}.`);
  const pf = byId('chauffeurs', b.chauffeur_id)?.permis_fin; if (pf && pf < b.date) P.push(`Permis du chauffeur expiré depuis le ${dmy(pf)}.`);
  if (kg != null && num(v?.charge_utile_kg) && kg > v.charge_utile_kg) P.push(`Surcharge : ${fmt(kg / 1000, 1)} t pour ${fmt(v.charge_utile_kg / 1000, 1)} t autorisées.`);
  for (const l of L) { const k = l.produit_id + '|' + (l.qualite || 'conforme'); bes[k] = (bes[k] || 0) + l.q + (l.casse || 0); }
  for (const [k, q] of Object.entries(bes)) { const [p, ql] = k.split('|'), s = D[p]?.[ql] || 0; if (q > s) P.push(`Stock insuffisant : ${fmt(q)} demandées, ${fmt(s)} en stock (${produitNom(p)}, ${QL[ql]}).`); }
  return P;
}
function ouvrirBon(id, cde, charger) {
  const b = byId('livraisons', id), c = byId('commandes', b?.commande_id || cde), VC2 = actifs('vehicules');
  const L0 = b ? b.lignes.map(l => ({...l})) : c ? c.lignes.map(l => ({produit_id: l.produit_id, qualite: l.qualite, q: Math.max(0, reste(c, l))})).filter(l => l.q) : [];
  ouvrir(`<h2>${charger ? 'Charger le bon ' + esc(b.numero) : b ? 'Modifier le bon' : 'Nouveau bon de livraison'}</h2><form class="form" id="boF" autocomplete="off">
    <label>N° BL<input name="numero" required value="${esc(b?.numero ?? numeroSuivant())}"></label><label>Date<input name="date" type="date" required value="${esc(charger ? today() : b?.date ?? today())}"></label>
    <label class="full">Client<select name="client_id">${clientOpts()}</select></label><label class="full">Destination<input name="destination" list="boD" value="${esc(b?.destination ?? c?.destination ?? '')}"></label><datalist id="boD">${[...new Set(rows('livraisons').map(x => x.destination).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <label>Camion<select name="vehicule_id">${opts(VC2.filter(v => ['camion', 'tracteur'].includes(v.type)), v => v.id, v => v.matricule + (etatVehicule(v, id) ? ' (' + etatVehicule(v, id) + ')' : ''), '— À choisir —')}</select></label>
    <label id="boR" hidden>Remorque<select name="remorque_id">${opts(VC2.filter(v => ['semi', 'remorque'].includes(v.type)), v => v.id, v => v.matricule, '— Aucune —')}</select></label>
    <label>Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), x => x.id, x => x.nom, '— À choisir —')}</select></label><label>Compteur au départ (km)<input name="km_depart" type="number" min="0" step="1" inputmode="numeric" value="${esc(b?.km_depart ?? '')}"></label>
    <div class="full" id="boL"></div><div class="full" id="boP"></div><label class="full">Remarque<input name="remarque" value="${esc(b?.remarque ?? '')}"></label>
    <div class="full row"><button class="btn" type="submit">${charger ? 'Confirmer le chargement' : 'Enregistrer'}</button><button class="btn2" type="button" data-fermer>Fermer</button>${b && !charger ? '<button class="btnr" type="button" id="boX">Annuler le bon</button>' : ''}</div></form><p class="msg" id="boM"></p>`);
  const f = $('#boF');
  f.client_id.value = b?.client_id || c?.client_id || ''; f.vehicule_id.value = b?.vehicule_id || ''; f.remorque_id.value = b?.remorque_id || ''; f.chauffeur_id.value = b?.chauffeur_id || '';
  let L = L0;
  const maj = () => {
    const v = byId('vehicules', f.vehicule_id.value), kg = poidsBon(L), max = num((byId('vehicules', f.remorque_id.value) || v)?.charge_utile_kg) || num(v?.charge_utile_kg);
    $('#boR').hidden = !VC2.some(x => ['semi', 'remorque'].includes(x.type));
    $('#boP').innerHTML = kg == null ? '<p class="hint">Poids inconnu : règle le poids d’une brique dans Réglages → Produits.</p>' : max ? `<div class="bars">${`<div class="bar"><span>Charge</span><div><span style="width:${Math.min(100, kg / max * 100)}%;background:var(--${kg > max ? 'r' : 't'})"></span></div><span>${fmt(kg / 1000, 1)} / ${fmt(max / 1000, 1)} t</span></div>`}</div>` : `<p class="hint">Poids : <b>${fmt(kg / 1000, 1)} t</b>${v ? '. Charge utile de ce camion pas encore réglée dans Parc.' : ''}</p>`;
  };
  $('#boL').addEventListener('lignes', maj);
  const lg = editeurLignes($('#boL'), L, 'bon');
  f.vehicule_id.onchange = () => { const v = byId('vehicules', f.vehicule_id.value); if (v?.chauffeur_id) f.chauffeur_id.value = v.chauffeur_id; if (v && peutLire('pleins') && !f.km_depart.value) { const k = compteurActuel(v.id); if (k) f.km_depart.placeholder = fmt(k); } maj(); };
  f.remorque_id.onchange = maj;
  f.client_id.onchange = () => { const x = byId('clients', f.client_id.value); if (!f.destination.value) f.destination.value = x?.adresse || x?.ville || ''; };
  maj();
  const x = $('#boX'); if (x) x.onclick = async () => { if (x.dataset.sure !== '1') { x.dataset.sure = '1'; x.textContent = 'Confirmer l’annulation ?'; return; } await modifier('livraisons', b.id, {statut: 'annule'}); fermer(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const R = lg(), no = f.numero.value.trim().toUpperCase();
    if (!R) return say('#boM', 'Choisis le produit et la quantité de chaque ligne.');
    if (rows('livraisons').some(y => y.id !== b?.id && (y.numero || '').toUpperCase() === no)) return say('#boM', `Le bon ${no} existe déjà.`);
    if (!f.client_id.value && !f.destination.value.trim()) return say('#boM', 'Choisis le client ou écris la destination.');
    const d = {numero: no, date: f.date.value, client_id: f.client_id.value || null, commande_id: c?.id || null, destination: f.destination.value.trim() || null, vehicule_id: f.vehicule_id.value || null, remorque_id: f.remorque_id.value || null, chauffeur_id: f.chauffeur_id.value || null, km_depart: num(f.km_depart.value), remarque: f.remarque.value.trim() || null, lignes: R.map(l => ({produit_id: l.produit_id, qualite: l.qualite || 'conforme', lot: l.lot || null, q: Math.round(l.q), casse: Math.round(l.casse || 0)}))};
    if (charger) {
      if (!d.vehicule_id || !d.chauffeur_id) return say('#boM', 'Choisis le camion et le chauffeur.');
      const P = verifierBon({...d, id: b.id}, R); if (P.length && !confirm('Attention :\n\n• ' + P.join('\n• ') + '\n\nCharger quand même ?')) return;
      Object.assign(d, {statut: 'charge', charge_le: new Date().toISOString()});
    }
    if (b) await modifier('livraisons', b.id, d); else await ajouter('livraisons', {statut: 'prevu', ...d});
    fermer();
  };
}
function retourBon(id) {
  const b = byId('livraisons', id); if (!b) return; const L = b.lignes.map(l => ({...l}));
  ouvrir(`<h2>Retour du camion · ${esc(b.numero)}</h2><p class="hint">${esc([nomDe('clients', b.client_id), b.destination].filter(Boolean).join(' · '))}</p><form class="form" id="reF" autocomplete="off"><div class="full" id="reL"></div><label>Compteur au départ (km)<input name="km_depart" type="number" min="0" step="1" inputmode="numeric" value="${esc(b.km_depart ?? '')}"></label><label>Compteur au retour (km)<input name="km_retour" type="number" min="0" step="1" inputmode="numeric"></label><label class="full">Remarque<input name="remarque" value="${esc(b.remarque ?? '')}"></label><div class="full row"><button class="btn" type="submit">Marquer livré</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="reM"></p>`);
  const f = $('#reF'); editeurLignes($('#reL'), L, 'retour');
  f.onsubmit = async e => { e.preventDefault(); if (L.some(l => (l.retour || 0) + (l.manque || 0) > l.q)) return say('#reM', 'Retours et casse dépassent la quantité chargée.'); const a = num(f.km_depart.value), z = num(f.km_retour.value); if (a != null && z != null && z < a) return say('#reM', 'Le compteur au retour est plus petit que celui du départ.'); if (a != null && z != null && z - a > 3000 && !confirm(`${fmt(z - a)} km pour ce voyage. C'est correct ?`)) return; await modifier('livraisons', b.id, {statut: 'livre', livre_le: new Date().toISOString(), km_depart: a, km_retour: z, remarque: f.remarque.value.trim() || null, lignes: L}); fermer(); };
}
const kmBon = b => b.km_depart != null && b.km_retour != null ? b.km_retour - b.km_depart : null;
// gazoil d'un voyage : estimé avec la consommation moyenne du camion (ou sa consommation normale)
function gazoilBon(b, PB) {
  const k = kmBon(b), v = byId('vehicules', b.vehicule_id); if (!k || !v) return null;
  const C = (PB[v.id] || []).filter(p => p._conso).slice(-10), km = C.reduce((a, p) => a + p._dkm, 0), c = km ? C.reduce((a, p) => a + p.litres, 0) / km * 100 : num(v.conso_norme), pr = num(reglage('gazoil').prix);
  return c && pr ? {l: k * c / 100, dh: k * c / 100 * pr} : null;
}
const fraisBon = id => lire('frais').filter(x => x.livraison_id === id && !AVANCES.includes(x.type)).reduce((a, x) => a + num(x.montant), 0);
function voirBon(id) {
  const b = byId('livraisons', id); if (!b) return; const k = kmBon(b), g = peutLire('frais') ? gazoilBon(b, pleinsCalc()) : null, fr = peutLire('frais') ? fraisBon(id) : 0, kg = poidsBon(b.lignes);
  ouvrir(`<div class="row"><h2 style="margin:0;margin-inline-end:auto">Bon ${esc(b.numero)}</h2><span class="tag ${STB[b.statut][0]}">${STB[b.statut][1]}</span></div><p class="hint"><b>${esc(nomDe('clients', b.client_id) || '—')}</b><br>${esc(b.destination || '')}<br>${dmy(b.date)} · ${esc(nomDe('vehicules', b.vehicule_id, 'matricule') || 'Camion à choisir')} · ${esc(nomDe('chauffeurs', b.chauffeur_id))}</p>${tableau(['Produit', 'Lot', '#Chargées', '#Retour', '#Cassées ou manquantes'], b.lignes.map(l => `<tr><td>${esc(produitNom(l.produit_id))}${l.qualite === 'declasse' ? ' <span class="tag o">2e choix</span>' : ''}</td><td>${l.lot ? `<a href="#" class="lien" data-lot="${esc(l.lot)}">${esc(l.lot)}</a>` : '—'}</td><td class="n">${fmt(l.q)}${petit(equiv(l.produit_id, l.q))}</td><td class="n">${fmt(l.retour || 0)}</td><td class="n">${fmt(l.manque || 0)}</td></tr>`).join(''), 5, '')}
  <div class="kpis">${kg ? kpi('', 'Poids', fmt(kg / 1000, 1) + ' t') : ''}${k != null ? kpi('', 'Distance', fmt(k) + ' km') : ''}${peutLire('frais') ? kpi('', 'Frais du voyage', fmt(fr) + ' DH') + (g ? kpi('y', 'Gazoil estimé', fmt(g.dh) + ' DH', fmt(g.l) + ' L') + kpi('', 'Coût par km', fmt((g.dh + fr) / k, 2) + ' DH') : '') : ''}</div>
  ${b.remarque ? `<p class="hint">${esc(b.remarque)}</p>` : ''}<div class="row">${boutonsBon(b)}<button class="btn2 mini" type="button" data-impbon="${esc(id)}">Imprimer ou PDF</button>${peutEcrire('frais') && b.statut !== 'annule' ? `<button class="btn2 mini" type="button" data-frais="${esc(id)}">Ajouter une dépense</button>` : ''}<button class="btn2 mini" type="button" data-fermer>Fermer</button></div>`);
}
function imprimerBon(id) {
  const b = byId('livraisons', id), s = reglage('societe'), c = byId('clients', b.client_id), kg = poidsBon(b.lignes);
  imprimer(`<header><div><h1>${esc(s.nom || 'AYABRIQ')}</h1><p>${esc(s.adresse || '')}<br>${esc(s.tel || '')}</p></div><div><h2>Bon de livraison</h2><p><b>${esc(b.numero)}</b><br>${dmy(b.date)}</p></div></header><p><b>Client :</b> ${esc(c?.nom || '')} ${esc(c?.tel || '')}<br><b>Destination :</b> ${esc(b.destination || '')}<br><b>Camion :</b> ${esc(nomDe('vehicules', b.vehicule_id, 'matricule'))} ${esc(nomDe('vehicules', b.remorque_id, 'matricule'))}<br><b>Chauffeur :</b> ${esc(nomDe('chauffeurs', b.chauffeur_id))}</p><table><thead><tr><th>Produit</th><th>Qualité</th><th>Lot</th><th class="n">Briques</th><th class="n">Palettes</th></tr></thead><tbody>${b.lignes.map(l => `<tr><td>${esc(produitNom(l.produit_id))}</td><td>${QL[l.qualite || 'conforme']}</td><td>${esc(l.lot || '')}</td><td class="n">${fmt(l.q)}</td><td class="n">${palettesDe(l.produit_id, l.q) != null ? fmt(palettesDe(l.produit_id, l.q), 1) : ''}</td></tr>`).join('')}</tbody></table>${kg ? `<p><b>Poids calculé :</b> ${fmt(kg / 1000, 1)} t</p>` : ''}<p>${esc(b.remarque || '')}</p><div class="sign"><div>Magasin / chargement</div><div>Chauffeur</div><div>Client (nom, date, signature)</div></div>`, nBL(b));
}
document.addEventListener('click', e => {
  const h = (s, fn) => { const x = e.target.closest(`[${s}]`); if (!x) return false; e.preventDefault(); fn(x.getAttribute(s), x); return true; };
  h('data-bon', (id, x) => ouvrirBon(id, x.dataset.cde)) || h('data-charger', id => ouvrirBon(id, null, true)) || h('data-livrer-bon', retourBon) || h('data-voir', voirBon) || h('data-impbon', imprimerBon) || h('data-frais', id => saisirFrais(id)) || h('data-chedit', editerChauffeur);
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
  html() { return `<div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Dépenses de transport</h2><select id="frM" style="max-width:200px" aria-label="Mois">${moisOpts(FRM)}</select>${peutEcrire('frais') ? '<button class="btn" type="button" data-frais="">Nouvelle dépense</button>' : ''}</div><div class="kpis" id="frK"></div><div class="grid2"><div class="card"><h2>Avances à justifier</h2><div class="scroll" id="frA"></div><p class="hint" style="margin-top:12px">Solde = avances données − avances rendues − dépenses payées avec l'avance.</p></div><div class="card"><h2>Par type</h2><div class="bars" id="frT"></div></div></div><div class="card"><h2>Coût des voyages</h2><div class="scroll" id="frV"></div><p class="hint" style="margin-top:12px">Gazoil estimé = distance × consommation moyenne du camion × prix du gazoil. Il manque quand les compteurs du voyage ou la consommation ne sont pas connus.</p></div><div class="card"><h2>Dépenses du mois</h2><div class="scroll" id="frL"></div></div>`; },
  lier() { $('#frM').onchange = e => { FRM = e.target.value; majListes(); }; },
  listes() {
    const L = rows('frais').filter(x => x.date.startsWith(FRM)).sort((a, b) => b.date.localeCompare(a.date)), dep = L.filter(x => !AVANCES.includes(x.type)), tot = dep.reduce((a, x) => a + num(x.montant), 0), S1 = soldesAvances(), PB = pleinsCalc();
    const V = rows('livraisons').filter(b => b.date.startsWith(FRM) && ['charge', 'livre'].includes(b.statut)).sort((a, b) => b.date.localeCompare(a.date)), T = {}; for (const x of dep) T[x.type] = (T[x.type] || 0) + num(x.montant);
    $('#frK').innerHTML = kpi('y', 'Dépenses du mois', fmt(tot) + ' DH') + kpi(S1.length ? 'r' : 't', 'Avances à justifier', fmt(S1.reduce((a, x) => a + x[1], 0)) + ' DH', S1.length + ' chauffeur(s)') + kpi('', 'Voyages', fmt(V.length)) + kpi('', 'Distance', fmt(V.reduce((a, b) => a + (kmBon(b) || 0), 0)) + ' km');
    $('#frA').innerHTML = tableau(['Chauffeur', '#Solde DH'], S1.map(([c, m]) => `<tr><td><b>${esc(nomDe('chauffeurs', c))}</b></td><td class="n"><span class="tag ${m > 0 ? 'o' : 'r'}">${fmt(m, 2)}</span></td></tr>`).join(''), 2, 'Aucune avance ouverte.');
    const mx = Math.max(1, ...Object.values(T)); $('#frT').innerHTML = Object.entries(T).sort((a, b) => b[1] - a[1]).map(([n, m]) => `<div class="bar"><span>${esc(n)}</span><div><span style="width:${m / mx * 100}%;background:var(--y)"></span></div><span>${fmt(m)} DH</span></div>`).join('') || '<p class="empty">Aucune dépense ce mois-ci.</p>';
    $('#frV').innerHTML = tableau(['BL', 'Destination', 'Camion', '#Distance', '#Gazoil estimé DH', '#Frais DH', '#DH / km', '#DH / 1000 briques'], V.slice(0, 100).map(b => { const k = kmBon(b), g = gazoilBon(b, PB), f = fraisBon(b.id), q = b.lignes.reduce((a, l) => a + l.q - (l.retour || 0), 0), t = g ? g.dh + f : null; return `<tr><td><a href="#" class="lien" data-voir="${esc(b.id)}">${esc(b.numero)}</a></td><td>${esc(b.destination || nomDe('clients', b.client_id))}</td><td>${esc(nomDe('vehicules', b.vehicule_id, 'matricule'))}</td><td class="n">${k != null ? fmt(k) + ' km' : '—'}</td><td class="n">${g ? fmt(g.dh) : '—'}</td><td class="n">${fmt(f)}</td><td class="n">${t != null ? fmt(t / k, 2) : '—'}</td><td class="n">${t != null && q ? fmt(t / q * 1000) : '—'}</td></tr>`; }).join(''), 8, 'Aucun voyage ce mois-ci.');
    $('#frL').innerHTML = tableau(['Date', 'Type', 'Chauffeur', 'Camion', '#Montant DH', ''], L.map(x => `<tr><td>${dmy(x.date)}${x._attente ? ' <span class="tag o">en attente</span>' : ''}</td><td>${esc(x.type)}${petit(esc([byId('livraisons', x.livraison_id) ? nBL(byId('livraisons', x.livraison_id)) : '', x.paye_avec === 'avance' ? 'Payé avec l’avance' : '', x.remarque].filter(Boolean).join(' · ')))}</td><td>${esc(nomDe('chauffeurs', x.chauffeur_id))}</td><td>${esc(nomDe('vehicules', x.vehicule_id, 'matricule'))}</td><td class="n">${fmt(x.montant, 2)}</td><td>${btnSuppr('frais', x)}</td></tr>`).join(''), 6, 'Aucune dépense ce mois-ci.');
  }
};
function saisirFrais(bid) {
  const b = byId('livraisons', bid);
  ouvrir(`<h2>Nouvelle dépense</h2><form class="form" id="fxF" autocomplete="off"><label>Type<select name="type">${FTYPES.map(x => `<option>${x}</option>`).join('')}</select></label><label>Montant (DH)<input name="montant" type="number" min="0.01" step="0.01" inputmode="decimal" required></label><label>Date<input name="date" type="date" required value="${esc(b?.date || today())}"></label><label id="fxP">Payé avec<select name="paye_avec"><option value="caisse">La caisse</option><option value="avance">L'avance du chauffeur</option></select></label><label class="full">Voyage (BL)<select name="livraison_id">${opts(rows('livraisons').filter(x => x.statut !== 'annule').sort((a, c) => c.date.localeCompare(a.date)).slice(0, 80), x => x.id, x => `${x.numero} · ${dmy(x.date)} · ${x.destination || nomDe('clients', x.client_id)}`, '— Aucun —')}</select></label><label>Chauffeur<select name="chauffeur_id">${opts(actifs('chauffeurs'), x => x.id, x => x.nom, '— Aucun —')}</select></label><label>Véhicule<select name="vehicule_id">${opts(actifs('vehicules'), x => x.id, x => x.matricule, '— Aucun —')}</select></label><label class="full">Remarque<input name="remarque"></label><div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="fxM"></p>`);
  const f = $('#fxF'), lie = () => { const x = byId('livraisons', f.livraison_id.value); if (x) { f.chauffeur_id.value = x.chauffeur_id || ''; f.vehicule_id.value = x.vehicule_id || ''; } };
  f.livraison_id.value = bid || ''; lie(); f.livraison_id.onchange = lie; f.type.onchange = () => { $('#fxP').hidden = AVANCES.includes(f.type.value); };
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
  ['societe', 'Société (en-tête des bons)', ['admin', 'bureau'], [['nom', 'Nom', 'text'], ['adresse', 'Adresse', 'text'], ['tel', 'Téléphone', 'text']]],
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
    const D = stockDetail(), R = stockReserve(), P = actifs('produits'), neg = P.filter(p => (D[p.id]?.conforme || 0) < 0 || (D[p.id]?.declasse || 0) < 0), bas = P.filter(p => num(p.stock_min) && (D[p.id]?.conforme || 0) - (R[p.id]?.conforme || 0) < p.stock_min);
    if (neg.length) add('r', 'Stock de briques négatif', `${noms(neg.map(p => p.code + ' ' + p.dimensions))}. Il manque des saisies : fais un inventaire.`, 'stock');
    if (bas.length) add('o', 'Stock de briques bas', noms(bas.map(p => p.code + ' ' + p.dimensions)), 'stock');
    const mx = num(reglage('objectifs').casse), s = statsPeriode(M); if (mx && s.tauxCasse != null && s.tauxCasse * 100 > mx) add('r', `Casse à ${fmt(s.tauxCasse * 100, 1)} % ce mois`, `Maximum fixé : ${fmt(mx, 1)} %`, 'production');
  }
  if (peutLire('prod_energie') && S.role !== 'chef_equipe') for (const [c, x] of Object.entries(stockMatieres())) if (x.n && (x.kg < 0 || (num(al[c]) && x.kg < al[c]))) add('r', `Stock ${NOM_E[c].toLowerCase()} : ${fmt(x.kg / 1000, 1)} t`, x.kg < 0 ? 'Il manque des réceptions ou un inventaire.' : 'Commander.', 'stock');
  if (peutLire('livraisons') && S.role !== 'pompiste') {
    const B = rows('livraisons'), ret = B.filter(b => b.statut === 'prevu' && b.date < t), lon = B.filter(b => b.statut === 'charge' && b.date < daysAgo(1)), co = rows('commandes').filter(c => c.statut === 'ouverte' && c.date_souhaitee && c.date_souhaitee < t);
    if (ret.length) add('o', `${ret.length} bon(s) prévu(s) et pas chargé(s)`, noms(ret.map(b => b.numero)), 'livraisons');
    if (lon.length) add('o', `${lon.length} camion(s) chargé(s) sans retour`, noms(lon.map(b => b.numero)), 'livraisons');
    if (co.length && ROLES[S.role].tabs.includes('commandes')) add('r', `${co.length} commande(s) en retard`, noms(co.map(c => nomDe('clients', c.client_id))), 'commandes');
  }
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
