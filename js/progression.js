// Progression enregistrée sur le téléphone. Chaque item monte d'un niveau quand il est réussi,
// et revient au début quand il est raté.

const CLE = 'anglais-progression-v1';
const JOUR = 24 * 60 * 60 * 1000;
const DELAIS = [0, 1, 3, 7, 16, 35]; // jours avant de revoir, selon le niveau

let donnees = {};
try { donnees = JSON.parse(localStorage.getItem(CLE)) || {}; } catch { donnees = {}; }

export function noter(id, juste) {
  const p = donnees[id] || { n: 0 };
  p.n = juste ? Math.min(p.n + 1, DELAIS.length - 1) : 0;
  p.prochain = Date.now() + DELAIS[p.n] * JOUR;
  donnees[id] = p;
  try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch { /* stockage indisponible : on continue */ }
}

const melanger = (t) => {
  const c = [...t];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
};

// Ordre : à revoir aujourd'hui, puis jamais vus, puis le reste.
export function choisir(items, nombre, cle = (x) => x.id) {
  const maintenant = Date.now();
  const rang = (x) => {
    const p = donnees[cle(x)];
    if (!p) return 1;
    return p.prochain <= maintenant ? 0 : 2;
  };
  return melanger(melanger(items).sort((a, b) => rang(a) - rang(b)).slice(0, nombre));
}

// Niveau d'une question : undefined si jamais vue, 0 si la dernière réponse était fausse.
export const niveau = (id) => donnees[id]?.n;

export function acquis(ids) {
  return ids.filter((id) => donnees[id] && donnees[id].n >= 1).length;
}
