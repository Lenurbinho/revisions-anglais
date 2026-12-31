import { corrigerConjugaison, corrigerVocabulaire, corrigerPhrase, corrigerDictee, corrigerForme, comparerParole } from './correction.js';
import { sansMarques, phraseConjugaison, phraseChoix, troisFormes, estDictable } from './textes.js';
import { creerJeux } from './jeux.js';
import { noter, choisir, acquis, niveau } from './progression.js';
import { consigner, repecherDernier, compterTemps, lireHistorique, lireTemps, calculerBilan, lundi, decaler, ASSEZ, fait, erreursEnCours, CLE_BROUILLONS } from './suivi.js';
import { creerAteliers } from './ateliers.js';
import { creerCours, noterPourLaProf, questionsEnAttente } from './cours.js';
import { lireSauvegarde, sauvegarder, restaurer, derniereSauvegarde, questionsVues } from './sauvegarde.js';
import { ouvrir, ouvrirPaquet } from './coffre.js';
import { capacites, lire, lireLentement, lireSuite, chargerSons, etatSons, silence, ecouter, enregistrer, messageErreur, MICRO_BLOQUE, SANS_COUPURE, voixBritanniques } from './audio.js';

const racine = document.getElementById('app');
const LONGUEUR = 10;
let lecons = [];
let familles = []; // verbes irréguliers
let notions = [];
let jeux = null;
let ateliers = null; // dialogues, e-mails, sujets et entraînement de type examen
let cours = null; // préparation du cours particulier
let nettoyer = () => {}; // arrête micro et son quand on quitte un écran

const h = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>';
const dire = (en) => `<button class="dire" data-dire="${h(en)}" aria-label="Écouter : ${h(en)}"><span lang="en">${h(en)}</span>${SON}</button>`;

function afficher(html) {
  nettoyer();
  nettoyer = () => {};
  racine.innerHTML = html;
  window.scrollTo(0, 0);
}
const $ = (s) => racine.querySelector(s);

// Un seul endroit gère tous les boutons d'écoute et de navigation.
racine.addEventListener('click', (e) => {
  const b = e.target.closest('[data-dire], [data-aller]');
  if (!b) return;
  if (b.dataset.dire) lire(b.dataset.dire);
  else location.hash = b.dataset.aller;
});

const retour = (vers = '#/', texte = 'Accueil') => `<button class="retour" data-aller="${vers}">‹ ${texte}</button>`;

/* ---------- Choix de la leçon ---------- */
const CLE_PORTEE = 'anglais-portee';
let portee = 'tout';
const actives = () => (portee === 'tout' ? lecons : lecons.filter((l) => l.id === portee));
const tous = (champ) => actives().flatMap((l) => l[champ] || []);
const tousVerbes = () => familles.flatMap((f) => f.verbes);

/* ---------- Exercices proposés ---------- */
const EXERCICES = {
  traduire: { titre: 'Vocabulaire', detail: 'Français vers anglais', banque: () => tous('vocabulaire'), cle: (x) => x.id + '>en', poser: poserEcrit },
  comprendre: { titre: 'Vocabulaire', detail: 'Anglais vers français', banque: () => tous('vocabulaire'), cle: (x) => x.id + '>fr', poser: poserEcrit },
  choix: { titre: 'Choisis', detail: 'Situations, petits mots, nuances', banque: () => tous('choix'), cle: (x) => x.id, poser: poserChoix },
  temps: { titre: 'Quel temps ?', detail: "Reconnaître le temps et l'indice", banque: () => tous('temps'), cle: (x) => x.id, poser: poserTemps },
  conjugaison: { titre: 'Conjugue', detail: 'Écrire la bonne forme du verbe', banque: () => tous('conjugaison'), cle: (x) => x.id, poser: poserEcrit },
  corriger: { titre: 'Corrige la phrase', detail: 'Les erreurs à ne plus faire', banque: () => tous('corriger'), cle: (x) => x.id, poser: poserEcrit },
  ordre: { titre: "Remets dans l'ordre", detail: 'Construire une phrase entière', banque: () => tous('ordre'), cle: (x) => x.id, poser: poserOrdre },
  dictee: { titre: 'Écoute et écris', detail: 'Dictée, puis trouver le temps', banque: dictees, cle: (x) => x.id + '>dictee', poser: poserEcrit },
  entendre: { titre: "Qu'entends-tu ?", detail: 'right ou light, thirteen ou thirty', banque: paires, cle: (x) => 'ent-' + x.en, poser: poserEntendre },
  verbes: { titre: 'Trois formes', detail: 'Écrire le prétérit et le participe', banque: () => tousVerbes().filter((v) => v.usuel), cle: (x) => x.id, poser: poserVerbe, horsLecon: true },
  verbesTous: { titre: 'Trois formes', detail: 'Toute la liste', banque: tousVerbes, cle: (x) => x.id, poser: poserVerbe, horsLecon: true },
};

function dictees() {
  return [
    ...tous('temps').map((t) => ({ id: t.id, en: sansMarques(t.phrase), temps: t })),
    ...tous('ordre').map((o) => ({ id: o.id, en: o.en, fr: o.fr })),
  ].filter((d) => estDictable(d.en));
}
function paires() {
  const vus = new Set();
  return tous('parler').flatMap((g) => g.items.map((i) => ({ ...i, notion: g.notion }))).filter((i) => i.contraste && !vus.has(i.en) && vus.add(i.en));
}

/* ---------- Accueil ---------- */
const entree = (vers, titre, detail = '', compte = '') => `<button class="entree" data-aller="${vers}"><span><strong>${titre}</strong>${detail ? `<small>${detail}</small>` : ''}</span>${compte ? `<span class="compte">${compte}</span>` : ''}</button>`;
const rubrique = (titre, contenu) => (contenu ? `<h2>${titre}</h2><div class="liste">${contenu}</div>` : '');

function accueil() {
  const choix = `<select id="portee" aria-label="Choisir la leçon">
      <option value="tout">Tout le programme</option>
      ${lecons.map((l) => `<option value="${l.id}" ${l.id === portee ? 'selected' : ''}>${h(l.titre)} : ${h(l.sousTitre)}</option>`).join('')}
    </select>`;
  // Une leçon : ses fiches. Tout le programme : une ligne par leçon.
  const seule = portee === 'tout' ? null : actives()[0];
  const fiches = seule
    ? seule.fiches.map((f) => entree(`#/fiche/${seule.id}/${f.id}`, h(f.titre))).join('')
    : lecons.map((l) => entree(`#/lecon/${l.id}/fiches`, h(l.titre), h(l.sousTitre), `${l.fiches.length} fiches`)).join('');
  const parler = seule
    ? seule.parler.map((g) => entree(`#/parler/${seule.id}/${g.id}`, h(g.titre), '', g.items.length)).join('')
    : lecons.map((l) => entree(`#/lecon/${l.id}/parler`, h(l.titre), l.parler.map((g) => h(g.titre)).join(', '))).join('');
  const exos = Object.entries(EXERCICES).filter(([, x]) => !x.horsLecon).map(([k, x]) => {
    const ids = x.banque().map(x.cle);
    return ids.length ? entree(`#/exercice/${k}`, x.titre, x.detail, `${acquis(ids)} / ${ids.length}`) : '';
  }).join('');
  const comprendre = actives().flatMap((l) => l.comprehension || []);
  const usuels = tousVerbes().filter((v) => v.usuel).map((v) => v.id);
  const nbErreurs = carnet().length;
  const nbQuestions = questionsEnAttente();

  afficher(`
    <h1>Anglais</h1>
    ${nouvelleVersion ? '<div class="avis neutre"><p>Une nouvelle version est prête.</p><button class="bouton" id="installer">L’installer</button></div>' : ''}
    ${choix}
    <div class="espace"><button class="bouton plein" data-aller="#/seance">Séance du jour, 10 minutes environ</button>
      ${notions.length ? '<button class="bouton" style="margin-top:10px" data-aller="#/faibles">Travailler mes points faibles</button>' : ''}
      ${nbErreurs ? `<button class="bouton" style="margin-top:10px" data-aller="#/erreurs">Mon carnet d’erreurs (${nbErreurs})</button>` : ''}</div>
    ${rubrique('Réviser', fiches)}
    ${rubrique("S'entraîner", exos)}
    ${rubrique('Jeux', jeux?.menu())}
    ${rubrique('Comprendre', portee === 'tout' && comprendre.length > 3 ? entree('#/comprendre', 'Textes, dialogues et messages', 'Lire ou écouter, puis répondre', comprendre.length) : listeComprendre())}
    ${rubrique("S'exprimer", ateliers?.menu())}
    ${rubrique('Prononcer', parler)}
    ${rubrique('Verbes irréguliers', entree('#/verbes', 'La liste, par familles') + entree('#/exercice/verbes', 'Trois formes', 'Les verbes usuels', `${acquis(usuels)} / ${usuels.length}`) + entree('#/exercice/verbesTous', 'Trois formes', 'Toute la liste', `${acquis(tousVerbes().map((v) => v.id))} / ${tousVerbes().length}`))}
    ${rubrique('Suivi', entree('#/cours', 'Préparer mon cours', 'Mes questions et mon travail, pour ma prof', nbQuestions || '') + entree('#/bilan', 'Bilan de la semaine', 'Temps, exercices et notions à revoir') + entree('#/sauvegarde', 'Sauvegarder ma progression') + entree('#/micro', 'Tester le son et le micro'))}`);
  $('#installer')?.addEventListener('click', installerVersion);
  $('#portee').addEventListener('change', (e) => {
    portee = e.target.value;
    try { localStorage.setItem(CLE_PORTEE, portee); } catch { /* sans importance */ }
    accueil();
  });
}

const SORTES = { dialogue: 'Dialogue à écouter', message: 'Message à écouter', lecture: 'Texte à lire' };
const listeComprendre = () => actives().flatMap((l) => (l.comprehension || []).map((c) => entree(`#/comprendre/${l.id}/${c.id}`, `<span lang="en">${h(c.titre)}</span>`, `${portee === 'tout' ? `${h(l.titre)}, ` : ''}${portee === 'tout' ? SORTES[c.sorte].toLowerCase() : SORTES[c.sorte]}`, fait('texte', `${l.id}/${c.id}`) ? 'Fait' : ''))).join('');

function sommaire(idLecon, genre) {
  const l = lecons.find((x) => x.id === idLecon);
  if (!l) return accueil();
  afficher(`${retour()}<h1>${h(l.titre)}</h1><p class="doux" style="margin-top:6px">${h(l.sousTitre)}</p><div class="liste espace">${genre === 'parler'
    ? l.parler.map((g) => entree(`#/parler/${l.id}/${g.id}`, h(g.titre), '', g.items.length)).join('')
    : l.fiches.map((f) => entree(`#/fiche/${l.id}/${f.id}`, h(f.titre))).join('')}</div>`);
}

/* ---------- Fiches ---------- */
const BLOCS = {
  texte: (b) => `<p class="espace">${h(b.texte)}</p>`,
  retenir: (b) => `<div class="retenir"><b>À retenir</b>${h(b.texte)}</div>`,
  comparaison: (b) => `<div class="comparaison">${[b.gauche, b.droite].map((c) => `<div><h3>${h(c.titre)}</h3><p>${h(c.texte)}</p><p class="indices" lang="en">${h(c.indices)}</p>${dire(c.exemple)}</div>`).join('')}</div>`,
  formes: (b) => `<h3>${h(b.titre)}</h3>${b.lignes.map(([s, r, e]) => `<div class="forme"><span class="signe">${h(s)}</span><div><div class="regle">${h(r)}</div>${dire(e)}</div></div>`).join('')}`,
  exemples: (b) => `<h3>${h(b.titre)}</h3>${b.lignes.map((l) => `<div class="exemple">${dire(l.en)}<p class="doux">${h(l.fr)}</p></div>`).join('')}`,
  frise: (b) => b.sorte === 'fini'
    ? `<div class="frise fini"><div class="trait"><span class="mot" style="left:0">${h(b.etiquette)}</span><span class="marque" style="left:0"></span><span class="mot maintenant">maintenant</span></div>${dire(b.en)}</div>`
    : b.sorte === 'depart'
    ? `<div class="frise depart"><div class="trait"><span class="mot" style="left:0">${h(b.etiquette)}</span><span class="marque" style="left:0"></span><span class="mot maintenant">maintenant</span></div>${dire(b.en)}</div>`
    : `<div class="frise"><div class="trait"><span class="mot" style="left:38%">${h(b.etiquette)}</span><span class="marque" style="left:12%"></span><span class="marque" style="left:80%"></span></div>${dire(b.en)}</div>`,
};

function fiche(idLecon, idFiche) {
  const l = lecons.find((x) => x.id === idLecon);
  const f = l?.fiches.find((x) => x.id === idFiche);
  if (!f) return accueil();
  const suite = l.fiches[l.fiches.indexOf(f) + 1];
  consigner({ e: 'fiche', i: `${l.id}/${f.id}` });
  afficher(`${portee === 'tout' ? retour(`#/lecon/${l.id}/fiches`, h(l.titre)) : retour()}<h1>${h(f.titre)}</h1>${f.blocs.map((b) => BLOCS[b.type](b)).join('')}
    <div class="pile espace"><button class="bouton plein" data-aller="${suite ? `#/fiche/${l.id}/${suite.id}` : '#/'}">${suite ? 'Fiche suivante' : "Retour à l'accueil"}</button></div>`);
}

/* ---------- Verbes irréguliers ---------- */
let usuelsSeuls = true;
function listeVerbes() {
  afficher(`${retour()}<h1>Verbes irréguliers</h1>
    <div class="bascule"><button data-usuels="oui" aria-pressed="${usuelsSeuls}">Usuels</button><button data-usuels="non" aria-pressed="${!usuelsSeuls}">Tous</button></div>
    ${familles.map((f) => {
      const v = f.verbes.filter((x) => x.usuel || !usuelsSeuls);
      return v.length ? `<h2>${h(f.titre)}</h2><p class="doux petit">${h(f.conseil)}</p><div class="liste">${v.map((x) => `<button class="verbe-ligne" data-dire="${h(troisFormes(x))}" aria-label="Écouter ${h(troisFormes(x))}"><span class="formes" lang="en"><b>${h(x.base)}</b><b>${h(x.passe.join(' / '))}</b><b>${h(x.participe.join(' / '))}</b></span><small>${h(x.fr)}</small></button>`).join('')}</div>` : '';
    }).join('')}
    <div class="pile espace"><button class="bouton plein" data-aller="#/exercice/${usuelsSeuls ? 'verbes' : 'verbesTous'}">M'entraîner</button></div>`);
  racine.querySelectorAll('[data-usuels]').forEach((b) => b.addEventListener('click', () => { usuelsSeuls = b.dataset.usuels === 'oui'; listeVerbes(); }));
}

/* ---------- Compréhension ---------- */
function comprendreTexte(idLecon, id) {
  const c = lecons.find((x) => x.id === idLecon)?.comprehension?.find((x) => x.id === id);
  if (!c) return afficher(`${retour()}<h1>Comprendre</h1><div class="liste espace">${listeComprendre()}</div>`);
  const dialogue = c.sorte !== 'lecture';
  const textes = c.paragraphes.map((p) => p.en || p);
  let visible = !dialogue;
  const montrer = () => {
    afficher(`${portee === 'tout' ? retour('#/comprendre', 'Comprendre') : retour()}<h1 lang="en">${h(c.titre)}</h1>
      <p class="espace">${dialogue ? "Écoute une première fois sans lire. Affiche le texte ensuite, si tu en as besoin." : "Lis une fois pour l'idée générale, puis une seconde fois pour les détails."}</p>
      <div class="rangee"><button class="bouton ${dialogue ? 'plein' : ''}" id="toutLire">Tout écouter</button><button class="bouton" id="voir">${visible ? 'Cacher le texte' : 'Afficher le texte'}</button></div>
      ${visible ? `<div class="texte">${c.paragraphes.map((p) => `<div class="replique">${p.qui ? `<small>${h(p.qui)}</small>` : ''}<button class="dire" data-dire="${h(p.en || p)}" aria-label="Écouter ce passage"><span lang="en">${h(p.en || p)}</span>${SON}</button></div>`).join('')}</div>` : ''}
      <div class="pile espace"><button class="bouton ${dialogue ? '' : 'plein'}" id="questions">Répondre aux ${c.questions.length} questions</button></div>`);
    $('#toutLire').addEventListener('click', () => lireSuite(textes));
    $('#voir').addEventListener('click', () => { visible = !visible; montrer(); });
    $('#questions').addEventListener('click', () => lancerSerie(c.titre, c.questions.map((item) => ({ type: 'choix', item })), { refaire: montrer, fini: () => consigner({ e: 'texte', i: `${idLecon}/${id}` }) }));
  };
  nettoyer = silence;
  montrer();
}

/* ---------- Séries d'exercices ---------- */
const TEMPS = ['Present Simple', 'Present Continuous', 'Past Simple', 'Past Continuous', 'Present Perfect', 'Present Perfect Continuous'];
const melange = (t) => choisir(t, t.length, () => '');

const avecMarques = (p, indices) => h(p)
  .replace(/\[(.+?)\]/g, '<span class="verbe">$1</span>')
  .replace(/\{(.+?)\}/g, indices ? '<mark>$1</mark>' : '$1');

function exercice(type) {
  const x = EXERCICES[type];
  const banque = x ? x.banque() : [];
  if (!banque.length) return accueil();
  lancerSerie(x.titre, choisir(banque, LONGUEUR, x.cle).map((item) => ({ type, item })), { refaire: () => exercice(type) });
}

// Douze questions de tous les types, avec en priorité ce qui est à revoir, puis une dernière étape pour s'exprimer ou comprendre.
function seance() {
  const parType = { traduire: 2, comprendre: 1, choix: 2, temps: 1, conjugaison: 1, corriger: 1, ordre: 1, dictee: 1, entendre: 1, verbes: 1 };
  const questions = Object.entries(parType).flatMap(([type, n]) => choisir(EXERCICES[type].banque(), n, EXERCICES[type].cle).map((item) => ({ type, item })));
  lancerSerie('Séance du jour', melange(questions), { refaire: seance, etape: ateliers?.derniereEtape() });
}

/* ---------- Points faibles ---------- */
const notionDe = (type, item) => (type === 'dictee' ? 'dictee' : type === 'verbes' ? 'irreguliers' : item.notion);

// Notions où la dernière réponse est fausse pour au moins deux questions, les plus fragiles d'abord.
function pointsFaibles() {
  const bilans = new Map(notions.map((n) => [n.id, { ...n, vues: 0, ratees: [], reste: [] }]));
  for (const [type, x] of Object.entries(EXERCICES)) {
    if (type === 'verbesTous') continue;
    for (const item of x.banque()) {
      const b = bilans.get(notionDe(type, item));
      if (!b) continue;
      const n = niveau(x.cle(item));
      if (n !== undefined) b.vues++;
      (n === 0 ? b.ratees : b.reste).push({ type, item });
    }
  }
  const part = (b) => b.ratees.length / b.vues;
  return [...bilans.values()].filter((b) => b.vues >= 3 && b.ratees.length >= 2).sort((a, b) => part(b) - part(a) || b.ratees.length - a.ratees.length);
}

function faibles(id) {
  const liste = pointsFaibles();
  if (id) {
    const b = liste.find((x) => x.id === id);
    if (!b) { location.hash = '#/faibles'; return; }
    const cle = (q) => EXERCICES[q.type].cle(q.item);
    const ratees = choisir(b.ratees, LONGUEUR, cle);
    lancerSerie(b.titre, melange([...ratees, ...choisir(b.reste, LONGUEUR - ratees.length, cle)]), { refaire: () => faibles(id) });
    return;
  }
  afficher(`${retour()}<h1>Mes points faibles</h1>
    <p class="espace">${liste.length ? 'Les notions où tes dernières réponses étaient souvent fausses. Une question réussie sort de la liste.' : 'Rien à signaler pour l’instant. Une notion apparaît ici quand au moins deux de ses questions sont ratées.'}</p>
    ${liste.length ? `<div class="liste">${liste.slice(0, 5).map((b) => entree(`#/faibles/${b.id}`, h(b.titre), `${b.ratees.length} à reprendre sur ${b.vues} questions vues`)).join('')}</div>` : '<div class="pile"><button class="bouton plein" data-aller="#/seance">Séance du jour</button></div>'}`);
}

/* ---------- Carnet d'erreurs ---------- */
// Les questions dont la dernière réponse est fausse, retrouvées dans les leçons choisies.
function carnet() {
  const connues = new Map();
  for (const [type, x] of Object.entries(EXERCICES)) if (type !== 'verbes') for (const item of x.banque()) connues.set(x.cle(item), { type, item });
  return erreursEnCours(lireHistorique()).filter((e) => connues.has(e.i)).map((e) => ({ ...connues.get(e.i), ecrit: e.s, fois: e.fois }));
}
function erreurs() {
  const liste = carnet();
  const lot = liste.slice(0, LONGUEUR);
  afficher(`${retour()}<h1>Mon carnet d'erreurs</h1>
    <p class="espace">${liste.length ? 'Tes réponses à reprendre, les plus récentes d’abord. Une réponse juste du premier coup sort du carnet.' : 'Le carnet est vide. Une réponse fausse dans un exercice s’ajoute ici.'}</p>
    ${lot.length ? `<button class="bouton plein" id="refaire">${lot.length > 1 ? `Refaire ces ${lot.length} questions` : 'Refaire cette question'}</button>
      <div class="espace">${lot.map((q) => { const [en, note] = RAPPEL[q.type](q.item); return `<div class="exemple"><p class="doux petit">${EXERCICES[q.type].titre}${q.fois > 1 ? `, raté ${q.fois} fois` : ''}</p>
        <p class="rate"${['comprendre', 'temps'].includes(q.type) ? '' : ' lang="en"'}>${q.ecrit ? h(q.ecrit) : 'Pas de réponse'}</p>${en ? dire(en) : ''}<p class="doux">${h(note)}</p></div>`; }).join('')}</div>
      ${liste.length > lot.length ? `<p class="doux">Encore ${liste.length - lot.length} ensuite.</p>` : ''}` : '<div class="pile"><button class="bouton plein" data-aller="#/seance">Séance du jour</button></div>'}`);
  $('#refaire')?.addEventListener('click', () => lancerSerie("Mon carnet d'erreurs", melange(lot), { refaire: erreurs }));
}

// Garde la réponse dans l'historique. Une réponse fausse est gardée en entier, pour le bilan.
function garderTrace(type, item, juste, saisie = '') {
  const attendu = type === 'comprendre' ? item.fr : type === 'choix' ? phraseChoix(item) ?? `${item.question} ${item.reponse}` : type === 'temps' ? `${item.reponse} : « ${sansMarques(item.phrase)} »` : RAPPEL[type](item)[0];
  consigner({ e: type, i: EXERCICES[type].cle(item), j: juste ? 1 : 0, n: notionDe(type === 'verbesTous' ? 'verbes' : type, item), ...(juste ? {} : { s: saisie.slice(0, 200), a: attendu }) });
}

// Une seule question, posée par un jeu. suite(juste) reprend la partie ; quitter() y revient sans répondre.
function questionDeJeu(entete, suite, quitter) {
  const types = ['choix', 'temps', 'traduire', 'conjugaison', 'verbes'].filter((t) => EXERCICES[t].banque().length);
  const type = types[Math.floor(Math.random() * types.length)];
  const x = EXERCICES[type];
  const [item] = choisir(x.banque(), 1, x.cle);
  let resultat = false;
  const s = {
    type,
    item,
    reprise: false,
    entete: () => entete,
    valider(juste, saisie) { resultat = juste; noter(x.cle(item), juste); garderTrace(type, item, juste, saisie); },
    repecher() { resultat = true; noter(x.cle(item), true); repecherDernier(x.cle(item)); },
    avis: (...a) => montrerAvis(s, () => { silence(); suite(resultat); }, ...a),
  };
  x.poser(item, s);
  $('[data-grille]').addEventListener('click', quitter);
}

function montrerAvis(serie, continuer, classe, texte, corps, equivalent = false) {
  $('#avis').innerHTML = `<div class="avis ${classe}"><b class="titre">${texte}</b>${corps}${equivalent && !serie.reprise ? '<button class="lien" id="repecher">Ma réponse voulait dire la même chose</button>' : ''}${classe === 'faux' ? '<button class="lien" id="noter">Noter pour ma prof</button>' : ''}</div><button class="bouton plein" id="suivant">Continuer</button>`;
  $('#repecher')?.addEventListener('click', (e) => { serie.repecher(); e.target.replaceWith('Compté juste.'); });
  $('#noter')?.addEventListener('click', (e) => {
    const [en, note] = RAPPEL[serie.type](serie.item);
    e.target.replaceWith(noterPourLaProf(`À m'expliquer : « ${en || note} »`) ? 'Noté dans « Préparer mon cours ».' : 'Le téléphone n’a pas pu garder cette note.');
  });
  $('#suivant').addEventListener('click', continuer);
  $('#suivant').focus({ preventScroll: true });
  $('#suivant').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Ce que chaque exercice montre dans le bilan : la phrase juste et son explication.
const RAPPEL = {
  traduire: (x) => [x.en, x.fr],
  comprendre: (x) => [x.en, x.fr],
  choix: (x) => [phraseChoix(x), phraseChoix(x) ? x.pourquoi : `${x.question} ${x.reponse}`],
  temps: (x) => [sansMarques(x.phrase), x.reponse],
  conjugaison: (x) => [phraseConjugaison(x), x.pourquoi],
  corriger: (x) => [x.justes[0], x.pourquoi],
  ordre: (x) => [x.en, x.fr],
  dictee: (x) => [x.en, x.temps ? x.temps.reponse : x.fr],
  entendre: (x) => [x.en, `À ne pas confondre avec ${x.contraste}`],
  verbes: (x) => [troisFormes(x), x.fr],
  verbesTous: (x) => [troisFormes(x), x.fr],
};

// etape : activité proposée à la fin (séance du jour). fini : appelée une fois, quand toutes les questions sont faites.
function lancerSerie(titre, questions, { refaire, etape = null, fini = () => {} }) {
  const file = questions.map((q) => ({ ...q, reprise: false }));
  const rates = [];
  let i = 0;
  let justes = 0;
  const cle = (q) => EXERCICES[q.type].cle(q.item);

  const serie = {
    get type() { return file[i].type; },
    get item() { return file[i].item; },
    get reprise() { return file[i].reprise; },
    entete: () => `${retour('#/', 'Quitter')}
      <div class="avance" role="progressbar" aria-valuemin="0" aria-valuemax="${file.length}" aria-valuenow="${i}" aria-label="Avancement"><i style="width:${(i / file.length) * 100}%"></i></div>
      ${file[i].reprise ? '<p class="doux petit">On reprend une réponse ratée.</p>' : ''}`,
    // Une question ratée revient une fois à la fin de la série.
    valider(juste, saisie) {
      const q = file[i];
      if (q.reprise) return;
      noter(cle(q), juste);
      garderTrace(q.type, q.item, juste, saisie);
      if (juste) justes++;
      else { rates.push(q); file.push({ ...q, reprise: true }); }
    },
    // Permet de compter juste une réponse équivalente que l'app ne connaît pas.
    repecher() {
      const q = file[i];
      if (q.reprise) return;
      noter(cle(q), true);
      repecherDernier(cle(q));
      justes++;
      rates.splice(rates.indexOf(q), 1);
      file.splice(file.findIndex((f) => f.reprise && f.item === q.item && f.type === q.type), 1);
    },
    avis: (...a) => montrerAvis(serie, suivant, ...a),
  };

  const poser = () => EXERCICES[file[i].type].poser(file[i].item, serie);
  const suivant = () => { silence(); i++; if (i < file.length) poser(); else bilan(); };

  function bilan() {
    fini();
    afficher(`${retour()}<h1>${h(titre)}</h1>
      <p class="score">${justes} / ${questions.length}</p>
      <p>${rates.length ? 'Juste du premier coup. Ces points reviendront en priorité :' : 'Tout est juste du premier coup.'}</p>
      ${rates.map((q) => { const [en, note] = RAPPEL[q.type](q.item); return `<div class="exemple">${en ? dire(en) : ''}<p class="doux">${h(note)}</p></div>`; }).join('')}
      ${etape ? `<div class="avis neutre"><b class="titre">Dernière étape : ${etape.nom}</b><p>Quelques minutes pour utiliser ton anglais.${etape.vers.startsWith('#/email') ? ' Trois phrases suffisent : ton brouillon est gardé.' : ''}</p><button class="bouton plein" data-aller="${etape.vers}">Continuer la séance</button></div>` : ''}
      <div class="pile espace">
        ${rates.length ? `<button class="bouton ${etape ? '' : 'plein'}" id="erreurs">Refaire mes erreurs</button>` : ''}
        <button class="bouton ${rates.length || etape ? '' : 'plein'}" id="encore">Recommencer</button>
        <button class="bouton" data-aller="#/">Accueil</button>
      </div>`);
    $('#erreurs')?.addEventListener('click', () => lancerSerie(titre, rates, { refaire }));
    $('#encore').addEventListener('click', refaire);
  }

  poser();
}

// Boutons de choix : montre la bonne réponse et appelle suite(juste).
function brancherChoix(zone, reponse, suite) {
  const boutons = [...zone.querySelectorAll('[data-choix]')];
  boutons.forEach((b) => b.addEventListener('click', () => {
    const juste = b.dataset.choix === reponse;
    boutons.forEach((o) => { o.disabled = true; if (o.dataset.choix === reponse) o.classList.add('bon'); });
    if (!juste) b.classList.add('mauvais');
    suite(juste, b.dataset.choix);
  }));
}
const boutonsChoix = (options, langue = '') => `<div class="pile choix">${options.map((o) => `<button class="bouton" data-choix="${h(o)}" ${langue ? `lang="${langue}"` : ''}>${h(o)}</button>`).join('')}</div>`;
const tempsProposes = () => { const connus = new Set(tous('temps').map((t) => t.reponse)); return TEMPS.filter((t) => connus.has(t)); };

function poserTemps(item, s) {
  afficher(`${s.entete()}<p class="doux">À quel temps est le verbe souligné ?</p>
    <p class="question" lang="en">${avecMarques(item.phrase, false)}</p>
    ${boutonsChoix(tempsProposes())}<div id="avis" aria-live="polite"></div>`);
  brancherChoix(racine, item.reponse, (juste, choisi) => {
    $('.question').innerHTML = avecMarques(item.phrase, true);
    s.valider(juste, choisi);
    s.avis(juste ? 'juste' : 'faux', juste ? 'Juste' : `C'est le ${item.reponse}`, `<p>${h(item.pourquoi)}</p>${dire(sansMarques(item.phrase))}`);
  });
}

function poserChoix(item, s) {
  const phrase = phraseChoix(item);
  afficher(`${s.entete()}<p class="question ${phrase || item.question.length < 60 ? '' : 'courte'}">${h(item.question).replace('___', '<span class="trou">&nbsp;</span>')}</p>
    ${boutonsChoix(melange(item.options))}<div id="avis" aria-live="polite"></div>`);
  brancherChoix(racine, item.reponse, (juste, choisi) => {
    if (phrase) $('.trou').textContent = item.reponse;
    s.valider(juste, choisi);
    s.avis(juste ? 'juste' : 'faux', juste ? 'Juste' : 'Pas encore', `<p>${h(item.pourquoi)}</p>${phrase ? dire(phrase) : ''}`);
  });
}

function poserEntendre(item, s) {
  afficher(`${s.entete()}<p class="doux">Écoute, puis choisis le mot entendu.</p>
    <button class="bouton plein" id="ecouter">Écouter</button>
    <div class="espace">${boutonsChoix(melange([item.en, item.contraste]), 'en')}</div><div id="avis" aria-live="polite"></div>`);
  $('#ecouter').addEventListener('click', () => lire(item.en));
  lire(item.en);
  brancherChoix(racine, item.en, (juste, choisi) => {
    s.valider(juste, choisi);
    s.avis(juste ? 'juste' : 'faux', juste ? 'Juste' : `C'était « ${h(item.en)} »`, `<p>Compare les deux :</p>${dire(item.en)}${dire(item.contraste)}`);
  });
}

function poserOrdre(item, s) {
  // Sans majuscule ni point final, qui donneraient la place du premier et du dernier mot.
  const mots = item.en.replace(/[.?!]$/, '').split(' ').map((m, n) => (n === 0 && !/^I($|')/.test(m) ? m.toLowerCase() : m));
  let ordre = mots.map((_, n) => n);
  do ordre = melange(ordre); while (mots.length > 2 && ordre.every((n, k) => n === k));
  const choisis = [];
  afficher(`${s.entete()}<p class="doux">Construis la phrase en anglais.</p><p class="question courte">${h(item.fr)}</p>
    <div class="phrase-ordre" id="phrase" aria-label="Ta phrase" aria-live="polite"></div><div class="mots" id="mots"></div>
    <div class="pile espace" id="actions"><button class="bouton plein" id="verifier" disabled>Vérifier</button></div><div id="avis" aria-live="polite"></div>`);
  const maj = () => {
    $('#phrase').innerHTML = choisis.map((n, k) => `<button class="mot-tuile" data-retirer="${k}" lang="en">${h(mots[n])}</button>`).join('');
    $('#mots').innerHTML = ordre.map((n) => `<button class="mot-tuile" data-ajouter="${n}" lang="en" ${choisis.includes(n) ? 'disabled' : ''}>${h(mots[n])}</button>`).join('');
    $('#verifier').disabled = choisis.length < mots.length;
  };
  const surClic = (e) => {
    const b = e.target.closest('[data-ajouter], [data-retirer]');
    if (!b) return;
    if (b.dataset.ajouter) choisis.push(Number(b.dataset.ajouter));
    else choisis.splice(Number(b.dataset.retirer), 1);
    maj();
  };
  $('#phrase').addEventListener('click', surClic);
  $('#mots').addEventListener('click', surClic);
  $('#verifier').addEventListener('click', () => {
    const juste = corrigerPhrase(choisis.map((n) => mots[n]).join(' '), [item.en, ...(item.autres || [])]).etat === 'juste';
    $('#phrase').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    $('#mots').remove();
    $('#actions').remove();
    s.valider(juste, choisis.map((n) => mots[n]).join(' '));
    s.avis(juste ? 'juste' : 'faux', juste ? 'Juste' : "Pas tout à fait dans l'ordre", `${juste ? '' : '<p>La phrase attendue :</p>'}${dire(item.en)}`, !juste);
  });
  maj();
}

const CHAMP = (id, langue, libelle) => `<input class="champ" id="${id}" type="text" lang="${langue}" aria-label="${libelle}" placeholder="${libelle}" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done">`;

function poserVerbe(item, s) {
  afficher(`${s.entete()}<p class="doux">${h(item.fr)}</p><p class="question" lang="en">${h(item.base)}</p>
    <form id="reponse" class="pile" autocomplete="off">${CHAMP('passe', 'en', item.base === 'be' ? 'Prétérit (was / were)' : 'Prétérit, 2e colonne')}${CHAMP('participe', 'en', 'Participe passé, 3e colonne')}
      <button class="bouton plein" type="submit">Vérifier</button><button class="lien" type="button" id="passer">Je ne sais pas</button></form>
    <div id="avis" aria-live="polite"></div>`);
  $('#passe').focus({ preventScroll: true });
  const corriger = () => {
    const a = corrigerForme($('#passe').value, item.passe);
    const b = corrigerForme($('#participe').value, item.participe);
    racine.querySelectorAll('.champ').forEach((c, n) => { c.disabled = true; c.classList.add((n ? b : a) ? 'bon' : 'mauvais'); });
    $('#reponse button[type=submit]').remove();
    $('#passer').remove();
    const f = familles.find((x) => x.verbes.includes(item));
    s.valider(a && b, [...racine.querySelectorAll('.champ')].map((c) => c.value.trim() || '…').join(', '));
    s.avis(a && b ? 'juste' : 'faux', a && b ? 'Juste' : a ? 'Le participe est à revoir' : b ? 'Le prétérit est à revoir' : 'Pas encore', `${dire(troisFormes(item))}<p>Famille : ${h(f.titre)}</p>`);
  };
  $('#reponse').addEventListener('submit', (e) => {
    e.preventDefault();
    const vide = [...racine.querySelectorAll('.champ')].find((c) => !c.value.trim());
    if (vide) vide.focus(); else corriger();
  });
  $('#passer').addEventListener('click', corriger);
}

// Vocabulaire, conjugaison, phrase à corriger et dictée : une seule réponse à écrire.
function poserEcrit(item, s) {
  const type = s.type;
  const langue = type === 'comprendre' ? 'fr' : 'en';
  const trouExemple = type === 'traduire' && item.phrase.toLowerCase().includes(item.en.toLowerCase())
    ? h(item.phrase).replace(new RegExp(item.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '<span class="trou">&nbsp;</span>') : '';
  const enonce = {
    traduire: () => `<p class="doux">Comment dit-on en anglais ?</p><p class="question">${h(item.fr)}</p>${trouExemple ? `<p class="doux" lang="en">${trouExemple}</p>` : ''}`,
    comprendre: () => `<p class="doux">Que veut dire ce mot ?</p><div class="question">${dire(item.en)}</div>`,
    conjugaison: () => `<p class="doux">Complète avec : <b lang="en">${h(item.verbe)}</b></p><p class="question" lang="en">${h(item.avant)} <span class="trou">&nbsp;</span> ${h(item.apres)}</p>`,
    corriger: () => `<p class="doux">Il y a une erreur. Réécris la phrase correctement.</p><p class="question" lang="en">${h(item.faux)}</p>`,
    dictee: () => `<p class="doux">Écoute et écris la phrase.</p><div class="rangee" style="margin-bottom:18px"><button class="bouton plein" id="ecouter">Écouter</button><button class="bouton" id="lentement">Lentement</button></div>`,
  }[type]();
  afficher(`${s.entete()}${enonce}
    <form id="reponse" class="pile" autocomplete="off">${CHAMP('saisie', langue, 'Ta réponse')}
      <button class="bouton plein" type="submit">Vérifier</button><button class="lien" type="button" id="passer">Je ne sais pas</button></form>
    <div id="avis" aria-live="polite"></div>`);
  const saisie = $('#saisie');
  if (type === 'corriger') saisie.value = item.faux;
  if (type === 'dictee') {
    $('#ecouter').addEventListener('click', () => lire(item.en));
    $('#lentement').addEventListener('click', () => lireLentement(item.en));
    lire(item.en);
  }
  saisie.focus({ preventScroll: true });

  const corriger = (texte) => {
    const r = !texte ? { etat: 'faux' } : {
      traduire: () => corrigerVocabulaire(texte, item, 'en'),
      comprendre: () => corrigerVocabulaire(texte, item, 'fr'),
      conjugaison: () => corrigerConjugaison(texte, item),
      corriger: () => corrigerPhrase(texte, item.justes),
      dictee: () => corrigerDictee(texte, item.en),
    }[type]();
    const juste = r.etat === 'juste';
    const solution = { traduire: item.en, comprendre: item.fr, conjugaison: item.reponses?.[0], corriger: item.justes?.[0], dictee: item.en }[type];
    const phrase = { conjugaison: () => phraseConjugaison(item), corriger: () => item.justes[0], dictee: () => item.en }[type]?.() ?? item.phrase;
    saisie.disabled = true;
    $('#reponse button[type=submit]').remove();
    $('#passer').remove();
    if (type === 'conjugaison') $('.trou').textContent = solution;
    s.valider(juste, texte);
    const explication = r.conseil || (type === 'conjugaison' || type === 'corriger' ? item.pourquoi : '');
    const oublis = r.mots ? `<p class="compris" lang="en">${motsColores(r.mots)}</p>` : '';
    const montrerSolution = !juste && !oublis && type !== 'corriger' && type !== 'dictee';
    s.avis(juste ? 'juste' : 'faux', juste ? 'Juste' : r.etat === 'presque' ? "Presque, vérifie l'orthographe" : 'Pas encore', `
      ${montrerSolution ? `<p>Réponse : <b lang="${langue}">${h(solution)}</b></p>` : ''}
      ${explication ? `<p>${h(explication)}</p>` : ''}${oublis}
      ${dire(phrase)}
      ${type === 'dictee' && item.temps ? `<div id="quel-temps"><p>Et à quel temps est cette phrase ?</p>${boutonsChoix(tempsProposes())}</div>` : ''}
      ${type === 'dictee' && item.fr ? `<p>${h(item.fr)}</p>` : ''}`,
    !juste && !!texte && ['traduire', 'comprendre', 'corriger'].includes(type));
    if ($('#quel-temps')) brancherChoix($('#quel-temps'), item.temps.reponse, () => $('#quel-temps').insertAdjacentHTML('beforeend', `<p style="margin-top:10px">${h(item.temps.pourquoi)}</p>`));
  };
  $('#reponse').addEventListener('submit', (e) => {
    e.preventDefault();
    if (saisie.value.trim()) corriger(saisie.value);
    else saisie.focus();
  });
  $('#passer').addEventListener('click', () => corriger(''));
}

const motsColores = (mots) => mots.map((m) => `<span class="${m.ok ? '' : 'non'}">${m.mot === 'i' ? 'I' : h(m.mot)}</span>`).join(' ');

/* ---------- Parler ---------- */
function parler(idLecon, idGroupe) {
  const l = lecons.find((x) => x.id === idLecon);
  const g = l?.parler.find((x) => x.id === idGroupe);
  const origine = portee === 'tout' ? `#/lecon/${idLecon}/parler` : '#/';
  if (!g) return accueil();
  let i = 0;
  let enPhrase = false;

  const montrer = () => {
    const it = g.items[i];
    const texte = enPhrase && it.phrase ? it.phrase : it.en;
    afficher(`${portee === 'tout' ? retour(origine, h(l.titre)) : retour()}
      <p class="doux">${h(g.titre)}, ${i + 1} sur ${g.items.length}</p>
      <p class="petit">${h(g.conseil)}</p>
      ${it.phrase ? `<div class="bascule"><button data-mode="mot" aria-pressed="${!enPhrase}">Le mot</button><button data-mode="phrase" aria-pressed="${enPhrase}">La phrase</button></div>` : ''}
      <p class="cible ${texte.length > 18 ? 'longue' : ''}" lang="en">${h(texte)}</p>
      ${it.fr ? `<p class="doux">${h(it.fr)}</p>` : ''}
      ${it.contraste ? `<p class="doux">À ne pas confondre avec <b lang="en">${h(it.contraste)}</b></p>` : ''}
      <div class="rangee espace">
        <button class="bouton" id="normal">Écouter</button>
        <button class="bouton" id="lent">Lentement</button>
      </div>
      ${it.contraste ? '<button class="bouton" style="margin-top:10px" id="deux">Écouter les deux</button>' : ''}
      <div class="pile" style="margin-top:10px">
        <button class="bouton plein" id="essayer">À toi : parle</button>
        <div id="verdict" aria-live="polite"></div>
        <button class="bouton" id="enregistrer">M'enregistrer</button>
        <div id="prise"></div>
      </div>
      <div class="rangee espace">
        <button class="bouton" id="avant" ${i === 0 ? 'disabled' : ''}>Précédent</button>
        <button class="bouton" id="apres">${i === g.items.length - 1 ? 'Terminer' : 'Suivant'}</button>
      </div>`);
    racine.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { enPhrase = b.dataset.mode === 'phrase'; montrer(); }));
    $('#normal').addEventListener('click', () => lire(texte));
    $('#lent').addEventListener('click', () => lireLentement(texte));
    $('#deux')?.addEventListener('click', () => lireSuite([it.en, it.contraste]));
    $('#avant').addEventListener('click', () => { i--; montrer(); });
    $('#apres').addEventListener('click', () => { if (i === g.items.length - 1) location.hash = origine; else { i++; montrer(); } });
    brancherMicro(texte, it.contraste && !enPhrase ? it.contraste : null);
  };
  montrer();
}

let silences = 0; // essais de suite où le téléphone n'a rien renvoyé

// Relie les boutons « parle » et « m'enregistrer » de l'écran affiché.
function brancherMicro(texte, contraste, journal = () => {}) {
  const bParler = $('#essayer');
  const bPrise = $('#enregistrer');
  let enCours = null;
  let url = null;
  let quitte = false;
  nettoyer = () => { quitte = true; enCours?.arreter(); silence(); if (url) URL.revokeObjectURL(url); };

  if (!capacites.reconnaissance) {
    bParler.disabled = true;
    $('#verdict').innerHTML = "<div class=\"avis neutre\"><p>Ce navigateur ne sait pas vérifier la parole. Enregistre-toi et compare avec le modèle.</p></div>";
  }
  if (!capacites.micro || !capacites.enregistrement) bPrise.disabled = true;
  else bPrise.dataset.possible = 'oui';

  bParler.addEventListener('click', async () => {
    if (enCours) return enCours.arreter();
    bPrise.disabled = true;
    bParler.classList.add('actif');
    bParler.textContent = 'Un instant…';
    $('#verdict').innerHTML = '';
    const ecoute = ecouter(9000, false, () => { bParler.textContent = SANS_COUPURE ? 'Parle maintenant' : "Je t'écoute… appuie pour terminer"; });
    enCours = ecoute;
    let html = '';
    try {
      const entendu = await ecoute.resultat;
      silences = 0;
      journal('reconnaissance', `OK, compris « ${entendu} »`);
      const { mots, complet } = comparerParole(texte, entendu);
      consigner({ e: 'parole', i: texte, c: complet ? 1 : 0 });
      const confondu = contraste && comparerParole(contraste, entendu).complet;
      html = `<div class="avis ${complet ? 'juste' : 'faux'}">
        <b class="titre">${complet ? "C'est bien compris" : confondu ? `Le téléphone a compris « ${h(contraste)} »` : "Tout n'a pas été compris"}</b>
        ${mots.length > 1 ? `<p class="compris" lang="en">${motsColores(mots)}</p>` : ''}
        ${complet ? '' : `<p>Entendu : « <span lang="en">${h(entendu)}</span> »</p>`}
        <p class="petit">${complet ? 'Le mot est reconnaissable. Enregistre-toi pour comparer le son avec le modèle.' : 'Réécoute lentement, puis réessaie.'}</p></div>`;
    } catch (e) {
      journal('reconnaissance', `échec, code « ${e.message} »`);
      if (e.message === 'no-speech') silences++;
      // Deux silences de suite : le défaut vient sans doute du téléphone (signalé sous iOS 27, WebKit 321436).
      if (e.message !== 'interrompu') {
        html = `<div class="avis neutre"><p>${h(silences >= 2 ? `Toujours rien entendu. ${MICRO_BLOQUE}` : messageErreur(e.message))}</p>
          ${bPrise.dataset.possible ? '<p>Tu peux aussi t’enregistrer juste en dessous, puis comparer avec le modèle.</p>' : ''}</div>`;
      }
    }
    enCours = null;
    if (quitte) return;
    $('#verdict').innerHTML = html;
    bParler.classList.remove('actif');
    bParler.textContent = 'Réessayer';
    bPrise.disabled = !capacites.micro || !capacites.enregistrement;
  });

  bPrise.addEventListener('click', async () => {
    if (enCours) return enCours.arreter();
    bPrise.disabled = true;
    bParler.disabled = true;
    try {
      const prise = await enregistrer();
      if (quitte) return prise.arreter();
      enCours = prise;
      bPrise.disabled = false;
      bPrise.classList.add('actif');
      bPrise.textContent = "Arrêter l'enregistrement";
      const nouveau = await prise.resultat;
      if (quitte) { URL.revokeObjectURL(nouveau); return; }
      if (url) URL.revokeObjectURL(url);
      url = nouveau;
      $('#prise').innerHTML = '<p class="petit" style="margin:0">Ton enregistrement. Compare avec « Écouter ».</p>';
      const a = document.createElement('audio');
      a.controls = true;
      a.src = url;
      $('#prise').append(a);
      journal('enregistrement', 'OK, réécoute proposée');
    } catch (e) {
      journal('enregistrement', `échec, ${e.name} ${e.message}`);
      if (quitte) return;
      $('#prise').innerHTML = `<div class="avis neutre"><p>${h(e.name === 'NotAllowedError' ? messageErreur('not-allowed') : e.message === 'vide' ? `L'enregistrement est vide. ${MICRO_BLOQUE}` : "L'enregistrement n'a pas fonctionné.")}</p></div>`;
    }
    enCours = null;
    if (quitte) return;
    bPrise.classList.remove('actif');
    bPrise.textContent = 'Recommencer';
    bPrise.disabled = false;
    bParler.disabled = !capacites.reconnaissance;
  });
}

/* ---------- Test du son et du micro ---------- */
function testMicro() {
  const oui = (b) => (b ? 'oui' : 'non');
  const essais = {};
  const phrase = 'I received your request.';
  afficher(`${retour()}<h1>Test du son et du micro</h1>
    <p class="espace">Essaie les trois boutons, puis copie le résultat et envoie-le.</p>
    <p class="cible longue" lang="en">${phrase}</p>
    <div class="pile">
      <button class="bouton" id="normal">1. Écouter la voix</button>
      <button class="bouton plein" id="essayer">2. Parle</button><div id="verdict" aria-live="polite"></div>
      <button class="bouton" id="enregistrer">3. M'enregistrer</button><div id="prise"></div>
    </div>
    <h2>Résultat</h2><div class="rapport" id="rapport"></div>
    <button class="bouton espace" id="copier">Copier le résultat</button>`);
  const ecrire = () => {
    const r = $('#rapport');
    if (!r) return;
    r.textContent = [
      `Ouverte depuis l'écran d'accueil : ${oui(window.matchMedia('(display-mode: standalone)').matches || navigator.standalone)}`,
      `Adresse sécurisée : ${oui(window.isSecureContext)}`,
      `Voix intégrée : ${etatSons()}`,
      `Voix britanniques : ${voixBritanniques().map((v) => v.name).join(', ') || 'aucune'}`,
      `Reconnaissance vocale présente : ${oui(capacites.reconnaissance)}`,
      `Micro présent : ${oui(capacites.micro)}`,
      `Enregistrement présent : ${oui(capacites.enregistrement)}`,
      `Essai reconnaissance : ${essais.reconnaissance || 'pas encore fait'}`,
      `Essai enregistrement : ${essais.enregistrement || 'pas encore fait'}`,
      `Appareil : ${navigator.userAgent}`,
    ].join('\n');
  };
  brancherMicro(phrase, null, (quoi, texte) => { essais[quoi] = texte; ecrire(); });
  $('#normal').addEventListener('click', () => { lire(phrase); ecrire(); });
  $('#copier').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText($('#rapport').textContent); e.target.textContent = 'Copié'; }
    catch { e.target.textContent = 'Copie impossible : fais une capture d’écran'; }
  });
  ecrire();
  setTimeout(ecrire, 800);
}

/* ---------- Bilan de la semaine ---------- */
const NOMS_EXERCICES = {
  traduire: 'Vocabulaire vers l’anglais', comprendre: 'Vocabulaire vers le français', choix: 'Choisis', temps: 'Quel temps ?', conjugaison: 'Conjugue', corriger: 'Corrige la phrase', ordre: "Remets dans l'ordre",
  dictee: 'Écoute et écris', entendre: "Qu'entends-tu ?", verbes: 'Verbes irréguliers', verbesTous: 'Verbes irréguliers', 'examen-question': "Questions d'entraînement",
  fiche: 'Fiches ouvertes', parole: 'Essais de prononciation', dialogue: 'Dialogues terminés', sujet: 'Sujets à l’oral', email: 'E-mails écrits', texte: 'Textes et messages travaillés', logimage: 'Logimages terminés', puzzle: 'Puzzles terminés', enquete: 'Enquêtes résolues', examen: 'Entraînements de type examen',
};
const enMinutes = (s) => (s < 60 ? 'Moins d’une minute' : `${Math.round(s / 60)} min`);
const pourcent = (x) => Math.round((x.justes / (x.total ?? x.reponses)) * 100);

// Tout ce que montrent l'écran du bilan et le texte pour la prof, pour sept jours à partir de debut.
function preparerBilan(debut) {
  const b = calculerBilan(lireHistorique(), lireTemps(), debut);
  const titres = Object.fromEntries(notions.map((n) => [n.id, n.titre]));
  const jour = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const titre = `Du ${jour(debut)} au ${jour(decaler(debut, 6))}`;
  const exercices = {};
  for (const [e, n] of Object.entries(b.parExercice)) { const nom = NOMS_EXERCICES[e] || e; exercices[nom] = (exercices[nom] || 0) + n; }
  const rien = !b.secondes && !b.jours;
  const evolution = b.avant.reponses >= ASSEZ && b.reponses >= ASSEZ ? ` (${pourcent(b.avant)} % la semaine d'avant)` : '';
  const reussite = b.reponses >= ASSEZ ? `${pourcent(b)} % justes du premier coup${evolution}` : 'Trop peu de réponses pour un pourcentage';
  const erreurs = (n) => [...new Map(n.erreurs.filter((e) => e.ecrit).map((e) => [e.attendu, e])).values()].slice(-3);
  const texte = () => [`Bilan d'anglais. ${titre}`, `Temps actif estimé : ${enMinutes(b.secondes)}, sur ${b.jours} jour${b.jours > 1 ? 's' : ''}`, `${b.reponses} réponse${b.reponses > 1 ? 's' : ''}. ${reussite}.`,
    ...(b.difficiles.length ? ['', 'À revoir :', ...b.difficiles.flatMap((n) => [`- ${titres[n.id] || n.id} : ${n.justes} sur ${n.total}`, ...erreurs(n).map((x) => `  écrit : ${x.ecrit} / attendu : ${x.attendu}`)])] : []),
    ...(b.progres.length ? ['', 'En progrès :', ...b.progres.map((n) => `- ${titres[n.id] || n.id} : de ${pourcent(n.avant)} % à ${pourcent(n)} %`)] : []),
    '', 'Travail fait :', ...Object.entries(exercices).map(([nom, n]) => `- ${nom} : ${n}`)].join('\n');
  return { b, titres, titre, exercices, rien, reussite, erreurs, texte };
}

function bilanSemaine(decalage = 0) {
  const { b, titres, titre, exercices, rien, reussite, erreurs, texte } = preparerBilan(decaler(lundi(new Date()), -7 * decalage));
  afficher(`${retour()}<h1>Bilan de la semaine</h1><p class="espace"><b>${titre}</b></p>
    ${rien ? '<p>Rien d’enregistré cette semaine-là.</p>' : `<p class="score">${enMinutes(b.secondes)}</p>
      <p>de temps actif estimé, sur ${b.jours} jour${b.jours > 1 ? 's' : ''}${b.avant.secondes ? ` (${enMinutes(b.avant.secondes)} la semaine d'avant)` : ''}.</p>
      <p>${b.reponses} réponse${b.reponses > 1 ? 's' : ''}. ${reussite}.</p>
      ${b.difficiles.length ? `<h2>À revoir</h2>${b.difficiles.map((n) => `<h3>${h(titres[n.id] || n.id)}</h3><p>${n.justes} juste${n.justes > 1 ? 's' : ''} sur ${n.total}.</p>${erreurs(n).map((e) => `<div class="exemple"><p class="rate" lang="en">${h(e.ecrit)}</p><p lang="en">${h(e.attendu)}</p></div>`).join('')}`).join('')}` : ''}
      ${b.progres.length ? `<h2>En progrès</h2>${b.progres.map((n) => `<p>${h(titres[n.id] || n.id)} : de ${pourcent(n.avant)} % à ${pourcent(n)} %.</p>`).join('')}` : ''}
      <h2>Ce que tu as fait</h2><div class="liste">${Object.entries(exercices).sort((x, y) => y[1] - x[1]).map(([nom, n]) => `<div class="ligne-bilan"><span>${h(nom)}</span><span>${n}</span></div>`).join('')}</div>
      <button class="bouton espace" id="copier">Copier le bilan pour ma prof</button>`}
    <div class="rangee espace"><button class="bouton" id="avant">Semaine d'avant</button><button class="bouton" id="apres" ${decalage ? '' : 'disabled'}>Semaine d'après</button></div>`);
  $('#avant').addEventListener('click', () => bilanSemaine(decalage + 1));
  $('#apres').addEventListener('click', () => bilanSemaine(decalage - 1));
  $('#copier')?.addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(texte()); e.target.textContent = 'Copié'; } catch { e.target.textContent = 'Copie impossible : fais une capture d’écran'; }
  });
}

/* ---------- Préparer mon cours ---------- */
const bilanRecent = () => { const p = preparerBilan(decaler(new Date(), -6)); return p.rien ? '' : p.texte(); };
function emailsEcrits() {
  let brouillons = {};
  try { brouillons = JSON.parse(localStorage.getItem(CLE_BROUILLONS)) || {}; } catch { /* aucun */ }
  return lecons.flatMap((l) => l.emails || []).filter((m) => brouillons[m.id]?.trim()).map((m) => ({ id: m.id, titre: m.titre, situation: m.situation, texte: brouillons[m.id].trim() }));
}

/* ---------- Sauvegarde ---------- */
const jourFr = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function ecranSauvegarde() {
  const derniere = derniereSauvegarde();
  afficher(`${retour()}<h1>Sauvegarde</h1>
    <p class="espace">Ta progression est gardée sur ce téléphone seulement. Une sauvegarde permet de la retrouver si tu en changes ou si l'application est effacée.</p>
    <p class="doux">${questionsVues()} questions travaillées. ${derniere ? `Dernière sauvegarde&nbsp;: ${jourFr(derniere)}.` : 'Aucune sauvegarde pour l’instant.'}</p>
    <div class="pile"><button class="bouton plein" id="sauver">Sauvegarder</button><p class="petit doux">Garde le fichier hors du téléphone, par exemple dans tes e-mails ou ton espace en ligne.</p></div>
    <h2>Restaurer</h2>
    <p>Choisis un fichier de sauvegarde. Il remplacera la progression de ce téléphone.</p>
    <input class="hors-ecran" type="file" id="fichier"><label class="bouton" for="fichier">Choisir un fichier</label>
    <div id="avis" aria-live="polite"></div>`);
  const dire = (classe, texte) => { $('#avis').innerHTML = `<div class="avis ${classe}"><p>${texte}</p></div>`; };
  $('#sauver').addEventListener('click', async () => {
    try { if (await sauvegarder()) ecranSauvegarde(); }
    catch { dire('faux', 'La sauvegarde n’a pas fonctionné. Réessaie.'); }
  });
  $('#fichier').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    let s;
    try { s = lireSauvegarde(await f.text()); }
    catch { dire('faux', 'Ce fichier n’est pas une sauvegarde de l’application. Rien n’a été changé.'); return; }
    $('#avis').innerHTML = `<div class="avis neutre"><p>Sauvegarde du ${jourFr(s.date)}, ${Object.keys(s.progression).length} questions travaillées. Elle remplacera les ${questionsVues()} questions de ce téléphone.</p></div>
      <div class="pile"><button class="bouton plein" id="confirmer">Remplacer ma progression</button><button class="bouton" id="annuler">Annuler</button></div>`;
    $('#annuler').addEventListener('click', ecranSauvegarde);
    $('#confirmer').addEventListener('click', () => {
      try { restaurer(s); } catch { dire('faux', 'Le téléphone n’a pas pu enregistrer la sauvegarde.'); return; }
      location.hash = '#/';
      location.reload();
    });
  });
}

/* ---------- Navigation ---------- */
function router() {
  const [page, a, b] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'fiche') fiche(a, b);
  else if (page === 'lecon') sommaire(a, b);
  else if (page === 'exercice') exercice(a);
  else if (page === 'seance') seance();
  else if (page === 'faibles') faibles(a);
  else if (page === 'erreurs') erreurs();
  else if (page === 'cours') cours();
  else if (page === 'bilan') bilanSemaine();
  else if (ateliers && ['dialogue', 'sujet', 'email', 'entrainement'].includes(page)) ateliers[page](a);
  else if (page === 'sauvegarde') ecranSauvegarde();
  else if (page === 'verbes') listeVerbes();
  else if (jeux && ['logimage', 'puzzle', 'enquete'].includes(page)) jeux[page](a);
  else if (page === 'comprendre') comprendreTexte(a, b);
  else if (page === 'parler') parler(a, b);
  else if (page === 'micro') testMicro();
  else accueil();
}

const CLE_CODE = 'anglais-code';

// Version publiée : demande le code une fois, puis le garde sur le téléphone.
async function deverrouiller(coffre) {
  let code = null;
  try { code = localStorage.getItem(CLE_CODE); } catch { /* demandé à chaque ouverture */ }
  if (code) {
    try { return await ouvrir(coffre, code); } catch { /* code changé : on le redemande */ }
  }
  return new Promise((ok) => {
    afficher(`<h1>Anglais</h1>
      <p class="espace">Entre ton code d'accès. Il ne sera demandé qu'une fois.</p>
      <form id="acces" class="pile">
        <input class="champ" id="code" type="text" aria-label="Code d'accès" placeholder="Code d'accès" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="go">
        <button class="bouton plein" type="submit">Ouvrir</button>
      </form>
      <div id="avis" aria-live="polite"></div>`);
    $('#acces').addEventListener('submit', async (e) => {
      e.preventDefault();
      const saisi = $('#code').value;
      const b = $('#acces button');
      if (!saisi.trim() || b.disabled) return;
      b.disabled = true;
      b.textContent = 'Ouverture…';
      try {
        const contenu = await ouvrir(coffre, saisi);
        try { localStorage.setItem(CLE_CODE, saisi); } catch { /* sans importance */ }
        ok(contenu);
      } catch {
        $('#avis').innerHTML = '<div class="avis faux"><p>Ce code ne fonctionne pas. Vérifie chaque caractère, les tirets sont facultatifs.</p></div>';
        b.disabled = false;
        b.textContent = 'Ouvrir';
      }
    });
  });
}

// Après une mise à jour, retire du téléphone les paquets de sons remplacés.
async function oublierSons(gardes) {
  if (!window.caches) return;
  for (const nom of await caches.keys()) {
    if (!nom.startsWith('anglais-')) continue;
    const c = await caches.open(nom);
    for (const q of await c.keys()) if (/\/sons-/.test(q.url) && !gardes.some((g) => q.url.endsWith(g))) await c.delete(q);
  }
}

// Une nouvelle version attend l'accord de l'élève, ou la prochaine ouverture : jamais de coupure en plein exercice.
let nouvelleVersion = null;
function suivreMiseAJour(r) {
  const prete = () => {
    if (!r.waiting || !navigator.serviceWorker.controller) return;
    nouvelleVersion = r.waiting;
    if ($('#portee')) accueil();
  };
  prete();
  r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', prete));
}
function installerVersion() {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  nouvelleVersion.postMessage('activer');
}

async function demarrer() {
  const chiffre = document.querySelector('meta[name="contenu"]').content === 'chiffre';
  // La copie hors connexion ne sert qu'en ligne : sur l'ordinateur, elle ressortirait d'anciens sons.
  if (chiffre && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').then(suivreMiseAJour).catch(() => {});
  try {
    const json = async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); };
    const tampon = async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); return r.arrayBuffer(); };
    let sons;
    let contenuNotions;
    let contenuJeux;
    if (chiffre) {
      ({ lecons, familles, jeux: contenuJeux, notions: contenuNotions, sons } = await deverrouiller(await json('data/programme.json')));
      chargerSons(sons, async (p) => ouvrirPaquet(await tampon('data/' + p), sons.cle)).then(() => oublierSons(sons.paquets));
    } else {
      const index = await json('data/lecons.json');
      [lecons, familles, contenuJeux, contenuNotions, sons] = await Promise.all([Promise.all(index.map((l) => json('data/' + l.fichier))), json('data/verbes.json'), json('data/jeux.json'), json('data/notions.json'), json('data/sons.json').catch(() => null)]);
      if (sons) chargerSons(sons, (p) => tampon('data/' + p));
    }
    notions = contenuNotions || [];
    ateliers = creerAteliers({ $, h, dire, afficher, retour, entree, lecons: actives, surSortie: (f) => { nettoyer = f; } });
    cours = creerCours({ $, h, afficher, retour, bilan: bilanRecent, emails: emailsEcrits });
    if (contenuJeux) jeux = creerJeux({ $, h, dire, afficher, retour, entree, jeux: contenuJeux, question: questionDeJeu, vocabulaire: () => tous('vocabulaire'), verbes: tousVerbes });
  } catch (e) {
    racine.innerHTML = `<h1>Anglais</h1><p class="espace">Le contenu n’a pas pu être chargé. Vérifie la connexion, puis réessaie.</p>
      <button class="bouton plein" onclick="location.reload()">Réessayer</button><p class="doux petit">Détail : ${h(e?.message || e)}</p>`;
    return;
  }
  try { portee = localStorage.getItem(CLE_PORTEE) || 'tout'; } catch { /* valeur par défaut */ }
  if (portee !== 'tout' && !lecons.some((l) => l.id === portee)) portee = 'tout';
  compterTemps();
  navigator.storage?.persist?.().catch(() => {}); // demande au téléphone de ne pas effacer la progression
  window.addEventListener('hashchange', router);
  router();
}
demarrer();
