// Construit les phrases affichées et lues. Partagé par l'app, le générateur de sons et le contrôle.

export const sansMarques = (p) => p.replace(/[[\]{}]/g, '');

const majuscule = (s) => s.replace(/^./, (c) => c.toUpperCase());
const sansParenthese = (s) => s.replace(/\s*\([^)]*\)\s*$/, '').trim();

export const phraseConjugaison = (c) => majuscule(sansParenthese(`${c.avant} ${c.reponses[0]} ${c.apres}`.trim())
  .replace(/\bI (am|have) not\b/g, (m, v) => (v === 'am' ? "I'm not" : "I haven't"))
  .replace(/\b(have|has|do|does) not\b/g, "$1n't"));

// Phrase complète d'un QCM à trou ; null si la question n'est pas une phrase anglaise à compléter.
export const phraseChoix = (q) => (q.question.includes('___') ? sansParenthese(q.question).replace('___', q.reponse) : null);

export const troisFormes = (v) => [v.base, v.passe[0].replace(' / ', ', '), v.participe[0]].join(', ');

// Dialogue : un détail change d'une fois à l'autre (quantité, jour…).
export const remplir = (texte, detail) => texte.replace(/\{(\w+)\}/g, (m, cle) => detail[cle]);
export const completer = (texte, detail) => majuscule(remplir(texte, detail));
export const versions = (texte, d) => [...new Set((d.details?.length ? d.details : [{}]).map((x) => completer(texte, x)))];

// Textes dits par une autre voix que la voix habituelle : [texte, voix].
export const textesAutreVoix = (l) => [
  ...(l.dialogues || []).filter((d) => d.voix).flatMap((d) => d.tours.flatMap((t) => versions(t.en, d).map((x) => [x, d.voix]))),
  ...(l.comprehension || []).filter((c) => c.voix).flatMap((c) => c.paragraphes.map((p) => [p.en || p, c.voix])),
];

export function textesLecon(l) {
  const t = [];
  for (const f of l.fiches) {
    for (const b of f.blocs) {
      if (b.type === 'comparaison') t.push(b.gauche.exemple, b.droite.exemple);
      if (b.type === 'formes') t.push(...b.lignes.map((x) => x[2]));
      if (b.type === 'exemples') t.push(...b.lignes.map((x) => x.en));
      if (b.type === 'frise') t.push(b.en);
    }
  }
  for (const v of l.vocabulaire) t.push(v.en, v.phrase);
  for (const x of l.temps || []) t.push(sansMarques(x.phrase));
  for (const x of l.conjugaison || []) t.push(phraseConjugaison(x));
  for (const x of l.choix || []) t.push(phraseChoix(x));
  for (const x of l.corriger || []) t.push(x.justes[0]);
  for (const x of l.ordre || []) t.push(x.en);
  for (const c of l.comprehension || []) t.push(...c.paragraphes.map((p) => p.en || p));
  for (const g of l.parler) for (const x of g.items) t.push(x.en, x.phrase);
  for (const d of l.dialogues || []) for (const x of d.tours) t.push(...versions(x.en, d), ...versions(x.modele, d));
  for (const x of l.exposes || []) t.push(...x.modele);
  return [...new Set(t.filter(Boolean))];
}

export const textesVerbes = (familles) => familles.flatMap((f) => f.verbes.map(troisFormes));

export const textesJeux = (j) => [...new Set([
  ...j.logimages.flatMap((l) => [l.en, l.phrase]),
  ...j.enquetes.flatMap((e) => e.indices.map((i) => i.en)),
  ...j.puzzles.map((p) => p.en),
])];

// Textes qui ont un bouton « Lentement » : dictées et « Parler ».
export const estDictable = (en) => !/\d/.test(en); // les chiffres s'écrivent de trop de façons
export const textesLents = (l) => [...new Set([
  ...[...(l.temps || []).map((x) => sansMarques(x.phrase)), ...(l.ordre || []).map((x) => x.en)].filter(estDictable),
  ...l.parler.flatMap((g) => g.items.flatMap((x) => [x.en, x.phrase])),
].filter(Boolean))];
