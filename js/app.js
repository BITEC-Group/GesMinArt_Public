// Coque de l'application web : connexion, navigation selon le PROFIL (accès gradués), routeur par hash, contexte partagé.
import { api, setToken, hasToken, getToken } from './api.js';
import { $, $$, esc, toast, modal, ico } from './ui.js';
import { RDC_VB, RDC_D } from './rdcmap.js';
import { hw } from './hw.js';
import { initPanneaux, appliquerPanneau, sansPanneau, pagePrete, ongletDemande } from './panneaux.js';

export const ctx = { user: null, meta: null };
// Niveau de permission du profil connecté : 0 aucun · 1 lecture · 2 écriture · 3 validation · 4 administration.
export const lvl = r => ctx.user?.perms?.[r] ?? 0;
export const can = (r, l = 1) => lvl(r) >= l;
const logo = (w = 78) => `<svg class="logo" style="width:${w}px;height:auto" viewBox="${RDC_VB}"><path d="${RDC_D}" fill="#007FFF" stroke="#F7D618" stroke-width="3" stroke-linejoin="round"/><polygon transform="translate(30,40) scale(1.1)" fill="#F7D618" stroke="#CE1021" stroke-width="2" points="50,6 61.8,37.6 95.5,38.8 69,59.6 78.2,92 50,73.5 21.8,92 31,59.6 4.5,38.8 38.2,37.6"/></svg>`;
$('#loginLogo').innerHTML = logo(78);

// Chaque page n'apparaît que si le profil possède au moins un des accès listés (res = [ressource, niveau minimal]).
const PAGES = [
  { id: 'pilotage', ic: 'dashboard', t: 'Salle de situation', g: 'Pilotage', acc: [['pilotage', 1]], live: ['incidents','lastgate','alertes','controle'], badgeNotif: false, m: () => import('./pages/pilotage.js') },
  { id: 'dashboard', ic: 'dashboard', t: 'Tableau de bord', g: 'Pilotage', acc: [['agregats', 1]], live: ['personnes','cartes','taxes','paiements','alertes','sites','controle','plaintes','verification'], m: () => import('./pages/dashboard.js') },
  { id: 'carte', ic: 'carte', t: 'Carte SIG', g: 'Pilotage', acc: [['carte', 1]], live: ['sites','titres'], m: () => import('./pages/carte.js') },
  { id: 'registre', ic: 'registre', t: 'Registre des acteurs', g: 'Identification', acc: [['personnes', 1]], live: ['personnes'], m: () => import('./pages/registre.js') },
  { id: 'enrolement', ic: 'enrolement', t: 'Enrôlement biométrique', g: 'Identification', acc: [['personnes', 2]], m: () => import('./pages/enrolement.js') },
  { id: 'identite', ic: 'identite', t: 'Vérifier une identité', g: 'Identification', acc: [['identite', 1]], m: () => import('./pages/identite.js') },
  { id: 'cartes', ic: 'cartes', t: 'Cartes & production', g: 'Identification', acc: [['cartes', 1]], live: ['cartes'], m: () => import('./pages/cartes.js') },
  { id: 'agrements', ic: 'agrements', t: 'Certificats d\'agrément', g: 'Identification', acc: [['agrements', 1]], m: () => import('./pages/agrements.js') },
  { id: 'cami', ic: 'cami', t: 'Vérification CAMI', g: 'Terrain', acc: [['cami', 1]], m: () => import('./pages/cami.js') },
  { id: 'conformite', ic: 'agrements', t: 'Conformité & traçabilité', g: 'Terrain', acc: [['conformite', 1], ['sanctions', 1], ['tracabilite', 1]], m: () => import('./pages/conformite.js') },
  { id: 'ceec', ic: 'agrements', t: 'Certification CEEC / E-TRACE', g: 'Terrain', acc: [['ceec', 1]], m: () => import('./pages/ceec.js') },
  { id: 'sites', ic: 'sites', t: 'Titres & sites — vérification', g: 'Terrain', acc: [['sites', 1], ['titres', 1], ['verification', 1]], m: () => import('./pages/sites.js'), badgeKey: 'a_valider' },
  { id: 'controle', ic: 'controle', t: 'Contrôle & inspection', g: 'Terrain', acc: [['controle', 1]], live: ['controle'], m: () => import('./pages/controle.js') },
  { id: 'missions', ic: 'rapports', t: 'Programme & missions', g: 'Terrain', acc: [['controle', 1]], live: ['controle'], m: () => import('./pages/missions.js') },
  { id: 'nonconformites', ic: 'alertes', t: 'Non-conformités & actions', g: 'Terrain', acc: [['controle', 1]], live: ['controle'], m: () => import('./pages/nonconformites.js') },
  { id: 'risques', ic: 'alertes', t: 'Sites à risque', g: 'Terrain', acc: [['controle', 1]], live: ['controle'], m: () => import('./pages/risques.js') },
  { id: 'incidents', ic: 'plaintes', t: 'Incidents & sécurité', g: 'Terrain', acc: [['incidents', 1]], live: ['incidents'], m: () => import('./pages/incidents.js') },
  { id: 'encadrement', ic: 'registre', t: 'Encadrement SAEMAPE', g: 'Terrain', acc: [['encadrement', 1]], live: ['encadrement'], m: () => import('./pages/encadrement.js') },
  { id: 'lastgate', ic: 'cami', t: 'LAST GATE — flux', g: 'Terrain', acc: [['lastgate', 1]], live: ['lastgate'], m: () => import('./pages/lastgate.js') },
  { id: 'collecte', ic: 'collecte', t: 'Collecte & production', g: 'Terrain', acc: [['collecte', 1]], live: ['collecte'], m: () => import('./pages/collecte.js') },
  { id: 'taxes', ic: 'taxes', t: 'Taxes & recettes', g: 'Recettes', acc: [['taxes', 1]], live: ['taxes','paiements'], m: () => import('./pages/taxes.js') },
  { id: 'repartition', ic: 'repartition', t: 'Coûts & partage des recettes', g: 'Recettes', acc: [['repartition', 1], ['couts', 1]], m: () => import('./pages/repartition.js') },
  { id: 'modele', ic: 'modele', t: 'Modèle économique', g: 'Recettes', acc: [['modele', 1]], m: () => import('./pages/modele.js') },
  { id: 'alertes', ic: 'alertes', t: 'Alertes & anomalies', g: 'Contrôle', acc: [['alertes', 1]], live: ['alertes'], m: () => import('./pages/alertes.js'), badgeKey: 'alertes_ouvertes' },
  { id: 'plaintes', ic: 'plaintes', t: 'Plaintes & recours', g: 'Contrôle', acc: [['plaintes', 1]], live: ['plaintes'], m: () => import('./pages/plaintes.js') },
  { id: 'rapports', ic: 'rapports', t: 'Rapports', g: 'Contrôle', acc: [['rapports', 1]], m: () => import('./pages/rapports.js') },
  { id: 'interop', ic: 'repartition', t: 'Interopérabilité SNI-IGM', g: 'Système', acc: [['integration', 1]], m: () => import('./pages/interop.js') },
  { id: 'securite', ic: 'identite', t: 'Mon compte & sécurité', g: 'Système', acc: [['agregats', 0]], m: () => import('./pages/securite.js') },
  { id: 'admin', ic: 'admin', t: 'Utilisateurs, profils & intégrations', g: 'Système', acc: [['admin', 1], ['audit', 1], ['utilisateurs', 1], ['integration', 3]], m: () => import('./pages/admin.js') },
  { id: 'pos', ic: 'pos', t: 'POS PayRus', g: 'Système', acc: [['personnes', 2], ['taxes', 2], ['collecte', 2], ['controle', 2], ['verification', 2]], m: () => import('./pages/pos.js') },
];
const allowed = p => p.acc.some(([r, l]) => can(r, l));
// Vrai si le profil peut ouvrir la page visée par une adresse « page/… » : aucune carte ne mène vers une page refusée.
export const peutOuvrir = h => { const p = PAGES.find(x => x.id === String(h).split('/')[0]); return !!p && allowed(p); };

function buildNav(badges) {
  let g = '', out = `<div class="head">${logo(44)}<div><b>GesMinArt</b><small>RDC · Mines artisanales</small></div></div><div class="ruban"></div>`;
  for (const p of PAGES) { if (!allowed(p)) continue; if (p.g !== g) { g = p.g; out += `<div class="grp">${g}</div>`; } const b = p.badgeKey && badges[p.badgeKey]; out += `<a class="item" data-p="${p.id}" href="#/${p.id}"><span class="ic">${ico(p.ic)}</span>${p.t}${b ? `<span class="badge">${b}</span>` : ''}</a>`; }
  out += `<div class="foot"><b>${esc(ctx.user.nom)}</b>${esc(ctx.user.profil || ctx.user.role)}${ctx.user.province ? ' · ' + esc(ctx.meta.provinces.find(p => p.code === ctx.user.province)?.nom || '') : ' · National'}<div style="margin-top:8px"><span class="lnk" id="majbtn" title="Recharger les données et vérifier les mises à jour de l'application">↻ Actualiser</span><span class="lnk" id="chpin">Mon PIN</span><span class="lnk" id="logout">Déconnexion</span></div></div>`;
  $('#nav').innerHTML = out; $('#logout').onclick = deconnexion;
  $('#majbtn').onclick = actualiser;
  $('#chpin').onclick = () => { const m = modal('Changer mon PIN', '<div class="f"><label>PIN actuel</label><input id="p0" type="password" inputmode="numeric"></div><div class="f"><label>Nouveau PIN (4 à 8 chiffres)</label><input id="p1" type="password" inputmode="numeric"></div><div class="f"><label>Confirmer</label><input id="p2" type="password" inputmode="numeric"></div><button class="btn pri" id="ok">Enregistrer</button>'); $('#ok', m.el).onclick = async () => { if ($('#p1', m.el).value !== $('#p2', m.el).value) return toast('Les deux PIN ne correspondent pas', 'bad'); try { await api('/moi/pin', { ancien: $('#p0', m.el).value, nouveau: $('#p1', m.el).value }); m.close(); toast('PIN modifié', 'ok'); } catch (e) { toast(e.message, 'bad'); } }; };
}
const deconnexion = () => { setToken(null); location.hash = ''; location.reload(); };
// ---- Changement d'utilisateur : la session en cours reste ouverte tant que le nouveau compte n'est pas authentifié. ----
function changerUtilisateur() {
  if ($('#formChanger')) return;
  const demo = envInfo.env === 'production' ? '' : `<p class="muted small" style="margin:14px 0 4px">Comptes de démonstration (PIN <b>1234</b>) :</p><div class="demo-users">${boutonsDemo()}</div>`;
  const m = modal('Changer d’utilisateur', `<p class="small muted">Connecté : <b>${esc(ctx.user.nom)}</b> — ${esc(ctx.user.profil || ctx.user.role)}. Fermez cette fenêtre pour rester sur ce compte.</p>
    <form id="formChanger" autocomplete="off"><div class="f"><label for="cl">Identifiant</label><input id="cl" required></div><div class="f"><label for="cp">Code PIN</label><input id="cp" type="password" required inputmode="numeric"></div>
    <div class="f" id="cotpf" style="display:none"><label for="cotp">Code à usage unique (second facteur)</label><input id="cotp" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div>
    <button class="btn pri" style="width:100%;justify-content:center">Se connecter</button><div id="cerr" class="alert bad" role="alert" style="display:none;margin:12px 0 0"></div></form>${demo}`, { width: '480px' });
  const f = $('#formChanger', m.el); $('#cl', f).focus();
  m.el.addEventListener('click', e => { const b = e.target.closest('.demo-users button'); if (b) { $('#cl', f).value = b.dataset.l; $('#cp', f).value = '1234'; $('#cotp', f).value = ''; f.requestSubmit(); } });
  f.onsubmit = async e => {
    e.preventDefault(); const otp = $('#cotp', f).value.trim();
    // fetch direct : api() fermerait la session en cours sur un PIN erroné (réponse 401).
    try {
      const rep = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: $('#cl', f).value, pin: $('#cp', f).value, ...(otp ? { otp } : {}) }) });
      const r = await rep.json().catch(() => ({}));
      if (!rep.ok) { if (/^otp_/.test(r.regle || '')) { $('#cotpf', f).style.display = 'block'; $('#cotp', f).focus(); } throw new Error(r.erreur || 'Erreur ' + rep.status); }
      setToken(r.token); history.replaceState(null, '', location.pathname + location.search);   // le nouveau profil ouvre sa page d'accueil
      if (!r.mfa_enrolement_requis) return location.reload();
      es?.close(); clearInterval(window.idmCloche); ctx.user = null; document.body.classList.remove('auth'); m.close(); await enrolerMfa();
    } catch (x) { const el = $('#cerr', f); el.style.display = 'block'; el.textContent = x.message; }
  };
}
let versionChargee = null;
// Bouton « Actualiser » : recharge les données de la page et du menu ; si une nouvelle version de l'application est publiée, vide les caches et recharge.
async function actualiser() {
  const b = $('#majbtn'); if (b) b.textContent = '↻ Actualisation…';
  try {
    const s = await fetch('/api/sante', { cache: 'no-store' }).then(r => r.json()).catch(() => null);
    if (s && s.version && versionChargee && s.version !== versionChargee) {
      toast('Nouvelle version ' + s.version + ' : mise à jour…', 'ok');
      try { for (const k of await caches.keys()) await caches.delete(k); (await navigator.serviceWorker?.getRegistrations?.() || []).forEach(r => r.unregister()); } catch {}
      return setTimeout(() => location.reload(), 600);
    }
    const st = await api('/stats').catch(() => ({ kpi: {} })); buildNav(st.kpi); await route(); toast('Données actualisées', 'ok');
  } catch (e) { toast(e.message, 'bad'); } finally { const b2 = $('#majbtn'); if (b2) b2.textContent = '↻ Actualiser'; }
}
let current = null, rendu = '';
// Adresse de la page sans le panneau demandé (« ~… ») : deux adresses égales désignent la même page affichée.
const adresse = () => sansPanneau(location.hash).replace(/^#\/?/, '').replace(/\/$/, '') || accueil();
async function route() {
  if (!ctx.user) return; rendu = adresse(); const id = rendu.split('/')[0].split('?')[0];
  const p = PAGES.find(x => x.id === id && allowed(x)) || PAGES.find(allowed); if (!p) return $('#view').innerHTML = '<div class="alert warn">Aucun module n\'est activé pour ce profil.</div>';
  $$('#nav a.item').forEach(a => a.classList.toggle('on', a.dataset.p === p.id)); $('#crumb').textContent = 'GesMinArt › ' + p.t;
  const view = $('#view'); view.onclick = view.onkeydown = null; view.innerHTML = '<p class="muted">Chargement…</p>'; const token = current = {}; pagePrete(false);
  try { const mod = await p.m(); if (current !== token) return; view.innerHTML = ''; await mod.render(view, sansPanneau(location.hash).split('/').slice(2).join('/') || ongletDemande()); if (aViser && current === token) { aViser = false; setTimeout(() => viser(view.querySelector('[data-cible]')), 350); } } catch (e) { console.error(e); view.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
  if (current === token) pagePrete(true);
}
export const go = h => { if (location.hash === '#/' + h) route(); else location.hash = '#/' + h; };
// ---- Cartes cliquables : data-go (autre page ou vue filtrée) et data-voir (section de la page). Souris et clavier (Entrée / Espace). ----
let aViser = false;
function viser(el) { if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
const CIBLE = '[data-go],[data-voir]';
function suivre(el) { if (el.dataset.go) { aViser = el.dataset.go.includes('/'); go(el.dataset.go); } else viser($(el.dataset.voir)); }
// Un lien, bouton, champ, ligne de tableau ou carte géographique placé dans une carte garde son propre comportement.
$('#view').addEventListener('click', e => { const el = e.target.closest(CIBLE + ',a,button,input,select,textarea,label,summary,tr[data-id],tr[data-site],.leaflet-container'); if (el?.matches(CIBLE)) suivre(el); });
$('#view').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches(CIBLE)) { e.preventDefault(); suivre(e.target); } });
const accueil = () => ['ministere', 'saemape_dg'].includes(ctx.user?.role) ? 'pilotage' : 'dashboard';
// ---- Notifications ----
async function majCloche() { const b = $('#cloche'); if (!b) return; try { const n = await api('/notifications?limit=1'); b.innerHTML = 'Notifications' + (n.non_lues ? ` <span class="compteur">${n.non_lues > 99 ? '99+' : n.non_lues}</span>` : ''); } catch {} }
async function ouvrirNotifications() {
  const n = await api('/notifications?limit=60'); const cible = { inspection: 'controle', mission: 'missions', ordre_mission: 'missions', instruction: 'missions', action: 'nonconformites', incident: 'incidents', passage: 'lastgate', rapprochement: 'lastgate', alerte: 'alertes', saisine: 'interop', plainte: 'plaintes', rapport: 'rapports' };
  const m = modal('Notifications', (n.non_lues ? '<button class="btn sm" id="tl">Tout marquer comme lu</button>' : '') + (n.rows.map(x => `<div class="notif ${x.lu_le ? '' : 'neuve'}"><span class="pill ${x.niveau === 'critique' ? 'bad' : x.niveau === 'alerte' ? 'warn' : 'info'}">${esc(x.niveau)}</span> <b>${esc(x.titre)}</b><br><span class="small">${esc(x.message)}</span><br><span class="small muted">${new Date(x.ts).toLocaleString('fr-FR')}${cible[x.objet_type] ? ` · <a href="#/${cible[x.objet_type]}" data-n="${x.id}">Ouvrir</a>` : ''}</span></div>`).join('') || '<p class="muted">Aucune notification.</p>'), { width: '680px' });
  m.el.onclick = async e => { if (e.target.id === 'tl') { await api('/notifications/lire', { toutes: true }); m.close(); majCloche(); } const a = e.target.closest('[data-n]'); if (a) { await api('/notifications/lire', { ids: [+a.dataset.n] }); m.close(); majCloche(); } };
}
// ---- Second facteur obligatoire non encore activé ----
async function enrolerMfa() {
  const m = modal('Activez votre second facteur', '<p>Votre profil l\'exige. Ouvrez une application d\'authentification.</p><div id="mq" style="width:170px;height:170px;background:#fff;padding:8px"></div><p class="mono" id="ms" style="word-break:break-all"></p><div class="f"><label>Code à 6 chiffres</label><input id="mc" inputmode="numeric" maxlength="6"></div><button class="btn pri" id="mok">Activer</button>');
  const r = await api('/moi/mfa/initier', {}); $('#ms', m.el).textContent = r.secret; if (window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(r.uri); q.make(); $('#mq', m.el).innerHTML = q.createSvgTag({ scalable: true, margin: 0 }); }
  $('#mok', m.el).onclick = async () => { try { await api('/moi/mfa/confirmer', { code: $('#mc', m.el).value }); setToken(null); toast('Second facteur activé : reconnectez-vous.', 'ok'); setTimeout(() => location.reload(), 1800); } catch (e) { toast(e.message, 'bad'); } };
}
// ---- Temps réel (SSE) : les autorités voient les mises à jour sans recharger ----
let es = null, nbLive = 0, tRefresh = null;
export const evenements = [];
function pageCourante() { const id = (sansPanneau(location.hash).replace(/^#\/?/, '').split('/')[0].split('?')[0]) || 'dashboard'; return PAGES.find(p => p.id === id); }
function rafraichir(evt) {
  const p = pageCourante(); if (!p || !p.live || !p.live.includes(evt.resource)) return;
  clearTimeout(tRefresh); tRefresh = setTimeout(() => {
    const occupe = document.querySelector('.modal-bg') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '') && $('#view').contains(document.activeElement);
    if (occupe) { if (!$('#maj-banner')) $('#view').insertAdjacentHTML('afterbegin', '<div id="maj-banner" class="alert" style="cursor:pointer">Nouvelles données reçues en temps réel — cliquez pour actualiser cette page.</div>'); $('#maj-banner').onclick = () => route(); }
    else route();
  }, 1200);
}
function ouvrirFlux() {
  if (es) es.close(); const st = $('#livestatus');
  es = new EventSource('/api/temps-reel?token=' + encodeURIComponent(getToken()));
  es.addEventListener('pret', () => { st.innerHTML = '<i class="dot"></i> Temps réel'; });
  es.addEventListener('maj', e => { const evt = JSON.parse(e.data); evenements.unshift(evt); if (evenements.length > 30) evenements.pop(); nbLive++; st.innerHTML = '<i class="dot"></i> Temps réel · ' + nbLive; st.title = evt.libelle + ' — ' + evt.par; if (evt.type === 'notification') majCloche(); rafraichir(evt); window.dispatchEvent(new CustomEvent('idm-live', { detail: evt })); });
  es.onerror = () => { st.innerHTML = '<i class="dot off"></i> Reconnexion…'; };
}
// Ouvrir ou fermer un panneau ne reconstruit pas la page : la saisie en cours est conservée.
window.addEventListener('hashchange', () => { if (ctx.user && adresse() === rendu) appliquerPanneau(); else route(); });
initPanneaux($('#view'));

async function start() {
  const [me, meta] = await Promise.all([api('/me'), api('/meta')]); ctx.user = me; ctx.meta = meta;
  fetch('/api/sante').then(r => r.json()).then(x => { versionChargee = x.version; }).catch(() => {});
  const st = await api('/stats').catch(() => ({ kpi: {} })); buildNav(st.kpi);
  document.body.classList.add('auth'); route(); ouvrirFlux();
  const b = $('#cloche'); if (b) b.onclick = () => ouvrirNotifications().catch(e => toast(e.message, 'bad')); majCloche(); clearInterval(window.idmCloche); window.idmCloche = setInterval(majCloche, 60000);
}
// ---- Environnement (démonstration / test / production) : bandeau, pastille, comptes de démonstration ----
export const envInfo = { env: 'demo', libelle: '' };
function majEnv(e) {
  envInfo.env = e.env; envInfo.libelle = e.libelle; document.body.dataset.env = e.env;
  const b = $('#envbar'); b.style.display = e.bandeau ? 'block' : 'none'; b.style.background = e.couleur; b.textContent = e.bandeau;
  const pastille = '<span class="envpill" style="background:' + esc(e.couleur) + '">' + esc(e.libelle) + '</span>'; $('#envpill').innerHTML = pastille; $('#loginEnv').innerHTML = pastille;
  const prod = e.env === 'production'; $('#demoUsers').style.display = prod ? 'none' : ''; document.querySelectorAll('#loginForm .muted').forEach(p => { p.style.display = prod ? 'none' : ''; });
  if (prod) { if ($('#lg').value === 'admin') $('#lg').value = ''; if ($('#pn').value === '1234') $('#pn').value = ''; }
}
async function chargerEnv() { try { majEnv(await fetch('/api/environnement', { cache: 'no-store' }).then(r => r.json())); } catch {} }
window.addEventListener('idm-env', () => { chargerEnv(); toast("L'environnement du serveur a changé — rechargement…", 'ok'); setTimeout(() => location.reload(), 1500); });
chargerEnv();
// Console de bureau (Electron) : bascule entre profils de serveur (local de démonstration, test, production).
if (window.idmDesktop) {
  const bt = document.createElement('button'); bt.className = 'btn sm'; bt.textContent = '⇄ Serveur'; bt.title = 'Changer de serveur / d\'environnement (console de bureau)';
  $('#themeBtn').before(bt);
  bt.onclick = async () => { const d = await window.idmDesktop.profils(); const m = modal('Serveur de la console de bureau', '<p class="small muted">Chaque profil est un serveur distinct : les sessions et les données ne sont jamais mélangées entre environnements.</p>' + d.profils.map(p => '<div class="flex mt"><div class="sp"><b>' + esc(p.nom) + '</b><br><span class="small muted">' + esc(p.env || '') + ' · ' + esc(p.url || 'serveur embarqué') + '</span></div>' + (p.nom === d.actif ? '<span class="pill ok">actif</span>' : '<button class="btn sm pri" data-n="' + esc(p.nom) + '">Basculer</button>') + '</div>').join('')); m.el.onclick = async e => { const b = e.target.closest('[data-n]'); if (b) { if (!confirm('Se déconnecter et ouvrir le serveur « ' + b.dataset.n + ' » ?')) return; try { sessionStorage.clear(); } catch {} await window.idmDesktop.changer(b.dataset.n); } }; };
}
const net = () => { $('#netstatus').innerHTML = navigator.onLine ? '<i class="dot"></i> En ligne' : '<i class="dot off"></i> Hors ligne'; };
window.addEventListener('online', net); window.addEventListener('offline', net); net();
hw.info().then(i => { if (i.pos) $('#netstatus').insertAdjacentHTML('afterbegin', `<span class="pill info">POS PayRus · ${esc(i.modele)}</span> `); });
$('#themeBtn').onclick = () => { const d = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = d; try { localStorage.setItem('idm_theme', d); } catch {} };
try { const t = localStorage.getItem('idm_theme'); if (t) document.documentElement.dataset.theme = t; } catch {}

const DEMO = [['admin', 'Admin', 'Tout'], ['province', 'Division des Mines', 'Lualaba', 'prov.lualaba'], ['agent1', 'Agent de terrain', 'Kolwezi'], ['perc1', 'Percepteur', 'Régie Kolwezi'], ['cami1', 'CAMI', 'Titres & vérification'], ['fin1', 'Finances', 'Clés de partage'], ['bitec1', 'BITEC technique', 'Sans données perso.'], ['itie1', 'Observateur ITIE', 'Agrégats'], ['igm', 'IGM', 'Contrôle'], ['insp1', 'Inspecteur', 'Haut-Katanga'], ['sg.mines', 'Ministère des Mines', 'Pilotage'], ['dg.saemape', 'SAEMAPE — DG', 'Encadrement']];
const boutonsDemo = () => DEMO.map(d => `<button type="button" data-l="${d[3] || d[0]}"><b>${d[1]}</b>${d[2]}</button>`).join('');
$('#demoUsers').innerHTML = boutonsDemo();
$('#btnChanger').onclick = changerUtilisateur; $('#btnSortir').onclick = deconnexion;
$('#demoUsers').onclick = e => { const b = e.target.closest('button'); if (b) { $('#lg').value = b.dataset.l; $('#pn').value = '1234'; $('#loginForm').requestSubmit(); } };
$('#loginForm').onsubmit = async e => { e.preventDefault(); try { const otp = $('#otp').value.trim(); const r = await api('/login', { login: $('#lg').value, pin: $('#pn').value, ...(otp ? { otp } : {}) }); setToken(r.token); $('#otp').value = ''; $('#otpf').style.display = 'none'; if (r.mfa_enrolement_requis) return await enrolerMfa(); location.hash = '#/' + (['ministere', 'saemape_dg'].includes(r.user.role) ? 'pilotage' : 'dashboard'); await start(); } catch (x) { if (/^otp_/.test(x.data?.regle || '')) { $('#otpf').style.display = 'block'; $('#otp').focus(); } const el = $('#lerr'); el.style.display = 'block'; el.textContent = x.message; } };
if (hasToken()) start().catch(() => { setToken(null); });
export { toast };
