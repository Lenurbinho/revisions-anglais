// Sauvegarde de la progression dans un fichier, et restauration. Le code d'accès n'y figure jamais.

import { CLE_HISTORIQUE, CLE_TEMPS, CLE_COURS, CLE_BROUILLONS } from './suivi.js';

const CLES = { progression: 'anglais-progression-v1', jeux: 'anglais-jeux-v1' };
const CLE_DATE = 'anglais-sauvegarde';
const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// Lève une erreur si le fichier n'est pas une sauvegarde utilisable. Testé par outils/verifier.mjs.
export function lireSauvegarde(texte) {
  const s = JSON.parse(texte);
  const niveaux = objet(s) && objet(s.progression) ? Object.values(s.progression) : null;
  const valide = niveaux && s.app === 'anglais' && s.version === 1 && !Number.isNaN(Date.parse(s.date))
    && niveaux.every((p) => objet(p) && Number.isInteger(p.n) && p.n >= 0 && p.n <= 5 && Number.isFinite(p.prochain))
    && objet(s.jeux) && Object.values(s.jeux).every((j) => objet(j) && Object.values(j).every(objet))
    // Absents des premières sauvegardes.
    && (s.historique === undefined || (Array.isArray(s.historique) && s.historique.every((x) => objet(x) && Number.isFinite(x.t) && typeof x.e === 'string')))
    && (s.temps === undefined || (objet(s.temps) && Object.values(s.temps).every(Number.isFinite)))
    && (s.cours === undefined || (Array.isArray(s.cours) && s.cours.every((x) => objet(x) && Number.isFinite(x.t) && typeof x.x === 'string')))
    && (s.brouillons === undefined || (objet(s.brouillons) && Object.values(s.brouillons).every((x) => typeof x === 'string')));
  if (!valide) throw new Error('sauvegarde invalide');
  return s;
}

const contenu = (cle) => JSON.parse(localStorage.getItem(cle) || '{}');
export const questionsVues = () => Object.keys(contenu(CLES.progression)).length;
export const derniereSauvegarde = () => { try { return localStorage.getItem(CLE_DATE); } catch { return null; } };

// Renvoie false si l'élève a fermé la fenêtre de partage sans rien enregistrer.
export async function sauvegarder() {
  const date = new Date();
  const s = { app: 'anglais', version: 1, date: date.toISOString(), progression: contenu(CLES.progression), jeux: contenu(CLES.jeux), historique: JSON.parse(localStorage.getItem(CLE_HISTORIQUE) || '[]'), temps: contenu(CLE_TEMPS), cours: JSON.parse(localStorage.getItem(CLE_COURS) || '[]'), brouillons: contenu(CLE_BROUILLONS) };
  const jour = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
  const fichier = new File([JSON.stringify(s)], `anglais-sauvegarde-${jour}.json`, { type: 'application/json' });
  const telephone = window.matchMedia('(pointer: coarse)').matches;
  if (telephone && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); } catch (e) { if (e.name === 'AbortError') return false; throw e; }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(fichier);
    a.download = fichier.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  localStorage.setItem(CLE_DATE, s.date);
  return true;
}

export function restaurer(s) {
  localStorage.setItem(CLES.progression, JSON.stringify(s.progression));
  localStorage.setItem(CLES.jeux, JSON.stringify(s.jeux));
  if (s.historique) localStorage.setItem(CLE_HISTORIQUE, JSON.stringify(s.historique));
  if (s.temps) localStorage.setItem(CLE_TEMPS, JSON.stringify(s.temps));
  if (s.cours) localStorage.setItem(CLE_COURS, JSON.stringify(s.cours));
  if (s.brouillons) localStorage.setItem(CLE_BROUILLONS, JSON.stringify(s.brouillons));
  localStorage.setItem(CLE_DATE, s.date);
}
