'use strict';
/* =====================================================================
   AYABRIQ — historique des machines : pannes, répétitions, pièces changées.
   Données : prod_arrets (un arrêt = une ligne), saisie hors ligne comme le reste.
   ===================================================================== */
const estPanne = r => /^Panne/.test(r.cause || '');
const clePanne = s => sansAccent(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const nomPanne = r => r.panne || (estPanne(r) ? 'Panne non précisée' : r.cause);
const minutesArret = r => Math.max(0, ((r.fin ? new Date(r.fin) : new Date()) - new Date(r.debut)) / 60000);
const jourLocal = s => s ? dmy(isoDate(new Date(s))) : '';
const dureeL = m => m >= 2880 ? fmt(m / 1440, 1) + ' jours' : duree(m);
const piecesArret = r => (Array.isArray(r.pieces) ? r.pieces : []).filter(p => p && p.nom);
const txtPieces = L => L.map(p => p.nom + (num(p.q) > 1 ? ' × ' + fmt(p.q, 2).replace(/,00$/, '') : '')).join(', ');
const arretsMachine = mid => rows('prod_arrets').filter(r => r.machine_id === mid).sort((a, b) => String(b.debut).localeCompare(String(a.debut)));
const PERIODES = [['90', '3 mois'], ['365', '12 mois'], ['tout', 'Tout']];
const dansPeriode = r => S.machP === 'tout' || r.date >= daysAgo(+(S.machP || 365));
const peutModifArret = r => peutEcrire('prod_arrets') && (['admin', 'chef_production'].includes(S.role) || r._attente || !r.fin || (r.saisi_par === S.user.id && Date.now() - new Date(r.saisi_le) < 864e5));

// regroupe les pannes identiques (accents, majuscules et ponctuation ignorés) ; L est du plus récent au plus ancien
function grouperPannes(L) {
  const G = new Map();
  for (const r of L) {
    if (!estPanne(r)) continue;
    const k = r.machine_id + '|' + clePanne(nomPanne(r));
    const g = G.get(k) || G.set(k, {nom: nomPanne(r), mid: r.machine_id, n: 0, min: 0, L: []}).get(k);
    g.n++; g.min += minutesArret(r); g.L.push(r);
  }
  for (const g of G.values()) {
    g.derniere = g.L[0]; g.avecPiece = g.L.find(r => piecesArret(r).length);
    g.tous = g.n > 1 ? (new Date(g.L[0].debut) - new Date(g.L[g.n - 1].debut)) / 864e5 / (g.n - 1) : null;
  }
  return [...G.values()].sort((a, b) => b.n - a.n || b.min - a.min);
}
const tagFois = n => `<span class="tag ${n >= 3 ? 'r' : n === 2 ? 'o' : 'g'}">${n} fois</span>`;

/* ---------- aide à la saisie : ce que la machine a déjà eu ---------- */
function brancherPanne(f, box, sauf) {
  const maj = () => {
    const mid = f.machine_id.value, L = arretsMachine(mid).filter(r => r.id !== sauf), G = grouperPannes(L), q = clePanne(f.panne.value), pan = /^Panne/.test(f.cause.value);
    f.panne.closest('label').hidden = !pan; f.panne.required = pan;
    if (!mid || !pan) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    const g = q && G.find(x => clePanne(x.nom) === q), connues = G.filter(x => x.nom !== 'Panne non précisée').slice(0, 8);
    box.innerHTML = (connues.length ? `<small>Pannes déjà vues sur cette machine :</small><div class="chips">${connues.map(x => `<button type="button" class="chip" data-panne="${esc(x.nom)}" aria-pressed="${x === g}">${esc(x.nom)} · ${x.n}</button>`).join('')}</div>` : '<small>Aucune panne enregistrée sur cette machine.</small>')
      + (g ? `<p class="hint" style="border-inline-start:5px solid var(--r)"><b>Déjà ${g.n} fois.</b> Dernière : ${jourLocal(g.derniere.debut)}${g.derniere.reparation ? ' · ' + esc(g.derniere.reparation) : ''}<br>${g.avecPiece ? `Dernière pièce changée : <b>${esc(txtPieces(piecesArret(g.avecPiece)))}</b> le ${jourLocal(g.avecPiece.fin || g.avecPiece.debut)}` : 'Aucune pièce changée enregistrée.'}</p>` : '');
  };
  box.onclick = e => { const b = e.target.closest('[data-panne]'); if (!b) return; f.panne.value = b.dataset.panne; maj(); };
  f.panne.oninput = maj; f.cause.onchange = maj; f.machine_id.onchange = maj;
  maj();
}

/* ---------- terminer / compléter un arrêt ---------- */
const dtLocal = d => isoDate(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
function ouvrirArret(id, terminer) {
  const r = byId('prod_arrets', id); if (!r) return;
  let P = piecesArret(r).map(p => ({...p}));
  const liees = piecesMachine(r.machine_id), G = new Map();
  for (const l of liees) { const g = l.groupe || 'Pièces de cette machine'; if (!G.has(g)) G.set(g, []); G.get(g).push(byId('pieces', l.piece_id)); }
  const causes = CAUSES.includes(r.cause) ? CAUSES : [r.cause, ...CAUSES];
  ouvrir(`<h2>${esc(nomDe('machines', r.machine_id))}</h2><p class="hint" style="margin-bottom:12px">Arrêtée le ${jourLocal(r.debut)} à ${hm(r.debut)}</p>
  <form class="form" id="arF" autocomplete="off"><input type="hidden" name="machine_id" value="${esc(r.machine_id)}">
    <label>Cause<select name="cause">${causes.map(c => `<option${c === r.cause ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Remise en marche<input name="fin" type="datetime-local" ${terminer ? 'required' : ''} value="${r.fin ? dtLocal(new Date(r.fin)) : terminer ? dtLocal(new Date()) : ''}"></label>
    <label class="full">Quelle panne ?<input name="panne" maxlength="80" value="${esc(r.panne || '')}" placeholder="Ex : courroie cassée"></label>
    <div class="full aide" id="arH"></div>
    <label class="full">Ce qui a été réparé<textarea name="reparation" rows="2">${esc(r.reparation || '')}</textarea></label>
    <label class="full">Action pour éviter que ça revienne<input name="prevention" value="${esc(r.prevention || '')}"></label>
    <label class="full">Pièce changée<select id="arP"><option value="">— Aucune / ajouter une pièce —</option>${[...G].map(([g, L]) => `<optgroup label="${esc(g)}">${L.map(p => `<option value="${esc(p.id)}">${esc(p.nom + (p.reference ? ' (' + p.reference + ')' : ''))}</option>`).join('')}</optgroup>`).join('')}<option value="__libre">Autre pièce (pas dans la liste)</option></select></label>
    <div class="full row" id="arLib" hidden><input id="arLibN" placeholder="Nom de la pièce" aria-label="Nom de la pièce" style="flex:1"><button class="btn2 mini" type="button" id="arLibB">Ajouter</button></div>
    <div class="full" id="arPL"></div>
    <label class="full">Réparé par<input name="repare_par" value="${esc(r.repare_par || '')}" list="arQ"></label><datalist id="arQ">${[...new Set(rows('prod_arrets').map(x => x.repare_par).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="arMsg"></p>`);
  const f = $('#arF');
  brancherPanne(f, $('#arH'), r.id);
  const liste = () => { $('#arPL').innerHTML = P.map((p, i) => `<div class="row pc"><b>${esc(p.nom)}</b><input type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(p.q ?? 1)}" data-pq="${i}" aria-label="Quantité"><button class="btn2 mini" type="button" data-px="${i}">Enlever</button></div>`).join(''); };
  liste();
  $('#arP').onchange = e => { const v = e.target.value; $('#arLib').hidden = v !== '__libre'; if (v === '__libre') return $('#arLibN').focus(); if (v && !P.some(p => p.id === v)) { P.push({id: v, nom: nomDe('pieces', v), q: 1}); liste(); } e.target.value = ''; };
  const libre = () => { const n = $('#arLibN').value.trim(); if (!n) return; P.push({id: null, nom: n, q: 1}); $('#arLibN').value = ''; $('#arLib').hidden = true; $('#arP').value = ''; liste(); };
  $('#arLibB').onclick = libre;
  $('#arLibN').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); libre(); } };
  $('#arPL').oninput = e => { if (e.target.dataset.pq) P[e.target.dataset.pq].q = num(e.target.value) || 1; };
  $('#arPL').onclick = e => { const b = e.target.closest('[data-px]'); if (b) { P.splice(+b.dataset.px, 1); liste(); } };
  f.onsubmit = async e => {
    e.preventDefault(); libre();
    const fin = f.fin.value ? new Date(f.fin.value) : null, pan = /^Panne/.test(f.cause.value);
    // le champ n'a pas les secondes : à la même minute que le début, on garde le début
    if (fin && fin < new Date(r.debut)) { if (new Date(r.debut) - fin < 60000) fin.setTime(+new Date(r.debut)); else return say('#arMsg', 'La remise en marche est avant le début de l’arrêt.'); }
    if (fin && fin > Date.now() + 6e5) return say('#arMsg', 'La remise en marche est dans le futur.');
    if (pan && !f.panne.value.trim()) return say('#arMsg', 'Écris quelle panne.');
    await modifier('prod_arrets', r.id, {cause: f.cause.value, fin: fin ? fin.toISOString() : null, panne: pan ? f.panne.value.trim() : null, reparation: f.reparation.value.trim() || null, repare_par: f.repare_par.value.trim() || null, prevention: f.prevention.value.trim() || null, pieces: P});
    fermer();
  };
}

/* ---------- déclarer une panne depuis l'onglet Machines ---------- */
function declarerPanne(mid) {
  if (S.role === 'chef_equipe' && !S.profil.equipe_id) return ouvrir('<p class="hint"><b>Aucune équipe n’est liée à ton compte.</b> Demande à l’administrateur de te mettre dans une équipe.</p><div class="row" style="margin-top:12px"><button class="btn2" type="button" data-fermer>Fermer</button></div>');
  ouvrir(`<h2>Déclarer une panne</h2><form class="form" id="dpF" autocomplete="off">
    <label class="full">Machine<select name="machine_id" required>${machineOpts()}</select></label>
    <label>Cause<select name="cause">${CAUSES.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
    <label>Équipe<select name="equipe_id">${equipeOpts()}</select></label>
    <label class="full">Arrêtée depuis<input name="debut" type="datetime-local" required value="${dtLocal(new Date())}"></label>
    <label class="full">Quelle panne ?<input name="panne" maxlength="80" placeholder="Ex : courroie cassée"></label>
    <div class="full aide" id="dpH"></div>
    <label class="full">Remarque<input name="description"></label>
    <div class="full row"><button class="btn" type="submit">Enregistrer</button><button class="btn2" type="button" data-fermer>Fermer</button></div></form><p class="msg" id="dpMsg"></p>`);
  const f = $('#dpF');
  f.machine_id.value = mid || ''; f.equipe_id.value = S.profil.equipe_id || equipeDuMoment() || '';
  brancherPanne(f, $('#dpH'));
  f.onsubmit = async e => {
    e.preventDefault();
    const d = new Date(f.debut.value), pan = /^Panne/.test(f.cause.value);
    if (d > Date.now() + 6e5) return say('#dpMsg', 'Le début est dans le futur.');
    if (pan && !f.panne.value.trim()) return say('#dpMsg', 'Écris quelle panne.');
    const ouvert = arretsMachine(f.machine_id.value).find(r => !r.fin);
    if (ouvert) return say('#dpMsg', `Cette machine est déjà déclarée arrêtée depuis le ${jourLocal(ouvert.debut)} à ${hm(ouvert.debut)}.`);
    await ajouter('prod_arrets', {date: isoDate(d), equipe_id: f.equipe_id.value || null, machine_id: f.machine_id.value, debut: d.toISOString(), fin: null, cause: f.cause.value, panne: pan ? f.panne.value.trim() : null, description: f.description.value.trim() || null, pieces: []});
    fermer();
  };
}

/* ---------- fiche d'une machine ---------- */
function ouvrirMachine(mid) {
  const m = byId('machines', mid); if (!m) return;
  const T = arretsMachine(mid), L = T.filter(dansPeriode), G = grouperPannes(L), pan = L.filter(estPanne), ouvert = T.find(r => !r.fin), PC = new Map();
  for (const r of L) for (const p of piecesArret(r)) { const k = p.id || clePanne(p.nom), x = PC.get(k) || PC.set(k, {nom: p.nom, n: 0, q: 0, der: r.fin || r.debut}).get(k); x.n++; x.q += num(p.q) || 1; }
  const per = PERIODES.find(p => p[0] === (S.machP || '365'))[1];
  ouvrir(`<div class="row" style="align-items:flex-start"><div style="margin-inline-end:auto"><h2 style="margin:0">${esc(m.nom)}</h2><p style="margin:6px 0 0;color:var(--mut)">${esc(m.etape || '')} · ${per === 'Tout' ? 'tout l’historique' : per.replace(' ', ' derniers ')} ${ouvert ? '<span class="tag r">arrêtée</span>' : ''}</p></div><button class="btn2 mini" type="button" data-fermer>Fermer</button></div>
  <div class="kpis" style="margin-top:12px">${kpi(pan.length ? 'r' : '', 'Pannes', fmt(pan.length))}${kpi('', 'Temps en panne', dureeL(pan.reduce((a, r) => a + minutesArret(r), 0)))}${kpi('', 'Dernière panne', pan[0] ? jourLocal(pan[0].debut).replace(/\/20(\d\d)$/, '/$1') : '—')}</div>
  <h3>Pannes, de la plus fréquente à la moins fréquente</h3>${G.length ? `<ul class="alerts" style="margin-bottom:16px">${G.map(g => `<li style="--c:var(--${g.n >= 3 ? 'r' : g.n === 2 ? 'o' : 'line'})"><b>${esc(g.nom)} ${tagFois(g.n)}</b>Dernière : ${jourLocal(g.derniere.debut)} · arrêt total ${dureeL(g.min)}${g.tous != null ? ` · en moyenne tous les ${fmt(g.tous, g.tous < 10 ? 1 : 0)} jours` : ''}<br>${g.avecPiece ? `Dernière pièce changée : ${esc(txtPieces(piecesArret(g.avecPiece)))} (${jourLocal(g.avecPiece.fin || g.avecPiece.debut)})` : 'Aucune pièce changée enregistrée'}</li>`).join('')}</ul>` : '<p class="empty">Aucune panne sur cette période.</p>'}
  ${PC.size ? `<h3>Pièces changées</h3><div class="scroll" style="margin-bottom:16px"><table class="stack"><thead><tr><th>Pièce</th><th class="n">Changements</th><th class="n">Quantité</th><th>Dernier changement</th></tr></thead><tbody>${[...PC.values()].sort((a, b) => b.n - a.n).map(p => `<tr><td><b>${esc(p.nom)}</b></td><td class="n">${p.n}</td><td class="n">${fmt(p.q, p.q % 1 ? 2 : 0)}</td><td>${jourLocal(p.der)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <h3>Historique</h3><ul class="alerts">${L.slice(0, 100).map(r => `<li style="--c:var(--${!r.fin ? 'r' : estPanne(r) ? 'o' : 'line'})"><b>${esc(nomPanne(r))}</b>${jourLocal(r.debut)} ${hm(r.debut)} → ${r.fin ? (jourLocal(r.fin) === jourLocal(r.debut) ? '' : jourLocal(r.fin) + ' ') + hm(r.fin) + ' (' + dureeL(minutesArret(r)) + ')' : 'toujours arrêtée'}${r._attente ? ' <span class="tag o">en attente</span>' : ''}<br><small style="color:var(--mut)">${esc([r.panne ? r.cause : '', nomDe('equipes', r.equipe_id), r.description].filter(Boolean).join(' · '))}</small>${r.reparation ? '<br>Réparé : ' + esc(r.reparation) : ''}${r.prevention ? '<br>Prévention : ' + esc(r.prevention) : ''}${piecesArret(r).length ? '<br>Changé : <strong>' + esc(txtPieces(piecesArret(r))) + '</strong>' : ''}${r.repare_par ? '<br>Par : ' + esc(r.repare_par) : ''}${peutModifArret(r) ? `<div style="margin-top:8px"><button class="btn2 mini" type="button" data-arret="${esc(r.id)}">${r.fin ? 'Compléter' : 'Terminer'}</button></div>` : ''}</li>`).join('') || '<li>Aucun arrêt sur cette période.</li>'}</ul>${L.length > 100 ? `<p class="empty">Les 100 derniers arrêts sur ${L.length} sont affichés.</p>` : ''}`);
}

VUES.machines = {
  html() {
    S.machP ??= '365';
    return `<div class="row" style="margin-bottom:14px"><div class="seg" style="margin:0;margin-inline-end:auto">${PERIODES.map(([k, l]) => `<button type="button" data-machp="${k}" aria-pressed="${k === S.machP}">${l}</button>`).join('')}</div>${peutEcrire('prod_arrets') ? '<button class="btn" type="button" data-declarer="">Déclarer une panne</button>' : ''}</div>
    <div class="kpis" id="hK"></div><div class="card" id="hOC"><h2>Machines arrêtées maintenant</h2><div id="hO"></div></div>
    <div class="grid2"><div class="card"><h2>Pannes qui se répètent</h2><div id="hR"></div></div><div class="card"><h2>Toutes les machines</h2><div id="hM"></div></div></div>`;
  },
  lier() { $$('[data-machp]').forEach(b => b.onclick = () => { S.machP = b.dataset.machp; render(true); }); },
  listes() {
    if (!$('#hK')) return;
    const T = rows('prod_arrets').slice().sort((a, b) => String(b.debut).localeCompare(String(a.debut))), L = T.filter(dansPeriode), pan = L.filter(estPanne), O = T.filter(r => !r.fin), R = grouperPannes(L).filter(g => g.n > 1 && g.nom !== 'Panne non précisée');
    $('#hK').innerHTML = kpi(O.length ? 'r' : 't', 'Arrêtées maintenant', fmt(O.length)) + kpi('', 'Pannes', fmt(pan.length)) + kpi('', 'Temps en panne', dureeL(pan.reduce((a, r) => a + minutesArret(r), 0))) + kpi(R.length ? 'y' : '', 'Pannes répétées', fmt(R.length));
    $('#hOC').hidden = !O.length;
    const lien = id => `<a href="#" data-machine="${esc(id)}" style="color:var(--ink);font-weight:700">${esc(nomDe('machines', id) || '?')}</a>`;
    $('#hO').innerHTML = `<ul class="alerts">${O.map(r => `<li style="--c:var(--r)"><b>${lien(r.machine_id)}</b>${esc(nomPanne(r))} · depuis le ${jourLocal(r.debut)} ${hm(r.debut)} (${dureeL(minutesArret(r))})${peutModifArret(r) ? `<div style="margin-top:8px"><button class="btn mini" type="button" data-arret="${esc(r.id)}">Terminer</button></div>` : ''}</li>`).join('')}</ul>`;
    $('#hR').innerHTML = R.length ? `<ul class="alerts">${R.slice(0, 15).map(g => `<li style="--c:var(--${g.n >= 3 ? 'r' : 'o'})"><b>${lien(g.mid)} : ${esc(g.nom)} ${tagFois(g.n)}</b>Dernière : ${jourLocal(g.derniere.debut)} · arrêt total ${dureeL(g.min)}${g.avecPiece ? '<br>Dernière pièce changée : ' + esc(txtPieces(piecesArret(g.avecPiece))) : ''}</li>`).join('')}</ul>` : '<p class="empty">Aucune panne répétée sur cette période.</p>';
    const parM = new Map(); for (const r of pan) { const x = parM.get(r.machine_id) || parM.set(r.machine_id, {n: 0, min: 0, d: r.debut}).get(r.machine_id); x.n++; x.min += minutesArret(r); }
    $('#hM').innerHTML = actifs('machines').map(m => ({m, x: parM.get(m.id)})).sort((a, b) => (b.x?.n || 0) - (a.x?.n || 0)).map(({m, x}) => `<button type="button" class="pch" data-machine="${esc(m.id)}" style="margin-top:6px"><span><b>${esc(m.nom)}</b><small>${x ? `${dureeL(x.min)} en panne · dernière le ${jourLocal(x.d)}` : 'Aucune panne'}</small></span>${O.some(r => r.machine_id === m.id) ? '<i class="tag r">arrêtée</i>' : x ? `<i class="tag g">${x.n} panne${x.n > 1 ? 's' : ''}</i>` : ''}</button>`).join('');
  }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-machine]'); if (a) { e.preventDefault(); return ouvrirMachine(a.dataset.machine); }
  const t = e.target.closest('[data-arret]'); if (t) { const r = byId('prod_arrets', t.dataset.arret); return ouvrirArret(t.dataset.arret, !r?.fin); }
  const d = e.target.closest('[data-declarer]'); if (d) declarerPanne(d.dataset.declarer);
});
