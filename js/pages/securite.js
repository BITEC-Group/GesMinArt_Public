// Mon compte et sécurité : second facteur, canaux de notification ; pour les administrateurs, posture, revue des accès et export SIEM.
import { api } from '../api.js';
import { esc, $, dt, dtt, toast, modal } from '../ui.js';
import { ctx, can } from '../app.js';
import { kpi, tableau, clicLigne, entete, onglets, formulaire, agir, nomProv, lib, champ, lireChamps, telecharger, lien } from '../kit.js';

export async function render(v, arg) {
  v.innerHTML = entete('Mon compte & sécurité', 'Second facteur d\'authentification, notifications, revue des habilitations et journal pour le SOC.') + '<div class="card" id="z" data-cible></div>';
  const t = [['moi', 'Mon compte', moi]];
  if (can('admin', 3)) t.push(['pos', 'Posture', posture]);
  if (can('utilisateurs', 2)) t.push(['rev', 'Revue des accès', revues]);
  if (can('admin', 3) && can('audit')) t.push(['siem', 'Export SIEM', siem]);
  onglets($('#z'), t, arg);
}
async function moi(z, recharger) {
  const [m, c] = await Promise.all([api('/moi/mfa'), api('/moi/contact')]); const canaux = c.canaux.split(',');
  z.innerHTML = `<div class="grid g2"><div><h2>Second facteur</h2><p>${m.actif ? `<span class="pill ok">Actif</span> depuis le ${dt(m.active_le)}` : `<span class="pill ${m.obligatoire ? 'bad' : 'warn'}">Inactif</span> ${m.obligatoire ? 'obligatoire pour votre profil' : 'recommandé'}`}</p>${m.actif ? '<p class="small muted">Pour changer d\'appareil, demandez la réinitialisation à un administrateur.</p>' : '<button class="btn pri act">Activer le second facteur</button><div class="enr mt"></div>'}</div>
  <div><h2>Notifications</h2>${champ({ k: 'email', l: 'Courriel', t: 'email', v: c.email })}${champ({ k: 'telephone', l: 'Téléphone (+243…)', v: c.telephone })}${champ({ k: 'email_on', l: 'Recevoir les courriels', t: 'checkbox', v: canaux.includes('email') })}${champ({ k: 'sms_on', l: 'Recevoir un SMS pour les événements critiques', t: 'checkbox', v: canaux.includes('sms') })}<button class="btn enr2">Enregistrer</button><p class="small muted">L'envoi externe exige une passerelle configurée ; sans elle il est marqué « simulé ».</p></div></div>`;
  $('.enr2', z).onclick = () => { const x = lireChamps(z); agir(() => api('/moi/contact', { email: x.email, telephone: x.telephone, canaux: ['app', x.email_on && 'email', x.sms_on && 'sms'].filter(Boolean) }, 'PUT'), 'Préférences enregistrées'); };
  const a = $('.act', z); if (a) a.onclick = () => agir(() => api('/moi/mfa/initier', {}), null, r => { a.style.display = 'none'; const e = $('.enr', z); e.innerHTML = `<p>1. Dans une application d'authentification, scannez ce code ou saisissez la clé :</p><div class="qr" style="width:170px;height:170px;background:#fff;padding:8px"></div><p class="mono" style="word-break:break-all">${esc(r.secret)}</p><p>2. Saisissez le code à 6 chiffres affiché :</p><div class="row"><input class="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"><button class="btn pri conf auto">Confirmer</button></div>`;
    if (window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(r.uri); q.make(); $('.qr', e).innerHTML = q.createSvgTag({ scalable: true, margin: 0 }); }
    $('.conf', e).onclick = () => agir(() => api('/moi/mfa/confirmer', { code: $('.code', e).value }), 'Second facteur activé — reconnectez-vous', () => setTimeout(() => { sessionStorage.clear(); location.reload(); }, 1500)); });
}
async function posture(z, recharger) {
  const p = await api('/securite/posture');
  z.innerHTML = `<div class="grid g4">${kpi('Comptes sensibles avec 2ᵉ facteur', `${p.comptes_sensibles_avec_mfa} / ${p.comptes_sensibles}`, p.mfa_obligatoire ? 'obligatoire' : 'facultatif', p.comptes_sensibles_avec_mfa < p.comptes_sensibles ? 'r' : 'v2', lien('admin/users', can('utilisateurs')))}${kpi('Échecs de connexion (24 h)', p.echecs_connexion_24h, '', 'j', lien('admin/audit', can('audit')))}${kpi('Dernière revue des accès', p.derniere_revue?.reference || 'aucune', p.revue_en_retard ? 'à ouvrir' : 'à jour', p.revue_en_retard ? 'r' : 'v2', lien('securite/rev', can('utilisateurs', 2)))}${kpi('Secrets dédiés définis', `${Object.values(p.secrets).filter(Boolean).length} / 4`, 'session, données, signature, sauvegarde', 'b', lien('admin/env', can('admin', 3)))}</div>
  ${p.sans_mfa.length ? `<div class="alert warn mt">Comptes sensibles sans second facteur : ${p.sans_mfa.map(esc).join(', ')}</div>` : ''}<div class="alert bad mt"><b>Non couvert par l'application :</b><br>${p.non_couvert.map(esc).join('<br>')}</div>${can('admin', 4) ? `<button class="btn mt pol">${p.mfa_obligatoire ? 'Rendre le second facteur facultatif' : 'Rendre le second facteur obligatoire'}</button>` : ''}`;
  const b = $('.pol', z); if (b) b.onclick = () => formulaire('Politique d\'authentification', [{ k: 'motif', l: 'Motif', t: 'textarea' }], async x => { await api('/securite/politique', { mfa_obligatoire: !p.mfa_obligatoire, ...x }, 'PUT'); recharger(); });
}
async function revues(z, recharger) {
  const r = await api('/securite/revues');
  z.innerHTML = `${can('utilisateurs', 3) && !r.some(x => x.statut === 'ouverte') ? '<button class="btn pri nv">Ouvrir une revue</button>' : ''}<div class="mt t">${tableau([['Revue', x => `<span class="mono">${esc(x.reference)}</span>`], ['Ouverte', x => `${dtt(x.ouverte_le)} par ${esc(x.ouverte_par)}`], ['Échéance', x => dt(x.echeance)], ['Comptes', x => x.comptes, 'num'], ['Restants', x => x.restants, 'num'], ['Statut', x => `<span class="pill ${x.statut === 'close' ? 'ok' : 'warn'}">${esc(x.statut)}</span>`]], r, { clic: true })}</div>`;
  clicLigne($('.t', z), id => revue(id, recharger));
  const nv = $('.nv', z); if (nv) nv.onclick = () => agir(() => api('/securite/revues', {}), x => x.reference + ' ouverte', recharger);
}
async function revue(id, recharger) {
  const r = await api('/securite/revues/' + id); const ouverte = r.statut === 'ouverte';
  const m = modal(`Revue ${esc(r.reference)}`, `${tableau([['Compte', l => `<span class="mono">${esc(l.login)}</span>`], ['Profil', l => esc(l.profil || l.role)], ['Province', l => esc(nomProv(l.province))], ['Dernier accès', l => dtt(l.dernier_acces)], ['Décision', l => l.decision ? `<span class="pill ${l.decision === 'revoquer' ? 'bad' : 'ok'}">${esc(l.decision)}</span>` : ouverte && l.decidable ? `<button class="btn sm" data-m="${l.id}">Maintenir</button> <button class="btn sm" data-r="${l.id}">Révoquer</button>` : '—']], r.lignes)}${ouverte && can('utilisateurs', 3) ? '<button class="btn mt clo">Clore la revue</button>' : ''}`, { width: '860px' });
  const fait = () => { m.close(); recharger(); revue(id, recharger); };
  m.el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) agir(() => api(`/securite/revues/${r.id}/decider`, { ligne_id: +b.dataset.m, decision: 'maintenir' }), null, fait); if (b.dataset.r) formulaire('Révoquer le compte', [{ k: 'motif', l: 'Motif', t: 'textarea' }], async x => { await api(`/securite/revues/${r.id}/decider`, { ligne_id: +b.dataset.r, decision: 'revoquer', ...x }); fait(); }, { note: 'Le compte est désactivé et sa session coupée immédiatement.' }); if (b.classList.contains('clo')) agir(() => api(`/securite/revues/${r.id}/clore`, {}), 'Revue close', fait); });
}
async function siem(z) {
  z.innerHTML = `<p>Export du journal d'audit chaîné, par lots, pour un SIEM. En continu, utiliser l'API <span class="mono">/api/ext/v1/audit</span> avec le périmètre <span class="mono">siem.audit.lire</span>.</p><div class="row"><div><label>Format</label><select id="fm"><option value="cef">CEF</option><option value="ndjson">JSON par ligne</option></select></div><div><label>Depuis l'identifiant</label><input id="dp" type="number" value="0"></div><button class="btn pri auto go">⬇ Exporter (5 000 max.)</button></div>`;
  $('.go', z).onclick = () => agir(() => api(`/securite/siem?format=${$('#fm', z).value}&depuis_id=${+$('#dp', z).value}&limit=5000`), r => `${r.nombre} entrée(s) exportée(s), dernier identifiant ${r.dernier_id}`, r => telecharger(`gesminart-audit-${r.dernier_id}.${r.format === 'cef' ? 'cef' : 'ndjson'}`, r.lignes.join('\n')));
}
