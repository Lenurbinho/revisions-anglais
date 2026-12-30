// Préparer mon cours : les questions notées pendant la semaine, et un seul message à envoyer à la prof.
import { CLE_COURS } from './suivi.js';

const lire = () => { try { const x = JSON.parse(localStorage.getItem(CLE_COURS)); return Array.isArray(x) ? x : []; } catch { return []; } };
const garder = (x) => { try { localStorage.setItem(CLE_COURS, JSON.stringify(x)); return true; } catch { return false; } };

// Une note : t (date, sert d'identifiant), x (texte), v (1 si déjà vue en cours). Renvoie false si rien n'a été gardé.
export function noterPourLaProf(texte) {
  const notes = lire();
  const x = texte.trim().slice(0, 500);
  if (!x) return false;
  if (notes.some((n) => !n.v && n.x === x)) return true; // déjà notée
  let t = Date.now();
  while (notes.some((n) => n.t === t)) t++;
  return garder([...notes, { t, x }]);
}
export const questionsEnAttente = () => lire().filter((n) => !n.v).length;

// Le message complet. Testé par outils/verifier.mjs.
export function composerMessage({ questions, bilan, emails }) {
  return ['Bonjour, voici de quoi préparer mon prochain cours.',
    ...(questions.length ? ['', 'MES QUESTIONS', ...questions.map((q) => `- ${q}`)] : []),
    ...(bilan ? ['', 'MON TRAVAIL', bilan] : []),
    ...emails.flatMap((m) => ['', `TEXTE À CORRIGER : ${m.titre}`, m.situation, '', m.texte])].join('\n');
}

// bilan() : texte des sept derniers jours, ou '' s'il n'y a rien. emails() : brouillons [{ id, titre, situation, texte }].
export function creerCours({ $, h, afficher, retour, bilan, emails }) {
  const decoches = new Set(); // choix gardés tant que l'application reste ouverte
  let saisie = '';

  function ecran() {
    const notes = lire();
    const attente = notes.filter((n) => !n.v);
    const vues = notes.filter((n) => n.v).reverse();
    const texteBilan = bilan();
    const textes = emails();
    const ligne = (cle, titre, detail = '') => `<label><input type="checkbox" data-inclure="${h(cle)}" ${decoches.has(cle) ? '' : 'checked'}><span>${titre}${detail ? `<small class="doux">${detail}</small>` : ''}</span></label>`;
    afficher(`${retour()}<h1>Préparer mon cours</h1>
      <p class="espace">Note tes questions quand elles arrivent. Avant le cours, envoie tout à ta prof en un seul message.</p>
      <form id="ajout" class="pile"><textarea class="champ courte" id="question" rows="3" aria-label="Ta question ou ton mot" placeholder="Une question, un mot, une situation au travail…">${h(saisie)}</textarea>
        <button class="bouton plein" type="submit">Ajouter</button></form><div id="avis" aria-live="polite"></div>
      <h2>Mes questions</h2>
      ${attente.length ? `<ul class="notes">${attente.map((n) => `<li><span>${h(n.x)}</span><button class="lien" data-retirer="${n.t}" aria-label="Retirer : ${h(n.x)}">Retirer</button></li>`).join('')}</ul>` : '<p class="doux">Aucune question pour l’instant.</p>'}
      ${attente.length || texteBilan || textes.length ? `<h2>Mon message</h2><div class="cases">
        ${attente.length ? ligne('questions', attente.length > 1 ? `Mes ${attente.length} questions` : 'Ma question') : ''}
        ${texteBilan ? ligne('bilan', 'Mon bilan', 'Les sept derniers jours') : ''}
        ${textes.map((m) => ligne(`email:${m.id}`, h(m.titre), 'Mon e-mail à faire corriger')).join('')}</div>
        <p class="redige" id="apercu"></p>
        <div class="pile">${navigator.share ? '<button class="bouton plein" id="envoyer">Envoyer</button>' : ''}<button class="bouton ${navigator.share ? '' : 'plein'}" id="copier">Copier</button></div>` : ''}
      ${attente.length ? '<div class="pile espace"><button class="bouton" id="vues">J’ai eu mon cours : ranger mes questions</button></div>' : ''}
      ${vues.length ? `<h2>Déjà vues en cours</h2><ul class="notes">${vues.map((n) => `<li><span class="doux">${h(n.x)}</span><button class="lien" data-remettre="${n.t}" aria-label="Remettre : ${h(n.x)}">Remettre</button></li>`).join('')}</ul>` : ''}`);

    const message = () => {
      const oui = (cle) => !decoches.has(cle);
      return composerMessage({ questions: oui('questions') ? attente.map((n) => n.x) : [], bilan: oui('bilan') ? texteBilan : '', emails: textes.filter((m) => oui(`email:${m.id}`)) });
    };
    const maj = () => { if ($('#apercu')) $('#apercu').textContent = message(); };
    const changer = (f) => { if (garder(f(lire()))) ecran(); else $('#avis').innerHTML = '<div class="avis faux"><p>Le téléphone n’a pas pu garder ce changement.</p></div>'; };
    maj();
    $('#question').addEventListener('input', (e) => { saisie = e.target.value; });
    $('#ajout').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!saisie.trim()) return $('#question').focus();
      if (!noterPourLaProf(saisie)) return changer((x) => x);
      saisie = '';
      ecran();
    });
    document.querySelectorAll('[data-inclure]').forEach((c) => c.addEventListener('change', () => { if (c.checked) decoches.delete(c.dataset.inclure); else decoches.add(c.dataset.inclure); maj(); }));
    document.querySelectorAll('[data-retirer]').forEach((b) => b.addEventListener('click', () => changer((x) => x.filter((n) => n.t !== Number(b.dataset.retirer)))));
    document.querySelectorAll('[data-remettre]').forEach((b) => b.addEventListener('click', () => changer((x) => x.map((n) => (n.t === Number(b.dataset.remettre) ? { t: n.t, x: n.x } : n)))));
    $('#vues')?.addEventListener('click', () => changer((x) => x.map((n) => ({ ...n, v: 1 })).slice(-60)));
    $('#envoyer')?.addEventListener('click', () => { navigator.share({ text: message() }).catch((e) => { if (e.name !== 'AbortError') $('#envoyer').textContent = 'Envoi impossible : utilise « Copier »'; }); });
    $('#copier')?.addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(message()); e.target.textContent = 'Copié'; } catch { e.target.textContent = 'Copie impossible : fais une capture d’écran'; } });
  }
  return ecran;
}
