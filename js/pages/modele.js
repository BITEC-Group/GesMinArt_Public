// Modèle économique 2027-2031 : reproduit le classeur de rentabilité et va au-delà (leviers, solveur, optimiseur, risque, provinces).
import { api } from '../api.js';
import { esc, $, $$, fmt, toast, bars } from '../ui.js';
import { ctx, can } from '../app.js';

const M = n => (n == null ? '—' : (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' M$');
const P = n => (n == null ? '—' : (n * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %');
// Composants interactifs : data-tab (onglet), data-go (autre page, si le profil y a accès), data-focus (paramètre), data-case (cas), data-scroll (section), data-phase (filtre), data-apply (combinaison).
const X = (k, val) => ' data-' + k + '="' + esc(val) + '" role="button" tabindex="0"';
const GO = (route, res) => (can(res) ? X('go', route) : '');
const FOC = { couverture: 'p_cible', dispo: 'p_disp', capex: 'p_capex', taux: 'p_taux' };
const foc = l => (FOC[l] ? X('focus', FOC[l]) : '');
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const provGo = nom => { const p = (ctx.meta?.provinces || []).find(x => norm(x.nom) === norm(nom)); return p && can('carte') ? X('go', 'carte/' + p.code) : p && can('personnes') ? X('go', 'registre/' + p.code) : ''; };
const BEN = [['mines', 'dashboard', 'agregats'], ['igm', 'alertes', 'alertes'], ['saemape', 'registre', 'personnes'], ['provinces', 'sites', 'sites'], ['division', 'sites', 'sites'], ['finances', 'taxes', 'taxes'], ['cami', 'cami', 'cami'], ['ceec', 'ceec', 'ceec'], ['cooperatives', 'registre', 'personnes'], ['bitec', 'admin', 'admin'], ['banques', 'taxes', 'paiements']];
const benGo = nom => { const n = norm(nom), b = BEN.find(x => n.includes(x[0])); return b ? GO(b[1], b[2]) : ''; };
const LIGNE = { 'Dossiers actifs': X('tab', 'prov'), 'Recettes publiques avec projet': GO('taxes', 'taxes'), 'CA société de projet': X('tab', 'bud'), EBITDA: X('tab', 'bud'), 'Flux privé net': X('tab', 'bud'), 'Cumul flux privé': X('tab', 'bud'), 'Gain public net': GO('repartition', 'repartition') };
const kpi = (t, v, s = '', a = '') => `<div class="card kpi"${a} style="padding:12px"><div class="l">${esc(t)}</div><div class="v" style="font-size:22px">${v}</div><div class="s">${s}</div></div>`;
const neg = n => (n < 0 ? 'style="color:#C21807"' : '');

export async function render(v, arg) {
  const ref = await api('/modele/reference');
  const st = { cas: 2, cible: 0.75, taux: 0.18, multDispo: 1, capexK: 1, commission: 0, partProvinces: 0 };
  v.innerHTML = `<div class="pagehead"><div><h1>Modèle économique 2027-2031</h1><p>${esc(ref.avertissement)}</p></div></div>
  <div class="card row" id="prm">
    <label>Cas<select id="p_cas">${ref.cas.map(c => `<option value="${c.id}" ${c.id === 2 ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>
    <label>Couverture 2031 (%)<input id="p_cible" type="number" min="5" max="100" step="1" value="75" style="width:80px"></label>
    <label>Taux d'actualisation (%)<input id="p_taux" type="number" min="1" max="60" step="0.5" value="18" style="width:80px"></label>
    <label>Disponibilité ×<input id="p_disp" type="number" min="0.5" max="3" step="0.05" value="1" style="width:80px"></label>
    <label>Mobilisation ×<input id="p_capex" type="number" min="0.5" max="2" step="0.05" value="1" style="width:80px"></label>
    <label>Commission sur recettes (%)<input id="p_comm" type="number" min="0" max="50" step="0.5" value="0" style="width:80px"></label>
    <label>Prefinancement provinces (%)<input id="p_prov" type="number" min="0" max="30" step="5" value="0" style="width:80px"></label>
    <label class="chk"><input type="checkbox" id="p_ceec" checked> Extension CEEC (coûts)</label><label class="chk"><input type="checkbox" id="p_ceecr"> Intégrer les recettes CEEC au total public</label>
    <button class="btn" id="go">Recalculer</button></div>
  <div class="tabs" id="tabs"><button data-t="synth" class="on">Synthèse</button><button data-t="leviers">Leviers & seuils</button><button data-t="optim">Optimiser & risque</button><button data-t="prov">Provinces & filières</button><button data-t="bud">Budget & retour</button><button data-t="dim">Dimensionnement</button></div><div id="pane"></div>`;
  const params = () => {
    const c = Number($('#p_capex').value) || 1;
    return { cas: +$('#p_cas').value, cible: Number($('#p_cible').value) / 100, taux: Number($('#p_taux').value) / 100, multDispo: Number($('#p_disp').value) || 1, commission: Number($('#p_comm').value) / 100,
      partProvinces: Number($('#p_prov').value) / 100, multCapex: c, ceec: $('#p_ceec').checked ? 1 : 0, ceecRecettes: $('#p_ceecr').checked ? 1 : 0 };
  };
  void st; let ultime = null;
  const call = (p, extra = {}) => api('/modele/' + p, { params: params(), ...extra });
  const wait = el => { el.innerHTML = '<p class="muted">Calcul…</p>'; };
  const err = (el, e) => { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; };

  async function synth(el) {
    wait(el); let r, cmp, qp;
    try { [r, cmp, qp] = await Promise.all([call('simuler'), call('comparer'), call('quote-part')]); } catch (e) { return err(el, e); }
    const s = r.synthese, L = r.lignes;
    el.innerHTML = `<div class="grid g4" style="margin-bottom:16px">${kpi('VAN privée', `<span ${neg(s.van)}>${M(s.van)}</span>`, `à ${P(r.parametres.taux)}`, X('tab', 'leviers'))}${kpi('TRI hors dette', P(s.tri), s.tri >= 0.18 ? 'au-dessus de la cible' : 'sous la cible de 18 %', X('tab', 'leviers'))}${kpi('CA 2031', M(s.ca2031), '', X('tab', 'bud'))}${kpi('EBITDA 2031', M(s.ebitda2031), '', X('tab', 'bud'))}
      ${kpi('Recettes publiques 2031', M(s.recettesPubliques2031), '', GO('taxes', 'taxes'))}${kpi('Gain public net cumulé', M(s.gainPublicNet), 'avant effets sociaux', GO('repartition', 'repartition'))}${kpi('Besoin de cash max', M(s.besoinCashMax), '', X('tab', 'bud'))}${kpi('Retour sur investissement', s.retourAnnees == null ? '—' : fmt(s.retourAnnees, 1) + ' ans', '', X('tab', 'bud'))}
      ${kpi('Écart pour VAN nulle', M(s.ecartFinancementVanNulle), 'financement initial équivalent', X('tab', 'leviers'))}${kpi('Seuil actifs (EBITDA stable)', fmt(s.seuilActifs), P(s.seuilActifs / r.parametres.population) + ' de la population', X('tab', 'leviers'))}</div>
    <div class="card"><h3>Flux annuels (USD)</h3><div style="overflow:auto"><table class="tbl"><thead><tr><th></th><th>2026</th>${r.annees.map(a => `<th>${a}</th>`).join('')}</tr></thead><tbody>
      ${[['Dossiers actifs', L.actifs, 0], ['Recettes publiques avec projet', L.avecProjet, 0], ['CA société de projet', L.ca, 0], ['EBITDA', L.ebitda, 0], ['Flux privé net', L.flux, 1], ['Cumul flux privé', L.cumul, 2], ['Gain public net', L.gainPublic, 0]]
        .map(([t, a, o]) => `<tr${LIGNE[t] || ''}><td>${t}</td>${o === 2 ? '' : o === 1 ? `<td>${fmt(r.flux[0])}</td>` : '<td></td>'}${(o === 2 ? a : a).map(x => `<td ${neg(x)}>${fmt(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
    <div class="grid g2" style="margin-bottom:16px"><div class="card"><h3>Comparaison des trois cas</h3><table class="tbl"><thead><tr><th>Cas</th><th>VAN</th><th>TRI</th><th>Gain public net</th><th>Retour</th></tr></thead><tbody>${cmp.cas.map((c, i) => `<tr${X('case', i + 1)}><td>${esc(c.cas)}</td><td ${neg(c.van)}>${M(c.van)}</td><td>${P(c.tri)}</td><td>${M(c.gainPublicNet)}</td><td>${c.retourAnnees == null ? '—' : fmt(c.retourAnnees, 1) + ' ans'}</td></tr>`).join('')}</tbody></table></div>
    <div class="card"${X('tab', 'bud')}><h3>Contrôles de réconciliation</h3>${r.controles.tests.map(t => `<div>${t.ok ? '✓' : '✘'} ${esc(t.nom)}</div>`).join('')}<p class="muted" style="margin-top:8px">${r.controles.ok ? 'Tous les écarts sont nuls.' : 'Au moins un écart non nul.'}</p></div></div>
    <div class="card"${GO('repartition', 'repartition')}><h3>Effet d'une quote-part sur recettes (${P(qp.pct)})</h3><p>VAN ${M(qp.sans.van)} → <b>${M(qp.avec.van)}</b> (${qp.deltaVan >= 0 ? '+' : ''}${M(qp.deltaVan)}) ; gain public net ${M(qp.sans.gainPublicNet)} → <b>${M(qp.avec.gainPublicNet)}</b>.</p><p class="muted">${esc(qp.note)}</p></div>`;
  }
  async function bud(el) {
    wait(el); let r, b;
    try { [r, b] = await Promise.all([call('simuler'), api('/modele/benefices')]); } catch (e) { return err(el, e); }
    const t = r.tco, m = r.matrice, pc = r.budget.postes, an = m.annees, ligne = (nom, a) => '<tr><td>' + nom + '</td>' + a.map(x => '<td ' + neg(x) + '>' + fmt(x) + '</td>').join('') + '</tr>';
    el.innerHTML = '<div class="alert small"><b>Budget ascendant</b> (feuilles B_*) : socle national + déploiement par province (kits, missions, formation, conduite du changement, appui 90 jours) + aléas ' + P(r.parametres.bud.alea) + ' appliqués une fois. Enveloppe budgétaire, <b>pas un CAPEX comptable</b> ; les prix unitaires sont des hypothèses à devis.</div>' +
      '<div class="grid g4 mt">' + kpi('Mobilisation hors études', M(t.mobilisation), 'ancienne enveloppe 8,4 M$ : ' + M(t.ecartVsEnveloppeInitiale8_4M), X('scroll', 'b_postes')) + kpi('Financement lancement + réserve', M(t.financementLancementEtReserve), 'dont préfinancement OPEX ' + M(t.prefinancementOpex), X('scroll', 'b_matrice')) + kpi('Coût total économique 2026-31', M(t.coutTotalEconomique), 'avec prototype ' + M(t.coutTotalAvecPrototype), X('scroll', 'b_matrice')) + kpi('Kits mobiles / stations / formés', t.kitsMobiles + ' / ' + t.stationsFixes + ' / ' + t.utilisateursFormes, '', X('tab', 'dim')) + '</div>' +
      '<div class="grid g2 mt"><div class="card" id="b_postes"><h3>Postes de mobilisation</h3><table class="tbl"><tbody>' + Object.entries(pc).map(([k, x]) => '<tr><td>' + esc(k) + '</td><td class="num">' + fmt(x) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="card"' + GO('ceec', 'ceec') + '><h3>Extension CEEC <small>enveloppe de négociation</small></h3><p>Coûts intégrés : <b>' + M(r.ceec.extensionAvecAleas) + '</b> (362 000 $ de base nette + 15 % d\'aléas), OPEX additionnel jusqu\'à ' + M(r.ceec.opexPleinRegime) + '/an. Recettes ' + (r.ceec.recettesIntegrees ? '<b>intégrées</b> au total public (simulation)' : 'non ajoutées au total public (désactivé tant que barèmes, volumes et non-chevauchement ne sont pas validés)') + '. Aucune rémunération additionnelle de BITEC.</p><p class="muted small">' + esc(r.ceec.note) + '</p></div></div>' +
      '<div class="card mt" id="b_matrice"><h3>Matrice investissement et retour (USD)</h3><div style="overflow:auto"><table class="tbl"><thead><tr><th></th>' + an.map(a => '<th>' + a + '</th>').join('') + '</tr></thead><tbody>' +
      ligne('Prototype estimé', m.prototype) + ligne('Études (quote-part BITEC)', m.etudesBitec) + ligne('Mobilisation annuelle', m.mobilisation) + ligne('Renouvellement matériel', m.renouvellement) + ligne('Investissements cumulés', m.investissementsCumules) + ligne('Flux d\'exploitation après impôt', m.fluxExploitation) + ligne('Variation BFR nette', m.variationBfr) + ligne('Flux net BITEC', m.fluxNet) + ligne('Cumul net BITEC', m.cumulNet) + ligne('Retours disponibles cumulés', m.retoursDisponiblesCumules) + ligne('Recettes publiques collectées', m.recettesPubliques) + ligne('CA de prestations BITEC', m.ca) + '</tbody></table></div><p class="muted small">' + esc(m.note) + '</p></div>' +
      '<div class="card mt"' + X('tab', 'prov') + '><h3>Contrôles de capacité (informations)</h3>' + r.informations.slice(0, 2).map(i => '<div>' + esc(i.nom) + ' : <b>' + fmt(i.valeur) + '</b> <span class="muted small">— ' + esc(i.attendu) + '</span></div>').join('') + '</div>' +
      '<div class="card mt" id="b_ben"><h3>Bénéfices et cibles par structure <small>à valider au pilote, sans engagement</small></h3><div style="overflow:auto"><table class="tbl small"><thead><tr><th>Structure</th><th>Mission</th><th>Bénéfice</th><th>Cible proposée</th><th>Condition</th></tr></thead><tbody>' + b.structures.map(x => '<tr' + benGo(x.structure) + '><td><b>' + esc(x.structure) + '</b></td><td>' + esc(x.mission) + '</td><td>' + esc(x.benefice) + '</td><td>' + esc(x.cible) + '</td><td class="muted">' + esc(x.condition) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="muted small">Valorisation du prototype préfinancé : ' + M(b.prototype.total) + ' (' + M(b.prototype.sousTotal) + ' + provision de ' + P(b.prototype.provision) + '), estimation économique et non dépense attestée ; jamais refacturée sans pièces ni inventaire des droits.</p></div>';
  }
  async function leviers(el) {
    wait(el); let sn, so, sv, ti;
    try { [sn, so, sv, ti] = await Promise.all([call('sensibilite', { pct: 0.2 }), call('resoudre', { cible: 'van', valeur: 0 }), call('seuils'), call('resoudre', { cible: 'tri', valeur: 0.18 })]); } catch (e) { return err(el, e); }
    const mx = Math.max(...sn.leviers.map(l => Math.max(Math.abs(l.vanBas - sn.base.van), Math.abs(l.vanHaut - sn.base.van))), 1);
    const w = x => Math.round(Math.abs(x) / mx * 100);
    el.innerHTML = `<div class="card"><h3>Sensibilité de la VAN (±20 % par levier)</h3><p class="muted">Base ${M(sn.base.van)}. Barre rouge = −20 %, bleue = +20 %.</p>
      ${sn.leviers.map(l => { const a = l.vanBas - sn.base.van, b = l.vanHaut - sn.base.van; return `<div${foc(l.levier)} style="display:grid;grid-template-columns:200px 1fr 1fr 90px;gap:8px;align-items:center;margin:4px 0"><span>${esc(l.nom)}</span>
        <div><div style="height:12px;width:${w(a)}%;background:${a < 0 ? '#C21807' : '#007FFF'};border-radius:3px"></div></div><div><div style="height:12px;width:${w(b)}%;background:${b < 0 ? '#C21807' : '#007FFF'};border-radius:3px;opacity:.7"></div></div><span class="muted">${M(a)} / ${M(b)}</span></div>`; }).join('')}</div>
    <div class="grid g2" style="margin-bottom:16px"><div class="card"><h3>Ce qu'il faut pour VAN = 0 (un levier à la fois)</h3><table class="tbl"><thead><tr><th>Levier</th><th>Variation requise</th><th>Réaliste</th></tr></thead><tbody>${so.leviers.map(l => `<tr${foc(l.levier)}><td>${esc(l.nom)}</td><td>${l.atteignable ? (l.variationPct >= 0 ? '+' : '') + fmt(l.variationPct, 1) + ' %' : 'sans effet / hors plage'}</td><td>${l.atteignable ? (l.realiste ? '✓' : '✘') : '—'}</td></tr>`).join('')}</tbody></table></div>
    <div class="card"><h3>Pour TRI = 18 %</h3><table class="tbl"><tbody>${ti.leviers.filter(l => l.atteignable).map(l => `<tr${foc(l.levier)}><td>${esc(l.nom)}</td><td>${l.variationPct >= 0 ? '+' : ''}${fmt(l.variationPct, 1)} %</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3>Seuils d'équilibre</h3><ul><li${X('focus', 'p_cible')}>EBITDA stable hors enrôlement à partir de <b>${fmt(sv.seuilActifsEbitdaStable)}</b> dossiers actifs (${fmt(sv.couvertureSeuilPct, 1)} % de la population)</li>
      <li${X('focus', 'p_cible')}>VAN nulle avec <b>${sv.actifs2031VanNulle == null ? '—' : fmt(sv.actifs2031VanNulle)}</b> dossiers actifs en 2031 (×${sv.actifsFacteurVanNulle == null ? '—' : fmt(sv.actifsFacteurVanNulle, 2)} la trajectoire)</li>
      <li${X('focus', 'p_disp')}>Sans paiement de disponibilité la VAN tomberait à ${M(sv.vanSansDispo)} : la disponibilité est structurante</li><li${X('tab', 'bud')}>Retour sur investissement : ${sv.retourAnnees == null ? '—' : fmt(sv.retourAnnees, 1) + ' ans'}</li></ul></div>`;
  }
  async function optim(el) {
    wait(el); let o, r;
    try { [o, r] = await Promise.all([call('optimiser'), call('risque', { n: 2000 })]); } catch (e) { return err(el, e); }
    const s = o.solution; ultime = s;
    el.innerHTML = `<div class="card"><h3>Combinaison de leviers négociables (dépense publique minimale)</h3>${o.solution ? '<button class="btn sm pri" data-apply="all">Appliquer à la simulation</button>' : ''}<p class="muted">Contraintes : VAN ≥ ${M(o.contraintes.vanMin)}, TRI ≥ ${P(o.contraintes.triMin)}, gain public net ≥ 0, prix ≤ ${o.contraintes.prixMax} $, disponibilité ≤ ×${o.contraintes.dispoMax}, CAPEX ≥ ×${o.contraintes.capexMin}.</p>
      ${s ? `<div class="grid g4" style="margin-bottom:16px">${kpi('Disponibilité', '×' + s.multDispo, '', X('apply', 'dispo'))}${kpi('Prix dossier actif', '×' + s.multPrixActif, 'à négocier (prix : leviers)', X('tab', 'leviers'))}${kpi('CAPEX', '×' + s.multCapex, s.multCapex < 1 ? 'économies à documenter (tranches, coûts évités)' : '', X('apply', 'capex'))}${kpi('VAN', M(s.van), '', X('tab', 'synth'))}${kpi('TRI', P(s.tri), '', X('tab', 'synth'))}${kpi('Gain public net', M(s.gainPublicNet), '', GO('repartition', 'repartition'))}</div>` : '<p>Aucune combinaison ne satisfait les contraintes.</p>'}<p class="muted">${esc(o.note)}</p></div>
    <div class="card"><h3>Risque (2 000 tirages)</h3><div class="grid g4" style="margin-bottom:16px">${kpi('Probabilité VAN ≥ 0', P(r.probVanPositive), '', X('tab', 'synth'))}${kpi('VAN médiane', M(r.van.p50), '', X('tab', 'synth'))}${kpi('VAN P5 – P95', `${M(r.van.p5)} → ${M(r.van.p95)}`, '', X('tab', 'leviers'))}${kpi('TRI médian', P(r.tri?.p50), '', X('tab', 'synth'))}</div><p class="muted">${esc(r.note)}</p></div>`;
  }
  async function prov(el) {
    wait(el); let r;
    try { r = await call('simuler'); } catch (e) { return err(el, e); }
    const pv = r.provinces, fl = r.filieres;
    el.innerHTML = `<div class="grid g2" style="margin-bottom:16px"><div class="card"><h3>Phases de déploiement</h3><table class="tbl"><thead><tr><th>Phase</th><th>Prov.</th><th>Cible 2031</th><th>CAPEX</th><th>EBITDA 2031</th><th>Gain public 2031</th></tr></thead><tbody>${pv.phases.map(x => `<tr${X('phase', x.phase)}><td>${x.phase}</td><td>${x.provinces}</td><td>${fmt(x.cible)}</td><td>${M(x.capex)}</td><td ${neg(x.ebitda)}>${M(x.ebitda)}</td><td>${M(x.gainPublicNet)}</td></tr>`).join('')}</tbody></table></div>
      <div class="card"${GO('taxes', 'taxes')}><h3>Recettes publiques 2031 par filière (panier hypothétique)</h3>${bars(fl.rows.map(f => ({ k: f.nom, v: f.recettes })), { horizontal: true, fmtv: M })}</div></div>
    <div class="card"><h3>26 provinces — allocation de planification</h3><div style="overflow:auto"><table class="tbl"><thead><tr><th>Province</th><th>Ph.</th><th>Cible 2031</th><th>Cartes</th><th>Autres recettes</th><th>EBITDA ident.</th><th>EBITDA collecte</th><th>CAPEX</th><th>Gain public</th></tr></thead><tbody>${pv.rows.map(x => `<tr data-ph="${x.phase}"${provGo(x.province)}><td>${esc(x.province)}</td><td>${x.phase}</td><td>${fmt(x.cible)}</td><td>${fmt(x.cartes)}</td><td>${fmt(x.autres)}</td><td ${neg(x.ebitdaIdent)}>${fmt(x.ebitdaIdent)}</td><td ${neg(x.ebitdaCollecte)}>${fmt(x.ebitdaCollecte)}</td><td>${fmt(x.capex)}</td><td ${neg(x.gainPublicNet)}>${fmt(x.gainPublicNet)}</td></tr>`).join('')}</tbody></table></div><p class="muted">Aucune ligne n'est un recensement provincial ; la collecte isolée reste un centre de coût (EBITDA négatif) sauf mutualisation explicite.</p></div>`;
  }
  async function dim(el) {
    el.innerHTML = `<div class="card"><h3>Dimensionnement de l'enrôlement</h3><div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end">
      <label>Personnes à enrôler<input id="d_n" type="number" value="1500000" style="width:110px"></label><label>Années d'enrôlement<input id="d_a" type="number" value="1" min="1" style="width:70px"></label><label>Minutes / enrôlement<input id="d_m" type="number" value="10" min="1" style="width:70px"></label>
      <label>Marge sécurité (%)<input id="d_s" type="number" value="15" style="width:70px"></label><label>Sites fixes<input id="d_f" type="number" value="12" style="width:70px"></label><button class="btn" id="d_go">Calculer</button></div><div id="d_out" style="margin-top:12px"></div></div>`;
    const go = async () => { try { const r = await api('/modele/dimensionner', { enroles: +$('#d_n').value, anneesEnrolement: +$('#d_a').value, minutesEnrolement: +$('#d_m').value, margeSecurite: +$('#d_s').value / 100, sitesFixes: +$('#d_f').value });
      $('#d_out').innerHTML = `<div class="grid g4" style="margin-bottom:16px">${kpi('Kits au total', r.ceilKits, fmt(r.enrolementsParJourParKit) + ' enrôlements/jour/kit', X('focus', 'd_m'))}${kpi('Stations fixes', r.stationsFixes, '', X('focus', 'd_f'))}${kpi('Kits mobiles', Math.ceil(r.kitsMobiles), '', X('focus', 'd_n'))}${kpi('Tablettes', Math.ceil(r.tablettes), '', X('focus', 'd_s'))}${kpi('Agents', r.ceilAgents, '', X('tab', 'bud'))}${kpi('Équipes', r.ceilEquipes, '', X('tab', 'bud'))}</div><p class="muted">${esc(r.note)}</p>`; } catch (e) { toast(e.message, 'err'); } };
    $('#d_go').onclick = go; go();
  }
  const T = { synth, leviers, optim, prov, bud, dim };
  const show = t => { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); T[t]($('#pane')); };
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) { v.dataset.tab = b.dataset.t; show(b.dataset.t); } };
  $('#go').onclick = () => show(v.dataset.tab || 'synth');
  const SEL = '[data-tab],[data-focus],[data-case],[data-scroll],[data-phase],[data-apply]';
  const action = el => {
    const d = el.dataset;
    if (d.tab) { v.dataset.tab = d.tab; show(d.tab); window.scrollTo?.({ top: 0, behavior: 'smooth' }); }
    else if (d.focus) { const i = $('#' + d.focus); if (i) { i.scrollIntoView({ behavior: 'smooth', block: 'center' }); i.focus(); i.select?.(); i.classList.add('flash'); setTimeout(() => i.classList.remove('flash'), 1800); } }
    else if (d.case) { $('#p_cas').value = d.case; v.dataset.tab = v.dataset.tab || 'synth'; show(v.dataset.tab); toast('Cas « ' + ($('#p_cas').selectedOptions[0]?.textContent || d.case) + ' » appliqué', 'ok'); }
    else if (d.scroll) { const t = document.getElementById(d.scroll); t?.scrollIntoView({ behavior: 'smooth', block: 'start' }); t?.classList.add('flash'); setTimeout(() => t?.classList.remove('flash'), 1800); }
    else if (d.phase) { const on = el.classList.toggle('sel'); $$('#pane tr[data-ph]').forEach(r => { r.style.display = on && r.dataset.ph !== d.phase ? 'none' : ''; }); $$('#pane tr[data-phase]').forEach(r => { if (r !== el) r.classList.remove('sel'); }); toast(on ? 'Provinces de la phase ' + d.phase + ' (cliquer à nouveau pour tout afficher)' : 'Toutes les provinces', 'ok'); }
    else if (d.apply) {
      if (!ultime) return toast('Aucune combinaison à appliquer.', 'bad');
      if (d.apply !== 'capex') $('#p_disp').value = ultime.multDispo; if (d.apply !== 'dispo') $('#p_capex').value = ultime.multCapex;
      v.dataset.tab = 'synth'; show('synth'); toast('Combinaison appliquée : disponibilité ×' + ultime.multDispo + ', mobilisation ×' + ultime.multCapex + (d.apply === 'all' ? ' (prix dossier actif ×' + ultime.multPrixActif + ' à négocier)' : ''), 'ok');
    }
  };
  v.onclick = e => { const el = e.target.closest(SEL); if (!el || el === v || !v.contains(el) || e.target.closest('input,select,textarea')) return; action(el); };
  v.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches(SEL) && !e.target.matches('input,select,textarea')) { e.preventDefault(); action(e.target); } };
  v.dataset.tab = Object.hasOwn(T, arg || '') ? arg : 'synth'; show(v.dataset.tab);
}
