// Petits composants partagés par les pages de pilotage et de contrôle : indicateurs, tableaux, onglets, formulaires, pièces jointes.
import { api } from './api.js';
import { esc, $, $$, fmt, toast, modal, pill } from './ui.js';
import { ctx, peutOuvrir } from './app.js';

export const lib = s => esc(String(s ?? '—').replace(/_/g, ' '));
// Attributs d'une carte cliquable : posés seulement si le profil peut ouvrir la page visée (et détient le droit complémentaire « ok »).
export const lien = (route, ok = true) => route && ok && peutOuvrir(route) ? ` data-go="${esc(route)}" role="link" tabindex="0" title="Ouvrir le détail"` : '';
export const voir = selecteur => ` data-voir="${esc(selecteur)}" role="button" tabindex="0" title="Afficher le détail"`;
export const kpi = (libelle, valeur, sous = '', cls = 'b', attrs = '') => `<div class="card kpi ${cls}"${attrs}><div class="v">${valeur === null || valeur === undefined ? '—' : typeof valeur === 'number' ? fmt(valeur, Number.isInteger(valeur) ? 0 : 1) : valeur}</div><div class="l">${esc(libelle)}</div>${sous ? `<div class="s">${esc(sous)}</div>` : ''}</div>`;
export const pct = v => v === null || v === undefined ? '—' : fmt(v, 1) + ' %';
// colonnes : [titre, ligne => html, classe]
export const tableau = (colonnes, lignes, { vide = 'Aucun élément.', cle = 'id', clic = false, max = 520 } = {}) => `<div class="scroll" style="max-height:${max}px"><table class="tbl"><thead><tr>${colonnes.map(c => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${lignes.map(r => `<tr${clic ? ` class="click" data-id="${esc(r[cle])}"` : ''}>${colonnes.map(c => `<td class="${c[2] || ''}">${c[1](r) ?? ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${colonnes.length}" class="muted">${esc(vide)}</td></tr>`}</tbody></table></div>`;
export const clicLigne = (zone, fn) => { zone.onclick = e => { if (e.target.closest('button,a,input,select')) return; const tr = e.target.closest('tr[data-id]'); if (tr) fn(tr.dataset.id); }; };
export function entete(titre, texte, actions = '') { return `<div class="pagehead"><div><h1>${titre}</h1><p>${texte}</p></div><span class="sp"></span>${actions}</div>`; }
// Onglets : [[id, libellé, async rendu(zone)]]
export function onglets(zone, liste, defaut) {
  zone.innerHTML = `<div class="tabs">${liste.map(t => `<button data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div class="onglet"></div>`;
  const corps = $('.onglet', zone); let courant = null;
  const ouvrir = async id => { const t = liste.find(x => x[0] === id) || liste[0]; const jeton = courant = {}; $$('.tabs button', zone).forEach(b => b.classList.toggle('on', b.dataset.t === t[0])); corps.innerHTML = '<p class="muted">Chargement…</p>'; const z = document.createElement('div'); try { await t[2](z, () => ouvrir(t[0])); if (courant !== jeton) return; corps.innerHTML = ''; corps.append(z); } catch (e) { corps.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; } };
  $('.tabs', zone).onclick = e => { const b = e.target.closest('button'); if (b) ouvrir(b.dataset.t); };
  ouvrir(defaut || liste[0][0]); return ouvrir;
}
export const provinces = () => ctx.meta.provinces.map(p => [p.code, p.nom]);
export const nomProv = c => ctx.meta.provinces.find(p => p.code === c)?.nom || c || 'National';
export const options = (liste, v) => liste.map(o => { const [val, l] = Array.isArray(o) ? o : [o, String(o).replace(/_/g, ' ')]; return `<option value="${esc(val)}" ${String(val) === String(v ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
export const champ = c => {
  const a = `data-k="${c.k}"`, v = c.v ?? '';
  const x = c.t === 'select' ? `<select ${a}>${c.vide !== undefined ? `<option value="">${esc(c.vide)}</option>` : ''}${options(c.options, v)}</select>`
    : c.t === 'multi' ? `<select ${a} multiple size="${c.size || 6}">${options(c.options, null)}</select><div class="small muted">Ctrl (ou ⌘) + clic pour choisir plusieurs éléments, dans l'ordre de la liste.</div>`
    : c.t === 'textarea' ? `<textarea ${a} rows="${c.rows || 3}">${esc(v)}</textarea>`
    : c.t === 'checkbox' ? `<label class="chk"><input type="checkbox" ${a} ${v ? 'checked' : ''}> ${esc(c.l)}</label>`
    : `<input ${a} type="${c.t || 'text'}" value="${esc(v)}" ${c.step ? `step="${c.step}"` : ''}>`;
  return `<div class="f">${c.t === 'checkbox' ? '' : `<label>${esc(c.l)}</label>`}${x}${c.aide ? `<div class="small muted">${esc(c.aide)}</div>` : ''}</div>`;
};
export const lireChamps = zone => Object.fromEntries($$('[data-k]', zone).map(el => [el.dataset.k, el.type === 'checkbox' ? el.checked : el.multiple ? [...el.selectedOptions].map(o => o.value) : el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value.trim()]));
// Formulaire en fenêtre : envoyer(valeurs) ; la fenêtre reste ouverte en cas de refus et affiche le motif.
export function formulaire(titre, champs, envoyer, { bouton = 'Enregistrer', note = '', width = '640px' } = {}) {
  const m = modal(titre, `${note ? `<p class="small muted">${note}</p>` : ''}${champs.map(champ).join('')}<div class="alert bad ko" style="display:none"></div><button class="btn pri ok">${bouton}</button>`, { width });
  $('.ok', m.el).onclick = async ev => { ev.target.disabled = true; const ko = $('.ko', m.el); ko.style.display = 'none'; try { if (await envoyer(lireChamps(m.el), m) !== false) m.close(); } catch (e) { ko.textContent = e.message; ko.style.display = 'block'; } finally { ev.target.disabled = false; } };
  return m;
}
export async function agir(fn, message, apres) { try { const r = await fn(); if (message) toast(typeof message === 'function' ? message(r) : message, 'ok'); if (apres) await apres(r); return r; } catch (e) { toast(e.message, 'bad'); } }

// ── Pièces jointes (preuves) ──
export const lireFichier = f => new Promise((ok, ko) => {
  if (f.type.startsWith('image/')) { const img = new Image(); img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok({ contenu: c.toDataURL('image/jpeg', .82), nom: f.name }); }; img.onerror = () => ko(new Error('Image illisible')); img.src = URL.createObjectURL(f); return; }
  if (f.size > 4 * 1048576) return ko(new Error('Fichier trop volumineux (4 Mo maximum).'));
  const r = new FileReader(); r.onload = () => ok({ contenu: r.result, nom: f.name }); r.onerror = () => ko(new Error('Lecture impossible')); r.readAsDataURL(f);
});
export async function blocPieces(zone, objet_type, objet_id, ecriture) {
  const liste = await api(`/pieces?objet_type=${objet_type}&objet_id=${objet_id}`);
  zone.innerHTML = `<h3>Preuves (${liste.length})</h3>${tableau([['Référence', p => `<span class="mono">${esc(p.reference)}</span>`], ['Type', p => esc(p.type)], ['Déposée par', p => esc(p.depose_par)], ['Empreinte', p => `<span class="mono muted">${esc(p.empreinte.slice(0, 16))}…</span>`], ['', p => `<button class="btn sm" data-v="${p.id}">Ouvrir</button> <button class="btn sm" data-c="${p.id}">Chaîne</button>${p.scelle ? ' <span class="pill info">scellée</span>' : ecriture ? ` <button class="btn sm" data-s="${p.id}">Sceller</button>` : ''}`]], liste, { vide: 'Aucune preuve jointe.', max: 220 })}${ecriture ? '<div class="flex mt"><input type="file" class="fp" accept="image/*,video/mp4,video/webm,application/pdf,audio/*" capture="environment"><span class="small muted">Photo, vidéo, audio ou PDF (4 Mo max.)</span></div>' : ''}`;
  const recharger = () => blocPieces(zone, objet_type, objet_id, ecriture);
  const f = $('.fp', zone); if (f) f.onchange = () => agir(async () => api('/pieces', { objet_type, objet_id, ...(await lireFichier(f.files[0])) }), 'Preuve enregistrée', recharger);
  zone.onclick = async e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) agir(() => api('/pieces/' + b.dataset.v), null, p => { const media = p.type === 'photo' ? `<img src="${p.contenu}" style="max-width:100%">` : p.type === 'video' ? `<video src="${p.contenu}" controls style="max-width:100%"></video>` : p.type === 'audio' ? `<audio src="${p.contenu}" controls></audio>` : `<a class="btn" download="${esc(p.nom)}" href="${p.contenu}">Télécharger le document</a>`; modal(esc(p.reference), `${media}<dl class="kv mt"><dt>Empreinte SHA-256</dt><dd class="mono" style="word-break:break-all">${esc(p.empreinte)}</dd><dt>Capture</dt><dd>${esc(p.capture_le)}</dd></dl><p class="small muted">Cette consultation est inscrite à la chaîne de possession.</p>`); });
    if (b.dataset.c) agir(() => api(`/pieces/${b.dataset.c}/chaine`), null, c => modal('Chaîne de possession — ' + esc(c.reference), `<div class="alert ${c.contenu_integre && c.chaine.ok ? 'ok' : 'bad'}">${c.contenu_integre && c.chaine.ok ? 'Contenu et chaîne intègres.' : 'ANOMALIE D\'INTÉGRITÉ'}</div>${tableau([['Date', x => esc(x.ts.slice(0, 19).replace('T', ' '))], ['Action', x => esc(x.action)], ['Acteur', x => esc(x.acteur)], ['Motif', x => esc(x.motif)]], c.evenements)}`));
    if (b.dataset.s) formulaire('Mettre sous scellé', [{ k: 'motif', l: 'Motif', t: 'textarea' }], async v => { await api(`/pieces/${b.dataset.s}/sceller`, v); await recharger(); });
  };
}
export const blocSignatures = s => s.length ? s.map(x => `<div class="small" style="padding:4px 0">${x.sceau_valide && x.contenu_inchange ? pill('valide') : '<span class="pill bad">' + (x.sceau_valide ? 'Dossier modifié depuis la signature' : 'Sceau invalide') + '</span>'} <b>${esc(x.nom)}</b> — ${esc(x.qualite)}, ${esc(x.signe_le.slice(0, 16).replace('T', ' '))} <span class="mono muted">${esc(x.empreinte.slice(0, 12))}…</span></div>`).join('') : '<p class="small muted">Aucune signature.</p>';
export const csvTexte = lignes => '﻿' + lignes.join('\r\n');
export const telecharger = (nom, texte, type = 'text/plain') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texte], { type: type + ';charset=utf-8' })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
