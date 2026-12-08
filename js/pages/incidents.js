// Incidents sur les sites artisanaux : signalement, qualification, escalade, main courante et preuves.
import { api, qs } from '../api.js';
import { esc, $, pill, dt, dtt, modal } from '../ui.js';
import { ctx, can } from '../app.js';
import { tableau, clicLigne, entete, formulaire, agir, nomProv, lib, blocPieces } from '../kit.js';
import { hw } from '../hw.js';

const TYPES = ['accident', 'eboulement', 'inondation', 'violence', 'groupe_arme', 'travail_enfant', 'pollution', 'contrebande', 'exploitation_illegale', 'conflit_foncier', 'autre'];
const G = g => `<span class="pill ${g === 'critique' ? 'bad' : g === 'elevee' ? 'warn' : 'mute'}">${lib(g)}</span>`;
const S = s => `<span class="pill ${s === 'clos' ? 'mute' : s === 'signale' ? 'warn' : 'info'}">${lib(s)}</span>`;
export async function render(v) {
  v.innerHTML = entete('Incidents & sécurité des sites', 'Signalement terrain, main courante horodatée non modifiable et escalade vers la direction et l\'IGM. Les cas sensibles sont classés confidentiels.', can('incidents', 2) ? '<button class="btn pri" id="nv">✚ Signaler un incident</button>' : '') + '<div class="card"><div class="row"><div><label>Statut</label><select id="f"><option value="ouverts">Ouverts</option><option value="">Tous</option></select></div><div><label>Type</label><select id="ty"><option value="">Tous</option>' + TYPES.map(t => `<option value="${t}">${lib(t)}</option>`).join('') + '</select></div></div><div id="t" class="mt"></div></div>';
  const charger = async () => { const r = await api('/incidents' + qs({ ouverts: $('#f').value ? 1 : '', type: $('#ty').value, limit: 200 })); $('#t').innerHTML = tableau([['Gravité', i => G(i.gravite)], ['Incident', i => `<b>${lib(i.type)}</b> — ${esc(i.description)}<br><span class="mono muted">${esc(i.reference)}</span>${i.classification === 'confidentiel' ? ' <span class="pill bad">confidentiel</span>' : ''}`], ['Site', i => esc(i.site || '—')], ['Province', i => esc(nomProv(i.province))], ['Survenu', i => dt(i.survenu_le)], ['Victimes', i => i.victimes, 'num'], ['Statut', i => S(i.statut)]], r, { clic: true, vide: 'Aucun incident.' }); clicLigne($('#t'), id => fiche(id, charger)); };
  $('#f').onchange = charger; $('#ty').onchange = charger; await charger();
  if ($('#nv')) $('#nv').onclick = async () => { const s = (await api('/sites' + qs({ province: ctx.user.province, limit: 500 }))).rows; formulaire('Signaler un incident', [{ k: 'site_id', l: 'Site', t: 'select', options: s.map(x => [x.id, `${x.nom} (${x.code})`]) }, { k: 'type', l: 'Type', t: 'select', options: TYPES }, { k: 'gravite', l: 'Gravité', t: 'select', options: ['faible', 'moyenne', 'elevee', 'critique'], v: 'moyenne' }, { k: 'victimes', l: 'Victimes', t: 'number', v: 0 }, { k: 'description', l: 'Description des faits', t: 'textarea' }], async x => { const pos = await hw.gps().catch(() => null); await api('/incidents', { ...x, site_id: +x.site_id, ...(pos ? { lat: pos.lat, lon: pos.lon } : {}) }); charger(); }, { bouton: 'Signaler' }); };
}
async function fiche(id, recharger) {
  const i = await api('/incidents/' + id); const ouvert = i.statut !== 'clos';
  const m = modal(`Incident ${esc(i.reference)}`, `<div class="flex wrap">${G(i.gravite)} ${S(i.statut)} <span class="pill">${lib(i.classification)}</span></div><dl class="kv mt"><dt>Type</dt><dd>${lib(i.type)}</dd><dt>Site</dt><dd>${esc(i.site || '—')}</dd><dt>Survenu</dt><dd>${dtt(i.survenu_le)}</dd><dt>Victimes</dt><dd>${i.victimes}</dd><dt>Description</dt><dd>${esc(i.description)}</dd>${i.cloture_motif ? `<dt>Clôture</dt><dd>${esc(i.cloture_motif)}</dd>` : ''}</dl><h3 class="mt">Main courante ${i.integrite.ok ? '<span class="pill ok">intègre</span>' : '<span class="pill bad">altérée</span>'}</h3>${tableau([['Date', x => dtt(x.ts)], ['Auteur', x => esc(x.auteur)], ['Entrée', x => esc(x.entree)]], i.main_courante, { max: 220 })}<div class="pj mt"></div>
  <div class="flex wrap mt">${ouvert && can('incidents', 2) ? '<button class="btn pri" id="note">✚ Main courante</button>' : ''}${i.suites.filter(s => s !== 'clos' && can('incidents', 2)).map(s => `<button class="btn" data-s="${s}">${s === 'escalade' ? 'Escalader' : s === 'qualifie' ? 'Qualifier' : 'Intervention engagée'}</button>`).join('')}${i.suites.includes('clos') && can('incidents', 3) ? '<button class="btn" data-s="clos">Clôturer</button>' : ''}${can('alertes', 2) ? '<button class="btn" id="saisir">Saisir l\'IGM</button>' : ''}</div>`, { width: '820px' });
  agir(() => blocPieces($('.pj', m.el), 'incident', i.id, ouvert && can('incidents', 2)));
  const fait = () => { m.close(); recharger(); fiche(id, recharger); };
  m.el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'note') formulaire('Main courante', [{ k: 'entree', l: 'Entrée (non modifiable après enregistrement)', t: 'textarea' }], async x => { await api(`/incidents/${i.id}/journal`, x); fait(); });
    if (b.dataset.s) formulaire('Changer le statut : ' + lib(b.dataset.s), [{ k: 'motif', l: b.dataset.s === 'clos' ? 'Motif de clôture (15 caractères minimum)' : 'Commentaire', t: 'textarea' }], async x => { await api(`/incidents/${i.id}/statut`, { statut: b.dataset.s, ...x }); fait(); });
    if (b.id === 'saisir') formulaire('Saisir l\'Inspection générale des Mines', [{ k: 'motif', l: 'Motif (20 caractères minimum)', t: 'textarea' }], async x => { await api('/saisines', { objet_type: 'incident', objet_id: i.id, ...x }); fait(); }, { bouton: 'Transmettre' });
  });
}
