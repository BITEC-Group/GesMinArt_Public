// Registre unique des non-conformités et plans d'actions correctives.
import { api, qs } from '../api.js';
import { esc, $, pill, dt, modal, bars } from '../ui.js';
import { ctx, can } from '../app.js';
import { kpi, pct, tableau, clicLigne, entete, onglets, formulaire, agir, nomProv, lib, blocPieces, lien } from '../kit.js';

const GRAV = g => `<span class="pill ${g === 'critique' ? 'bad' : g === 'majeure' ? 'warn' : 'mute'}">${esc(g)}</span>`;
const ST = s => `<span class="pill ${s === 'cloturee' || s === 'verifiee' ? 'ok' : s === 'a_verifier' || s === 'realisee' ? 'info' : 'warn'}">${lib(s)}</span>`;
const echu = (d, clos) => !clos && d && d < new Date().toISOString().slice(0, 10) ? ' <span class="pill bad">échue</span>' : '';
export async function render(v, arg) {
  const i = await api('/non-conformites/indicateurs');
  v.innerHTML = entete('Non-conformités & actions correctives', 'Chaque écart constaté (inspection, point de contrôle, saisie) est suivi jusqu\'à sa clôture motivée. Une clôture exige des actions réalisées puis vérifiées par une autre personne.', `${can('controle', 3) ? '<button class="btn" id="sync">↻ Reprendre l\'historique</button>' : ''}${can('controle', 2) ? '<button class="btn" id="rel">Relancer les retards</button><button class="btn pri" id="nv">✚ Saisir</button>' : ''}`)
    + `<div class="grid g4">${kpi('Ouvertes', i.ouvertes, `${i.echues} échues`, 'r', lien('nonconformites/nc'))}${kpi('Taux de clôture', pct(i.taux_cloture_pct), `${i.cloturees} / ${i.total}`, 'v2', lien('nonconformites/nc'))}${kpi('Exécution des actions', pct(i.taux_execution_pct), `${i.actions_en_retard} en retard`, 'j', lien('nonconformites/act'))}${kpi('Efficacité évaluée', pct(i.taux_efficacite_pct), `${i.actions} actions`, 'b', lien('nonconformites/act'))}</div>
    <div class="grid g-main mt"><div class="card" id="z" data-cible></div><div class="card"${lien('nonconformites/nc')}><h2>Écarts ouverts les plus fréquents</h2>${bars(i.par_categorie.map(x => ({ k: String(x.k).replace(/_/g, ' ').slice(0, 22), v: Number(x.n) })), { horizontal: true })}</div></div>`;
  const ouvrir = onglets($('#z'), [['nc', 'Non-conformités', liste], ['act', 'Actions correctives', actions]], arg); const re = () => render(v);
  if ($('#sync')) $('#sync').onclick = () => agir(() => api('/non-conformites/synchroniser', {}), r => `${r.creees} non-conformité(s) reprise(s)`, re);
  if ($('#rel')) $('#rel').onclick = () => agir(() => api('/actions/relancer', {}), r => `${r.relancees} relance(s) envoyée(s)`, re);
  if ($('#nv')) $('#nv').onclick = async () => { const s = (await api('/sites' + qs({ province: ctx.user.province, limit: 500 }))).rows; formulaire('Saisir une non-conformité', [{ k: 'site_id', l: 'Site', t: 'select', options: s.map(x => [x.id, `${x.nom} (${x.code})`]) }, { k: 'categorie', l: 'Catégorie' }, { k: 'gravite', l: 'Gravité', t: 'select', options: ['mineure', 'majeure', 'critique'] }, { k: 'description', l: 'Description', t: 'textarea' }], async x => { await api('/non-conformites', { ...x, site_id: +x.site_id }); re(); }); };
  async function liste(z, recharger) {
    const r = await api('/non-conformites?ouvertes=1&limit=200');
    z.innerHTML = tableau([['Gravité', n => GRAV(n.gravite)], ['Constat', n => `${esc(n.description)}<br><span class="mono muted">${esc(n.reference)}</span> · ${lib(n.source)}`], ['Province', n => esc(nomProv(n.province))], ['Échéance', n => dt(n.echeance) + echu(n.echeance)], ['Actions', n => n.actions, 'num'], ['Statut', n => ST(n.statut)]], r, { clic: true, vide: 'Aucune non-conformité ouverte.' });
    clicLigne(z, id => fiche(id, recharger));
  }
  async function actions(z, recharger) {
    const r = await api('/actions?limit=200');
    z.innerHTML = tableau([['Action', a => `${esc(a.libelle)}<br><span class="mono muted">${esc(a.reference)}</span> · ${esc(a.nc)}`], ['Site', a => esc(a.site || '—')], ['Responsable', a => esc(a.responsable)], ['Échéance', a => dt(a.echeance) + echu(a.echeance, ['realisee', 'verifiee'].includes(a.statut))], ['Relances', a => a.relances, 'num'], ['Statut', a => ST(a.statut)]], r.map(a => ({ ...a, nc_id: a.non_conformite_id })), { cle: 'nc_id', clic: true });
    clicLigne(z, id => fiche(id, recharger));
  }
}
async function fiche(id, recharger) {
  const n = await api('/non-conformites/' + id); const ouverte = n.statut !== 'cloturee';
  const m = modal(`Non-conformité ${esc(n.reference)}`, `<div class="flex wrap">${GRAV(n.gravite)} ${ST(n.statut)}</div><dl class="kv mt"><dt>Constat</dt><dd>${esc(n.description)}</dd><dt>Site</dt><dd>${esc(n.site || '—')}</dd><dt>Origine</dt><dd>${lib(n.source)} · ouverte le ${dt(n.ouverte_le)} par ${esc(n.ouverte_par)}</dd><dt>Échéance</dt><dd>${dt(n.echeance)}</dd>${n.cloturee_le ? `<dt>Clôture</dt><dd>${dt(n.cloturee_le)} par ${esc(n.cloturee_par)} — ${esc(n.cloture_motif)}</dd>` : ''}</dl>
  <h3 class="mt">Actions correctives</h3>${tableau([['Action', a => `${esc(a.libelle)}${a.realisation ? `<br><span class="small muted">${esc(a.realisation)}</span>` : ''}`], ['Responsable', a => esc(a.responsable)], ['Échéance', a => dt(a.echeance)], ['Statut', a => ST(a.statut) + (a.evaluation ? ' ' + lib(a.evaluation) : '')], ['', a => ['a_faire', 'rejetee'].includes(a.statut) && can('controle', 2) ? `<button class="btn sm" data-r="${a.id}">Déclarer réalisée</button>` : a.statut === 'realisee' && can('controle', 3) ? `<button class="btn sm" data-e="${a.id}">Évaluer</button>` : '']], n.actions, { vide: 'Aucune action définie.', max: 260 })}
  <div class="pj mt"></div><div class="flex wrap mt">${ouverte && can('controle', 2) ? '<button class="btn pri" id="ajout">✚ Action</button>' : ''}${ouverte && can('controle', 3) ? '<button class="btn" id="clore">Clôturer</button>' : ''}${can('alertes', 2) ? '<button class="btn" id="saisir">Saisir l\'IGM</button>' : ''}</div>`, { width: '860px' });
  agir(() => blocPieces($('.pj', m.el), 'non_conformite', n.id, can('controle', 2) && ouverte));
  const fait = () => { m.close(); recharger(); fiche(id, recharger); };
  m.el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.r) formulaire('Réalisation', [{ k: 'realisation', l: 'Ce qui a été fait', t: 'textarea' }], async x => { await api(`/actions/${b.dataset.r}/realiser`, x); fait(); });
    if (b.dataset.e) formulaire('Évaluation', [{ k: 'evaluation', l: 'Résultat constaté', t: 'select', options: ['efficace', 'partielle', 'inefficace'] }], async x => { await api(`/actions/${b.dataset.e}/evaluer`, x); fait(); });
    if (b.id === 'ajout') formulaire('Nouvelle action corrective', [{ k: 'libelle', l: 'Action', t: 'textarea' }, { k: 'responsable', l: 'Responsable' }, { k: 'echeance', l: 'Échéance', t: 'date' }], async x => { await api(`/non-conformites/${n.id}/actions`, x); fait(); });
    if (b.id === 'clore') formulaire('Clôturer', [{ k: 'motif', l: 'Motif de clôture', t: 'textarea' }], async x => { await api(`/non-conformites/${n.id}/cloturer`, x); fait(); });
    if (b.id === 'saisir') formulaire('Saisir l\'Inspection générale des Mines', [{ k: 'motif', l: 'Motif (20 caractères minimum)', t: 'textarea' }, { k: 'classification', l: 'Classification', t: 'select', options: ['diffusion_restreinte', 'interne', 'confidentiel'] }], async x => { await api('/saisines', { objet_type: 'non_conformite', objet_id: n.id, ...x }); fait(); }, { bouton: 'Transmettre', note: 'Le dossier (constat, preuves par empreinte, signatures) est publié dans le flux d\'interopérabilité à destination du SNI-IGM.' });
  });
}
