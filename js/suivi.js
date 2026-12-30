// Historique des réponses et temps actif, gardés sur le téléphone. Le calcul du bilan ne touche pas à l'écran :
// il est testé par outils/verifier.mjs.

export const CLE_HISTORIQUE = 'anglais-historique-v1';
export const CLE_TEMPS = 'anglais-temps-v1';
export const CLE_COURS = 'anglais-cours-v1'; // questions pour la prof
export const CLE_BROUILLONS = 'anglais-brouillons'; // e-mails
const MAX = 6000; // au-delà, les plus anciennes lignes sont oubliées

const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) || defaut; } catch { return defaut; } };
const ecrire = (cle, x) => { try { localStorage.setItem(cle, JSON.stringify(x)); } catch { /* stockage plein : on continue */ } };
let historique = lire(CLE_HISTORIQUE, []);
let temps = lire(CLE_TEMPS, {});

export const lireHistorique = () => historique;
export const lireTemps = () => temps;
export const fait = (sorte, id) => historique.some((x) => x.e === sorte && x.i === id);

// Date du dernier passage sur une activité, seule ou dans un entraînement de type examen (champ p) ; 0 si jamais faite.
export const dernierPassage = (sorte, id, lignes = historique) => lignes.reduce((t, x) => ((x.e === sorte && x.i === id) || x.p?.includes(`${sorte}:${id}`) ? Math.max(t, x.t) : t), 0);

// Questions dont la dernière réponse est fausse, les plus récentes d'abord. fois : nombre total d'erreurs.
export function erreursEnCours(lignes) {
  const m = new Map();
  for (const x of lignes) {
    if (x.j === undefined) continue;
    const fois = (m.get(x.i)?.fois || 0) + (x.j ? 0 : 1);
    m.set(x.i, { ...x, fois });
  }
  return [...m.values()].filter((x) => !x.j).sort((a, b) => b.t - a.t);
}

// t : date, e : exercice, i : question, j : 1 juste, 0 faux (absent pour une activité), n : notion,
// s : réponse écrite et a : réponse attendue (seulement si c'est faux), r : 1 si l'élève a fait compter sa réponse.
export function consigner(ligne) {
  historique.push({ t: Date.now(), ...ligne });
  if (historique.length > MAX) historique = historique.slice(-MAX);
  ecrire(CLE_HISTORIQUE, historique);
}
export function repecherDernier(item) {
  const x = historique.findLast((y) => y.i === item);
  if (x) { x.j = 1; x.r = 1; ecrire(CLE_HISTORIQUE, historique); }
}

/* ---------- Temps actif ---------- */
const deux = (n) => String(n).padStart(2, '0');
export const cleJour = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
const PAS = 15; // secondes

export function compterTemps() {
  let dernier = Date.now();
  const signe = () => { dernier = Date.now(); };
  for (const e of ['pointerdown', 'keydown', 'activite']) document.addEventListener(e, signe, true);
  setInterval(() => {
    if (document.hidden || Date.now() - dernier > 60000) return;
    const j = cleJour(new Date());
    temps[j] = (temps[j] || 0) + PAS;
    ecrire(CLE_TEMPS, temps);
  }, PAS * 1000);
}

/* ---------- Bilan de la semaine ---------- */
export const lundi = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
export const decaler = (d, jours) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + jours); // suit l'heure d'été

function resumer(lignes, minutes, debut) {
  const fin = decaler(debut, 7).getTime();
  const semaine = lignes.filter((x) => x.t >= debut.getTime() && x.t < fin);
  const reponses = semaine.filter((x) => x.j !== undefined);
  const jours = [0, 1, 2, 3, 4, 5, 6].map((n) => cleJour(decaler(debut, n)));
  const actifs = new Set([...semaine.map((x) => cleJour(new Date(x.t))), ...jours.filter((j) => minutes[j])]);
  const notions = {};
  for (const x of reponses) {
    if (!x.n) continue;
    const n = (notions[x.n] ??= { id: x.n, total: 0, justes: 0, erreurs: [] });
    n.total++;
    if (x.j) n.justes++;
    else if (x.a) n.erreurs.push({ ecrit: x.s || '', attendu: x.a });
  }
  const parExercice = {};
  for (const x of semaine) parExercice[x.e] = (parExercice[x.e] || 0) + 1;
  return {
    secondes: jours.reduce((s, j) => s + (minutes[j] || 0), 0),
    jours: actifs.size,
    reponses: reponses.length,
    justes: reponses.filter((x) => x.j).length,
    repechees: reponses.filter((x) => x.r).length,
    notions, parExercice,
  };
}

export const ASSEZ = 5; // en dessous, un pourcentage ne veut rien dire
const taux = (n) => n.justes / n.total;
export function calculerBilan(lignes, minutes, debut) {
  const cette = resumer(lignes, minutes, debut);
  const avant = resumer(lignes, minutes, decaler(debut, -7));
  const assez = Object.values(cette.notions).filter((n) => n.total >= ASSEZ);
  return {
    ...cette, avant,
    difficiles: assez.filter((n) => taux(n) <= 0.6).sort((a, b) => taux(a) - taux(b) || b.total - a.total).slice(0, 3),
    progres: assez.map((n) => ({ ...n, avant: avant.notions[n.id] })).filter((n) => n.avant?.total >= ASSEZ && taux(n) - taux(n.avant) >= 0.15),
  };
}
