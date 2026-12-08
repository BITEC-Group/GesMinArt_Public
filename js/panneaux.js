// Panneaux (formulaires, tableaux, cartes géographiques) : chacun s'ouvre sur sa propre vue, à l'adresse #/<page>[/<args>]~<onglet>.<panneau>.
// La vue masque le reste de la page sans la reconstruire : la saisie en cours, les filtres et la carte sont conservés.
// Les cartes qui mènent déjà ailleurs (indicateurs, graphiques) ne sont pas concernées.
const DEJA = '.kpi,[data-go],[data-voir],[data-filtre],[data-tab],[data-apply],[data-focus],[data-scroll]';
const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
export const sansPanneau = h => h.split('~')[0];
const voulu = () => location.hash.split('~')[1] || '';
// Onglet du panneau demandé : passé à la page pour qu'elle l'ouvre elle-même, sans charger d'abord son onglet par défaut.
export const ongletDemande = () => voulu().split('.')[0];

let view, isole = null, ongletRepris = null, prete = false;
// Le routeur signale le début et la fin du rendu : l'onglet n'est repris qu'une fois la page prête (sinon son onglet par défaut l'écraserait).
export function pagePrete(etat) { prete = etat; if (etat) appliquerPanneau(); else ongletRepris = null; }

function decorer() {
  const onglet = view.querySelector('.tabs button.on')?.dataset.t || '';
  const vues = new Map();
  [...view.querySelectorAll('.card')].filter(c => !c.matches(DEJA)).forEach((carte, i) => {
    const titre = carte.querySelector(':scope > h2, :scope > h3');
    // Texte propre du titre : sans les compteurs ni les pastilles, pour une adresse stable.
    const nom = titre ? [...titre.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim() : '';
    let cle = (carte.querySelector('.tabs') ? '' : onglet) + '.' + (slug(nom) || carte.id || 'panneau-' + (i + 1));
    const n = (vues.get(cle) || 0) + 1; vues.set(cle, n); if (n > 1) cle += '-' + n;
    carte.dataset.panneau = cle;
    const hote = titre || carte;
    if (hote.querySelector(':scope > .ouvrir-panneau')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ouvrir-panneau noprint' + (titre ? '' : ' seul'); b.textContent = '⤢';
    b.title = 'Ouvrir sur sa page'; b.setAttribute('aria-label', nom ? `Ouvrir « ${nom} » sur sa page` : 'Ouvrir ce panneau sur sa page');
    if (titre) { titre.classList.add('titre-panneau'); titre.append(b); } else carte.prepend(b);
  });
}

// Affiche le panneau demandé par l'adresse, ou la page entière s'il n'y en a pas.
export function appliquerPanneau() {
  if (!view) return;
  decorer();
  const cle = voulu();
  if (cle && prete && ongletRepris !== location.hash) {
    const onglet = cle.split('.')[0], bouton = onglet && view.querySelector(`.tabs button[data-t="${CSS.escape(onglet)}"]`);
    if (bouton) { ongletRepris = location.hash; if (!bouton.classList.contains('on')) { bouton.click(); return; } }
  }
  const carte = cle ? view.querySelector(`.card[data-panneau="${CSS.escape(cle)}"]`) : null;
  view.querySelectorAll('.hors-panneau, .chemin-panneau').forEach(e => e.classList.remove('hors-panneau', 'chemin-panneau'));
  let barre = view.querySelector(':scope > .barre-panneau');
  if (carte) {
    if (!barre) { barre = document.createElement('div'); barre.className = 'barre-panneau noprint'; barre.innerHTML = '<a>‹ Retour à la page complète</a>'; view.prepend(barre); }
    const lien = barre.firstChild, href = sansPanneau(location.hash); if (lien.getAttribute('href') !== href) lien.setAttribute('href', href);
    for (let e = carte; e !== view; e = e.parentElement) {
      for (const s of e.parentElement.children) if (s !== e && s !== barre) s.classList.add('hors-panneau');
      if (e.parentElement !== view) e.parentElement.classList.add('chemin-panneau');
    }
  } else barre?.remove();
  if (carte !== isole) { isole = carte; window.dispatchEvent(new Event('resize')); if (carte) window.scrollTo(0, 0); }   // la carte géographique se redimensionne
}

export function initPanneaux(racine) {
  view = racine;
  let prevu = false;
  new MutationObserver(() => { if (!prevu) { prevu = true; queueMicrotask(() => { prevu = false; appliquerPanneau(); }); } }).observe(view, { childList: true, subtree: true });
  view.addEventListener('click', e => {
    const el = e.target.closest('.ouvrir-panneau, .titre-panneau, a, input, select, button, label');
    if (!el?.matches('.ouvrir-panneau, .titre-panneau')) return;
    const cle = el.closest('.card')?.dataset.panneau;
    if (cle && cle !== voulu()) location.hash = sansPanneau(location.hash || '#/') + '~' + cle;
  });
}
