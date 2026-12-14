// Règles des jeux, sans affichage. Testé par outils/verifier.mjs.

/* ---------- Logimage ---------- */
export const indices = (ligne) => {
  const r = ligne.map((c) => (c ? '#' : ' ')).join('').split(/ +/).filter(Boolean).map((x) => x.length);
  return r.length ? r : [0];
};
export const lireGrille = (g) => g.map((l) => [...l].map((c) => c === '#'));
export const colonnes = (g) => g[0].map((_, x) => g.map((l) => l[x]));

// Résout ligne par ligne, par déduction seule. Renvoie true si la grille se termine sans deviner.
export function seResout(grille) {
  const g = lireGrille(grille);
  const [H, L] = [g.length, g[0].length];
  const iL = g.map(indices);
  const iC = colonnes(g).map(indices);
  const t = g.map((l) => l.map(() => null));
  const possibles = (ind, n) => {
    const out = [];
    const placer = (k, debut, acc) => {
      if (k === ind.length) { out.push([...acc, ...Array(n - acc.length).fill(false)]); return; }
      for (let p = debut; p + ind[k] <= n; p++) {
        const a = [...acc, ...Array(p - acc.length).fill(false), ...Array(ind[k]).fill(true)];
        placer(k + 1, a.length + 1, a.length < n ? [...a, false] : a);
      }
    };
    if (ind[0] === 0) return [Array(n).fill(false)];
    placer(0, 0, []);
    return out;
  };
  const deduire = (connu, ind) => {
    const ok = possibles(ind, connu.length).filter((p) => p.every((c, i) => connu[i] === null || connu[i] === c));
    return connu.map((c, i) => (ok.every((p) => p[i]) ? true : ok.every((p) => !p[i]) ? false : null));
  };
  for (let change = true; change;) {
    change = false;
    const poser = (y, x, v) => { if (v !== null && t[y][x] === null) { t[y][x] = v; change = true; } };
    for (let y = 0; y < H; y++) deduire(t[y], iL[y]).forEach((v, x) => poser(y, x, v));
    for (let x = 0; x < L; x++) deduire(t.map((l) => l[x]), iC[x]).forEach((v, y) => poser(y, x, v));
  }
  return t.every((l) => l.every((c) => c !== null));
}

/* ---------- Enquête ---------- */
// place : { valeur: numéro de la personne }. Une valeur non placée laisse la règle sans réponse (null).
export function regleRespectee(regle, place, enquete) {
  const [sorte, a, b] = regle;
  const rang = (v) => {
    // Une personne vaut par la case qu'elle occupe dans la catégorie ordonnée.
    const ordre = enquete.categories.find((c) => c.ordre).valeurs;
    return ordre.findIndex((o) => place[o] !== undefined && place[o] === place[v]);
  };
  if (place[a] === undefined || place[b] === undefined) return null;
  if (sorte === 'avec') return place[a] === place[b];
  if (sorte === 'sans') return place[a] !== place[b];
  if (rang(a) < 0 || rang(b) < 0) return null;
  if (sorte === 'avant') return rang(a) < rang(b);
  if (sorte === 'ecart') return rang(b) - rang(a) === regle[3];
  throw new Error('Règle inconnue : ' + sorte);
}

const permutations = (t) => (t.length < 2 ? [t] : t.flatMap((x, i) => permutations([...t.slice(0, i), ...t.slice(i + 1)]).map((p) => [x, ...p])));

export function solutions(e) {
  const n = e.personnes.length;
  const base = Object.fromEntries(e.personnes.map((p, i) => [p, i]));
  let cas = [base];
  for (const c of e.categories) cas = cas.flatMap((s) => permutations([...Array(n).keys()]).map((p) => ({ ...s, ...Object.fromEntries(c.valeurs.map((v, i) => [v, p[i]])) })));
  return cas.filter((s) => e.indices.every((i) => i.regles.every((r) => regleRespectee(r, s, e))));
}
