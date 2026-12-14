import { corrigerConjugaison, corrigerVocabulaire, comparerParole } from './correction.js';
import { noter, choisir, acquis } from './progression.js';
import { ouvrir } from './coffre.js';
import { capacites, lire, silence, ecouter, enregistrer, messageErreur, voixBritanniques } from './audio.js';

const racine = document.getElementById('app');
const LONGUEUR = 10;
let lecons = [];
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

/* ---------- Accueil ---------- */
const EXERCICES = {
  traduire: { titre: 'Vocabulaire', detail: 'Français vers anglais', champ: 'vocabulaire', cle: (x) => x.id + '>en' },
  comprendre: { titre: 'Vocabulaire', detail: 'Anglais vers français', champ: 'vocabulaire', cle: (x) => x.id + '>fr' },
  temps: { titre: 'Quel temps ?', detail: "Reconnaître le temps et l'indice", champ: 'temps', cle: (x) => x.id },
  conjugaison: { titre: 'Conjugue', detail: 'Écrire la bonne forme du verbe', champ: 'conjugaison', cle: (x) => x.id },
};

function accueil() {
  const choix = lecons.length > 1
    ? `<select id="portee" aria-label="Choisir la leçon">
        <option value="tout">Tout le programme</option>
        ${lecons.map((l) => `<option value="${l.id}" ${l.id === portee ? 'selected' : ''}>${h(l.titre)} : ${h(l.sousTitre)}</option>`).join('')}
      </select>`
    : `<p class="doux" style="margin-top:6px">${h(lecons[0].sousTitre)}</p>`;
  const fiches = actives().flatMap((l) => l.fiches.map((f) => `<button class="entree" data-aller="#/fiche/${l.id}/${f.id}"><strong>${h(f.titre)}</strong></button>`)).join('');
  const exos = Object.entries(EXERCICES).map(([k, x]) => {
    const ids = tous(x.champ).map(x.cle);
    return ids.length ? `<button class="entree" data-aller="#/exercice/${k}"><span><strong>${x.titre}</strong><small>${x.detail}</small></span><span class="compte">${acquis(ids)} / ${ids.length}</span></button>` : '';
  }).join('');
  const parler = actives().flatMap((l) => l.parler.map((g) => `<button class="entree" data-aller="#/parler/${l.id}/${g.id}"><strong>${h(g.titre)}</strong><span class="compte">${g.items.length}</span></button>`)).join('');

  afficher(`
    <h1>${lecons.length > 1 ? 'Anglais' : h(lecons[0].titre)}</h1>
    ${choix}
    <h2>Réviser</h2><div class="liste">${fiches}</div>
    <h2>S'entraîner</h2><div class="liste">${exos}</div>
    <h2>Parler</h2><div class="liste">${parler}</div>
    <p class="espace"><button class="lien" data-aller="#/micro">Tester le son et le micro</button></p>`);
  $('#portee')?.addEventListener('change', (e) => {
    portee = e.target.value;
    try { localStorage.setItem(CLE_PORTEE, portee); } catch { /* sans importance */ }
    accueil();
  });
}

/* ---------- Fiches ---------- */
const BLOCS = {
  texte: (b) => `<p class="espace">${h(b.texte)}</p>`,
  retenir: (b) => `<div class="retenir"><b>À retenir</b>${h(b.texte)}</div>`,
  comparaison: (b) => `<div class="comparaison">${[b.gauche, b.droite].map((c) => `<div><h3>${h(c.titre)}</h3><p>${h(c.texte)}</p><p class="indices" lang="en">${h(c.indices)}</p>${dire(c.exemple)}</div>`).join('')}</div>`,
  formes: (b) => `<h3>${h(b.titre)}</h3>${b.lignes.map(([s, r, e]) => `<div class="forme"><span class="signe">${h(s)}</span><div><div class="regle">${h(r)}</div>${dire(e)}</div></div>`).join('')}`,
  exemples: (b) => `<h3>${h(b.titre)}</h3>${b.lignes.map((l) => `<div class="exemple">${dire(l.en)}<p class="doux">${h(l.fr)}</p></div>`).join('')}`,
  frise: (b) => b.sorte === 'depart'
    ? `<div class="frise depart"><div class="trait"><span class="mot" style="left:0">${h(b.etiquette)}</span><span class="marque" style="left:0"></span><span class="mot maintenant">maintenant</span></div>${dire(b.en)}</div>`
    : `<div class="frise"><div class="trait"><span class="mot" style="left:38%">${h(b.etiquette)}</span><span class="marque" style="left:12%"></span><span class="marque" style="left:80%"></span></div>${dire(b.en)}</div>`,
};

function fiche(idLecon, idFiche) {
  const l = lecons.find((x) => x.id === idLecon);
  const f = l?.fiches.find((x) => x.id === idFiche);
  if (!f) return accueil();
  const suite = l.fiches[l.fiches.indexOf(f) + 1];
  afficher(`${retour()}<h1>${h(f.titre)}</h1>${f.blocs.map((b) => BLOCS[b.type](b)).join('')}
    <div class="pile espace"><button class="bouton plein" data-aller="${suite ? `#/fiche/${l.id}/${suite.id}` : '#/'}">${suite ? 'Fiche suivante' : "Retour à l'accueil"}</button></div>`);
}

/* ---------- Exercices ---------- */
const TEMPS = ['Present Simple', 'Present Continuous', 'Past Simple', 'Past Continuous', 'Present Perfect', 'Present Perfect Continuous'];

const avecMarques = (p, indices) => h(p)
  .replace(/\[(.+?)\]/g, '<span class="verbe">$1</span>')
  .replace(/\{(.+?)\}/g, indices ? '<mark>$1</mark>' : '$1');
const sansMarques = (p) => p.replace(/[[\]{}]/g, '');

function exercice(type) {
  const x = EXERCICES[type];
  const banque = x ? tous(x.champ) : [];
  if (!banque.length) return accueil();
  lancerSerie(type, choisir(banque, LONGUEUR, x.cle));
}

function lancerSerie(type, items) {
  const x = EXERCICES[type];
  const file = items.map((item) => ({ item, reprise: false }));
  const rates = [];
  let i = 0;
  let justes = 0;

  const suivant = () => {
    i++;
    if (i < file.length) poser(); else bilan();
  };

  // Note la réponse. Un item raté revient une fois à la fin de la série.
  const valider = (juste) => {
    const { item, reprise } = file[i];
    if (reprise) return;
    noter(x.cle(item), juste);
    if (juste) justes++;
    else { rates.push(item); file.push({ item, reprise: true }); }
  };

  // Permet de compter juste un synonyme que l'app ne connaît pas.
  const repecher = () => {
    const { item, reprise } = file[i];
    if (reprise) return;
    noter(x.cle(item), true);
    justes++;
    rates.splice(rates.indexOf(item), 1);
    file.splice(file.findIndex((f) => f.reprise && f.item === item), 1);
  };

  const entete = () => `${retour('#/', 'Quitter')}
    <div class="avance" role="progressbar" aria-valuemin="0" aria-valuemax="${file.length}" aria-valuenow="${i}" aria-label="Avancement"><i style="width:${(i / file.length) * 100}%"></i></div>
    ${file[i].reprise ? '<p class="doux petit">On reprend une réponse ratée.</p>' : ''}`;

  const montrerAvis = (classe, titre, corps) => {
    const a = $('#avis');
    a.innerHTML = `<div class="avis ${classe}"><b class="titre">${titre}</b>${corps}</div><button class="bouton plein" id="suivant">Continuer</button>`;
    $('#suivant').addEventListener('click', suivant);
    $('#suivant').focus({ preventScroll: true });
    $('#suivant').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  function poser() {
    const { item } = file[i];
    if (type === 'temps') return poserTemps(item);
    return poserEcrit(item);
  }

  function poserTemps(item) {
    const connus = new Set(tous('temps').map((t) => t.reponse));
    afficher(`${entete()}<p class="doux">À quel temps est le verbe souligné ?</p>
      <p class="question" lang="en">${avecMarques(item.phrase, false)}</p>
      <div class="pile choix">${TEMPS.filter((t) => connus.has(t)).map((t) => `<button class="bouton" data-temps="${t}">${t}</button>`).join('')}</div>
      <div id="avis" aria-live="polite"></div>`);
    racine.querySelectorAll('[data-temps]').forEach((b) => b.addEventListener('click', () => {
      const juste = b.dataset.temps === item.reponse;
      racine.querySelectorAll('[data-temps]').forEach((o) => {
        o.disabled = true;
        if (o.dataset.temps === item.reponse) o.classList.add('bon');
      });
      if (!juste) b.classList.add('mauvais');
      $('.question').innerHTML = avecMarques(item.phrase, true);
      valider(juste);
      montrerAvis(juste ? 'juste' : 'faux', juste ? 'Juste' : `C'est le ${item.reponse}`, `<p>${h(item.pourquoi)}</p>${dire(sansMarques(item.phrase))}`);
    }));
  }

  function poserEcrit(item) {
    const conj = type === 'conjugaison';
    const langue = type === 'comprendre' ? 'fr' : 'en';
    const enonce = conj
      ? `<p class="doux">Complète avec : <b lang="en">${h(item.verbe)}</b></p>
         <p class="question" lang="en">${h(item.avant)} <span class="trou">&nbsp;</span> ${h(item.apres)}</p>`
      : `<p class="doux">${langue === 'en' ? 'Comment dit-on en anglais ?' : 'Que veut dire ce mot ?'}</p>
         ${langue === 'en' ? `<p class="question">${h(item.fr)}</p>` : `<div class="question">${dire(item.en)}</div>`}`;
    afficher(`${entete()}${enonce}
      <form id="reponse" class="pile" autocomplete="off">
        <input class="champ" id="saisie" type="text" lang="${langue}" aria-label="Ta réponse" placeholder="Ta réponse" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done">
        <button class="bouton plein" type="submit">Vérifier</button>
        <button class="lien" type="button" id="passer">Je ne sais pas</button>
      </form>
      <div id="avis" aria-live="polite"></div>`);
    const saisie = $('#saisie');
    saisie.focus({ preventScroll: true });

    const corriger = (texte) => {
      const r = !texte ? { etat: 'faux' } : conj ? corrigerConjugaison(texte, item) : corrigerVocabulaire(texte, item, langue);
      const juste = r.etat === 'juste';
      const solution = conj ? item.reponses[0] : langue === 'en' ? item.en : item.fr;
      const phrase = conj ? `${item.avant} ${solution} ${item.apres}`.trim().replace(/ \(.*\)$/, '').replace(/^./, (c) => c.toUpperCase()) : item.phrase;
      saisie.disabled = true;
      $('#reponse button[type=submit]').remove();
      $('#passer').remove();
      if (conj) $('.trou').textContent = solution;
      valider(juste);
      const titre = juste ? 'Juste' : r.etat === 'presque' ? "Presque, vérifie l'orthographe" : 'Pas encore';
      montrerAvis(juste ? 'juste' : 'faux', titre, `
        ${juste ? '' : `<p>Réponse : <b lang="${langue}">${h(solution)}</b></p>`}
        ${r.conseil ? `<p>${h(r.conseil)}</p>` : conj ? `<p>${h(item.pourquoi)}</p>` : ''}
        ${dire(phrase)}
        ${!juste && !conj && texte && !file[i].reprise ? '<button class="lien" id="repecher">Ma réponse voulait dire la même chose</button>' : ''}`);
      $('#repecher')?.addEventListener('click', (e) => { repecher(); e.target.replaceWith('Compté juste.'); });
    };
    $('#reponse').addEventListener('submit', (e) => {
      e.preventDefault();
      if (saisie.value.trim()) corriger(saisie.value);
      else saisie.focus();
    });
    $('#passer').addEventListener('click', () => corriger(''));
  }

  function bilan() {
    const texteDe = (it) => (type === 'temps' ? sansMarques(it.phrase) : type === 'conjugaison' ? `${it.avant} ${it.reponses[0]} ${it.apres}`.trim() : it.en);
    const sousTexte = (it) => (type === 'temps' ? it.reponse : type === 'conjugaison' ? it.pourquoi : it.fr);
    afficher(`${retour()}<h1>${x.titre}</h1>
      <p class="score">${justes} / ${items.length}</p>
      <p>${rates.length ? 'Juste du premier coup. Ces points reviendront en priorité :' : 'Tout est juste du premier coup.'}</p>
      ${rates.map((it) => `<div class="exemple">${dire(texteDe(it))}<p class="doux">${h(sousTexte(it))}</p></div>`).join('')}
      <div class="pile espace">
        ${rates.length ? '<button class="bouton plein" id="erreurs">Refaire mes erreurs</button>' : ''}
        <button class="bouton ${rates.length ? '' : 'plein'}" id="encore">Nouvelle série</button>
      </div>`);
    $('#erreurs')?.addEventListener('click', () => lancerSerie(type, rates));
    $('#encore').addEventListener('click', () => exercice(type));
  }

  poser();
}

/* ---------- Parler ---------- */
function parler(idLecon, idGroupe) {
  const g = lecons.find((x) => x.id === idLecon)?.parler.find((x) => x.id === idGroupe);
  if (!g) return accueil();
  let i = 0;
  let enPhrase = false;

  const montrer = () => {
    const it = g.items[i];
    const texte = enPhrase && it.phrase ? it.phrase : it.en;
    afficher(`${retour()}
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
    $('#lent').addEventListener('click', () => lire(texte, 0.6));
    $('#deux')?.addEventListener('click', () => lire(`${it.en}. ${it.contraste}.`, 0.8));
    $('#avant').addEventListener('click', () => { i--; montrer(); });
    $('#apres').addEventListener('click', () => { if (i === g.items.length - 1) location.hash = '#/'; else { i++; montrer(); } });
    brancherMicro(texte, it.contraste && !enPhrase ? it.contraste : null);
  };
  montrer();
}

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

  bParler.addEventListener('click', async () => {
    if (enCours) return enCours.arreter();
    bPrise.disabled = true;
    bParler.classList.add('actif');
    bParler.textContent = "Je t'écoute… appuie pour terminer";
    $('#verdict').innerHTML = '';
    const ecoute = ecouter();
    enCours = ecoute;
    let html;
    try {
      const entendu = await ecoute.resultat;
      journal('reconnaissance', `OK, compris « ${entendu} »`);
      const { mots, complet } = comparerParole(texte, entendu);
      const confondu = contraste && comparerParole(contraste, entendu).complet;
      html = `<div class="avis ${complet ? 'juste' : 'faux'}">
        <b class="titre">${complet ? "L'iPhone t'a comprise" : confondu ? `L'iPhone a compris « ${h(contraste)} »` : "Tout n'a pas été compris"}</b>
        ${mots.length > 1 ? `<p class="compris" lang="en">${mots.map((m) => `<span class="${m.ok ? '' : 'non'}">${m.mot === 'i' ? 'I' : h(m.mot)}</span>`).join(' ')}</p>` : ''}
        ${complet ? '' : `<p>Entendu : « <span lang="en">${h(entendu)}</span> »</p>`}
        <p class="petit">${complet ? 'Le mot est reconnaissable. Enregistre-toi pour comparer le son avec le modèle.' : 'Réécoute lentement, puis réessaie.'}</p></div>`;
    } catch (e) {
      journal('reconnaissance', `échec, code « ${e.message} »`);
      html = `<div class="avis neutre"><p>${h(messageErreur(e.message))}</p></div>`;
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
      $('#prise').innerHTML = `<div class="avis neutre"><p>${h(e.name === 'NotAllowedError' ? messageErreur('not-allowed') : "L'enregistrement n'a pas fonctionné.")}</p></div>`;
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

/* ---------- Navigation ---------- */
function router() {
  const [page, a, b] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'fiche') fiche(a, b);
  else if (page === 'exercice') exercice(a);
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

async function demarrer() {
  const chiffre = document.querySelector('meta[name="contenu"]').content === 'chiffre';
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
    if (chiffre) lecons = await deverrouiller(await json('data/contenu.json'));
    else {
      const index = await json('data/lecons.json');
      lecons = await Promise.all(index.map((l) => json('data/' + l.fichier)));
    }
  } catch {
    racine.innerHTML = '<h1>Anglais</h1><p class="espace">Le contenu n’a pas pu être chargé. Vérifie la connexion, puis rouvre l’application.</p>';
    return;
  }
  try { portee = localStorage.getItem(CLE_PORTEE) || 'tout'; } catch { /* valeur par défaut */ }
  if (portee !== 'tout' && !lecons.some((l) => l.id === portee)) portee = 'tout';
  window.addEventListener('hashchange', router);
  router();
}
demarrer();
