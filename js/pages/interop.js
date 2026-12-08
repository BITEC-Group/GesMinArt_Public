// Interopérabilité SNI-IGM : clés à périmètres, contrat d'API, événements et livraisons, saisines et réponses de l'IGM.
import { api } from '../api.js';
import { esc, $, $$, pill, dtt, modal, toast } from '../ui.js';
import { can } from '../app.js';
import { kpi, tableau, clicLigne, entete, onglets, formulaire, agir, nomProv, lib, telecharger, voir } from '../kit.js';

export async function render(v, arg) {
  v.innerHTML = entete('Interopérabilité SNI-IGM & partenaires', 'GesMinArt fait foi pour l\'exploitation artisanale ; le SNI-IGM consomme ces données sans les ressaisir et adresse missions, signalements et suites données. Le contrat reste à convenir avec l\'IGM.') + '<div class="card" id="z"></div>';
  const t = [];
  if (can('alertes', 1)) t.push(['sai', 'Saisines de l\'IGM', saisines]);
  t.push(['api', 'Contrat d\'API', catalogue]);
  if (can('integration', 3)) t.push(['cle', 'Clés & périmètres', cles], ['evt', 'Événements & abonnements', evenements]);
  onglets($('#z'), t, arg);
}
async function saisines(z) {
  const r = await api('/saisines');
  z.innerHTML = `<p class="small muted">Une saisine se crée depuis la fiche d'un incident, d'une non-conformité ou d'une inspection.</p><div class="t">${tableau([['Référence', s => `<span class="mono">${esc(s.reference)}</span>`], ['Objet', s => `${lib(s.objet_type)} <span class="mono">${esc(s.objet_ref)}</span><br><span class="small">${esc(s.motif)}</span>`], ['Province', s => esc(nomProv(s.province))], ['Classification', s => lib(s.classification)], ['Transmise', s => dtt(s.transmise_le)], ['Suite de l\'IGM', s => `<span class="pill ${s.statut === 'transmise' ? 'warn' : 'info'}">${lib(s.statut)}</span> ${esc(s.ref_igm || '')}<br><span class="small">${esc(s.reponse || '')}</span>`]], r, { clic: true, vide: 'Aucune saisine.' })}</div>`;
  clicLigne($('.t', z), async id => { const s = await api('/saisines/' + id); modal(`Dossier ${esc(s.reference)}`, `<div class="alert ${s.integrite ? 'ok' : 'bad'}">Empreinte ${s.integrite ? 'vérifiée' : 'NON CONFORME'} : <span class="mono small">${esc(s.empreinte)}</span></div><pre class="mono small" style="white-space:pre-wrap;word-break:break-word">${esc(JSON.stringify(s.dossier, null, 2))}</pre>`); });
}
async function catalogue(z) {
  const c = await api('/ext/v1/catalogue');
  z.innerHTML = `<div class="flex wrap"><button class="btn" id="oa">⬇ Contrat OpenAPI (JSON)</button><span class="small muted">${c.operations.length} opérations · authentification par clé X-API-Key · aucun coût d'usage pour les flux institutionnels</span></div><div class="mt">${tableau([['Méthode', o => `<span class="pill ${o.methode === 'GET' ? 'info' : 'warn'}">${o.methode}</span>`], ['Chemin', o => `<span class="mono">${esc(o.chemin)}</span>`], ['Objet', o => esc(o.resume)], ['Périmètre requis', o => `<span class="mono small">${esc(o.scope)}</span>`]], c.operations)}</div>`;
  $('#oa', z).onclick = () => agir(() => api('/ext/v1/openapi.json'), null, o => telecharger('gesminart-openapi.json', JSON.stringify(o, null, 2), 'application/json'));
}
async function cles(z, recharger) {
  const [r, c, j] = await Promise.all([api('/integrations/clients'), api('/ext/v1/catalogue'), api('/integrations/journal')]);
  z.innerHTML = `<button class="btn pri nv">✚ Créer une clé</button><div class="mt t">${tableau([['Client', k => `${esc(k.nom)}<br><span class="small muted">${esc(k.autorite || '')}</span>`], ['Préfixe', k => `<span class="mono">${esc(k.cle_prefixe)}…</span>`], ['Périmètres', k => `<span class="small">${k.scopes.map(esc).join(', ')}</span>`], ['Dernier usage', k => dtt(k.dernier_usage)], ['', k => k.actif ? `<button class="btn sm" data-x="${k.id}">Révoquer</button>` : '<span class="pill mute">révoquée</span>']], r)}</div><h3 class="mt">Derniers échanges</h3>${tableau([['Date', x => dtt(x.cree_le)], ['Partenaire', x => esc(x.integration)], ['Sens', x => esc(x.sens)], ['Finalité', x => esc(x.finalite)], ['Résultat', x => esc(x.resultat)]], j.slice(0, 40), { max: 260 })}`;
  $('.t', z).onclick = e => { const b = e.target.closest('[data-x]'); if (b && confirm('Révoquer cette clé ? Le partenaire perdra immédiatement l\'accès.')) agir(() => api('/integrations/clients/' + b.dataset.x, undefined, 'DELETE'), 'Clé révoquée', recharger); };
  $('.nv', z).onclick = () => formulaire('Nouvelle clé d\'API', [{ k: 'nom', l: 'Nom du système client', v: 'SNI-IGM' }, { k: 'autorite', l: 'Autorité', v: 'Inspection générale des Mines' }, { k: 'scopes', l: 'Périmètres accordés (moindre privilège)', t: 'multi', size: 12, options: Object.entries(c.scopes).map(([k, d]) => [k, `${k} — ${d}`]) }], async x => { const k = await api('/integrations/clients', x); recharger(); modal('Clé créée', `<div class="alert warn">${esc(k.note)}</div><p class="mono" style="word-break:break-all">${esc(k.cle)}</p>`); return true; }, { bouton: 'Créer', width: '760px' });
}
async function evenements(z, recharger) {
  const [e, clients] = await Promise.all([api('/interop/etat'), api('/integrations/clients')]);
  z.innerHTML = `<div class="grid g4">${['en_file', 'livre', 'simule', 'echec'].map(s => kpi({ en_file: 'En file', livre: 'Livrées', simule: 'Simulées', echec: 'Échecs' }[s], Number(e.livraisons.find(x => x.k === s)?.n || 0), 'livraisons', s === 'echec' ? 'r' : 'b', voir('#io_evt'))).join('')}</div>${e.signature_entrante_exigee ? '' : '<div class="alert warn mt">Signature des dépôts entrants non exigée : définir IGM_SIGNING_SECRET avant toute mise en production.</div>'}
  <div class="flex wrap mt"><button class="btn pri ab">✚ Abonner un système</button><button class="btn liv">Livrer la file maintenant</button></div>
  <h3 class="mt">Abonnements</h3><div class="t">${tableau([['Client', a => esc(a.client)], ['URL', a => `<span class="mono small">${esc(a.url)}</span>`], ['Types', a => esc(a.types)], ['Secret', a => `<span class="mono small">${esc(a.secret_ref)}</span>`], ['', a => a.actif ? `<button class="btn sm" data-x="${a.id}">Désactiver</button>` : '<span class="pill mute">inactif</span>']], e.abonnements, { vide: 'Aucun abonnement : les événements restent consultables par tirage.', max: 220 })}</div>
  <h3 class="mt" id="io_evt" data-cible>Derniers événements publiés</h3>${tableau([['N°', x => x.id, 'num'], ['Date', x => dtt(x.cree_le)], ['Type', x => `<span class="mono">${esc(x.type)}</span>`], ['Objet', x => esc(x.objet_ref)], ['Province', x => esc(nomProv(x.province))], ['Classification', x => lib(x.classification)]], e.evenements, { max: 300 })}`;
  $('.t', z).onclick = ev => { const b = ev.target.closest('[data-x]'); if (b) agir(() => api('/interop/abonnements/' + b.dataset.x, undefined, 'DELETE'), 'Abonnement désactivé', recharger); };
  $('.liv', z).onclick = () => agir(() => api('/interop/livrer', {}), r => `Livrées ${r.livres} · simulées ${r.simules} · reportées ${r.reportes} · échecs ${r.echecs}`, recharger);
  $('.ab', z).onclick = () => formulaire('Nouvel abonnement', [{ k: 'client_id', l: 'Client', t: 'select', options: clients.filter(c => c.actif).map(c => [c.id, c.nom]) }, { k: 'url', l: 'URL de réception (HTTPS)' }, { k: 'types', l: 'Types d\'événements', v: '*', aide: '« * », « lastgate.* », « incident.signale », séparés par des virgules' }, { k: 'secret_ref', l: 'Variable d\'environnement du secret', v: 'IGM_WEBHOOK_SECRET' }], async x => { await api('/interop/abonnements', { ...x, client_id: +x.client_id }); recharger(); });
}
