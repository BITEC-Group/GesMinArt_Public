// Sites à risque : liste priorisée par le score explicable (aide à la décision, jamais une sanction). Adresse : #/risques[/<niveau>].
import { api, qs } from '../api.js';
import { esc, $, dt } from '../ui.js';
import { ctx, can } from '../app.js';
import { kpi, tableau, entete, nomProv, provinces, options, lien } from '../kit.js';

const NIVEAUX = [['critique', 'Critique', 'r'], ['eleve', 'Élevé', 'j'], ['modere', 'Modéré', 'b'], ['faible', 'Faible', 'v2']];
const PIL = { critique: 'bad', eleve: 'warn', modere: 'info', faible: 'ok' };

export async function render(v, arg) {
  const niveau = NIVEAUX.some(n => n[0] === arg) ? arg : '';
  v.innerHTML = entete('Sites à risque', 'Score de 0 à 100 fait de facteurs observés et affichés. Il sert à prioriser les contrôles et l\'encadrement ; la décision reste humaine.')
    + `<div class="grid g4" id="tuiles"></div><div class="card mt" data-cible>${ctx.user.province ? '' : `<div class="row"><div><label for="pv">Province</label><select id="pv"><option value="">Toutes</option>${options(provinces())}</select></div></div>`}<div id="t" class="mt"></div></div>`;
  const charger = async () => {
    const r = await api('/risques/sites' + qs({ province: $('#pv')?.value, limit: 500 }));
    if (!$('#t')) return;
    $('#tuiles').innerHTML = NIVEAUX.map(([k, l, cls]) => kpi('Risque ' + l.toLowerCase(), r.rows.filter(s => s.niveau === k).length, k === niveau ? 'filtre actif' : 'sites', cls, lien('risques/' + k))).join('');
    const lignes = niveau ? r.rows.filter(s => s.niveau === niveau) : r.rows;
    $('#t').innerHTML = (niveau ? `<p class="small">Filtre : risque <b>${esc(NIVEAUX.find(n => n[0] === niveau)[1].toLowerCase())}</b> · <a href="#/risques">Voir tous les niveaux</a></p>` : '')
      + tableau([
        ['Site', s => `${can('carte') ? `<a href="#/carte/${s.id}"><b>${esc(s.nom)}</b></a>` : `<b>${esc(s.nom)}</b>`}<br><span class="mono muted">${esc(s.code)}</span>`],
        ['Province', s => esc(nomProv(s.province))],
        ['Score', s => `<span class="pill ${PIL[s.niveau]}">${s.score}</span>`, 'num'],
        ['Facteurs observés', s => `<span class="small">${s.facteurs.map(f => `${esc(f.libelle)} (+${f.points})`).join(' · ') || '—'}</span>`],
        ['Dernière inspection', s => dt(s.derniere_inspection)],
      ], lignes, { vide: 'Aucun site à ce niveau de risque.', max: 620 });
  };
  if ($('#pv')) $('#pv').onchange = charger;
  await charger();
}
