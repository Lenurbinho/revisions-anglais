// Correction des réponses. Aucune dépendance à l'écran : testé par outils/verifier.mjs.

const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function normaliser(s) {
  return s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/œ/g, 'oe')
    .replace(/[.,;:!?"«»()…]/g, ' ')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// « I'm » et « I am » doivent donner le même résultat. « 's » peut valoir is ou has.
export function formesLongues(s) {
  const t = normaliser(s)
    .replace(/\bcannot\b|\bcan't\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/'m\b/g, ' am')
    .replace(/'re\b/g, ' are')
    .replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will')
    .replace(/'d like\b/g, ' would like');
  const variantes = /'s\b/.test(t) ? [t.replace(/'s\b/g, ' is'), t.replace(/'s\b/g, ' has'), t] : [t];
  return variantes.map((v) => v.replace(/\s+/g, ' ').trim());
}

// Si l'élève a réécrit le sujet déjà affiché avant le trou, on l'enlève.
function sansSujet(formes, avant) {
  const mots = formesLongues(avant)[0].split(' ').filter(Boolean);
  const out = [...formes];
  for (const f of formes) {
    for (let i = 0; i < mots.length; i++) {
      const debut = mots.slice(i).join(' ') + ' ';
      if (f.startsWith(debut)) out.push(f.slice(debut.length));
    }
  }
  return out;
}

export function corrigerConjugaison(saisie, item) {
  const formes = sansSujet(formesLongues(saisie), item.avant);
  const contient = (liste) => liste.some((r) => formesLongues(r).some((x) => formes.includes(x)));
  if (contient([...item.reponses, ...(item.autres || [])])) return { etat: 'juste' };
  for (const [piege, conseil] of Object.entries(item.pieges || {})) {
    if (contient([piege])) return { etat: 'faux', conseil };
  }
  return { etat: 'faux' };
}

function cleVocabulaire(s, langue) {
  let t = normaliser(s);
  if (langue === 'fr') t = sansAccents(t).replace(/^(le |la |les |un |une |des |du |l')/, '');
  else t = t.replace(/^(to |the |an |a )/, '');
  return t;
}

export function distance(a, b) {
  let ligne = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++) {
      suivante[j] = Math.min(ligne[j] + 1, suivante[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ligne = suivante;
  }
  return ligne[b.length];
}

// langue = langue de la réponse attendue
export function corrigerVocabulaire(saisie, item, langue) {
  const attendues = langue === 'en' ? [item.en, ...(item.autresEn || [])] : [item.fr, ...(item.autresFr || [])];
  const s = cleVocabulaire(saisie, langue);
  if (!s) return { etat: 'faux' };
  const cles = attendues.map((a) => cleVocabulaire(a, langue));
  if (cles.includes(s)) return { etat: 'juste' };
  const presque = cles.some((c) => distance(s, c) <= (c.length >= 9 ? 2 : c.length >= 5 ? 1 : 0));
  return { etat: presque ? 'presque' : 'faux' };
}

// Phrase entière : l'ordre et tous les mots comptent, pas la ponctuation ni les contractions.
export function corrigerPhrase(saisie, justes) {
  const s = formesLongues(saisie);
  return { etat: justes.some((j) => formesLongues(j).some((x) => s.includes(x))) ? 'juste' : 'faux' };
}

export function corrigerDictee(saisie, attendu) {
  const { mots, complet } = comparerParole(attendu, saisie);
  return complet ? { etat: 'juste' } : { etat: 'faux', mots };
}

// Forme de verbe irrégulier. « was / were » : les deux sont attendues, dans n'importe quel ordre.
export function corrigerForme(saisie, formes) {
  const cle = (x) => normaliser(x.replace(/\//g, ' ')).replace(/\b(and|et|ou|or)\b/g, ' ').split(' ').filter(Boolean).sort().join(' ');
  return formes.some((f) => cle(f) === cle(saisie));
}

const UNITES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const DIZAINES = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
// Le téléphone écrit souvent « 13 » quand on dit thirteen.
const enLettres = (m) => {
  if (!/^\d{1,2}$/.test(m)) return m;
  const n = Number(m);
  return n < 20 ? UNITES[n] : n % 10 ? `${DIZAINES[Math.floor(n / 10)]} ${UNITES[n % 10]}` : DIZAINES[n / 10];
};

const motsParles = (forme) => forme.split(' ').flatMap((m) => enLettres(m).split(' ')).filter(Boolean);

// Compare la phrase attendue à ce que le téléphone a compris, mot à mot et dans l'ordre.
export function comparerParole(attendu, entendu) {
  // « 's » a plusieurs lectures : on garde la comparaison la plus favorable.
  const essais = formesLongues(attendu).flatMap((a) => formesLongues(entendu).map((b) => comparerMots(motsParles(a), motsParles(b))));
  const manques = (e) => e.mots.filter((m) => !m.ok).length;
  return essais.find((e) => e.complet) || essais.sort((x, y) => manques(x) - manques(y))[0];
}

function comparerMots(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
  }
  const mots = [];
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) { mots.push({ mot: a[i], ok: true }); i++; j++; }
    else if (j < b.length && t[i][j + 1] >= t[i + 1][j]) j++;
    else { mots.push({ mot: a[i], ok: false }); i++; }
  }
  return { mots, complet: mots.every((m) => m.ok) && a.length === b.length };
}

/* ---------- Texte libre : dialogues et e-mails ---------- */
const enMots = (s) => ` ${motsParles(s).join(' ')} `;

// Vrai si le texte contient une des formes, contractions et nombres en chiffres compris.
export function contientExpression(texte, formes) {
  const textes = formesLongues(texte).map(enMots);
  return formes.some((f) => formesLongues(f).some((x) => textes.some((t) => t.includes(enMots(x)))));
}

const PASSE_FINI = '(yesterday|last (week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(two|three|\\d+) (days|weeks|months) ago)';
const DUREE = '(one|two|three|four|five|six|seven|eight|nine|ten|a|an|a few|several|\\d+) (minute|hour|day|week|month|year)s?\\b(?! ago)';
// Erreurs habituelles, repérées seulement quand la tournure est presque sûrement fausse.
const PIEGES = [
  [/\b(i am|i'm|you are|you're|we are|we're|they are|they're|he is|he's|she is|she's)( not)? agree\b/, 'agree est déjà un verbe : I agree, I don’t agree.'],
  [/\binterested (of|for|by)\b/, 'interested in + nom ou verbe en -ing.'],
  [/\binterested to (?!know|hear|see|learn|read)\w+/, 'interested in + verbe en -ing : interested in ordering.'],
  [new RegExp(`\\b(since|during) ${DUREE}`), 'Pour une durée : for. for two weeks, mais since Monday.'],
  [/\bresponsible (of|to (prepare|send|check|deal|work|manage|organise|organize|coordinate|answer))\b/, 'responsible for + nom ou verbe en -ing.'],
  [/\bresponsibilities (also )?include to\b/, 'include + verbe en -ing : include working.'],
  [/\b(do|make|pass) an order\b/, 'On dit place an order.'],
  [/\bwish you a (good|nice|great) (day|evening|weekend)\b/, 'Pour conclure : Have a good day.'],
  [/\bexpedited\b/, 'Pour « expédié » : sent ou dispatched.'],
  [/\b(listen|listening|listened) (the|your|my|this|a)\b/, 'listen to + nom.'],
  [/\bdid(n't| not| you| he| she| they| we| i| it)( not)? (received|sent|ordered|checked|confirmed|paid|asked|had|went|made|found|called)\b/, 'Après did, le verbe reste à la base : did you receive, I didn’t send.'],
  [new RegExp(`\\b(have|has|'ve)( just| already)? (received|sent|paid|checked|ordered|contacted|called|placed|confirmed|prepared)( (?!(you|we|i|they|he|she|placed|sent|from|of)\\b)\\w+){0,3} ${PASSE_FINI}`), 'Moment terminé (yesterday, last week…) : Past Simple. We sent it yesterday.'],
  [/\b(i|we) (work|live|wait|am working|are working|am waiting|are waiting)( \w+){0,3} since\b/, 'Commencé avant et toujours en cours : I have been working since Monday.'],
  [/\b(did|does|do)(n't| not) (receive|send|pay|confirm|try|deal with|check|order)( (?!(was|were|is|are|has|have|not|because|but|and)\b)\w+){0,3} yet\b/, '« yet » veut dire jusqu’à maintenant : I haven’t received it yet.'],
  [/\bspeaked\b/, 'Speak est irrégulier : I spoke, I have spoken.'],
  [/\bsoftwares\b/, 'software n’a pas de pluriel : some software, two pieces of software.'],
  [/\b(orders?|products?|invoices?|items?|parcels?|emails?|quotations?) who (is|are|was|were|has|have)\b/, 'Pour une chose : that ou which. The orders that are ready.'],
  [/\binformations\b/, 'information ne prend jamais de -s.'],
  [/\bhow long for\b/, 'How long suffit, sans for : How long have you known her?'],
  [/\blook(ing)? forward to (hear|meet|receive|see|speak|work)\b/, 'look forward to + verbe en -ing : I look forward to hearing from you.'],
];
export function repererErreurs(texte) {
  const phrases = texte.split(/[.!?\n]+/).map(normaliser);
  return PIEGES.flatMap(([motif, conseil]) => {
    const trouve = phrases.map((p) => p.match(motif)).find(Boolean);
    return trouve ? [{ passage: trouve[0], conseil }] : [];
  });
}
