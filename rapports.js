'use strict';
/* =====================================================================
   AYABRIQ — rapports (Excel, PDF), historique des modifications,
   sauvegarde et restauration.
   ===================================================================== */
/* ---------- fichiers ---------- */
function telecharger(nom, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 60000); }
// l'impression du navigateur permet aussi « Enregistrer en PDF »
function imprimer(html, titre) { const t = document.title; $('#impr').innerHTML = html; document.title = titre; if ($('#dlg').open) fermer(); setTimeout(() => { window.print(); document.title = t; }, 60); }
const CRC = (() => { const T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[i] = c >>> 0; } return b => { let c = 0xFFFFFFFF; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
function zip(F) {
  const te = new TextEncoder(), P = [], C = []; let off = 0, d = new Date();
  const dt = [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
  const bin = L => { const b = new DataView(new ArrayBuffer(L.reduce((a, x) => a + x[0], 0))); let o = 0; for (const [n, v] of L) { n === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += n; } return new Uint8Array(b.buffer); };
  for (const [nom, txt] of F) {
    const n = te.encode(nom), b = te.encode(txt), com = [[2, 20], [2, 0x800], [2, 0], [2, dt[0]], [2, dt[1]], [4, CRC(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    P.push(bin([[4, 0x04034b50], ...com]), n, b);
    C.push(bin([[4, 0x02014b50], [2, 20], ...com, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), n); off += 30 + n.length + b.length;
  }
  const cl = C.reduce((a, x) => a + x.length, 0);
  return new Blob([...P, ...C, bin([[4, 0x06054b50], [2, 0], [2, 0], [2, F.length], [2, F.length], [4, cl], [4, off], [2, 0]])], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
// feuilles : [{nom, cols: [..], rows: [[..]]}] ; les nombres restent des nombres
function xlsx(feuilles) {
  const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const col = i => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
  const vus = new Set(), noms = feuilles.map(f => { let n = f.nom.replace(/[\\/*?:[\]]/g, ' ').slice(0, 28), k = n, i = 2; while (vus.has(k)) k = n + ' ' + i++; vus.add(k); return k; });
  const cel = (v, r, c, s) => v == null || v === '' ? '' : typeof v === 'number' && isFinite(v) ? `<c r="${col(c)}${r}" s="${Number.isInteger(v) ? 2 : 3}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const feuille = f => { const w = f.cols.map((c, i) => Math.min(46, Math.max(10, ...[c, ...f.rows.slice(0, 300).map(r => r[i])].map(v => String(v ?? '').length + 2)))), n = f.rows.length + 1; return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((z, i) => `<col min="${i + 1}" max="${i + 1}" width="${z}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${f.cols.map((c, i) => cel(c, 1, i, 1)).join('')}</row>${f.rows.map((r, j) => `<row r="${j + 2}">${r.map((v, i) => cel(v, j + 2, i)).join('')}</row>`).join('')}</sheetData>${f.rows.length ? `<autoFilter ref="A1:${col(f.cols.length - 1)}${n}"/>` : ''}</worksheet>`; };
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${noms.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${O}"><sheets>${noms.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${noms.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${noms.length + 1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF7E463"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="3" applyNumberFormat="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...feuilles.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, feuille(f)])
  ]);
}

/* ---------- rapports ---------- */
const RP = {per: 'mois', mois: today().slice(0, 7), de: today(), a: today(), equipe_id: '', produit_id: '', machine_id: '', vehicule_id: '', chauffeur_id: '', dest: ''};
const plusJ = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return isoDate(x); };
function bornes() {
  if (RP.per === 'mois') { const [y, m] = RP.mois.split('-').map(Number), p = new Date(y, m - 2, 1); return {de: RP.mois + '-01', a: isoDate(new Date(y, m, 0)), pde: isoDate(p), pa: isoDate(new Date(y, m - 1, 0)), nom: moisLbl(RP.mois), avant: moisLbl(isoDate(p))}; }
  const de = RP.de, a = RP.per === 'jour' ? RP.de : RP.a < RP.de ? RP.de : RP.a, n = Math.round((new Date(a + 'T12:00') - new Date(de + 'T12:00')) / 864e5) + 1;
  return {de, a, pde: plusJ(de, -n), pa: plusJ(de, -1), nom: de === a ? dmy(de) : `${dmy(de)} au ${dmy(a)}`, avant: n === 1 ? dmy(plusJ(de, -1)) : `${dmy(plusJ(de, -n))} au ${dmy(plusJ(de, -1))}`};
}
// une saisie passe si elle correspond à tous les filtres qui la concernent
function filtreRP(de, a) {
  return r => r.date >= de && r.date <= a && ['equipe_id', 'machine_id', 'vehicule_id', 'chauffeur_id'].every(k => !RP[k] || !(k in r) || r[k] === RP[k]) && (!RP.produit_id || (Array.isArray(r.lignes) ? r.lignes.some(l => l.produit_id === RP.produit_id) : !('produit_id' in r) || r.produit_id === RP.produit_id)) && (!RP.dest || !('destination' in r) || cherche(RP.dest, r.destination));
}
function indicateurs(de, a) {
  const f = filtreRP(de, a), s = statsPeriode(f), I = [];
  const B = lire('livraisons').filter(b => f(b) && ['charge', 'livre'].includes(b.statut)), liv = B.flatMap(b => b.lignes).filter(l => !RP.produit_id || l.produit_id === RP.produit_id).reduce((x, l) => x + l.q - (l.retour || 0), 0);
  if (peutLire('prod_faconnage')) I.push(['Briques façonnées', s.fac, 'Somme des saisies de façonnage'], ['Bonnes briques sorties du four', s.bonnes, 'Défournées − casse du four'], ['dont 2e choix', s.dec, 'Déclarées au défournement'], ['Casse totale', s.casseTot, 'Façonnage + séchage + four'], ['Taux de casse (%)', s.tauxCasse == null ? null : s.tauxCasse * 100, 'Casse totale ÷ (façonnées + casse façonnage)'], ['Arrêts (heures)', lire('prod_arrets').filter(f).reduce((x, r) => x + minutesArret(r), 0) / 60, 'Somme des durées d’arrêt'], ['Coke (kg / 1000 briques)', s.cokeParMille, 'Coke consommé ÷ bonnes briques × 1 000'], ['Grignon (t)', s.grig / 1000, 'Consommation saisie'], ['Électricité (kWh)', s.kwh, 'Consommation saisie'], ['Eau (m³)', s.eau, 'Consommation saisie'], ['Argile (t)', s.argT, 'Tonnes reçues de la carrière']);
  if (peutLire('livraisons')) I.push(['Livraisons', B.length, 'Bons chargés ou livrés'], ['Briques sorties', liv, 'Chargées − retournées']);
  if (peutLire('pleins')) { const P = lire('pleins').filter(f); I.push(['Gazoil (L)', P.reduce((x, p) => x + p.litres, 0), 'Somme des pleins'], ['Gazoil (DH)', P.reduce((x, p) => x + p.litres * p.prix_litre, 0), 'Litres × prix']); }
  if (peutLire('frais')) I.push(['Dépenses de transport (DH)', lire('frais').filter(x => f(x) && !AVANCES.includes(x.type)).reduce((x, y) => x + num(y.montant), 0), 'Sans les avances']);
  if (peutLire('pannes')) I.push(['Pannes véhicules (DH)', lire('pannes').filter(f).reduce((x, p) => x + coutPanne(p), 0), 'Pièces + main d’œuvre']);
  return I;
}
const ar = (v, d = 2) => v == null || !isFinite(v) ? null : +(+v).toFixed(d);
function feuillesRapport() {
  const b = bornes(), f = filtreRP(b.de, b.a), F = [], eq = r => nomDe('equipes', r.equipe_id), pr = r => r.produit_id ? produitNom(r.produit_id) : '', T = (nom, cols, t, fn) => { if (peutLire(t)) F.push({nom, cols, rows: lire(t).filter(f).sort((x, y) => x.date.localeCompare(y.date)).map(fn)}); };
  const A = indicateurs(b.de, b.a), Z = indicateurs(b.pde, b.pa);
  F.push({nom: 'Résumé', cols: ['Indicateur', b.nom, b.avant, 'Écart (%)', 'Formule'], rows: A.map((x, i) => [x[0], ar(x[1]), ar(Z[i][1]), x[1] != null && Z[i][1] ? ar((x[1] / Z[i][1] - 1) * 100, 1) : null, x[2]])});
  T('Façonnage', ['Date', 'Équipe', 'Produit', 'Lot', 'Façonnées', 'Casse', 'Remarque'], 'prod_faconnage', r => [dmy(r.date), eq(r), pr(r), r.lot, r.quantite, r.casse, r.remarque]);
  T('Séchage', ['Date', 'Équipe', 'Mouvement', 'Produit', 'Lot', 'Quantité', 'Casse'], 'prod_sechage', r => [dmy(r.date), eq(r), r.mouvement === 'entree' ? 'Entrée' : 'Sortie', pr(r), r.lot, r.quantite, r.casse]);
  T('Four', ['Date', 'Équipe', 'Mouvement', 'Produit', 'Lot', 'Quantité', 'Casse', '2e choix', 'Température'], 'prod_cuisson', r => [dmy(r.date), eq(r), r.mouvement === 'enfournement' ? 'Enfournement' : 'Défournement', pr(r), r.lot, r.quantite, r.casse, r.declassees || 0, ar(r.temperature)]);
  T('Énergie', ['Date', 'Équipe', 'Type', 'Mouvement', 'Quantité', 'Unité'], 'prod_energie', r => [dmy(r.date), eq(r), NOM_E[r.combustible], r.mouvement, ar(r.quantite_kg), UNITE_E[r.combustible]]);
  T('Qualité', ['Date', 'Équipe', 'Étape', 'Produit', 'Lot', 'Température', 'Humidité', 'Contrôlées', 'Défauts', 'Défaut', 'Résultat', 'Action'], 'prod_controles', r => [dmy(r.date), eq(r), r.etape, pr(r), r.lot, ar(r.temperature), ar(r.humidite), r.nb_controles, r.nb_defauts, r.defaut, r.conforme ? 'Conforme' : 'Non conforme', r.action]);
  T('Arrêts', ['Date', 'Machine', 'Équipe', 'Cause', 'Panne', 'Minutes', 'Réparation', 'Pièces changées', 'Prévention'], 'prod_arrets', r => [dmy(r.date), nomDe('machines', r.machine_id), eq(r), r.cause, r.panne, Math.round(minutesArret(r)), r.reparation, txtPieces(piecesArret(r)), r.prevention]);
  if (peutLire('prod_stock')) { const D = stockDetail(), R = stockReserve(); F.push({nom: 'Stock actuel', cols: ['Produit', 'Qualité', 'En stock', 'Réservé', 'Disponible', 'Tonnes'], rows: actifs('produits').filter(p => !RP.produit_id || p.id === RP.produit_id).flatMap(p => ['conforme', 'declasse'].map(q => { const s = D[p.id]?.[q] || 0, v = R[p.id]?.[q] || 0; return [p.code + ' · ' + p.dimensions, QL[q], s, v, s - v, ar((poidsDe(p.id, s) ?? NaN) / 1000)]; }))}); }
  if (peutLire('livraisons')) F.push({nom: 'Livraisons', cols: ['Date', 'BL', 'Client', 'Destination', 'Camion', 'Chauffeur', 'Produit', 'Qualité', 'Lot', 'Chargées', 'Retour', 'Cassées ou manquantes', 'État', 'Km'], rows: lire('livraisons').filter(f).sort((x, y) => x.date.localeCompare(y.date)).flatMap(x => x.lignes.map((l, i) => [dmy(x.date), x.numero, nomDe('clients', x.client_id), x.destination, nomDe('vehicules', x.vehicule_id, 'matricule'), nomDe('chauffeurs', x.chauffeur_id), produitNom(l.produit_id), QL[l.qualite || 'conforme'], l.lot, l.q, l.retour || 0, l.manque || 0, STB[x.statut][1], i ? null : kmBon(x)]))});
  T('Gazoil', ['Date', 'Véhicule', 'Chauffeur', 'Destination', 'BL', 'Compteur', 'Litres', 'DH'], 'pleins', r => [dmy(r.date), nomDe('vehicules', r.vehicule_id, 'matricule') || r.exterieur_nom, nomDe('chauffeurs', r.chauffeur_id), r.destination, r.bl, ar(r.compteur), ar(r.litres), ar(r.litres * r.prix_litre)]);
  T('Dépenses', ['Date', 'Type', 'Chauffeur', 'Véhicule', 'BL', 'Payé avec', 'DH', 'Remarque'], 'frais', r => [dmy(r.date), r.type, nomDe('chauffeurs', r.chauffeur_id), nomDe('vehicules', r.vehicule_id, 'matricule'), byId('livraisons', r.livraison_id)?.numero, r.paye_avec === 'avance' ? 'Avance' : 'Caisse', ar(r.montant), r.remarque]);
  T('Pannes véhicules', ['Date', 'Véhicule', 'Type', 'Description', 'État', 'Pièces DH', 'Main d’œuvre DH'], 'pannes', r => [dmy(r.date), vmat(r.vehicule_id), r.categorie, r.description, r.statut, ar(r.cout_pieces), ar(r.cout_main_oeuvre)]);
  return F;
}
VUES.rapports = {
  html() {
    const s = (n, l, o) => `<label>${l}<select data-rp="${n}">${o}</select></label>`, tr = peutLire('vehicules') && peutLire('livraisons');
    return `<div class="card"><h2>Rapports</h2><div class="form">${s('per', 'Période', '<option value="jour">Un jour</option><option value="mois">Un mois</option><option value="libre">Du … au …</option>')}${RP.per === 'mois' ? s('mois', 'Mois', moisOpts(RP.mois)) : `<label>${RP.per === 'jour' ? 'Jour' : 'Du'}<input type="date" data-rp="de"></label>${RP.per === 'libre' ? '<label>Au<input type="date" data-rp="a"></label>' : ''}`}
    ${s('equipe_id', 'Équipe', opts(actifs('equipes'), x => x.id, x => x.nom, 'Toutes'))}${s('produit_id', 'Produit', opts(actifs('produits'), x => x.id, x => x.code + ' · ' + x.dimensions, 'Tous'))}${s('machine_id', 'Machine', machineOpts('Toutes'))}${tr ? s('vehicule_id', 'Véhicule', opts(actifs('vehicules'), x => x.id, x => x.matricule, 'Tous')) + s('chauffeur_id', 'Chauffeur', opts(actifs('chauffeurs'), x => x.id, x => x.nom, 'Tous')) + '<label>Destination<input data-rp="dest" placeholder="Toutes"></label>' : ''}</div>
    <div class="row" style="margin-top:14px"><button class="btn" type="button" id="rpX">Télécharger Excel</button><button class="btn2" type="button" id="rpP">Imprimer ou PDF</button></div><p class="hint" style="margin-top:12px">Pour un PDF : « Imprimer ou PDF », puis choisis « Enregistrer au format PDF » dans la fenêtre d'impression.</p></div><div id="rpV"></div>`;
  },
  lier() {
    $$('[data-rp]').forEach(e => { e.value = RP[e.dataset.rp]; const ch = () => { RP[e.dataset.rp] = e.value || (e.type === 'date' ? today() : ''); if (e.dataset.rp === 'per') render(true); else majListes(); }; e.tagName === 'INPUT' && e.type !== 'date' ? e.oninput = ch : e.onchange = ch; });
    $('#rpX').onclick = () => telecharger(`AYABRIQ rapport ${bornes().nom.replace(/\//g, '-')}.xlsx`, xlsx(feuillesRapport()));
    $('#rpP').onclick = () => { const b = bornes(), F = feuillesRapport().filter(f => f.rows.length); imprimer(`<header><div><h1>${esc(reglage('societe').nom || 'AYABRIQ')}</h1><p>Rapport</p></div><div><h2>${esc(b.nom)}</h2><p>Édité le ${dmy(today())}</p></div></header>${F.map(f => `<h2>${esc(f.nom)}</h2><table><thead><tr>${f.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${f.rows.slice(0, 400).map(r => `<tr>${f.cols.map((_, i) => `<td${typeof r[i] === 'number' ? ' class="n"' : ''}>${typeof r[i] === 'number' ? fmt(r[i], r[i] % 1 ? 2 : 0) : esc(r[i] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>${f.rows.length > 400 ? `<p>400 lignes sur ${f.rows.length} : le reste est dans le fichier Excel.</p>` : ''}`).join('')}`, `AYABRIQ rapport ${b.nom.replace(/\//g, '-')}`); };
  },
  listes() {
    const F = feuillesRapport(), v = (x, d) => typeof x === 'number' ? fmt(x, x % 1 ? d : 0) : esc(x ?? '—');
    $('#rpV').innerHTML = `<div class="card"><h2>Résumé</h2><div class="scroll">${tableau(['Indicateur', '#' + F[0].cols[1], '#' + F[0].cols[2], '#Écart', 'Formule'], F[0].rows.map(r => `<tr><td><b>${esc(r[0])}</b></td><td class="n">${v(r[1], 1)}</td><td class="n">${v(r[2], 1)}</td><td class="n">${r[3] == null ? '—' : (r[3] > 0 ? '+' : '') + fmt(r[3], 1) + ' %'}</td><td><small style="color:var(--mut)">${esc(r[4])}</small></td></tr>`).join(''), 5, '')}</div></div><div class="card"><h2>Contenu du fichier</h2><div class="chips">${F.slice(1).map(f => `<span class="tag g">${esc(f.nom)} : ${f.rows.length} ligne(s)</span>`).join('')}</div></div>`;
  }
};

/* ---------- historique des modifications (en ligne) ---------- */
const TNOM = {chauffeurs: 'Chauffeurs', vehicules: 'Véhicules', pleins: 'Gazoil', cuve_mouvements: 'Cuve', pannes: 'Pannes véhicules', pneus: 'Pneus', documents: 'Papiers', pieces: 'Articles du magasin', stock_mouvements: 'Mouvements du magasin', machine_pieces: 'Pièces par machine', demandes_pieces: 'Demandes de pièces', produits: 'Produits', machines: 'Machines', equipes: 'Équipes', fours: 'Fours', prod_argile: 'Argile', prod_faconnage: 'Façonnage', prod_sechage: 'Séchage', prod_cuisson: 'Four', prod_energie: 'Énergie', prod_arrets: 'Arrêts', prod_stock: 'Stock', prod_controles: 'Qualité', clients: 'Clients', commandes: 'Commandes', livraisons: 'Livraisons', frais: 'Dépenses', couts: 'Coûts'};
const JR = {t: '', p: '', n: 100, L: [], P: null, charge: false, err: ''};
const CACHES = ['id', 'saisi_par', 'saisi_le', 'maj_le', 'actif', 'supprime'], LIENS = {vehicule_id: ['vehicules', 'matricule'], remorque_id: ['vehicules', 'matricule'], chauffeur_id: ['chauffeurs', 'nom'], machine_id: ['machines', 'nom'], equipe_id: ['equipes', 'nom'], client_id: ['clients', 'nom'], piece_id: ['pieces', 'nom'], four_id: ['fours', 'nom']};
const valJ = (k, v) => { if (v == null || v === '') return '—'; if (k === 'produit_id') return produitNom(v); if (LIENS[k]) return nomDe(LIENS[k][0], v, LIENS[k][1]) || '?'; if (k === 'livraison_id' || k === 'commande_id') return byId(k === 'livraison_id' ? 'livraisons' : 'commandes', v)?.numero || '?'; if (k === 'lignes') return v.map(l => fmt(l.q) + ' ' + produitNom(l.produit_id)).join(', '); if (k === 'pieces') return txtPieces(v); if (Array.isArray(v)) return v.join(', '); if (typeof v === 'boolean') return v ? 'oui' : 'non'; if (/^\d{4}-\d\d-\d\dT/.test(v)) return jourLocal(v) + ' ' + hm(v); if (/^\d{4}-\d\d-\d\d$/.test(v)) return dmy(v); return String(v); };
const chJ = k => k.replace(/_id$/, '').replace(/_/g, ' ');
function detailJ(r) {
  const a = r.avant || {}, b = r.apres || {}, K = Object.keys(r.action === 'DELETE' ? a : b).filter(k => !CACHES.includes(k));
  if (r.action === 'UPDATE') return K.filter(k => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)).map(k => `<div>${esc(chJ(k))} : <s>${esc(valJ(k, a[k]))}</s> → <b>${esc(valJ(k, b[k]))}</b></div>`).join('') || '—';
  const s = r.action === 'DELETE' ? a : b; return esc(K.filter(k => s[k] != null && s[k] !== '' && s[k] !== 0 && !(Array.isArray(s[k]) && !s[k].length)).slice(0, 8).map(k => chJ(k) + ' ' + valJ(k, s[k])).join(' · '));
}
const actJ = r => r.action === 'INSERT' ? ['t', 'Ajout'] : r.action === 'DELETE' || (r.apres?.supprime && !r.avant?.supprime) || (r.apres?.actif === false && r.avant?.actif) ? ['r', 'Suppression'] : ['y', 'Modification'];
async function chargerJournal() {
  if (JR.charge) return; if (!navigator.onLine) { JR.err = 'Il faut internet pour lire l’historique.'; return majListes(); }
  JR.charge = true; JR.err = '';
  try {
    if (!JR.P) { const {data, error} = await sb.from('profils').select('id, nom'); if (error) throw error; JR.P = data; const s = $('#jrP'); if (s) { s.innerHTML = opts(JR.P, x => x.id, x => x.nom, 'Toutes les personnes'); s.value = JR.p; } }
    let q = sb.from('journal').select('*').order('id', {ascending: false}).limit(JR.n); if (JR.t) q = q.eq('table_nom', JR.t); if (JR.p) q = q.eq('par', JR.p);
    const {data, error} = await q; if (error) throw error; JR.L = data;
  } catch (e) { JR.err = 'Historique non chargé : ' + (e.message || e); }
  JR.charge = false; majListes();
}
VUES.journal = {
  html() { return `<div class="card"><div class="row" style="margin-bottom:12px"><h2 style="margin:0;margin-inline-end:auto">Historique des modifications</h2><select id="jrT" style="max-width:220px" aria-label="Rubrique">${opts(Object.entries(TNOM), x => x[0], x => x[1], 'Tout')}</select><select id="jrP" style="max-width:220px" aria-label="Personne">${opts(JR.P || [], x => x.id, x => x.nom, 'Toutes les personnes')}</select></div><div class="scroll" id="jrL"><p class="empty">Chargement…</p></div><div class="row" style="margin-top:12px"><button class="btn2 mini" type="button" id="jrM">Voir plus</button></div></div>`; },
  lier() { $('#jrT').value = JR.t; $('#jrP').value = JR.p; $('#jrT').onchange = e => { JR.t = e.target.value; JR.n = 100; chargerJournal(); }; $('#jrP').onchange = e => { JR.p = e.target.value; JR.n = 100; chargerJournal(); }; $('#jrM').onclick = () => { JR.n += 200; chargerJournal(); }; chargerJournal(); },
  listes() { if (JR.err) { $('#jrL').innerHTML = `<p class="msg err">${esc(JR.err)}</p>`; return; } if (JR.charge) return; $('#jrL').innerHTML = tableau(['Quand', 'Qui', 'Action', 'Détail'], JR.L.map(r => { const [c, l] = actJ(r); return `<tr><td>${jourLocal(r.le)} ${hm(r.le)}</td><td>${esc((JR.P || []).find(p => p.id === r.par)?.nom || 'Système')}</td><td><span class="tag ${c}">${l}</span>${petit(esc(TNOM[r.table_nom] || r.table_nom))}</td><td>${detailJ(r)}</td></tr>`; }).join(''), 4, 'Rien.'); $('#jrM').hidden = JR.L.length < JR.n; }
};

/* ---------- sauvegarde et restauration ---------- */
// dans l'ordre des dépendances
const TABLES_SV = ['reglages', 'chauffeurs', 'vehicules', 'produits', 'equipes', 'fours', 'machines', 'pieces', 'machine_pieces', 'clients', 'couts', 'commandes', 'livraisons', 'frais', 'pleins', 'cuve_mouvements', 'pannes', 'pneus', 'documents', 'demandes_pieces', 'stock_mouvements', 'prod_argile', 'prod_faconnage', 'prod_sechage', 'prod_cuisson', 'prod_energie', 'prod_arrets', 'prod_stock', 'prod_controles'];
let SV = null;
async function toutLire(t) { const out = []; for (let i = 0; ; i += 1000) { const {data, error} = await sb.from(t).select('*').order(t === 'reglages' ? 'cle' : 'id').range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } }
async function lireTables(ou) { const o = {}; for (const [i, t] of TABLES_SV.entries()) { say(ou, `Lecture ${i + 1} / ${TABLES_SV.length}…`, 1); o[t] = await toutLire(t); } return o; }
VUES.sauvegarde = {
  html() { const l = reglage('sauvegarde').le; return `<div class="grid2"><div class="card"><h2>Sauvegarder</h2><p class="hint" style="margin-bottom:12px">Le fichier contient toutes les données, sans les mots de passe. Garde-le sur une clé USB ou un disque, une fois par semaine. ${l ? `Dernière sauvegarde : <b>${dmy(l)}</b>.` : '<b>Aucune sauvegarde pour le moment.</b>'}</p><div class="row"><button class="btn" type="button" id="svJ">Télécharger la sauvegarde</button><button class="btn2" type="button" id="svX">Copie lisible dans Excel</button></div><p class="msg" id="svM"></p></div>
    <div class="card"><h2>Restaurer</h2><p class="hint" style="margin-bottom:12px">Remet les lignes qui ont disparu de la base. Les lignes qui existent encore ne sont jamais modifiées. Les comptes et leurs mots de passe ne sont pas dans le fichier.</p><input type="file" id="svF" accept=".json,application/json" aria-label="Fichier de sauvegarde"><div id="svD" style="margin-top:12px"></div><p class="msg" id="svN"></p></div></div>`; },
  lier() {
    const go = async (b, fn) => { if (!navigator.onLine) return say('#svM', 'Il faut internet pour la sauvegarde.'); if (S.ops.length) return say('#svM', 'Des saisies attendent encore l’envoi. Réessaie dans un instant.'); b.disabled = true; try { await fn(await lireTables('#svM')); } catch (e) { say('#svM', 'Sauvegarde non faite : ' + (e.message || e)); } b.disabled = false; };
    $('#svJ').onclick = e => go(e.target, async d => { telecharger(`AYABRIQ sauvegarde ${today()}.json`, new Blob([JSON.stringify({application: 'AYABRIQ', version: VERSION, le: new Date().toISOString(), tables: d})], {type: 'application/json'})); await ecrireReglage('sauvegarde', {le: today()}); say('#svM', `Sauvegarde téléchargée : ${fmt(Object.values(d).reduce((a, x) => a + x.length, 0))} lignes.`, 1); });
    $('#svX').onclick = e => go(e.target, async d => { telecharger(`AYABRIQ donnees ${today()}.xlsx`, xlsx(Object.entries(d).filter(x => x[1].length && x[0] !== 'reglages').map(([t, L]) => { const K = Object.keys(L[0]).filter(k => !['id', 'saisi_par', 'maj_le'].includes(k)); return {nom: TNOM[t] || t, cols: K.map(chJ), rows: L.map(r => K.map(k => typeof r[k] === 'number' ? r[k] : r[k] == null ? null : valJ(k, r[k])))}; }))); say('#svM', 'Fichier Excel téléchargé.', 1); });
    $('#svF').onchange = async e => {
      SV = null; $('#svD').innerHTML = ''; const f = e.target.files[0]; if (!f) return;
      try { const j = JSON.parse(await f.text()); if (j.application !== 'AYABRIQ' || !j.tables) throw 0; SV = j; } catch (_) { return say('#svN', 'Ce fichier n’est pas une sauvegarde AYABRIQ.'); }
      const n = Object.values(SV.tables).reduce((a, x) => a + x.length, 0);
      $('#svD').innerHTML = `<p class="hint">Sauvegarde du <b>${jourLocal(SV.le)}</b> : ${fmt(n)} lignes.</p><div class="row" style="margin-top:10px"><button class="btnr" type="button" id="svR">Restaurer les lignes manquantes</button></div>`;
      $('#svR').onclick = async ev => {
        const b = ev.target; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirmer la restauration ?'; return; }
        b.disabled = true; let tot = 0;
        try { for (const t of TABLES_SV) { const L = SV.tables[t] || []; for (let i = 0; i < L.length; i += 500) { say('#svN', `${TNOM[t] || t}…`, 1); const {data, error} = await sb.rpc('restaurer', {nom_table: t, lignes: L.slice(i, i + 500)}); if (error) throw new Error((TNOM[t] || t) + ' : ' + error.message); tot += data; } } say('#svN', tot ? `${fmt(tot)} ligne(s) restaurée(s).` : 'Rien ne manquait : aucune ligne ajoutée.', 1); synchroniser(true); }
        catch (er) { say('#svN', `Arrêté après ${fmt(tot)} ligne(s). ${er.message}`); }
        b.disabled = false;
      };
    };
  }
};
