// Salle de situation et pilotage : Ministère, direction générale du SAEMAPE, Division provinciale (périmètre appliqué par le serveur).
import { api } from '../api.js';
import { esc, $, pill, fmt, usd, dt, dtt, bars, line, monthLabel } from '../ui.js';
import { ctx, go, can, peutOuvrir } from '../app.js';
import { kpi, pct, tableau, entete, lib, nomProv, lien } from '../kit.js';

const SERIE = { lots: 'collecte', recettes: 'taxes', inspections: 'controle', nc: 'nonconformites', incidents: 'incidents' };
export async function render(v) {
  const [s, sit] = await Promise.all([api('/pilotage/synthese'), api('/pilotage/situation')]); const b = s.blocs;
  // Première destination autorisée : à défaut de la page métier, la vue agrégée que le profil peut ouvrir.
  const vers = (...choix) => choix.map(([route, ok]) => lien(route, ok)).find(Boolean) || '';
  const tuiles = [
    kpi('Acteurs enregistrés', b.registre.acteurs, `${fmt(b.registre.identites_verifiees)} vérifiés · ${fmt(b.registre.a_valider)} à valider`, 'b', vers(['registre', can('personnes')], ['dashboard', can('agregats')])),
    kpi('Sites artisanaux', b.registre.sites, `${fmt(b.registre.sites_legaux)} au statut légal · ${fmt(b.registre.cooperatives)} coopératives`, 'j', vers(['sites', can('sites')], ['carte', can('carte')])),
    b.recettes && kpi('Recettes réglées', usd(b.recettes.reglees_usd), `recouvrement ${pct(b.recettes.taux_recouvrement_pct)}`, 'v2', lien('taxes', can('taxes'))),
    b.controle && kpi('Couverture du contrôle (12 mois)', pct(b.controle.couverture_controle_pct), `${fmt(b.controle.sites_inspectes_12m)} / ${fmt(b.controle.sites_actifs)} sites actifs`, 'b', lien('risques')),
    b.controle && kpi('Exécution du programme', pct(b.controle.taux_execution_programme_pct), `${b.controle.programmees_terminees} / ${b.controle.programmees} missions`, 'j', lien('missions/programmes')),
    b.controle && kpi('Conformité des inspections', pct(b.controle.taux_conformite_pct), `${fmt(b.controle.inspections)} inspections`, 'v2', lien('controle')),
    b.non_conformites && kpi('Non-conformités ouvertes', b.non_conformites.ouvertes, `${b.non_conformites.echues} échues · actions exécutées ${pct(b.non_conformites.taux_execution_pct)}`, 'r', lien('nonconformites')),
    b.alertes && kpi('Alertes ouvertes', b.alertes.ouvertes, `${b.alertes.hautes} hautes · ${b.alertes.hors_delai} hors délai`, 'r', lien('alertes')),
    b.incidents && kpi('Incidents ouverts', b.incidents.ouverts, `${b.incidents.critiques} critiques · ${b.incidents.victimes_12m} victimes (12 mois)`, 'r', lien('incidents')),
    b.lastgate && kpi('Cargaisons bloquées', b.lastgate.bloques, `${b.lastgate.passages} passages contrôlés${b.lastgate.ecarts_douaniers !== null ? ' · ' + b.lastgate.ecarts_douaniers + ' écarts douaniers' : ''}`, 'r', lien('lastgate/pas/bloque')),
    b.encadrement && kpi('Coopératives accompagnées', pct(b.encadrement.couverture_pct), `${fmt(b.encadrement.participants)} participants dont ${fmt(b.encadrement.femmes)} femmes`, 'v2', lien('encadrement/coop')),
    b.risques && kpi('Sites à risque critique', b.risques.sites_critiques, `${b.risques.sites_eleves} à risque élevé`, 'r', lien('risques/critique')),
  ].filter(Boolean);
  const nature = { incident: 'Incident', blocage: 'Blocage', alerte: 'Alerte', mission: 'Mission urgente' }, cible = { incident: 'incidents', blocage: 'lastgate', alerte: 'alertes', mission: 'missions' };
  v.innerHTML = entete('Salle de situation', `Périmètre : <b>${esc(s.perimetre === 'National' ? 'National' : nomProv(s.perimetre))}</b> · actualisé ${dtt(s.genere_le)}. Les indicateurs sont limités à ce que votre profil autorise.`, '<button class="btn" id="mur">⛶ Mode mural</button><button class="btn" id="imp">Imprimer</button>')
    + `<div class="grid g4">${tuiles.join('')}</div>
    <div class="grid g-main mt"><div class="card"><h2>À décider maintenant <small>${sit.elements.length} élément(s)</small></h2>${tableau([['Urgence', e => `<span class="pill ${e.urgence >= 3 ? 'bad' : 'warn'}">${e.urgence >= 3 ? 'Immédiate' : 'Élevée'}</span>`], ['Nature', e => peutOuvrir(cible[e.nature]) ? `<a href="#/${cible[e.nature]}">${nature[e.nature]}</a>` : nature[e.nature]], ['Objet', e => `${esc(e.titre)}<br><span class="mono muted">${esc(e.ref)}</span>`], ['Province', e => esc(nomProv(e.province))], ['Date', e => dt(e.date)]], sit.elements, { vide: 'Aucun élément urgent.', max: 380 })}</div>
    <div class="card"${b.risques ? lien('risques') : ''}><h2>Sites prioritaires <small>score explicable</small></h2>${b.risques ? tableau([['Site', r => `${can('carte') ? `<a href="#/carte/${r.id}">${esc(r.nom)}</a>` : esc(r.nom)}<br><span class="small muted">${esc(r.facteurs.slice(0, 3).map(f => f.libelle).join(' · '))}</span>`], ['Score', r => `<span class="pill ${r.niveau === 'critique' ? 'bad' : r.niveau === 'eleve' ? 'warn' : 'info'}">${r.score}</span>`, 'num']], b.risques.top, { max: 380 }) : '<p class="muted">Non disponible pour ce profil.</p>'}</div></div>
    <div class="grid g2 mt">${s.tendances.series.map(t => `<div class="card"${lien(SERIE[t.cle])}><h2>${esc(t.libelle)} <small>12 mois</small></h2>${line(s.tendances.mois.map((m, i) => ({ k: monthLabel(m).split(' ')[0], v: t.valeurs[i] })))}<div class="small muted">${t.projection ? 'Projection linéaire indicative sur 3 mois : ' + t.projection.map(x => fmt(x)).join(' · ') : 'Données insuffisantes pour une projection.'}</div></div>`).join('')}</div>
    <div class="grid g2 mt">${b.risques?.provinces ? `<div class="card"${lien('risques')}><h2>Risque par province</h2>${tableau([['Province', p => esc(p.nom)], ['Critiques', p => p.critiques, 'num'], ['Élevés', p => p.eleves, 'num'], ['Score moyen', p => fmt(p.score_moyen, 1), 'num'], ['Couverture', p => pct(p.couverture_controle_pct), 'num']], b.risques.provinces, { max: 320 })}</div>` : ''}
    ${b.lastgate ? `<div class="card"${lien('lastgate/flux')}><h2>Flux par corridor</h2>${bars(b.lastgate.par_corridor.map(x => ({ k: x.k.slice(0, 24), v: Number(x.n), c: Number(x.blocages) ? '#CE1021' : undefined })), { horizontal: true })}<div class="small muted">Nombre de passages ; en rouge, les corridors comptant au moins un blocage.</div></div>` : ''}</div>`;
  $('#imp').onclick = () => window.print();
  $('#mur').onclick = () => { if (document.fullscreenElement) return document.exitFullscreen(); document.documentElement.requestFullscreen?.().catch(() => {}); };
}
