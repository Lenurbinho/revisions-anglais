// S'exprimer : dialogues, sujets à l'oral, e-mails, et l'entraînement de type examen qui les réunit.
// L'app repère des expressions et des erreurs connues. Elle ne note jamais une réponse libre.
import { contientExpression, repererErreurs } from './correction.js';
import { completer, remplir } from './textes.js';
import { capacites, lire, lireSuite, silence, ecouter, enregistrer, messageErreur, MICRO_BLOQUE } from './audio.js';
import { consigner, fait, dernierPassage, lireHistorique, CLE_BROUILLONS } from './suivi.js';
import { choisir } from './progression.js';

const melange = (t) => choisir(t, t.length, () => '');
// Le moins récemment fait d'abord ; au hasard entre ceux jamais faits.
export const moinsRecent = (sorte, liste, cle = (x) => x.id) => melange(liste).sort((a, b) => dernierPassage(sorte, cle(a)) - dernierPassage(sorte, cle(b)))[0];
const duree = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// outils : fonctions d'affichage fournies par app.js. surSortie(f) : f est appelée quand on quitte l'écran affiché.
export function creerAteliers({ $, h, dire, afficher, retour, entree, lecons, surSortie }) {
  const tout = (champ) => lecons().flatMap((l) => l[champ] || []);
  let silences = 0; // essais de suite où le micro n'a rien donné
  let prises = []; // enregistrements gardés en mémoire le temps de l'exercice, jamais envoyés ni sauvegardés
  const oublierPrises = () => { prises.forEach((u) => URL.revokeObjectURL(u)); prises = []; };
  const ecouteur = (url) => (url ? `<audio controls src="${url}"></audio>` : '');

  const GENRES = {
    dialogue: { champ: 'dialogues', titre: 'Dialogues', detail: 'Répondre à voix haute à un client', aide: 'Quelqu’un te parle en anglais. Réponds à voix haute, puis compare avec un modèle.' },
    sujet: { champ: 'exposes', titre: 'Parler une minute', detail: 'Développer un sujet, sans interruption', aide: 'Prépare-toi 30 secondes, puis parle pendant une minute. Réécoute-toi ensuite.' },
    email: { champ: 'emails', titre: 'E-mails', detail: 'Écrire une réponse professionnelle', aide: 'Écris ta réponse, puis compare-la avec un modèle. Ton brouillon est gardé.' },
  };
  const nom = (x) => x.titre || x.sujet;

  const menu = () => {
    oublierPrises();
    const lignes = Object.entries(GENRES).map(([k, g]) => {
      const l = tout(g.champ);
      return l.length ? entree(`#/${k}`, g.titre, g.detail, `${l.filter((x) => fait(k, x.id)).length} / ${l.length}`) : '';
    }).join('');
    return lignes + (parties() ? entree('#/entrainement', 'Entraînement de type examen', 'Les cinq compétences, 30 minutes environ') : '');
  };

  function liste(genre) {
    oublierPrises();
    const g = GENRES[genre];
    afficher(`${retour()}<h1>${g.titre}</h1><p class="espace">${g.aide}</p>
      <div class="liste">${lecons().flatMap((l) => (l[g.champ] || []).map((x) => entree(`#/${genre}/${x.id}`, `<span lang="${x.sujet ? 'en' : ''}">${h(nom(x))}</span>`, h(l.titre), fait(genre, x.id) ? 'Fait' : ''))).join('')}</div>`);
  }
  const trouver = (genre, id) => tout(GENRES[genre].champ).find((x) => x.id === id);

  /* ---------- Micro : parler (mots compris) ou s'enregistrer (se réécouter) ---------- */
  // Les deux ne marchent pas ensemble sur téléphone : l'élève choisit, ou écrit. fini({ texte }) ou fini({ url }).
  function micro(zone, { secondes, reconnaissance = true, fini }) {
    const peutParler = reconnaissance && capacites.reconnaissance;
    const peutEnregistrer = capacites.micro && capacites.enregistrement;
    let enCours = null;
    let quitte = false;
    let minuterie;
    surSortie(() => { quitte = true; clearInterval(minuterie); enCours?.arreter(); silence(); });

    const compter = (b) => {
      let reste = secondes;
      const ecrire = () => { b.textContent = `J'ai fini (${duree(reste)})`; };
      ecrire();
      minuterie = setInterval(() => { reste--; ecrire(); if (reste <= 0) { clearInterval(minuterie); enCours?.arreter(); } }, 1000);
    };
    function pret(message = '', detail = '') {
      enCours = null;
      zone.innerHTML = `${message ? `<div class="avis neutre"><p>${h(message)}</p>${detail ? `<p class="petit doux">Détail technique : ${h(detail)}</p>` : ''}</div>` : ''}<div class="pile">
        ${peutParler ? '<button class="bouton plein" data-micro="parler">Répondre</button>' : ''}
        ${peutEnregistrer ? `<button class="bouton ${peutParler ? '' : 'plein'}" data-micro="enregistrer">${peutParler ? "M'enregistrer plutôt" : "M'enregistrer"}</button>` : ''}
        ${reconnaissance ? '<button class="bouton" data-micro="ecrire">Écrire ma réponse</button>' : ''}
        <button class="lien" data-micro="passer">${peutParler || peutEnregistrer ? 'Passer' : 'J’ai répondu à voix haute'}</button></div>`;
    }
    pret(peutParler || peutEnregistrer ? '' : 'Le micro n’est pas disponible ici. Réponds quand même à voix haute.');
    zone.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-micro]');
      if (!b) return;
      if (enCours) { clearInterval(minuterie); b.disabled = true; b.textContent = 'Un instant…'; enCours.arreter(); return; }
      const quoi = b.dataset.micro;
      if (quoi === 'passer') return fini({});
      silence();
      if (quoi === 'retour') return pret();
      if (quoi === 'valider') {
        const saisie = zone.querySelector('textarea');
        return saisie.value.trim() ? fini({ texte: saisie.value.trim(), ecrit: true }) : saisie.focus();
      }
      if (quoi === 'ecrire') {
        zone.innerHTML = `<div class="pile"><textarea class="champ courte" lang="en" rows="3" aria-label="Ta réponse, en anglais" placeholder="Ta réponse, en anglais" autocorrect="off" autocomplete="off" spellcheck="false"></textarea>
          <button class="bouton plein" data-micro="valider">Valider</button><button class="lien" data-micro="retour">Revenir au micro</button></div>`;
        zone.querySelector('textarea').focus();
        return;
      }
      zone.innerHTML = '<div class="pile"><button class="bouton actif" data-micro="arreter">Un instant…</button></div>';
      const actif = zone.querySelector('button');
      try {
        if (quoi === 'parler') enCours = ecouter(secondes * 1000 + 500, true, () => { if (!quitte) compter(actif); });
        else {
          actif.disabled = true;
          const prise = await enregistrer(secondes * 1000 + 500, true);
          if (quitte) { prise.arreter(); return; }
          enCours = prise;
          actif.disabled = false;
          compter(actif);
        }
        const resultat = await enCours.resultat;
        enCours = null; // sinon l'écran suivant couperait de nouveau cette prise
        clearInterval(minuterie);
        silences = 0;
        if (quoi === 'enregistrer') prises.push(resultat);
        if (quitte) return;
        fini(quoi === 'parler' ? { texte: resultat } : { url: resultat });
      } catch (err) {
        clearInterval(minuterie);
        if (quitte) return;
        if (['no-speech', 'vide'].includes(err.message)) silences++;
        pret(err.message === 'vide' || silences > 1 ? `Rien entendu. ${MICRO_BLOQUE}${reconnaissance ? ' Tu peux aussi écrire ta réponse.' : ''}` : err.name === 'NotAllowedError' ? messageErreur('not-allowed') : quoi === 'parler' ? `${err.message === 'interrompu' ? 'L’écoute a été coupée.' : messageErreur(err.message)}${peutEnregistrer ? ' Tu peux aussi t’enregistrer ou écrire.' : ''}` : "L'enregistrement n'a pas fonctionné.", quoi === 'enregistrer' ? err.detail || err.name : '');
      }
    });
  }

  /* ---------- Retour sur une réponse libre ---------- */
  function retours(texte, attendus) {
    // Pour chaque expression attendue, la tournure que l'élève a vraiment employée.
    const employees = attendus.map((a) => a.formes.find((f) => contientExpression(texte, [f])));
    const vus = employees.filter(Boolean);
    const autres = attendus.filter((a, i) => !employees[i]).map((a) => a.en);
    const noms = (l) => l.map((x) => `<b lang="en">${h(x)}</b>`).join(', ');
    const erreurs = repererErreurs(texte);
    return `${vus.length ? `<p>Expressions utiles repérées : ${noms(vus)}.</p>` : ''}
      ${autres.length ? `<p>${vus.length ? 'Tu peux aussi essayer' : 'Expressions à essayer'} : ${noms(autres)}.</p>` : ''}
      ${erreurs.map((e) => `<p>À vérifier : « <span lang="en">${h(e.passage)}</span> ». ${h(e.conseil)}</p>`).join('')}`;
  }
  const modele = (textes) => `<h3>Un modèle possible</h3>${textes.map(dire).join('')}`;

  /* ---------- Dialogue ---------- */
  const preparer = (d) => {
    const detail = d.details?.length ? melange(d.details)[0] : {};
    const c = (t) => completer(t, detail);
    return d.tours.map((t) => ({ ...t, en: c(t.en), modele: c(t.modele), consigne: c(t.consigne), attendus: t.attendus.map((a) => ({ en: remplir(a.en, detail), formes: a.formes.map((f) => remplir(f, detail)) })) }));
  };

  function dialogue(id) {
    const d = trouver('dialogue', id);
    if (!d) return liste('dialogue');
    oublierPrises();
    afficher(`${retour('#/dialogue', 'Dialogues')}<h1 lang="en">${h(d.titre)}</h1><p class="espace">${h(d.situation)}</p>
      <p class="doux">${d.tours.length} répliques. Un détail change d'une fois à l'autre.</p>
      <button class="bouton plein" id="commencer">Commencer</button>`);
    $('#commencer').addEventListener('click', () => jouerDialogue(d, {
      entete: () => retour('#/dialogue', 'Quitter'),
      fini: (tours, reponses) => {
        consigner({ e: 'dialogue', i: d.id });
        afficher(`${retour('#/dialogue', 'Dialogues')}<h1 lang="en">${h(d.titre)}</h1><p class="espace">Relis l'échange entier, puis recommence : tu répondras plus vite.</p>${bilanDialogue(tours, reponses)}
          <div class="pile espace"><button class="bouton plein" id="encore">Recommencer</button><button class="bouton" data-aller="#/dialogue">Autres dialogues</button></div>`);
        surSortie(silence);
        $('#encore').addEventListener('click', () => dialogue(id));
      },
    }));
  }
  const bilanDialogue = (tours, reponses) => tours.map((t, i) => `<div class="echange"><small>${h(t.qui)}</small>${dire(t.en)}
      <small>Toi</small>${reponses[i].texte ? `<p lang="en">${h(reponses[i].texte)}</p>` : reponses[i].url ? ecouteur(reponses[i].url) : '<p class="doux">Pas de réponse</p>'}
      <small>Modèle</small>${dire(t.modele)}</div>`).join('');

  function jouerDialogue(d, { entete, fini, examen = false }) {
    const tours = preparer(d);
    const reponses = [];
    const poser = (i) => {
      const t = tours[i];
      afficher(`${entete()}<div class="avance" role="progressbar" aria-valuemin="0" aria-valuemax="${tours.length}" aria-valuenow="${i}" aria-label="Avancement"><i style="width:${(i / tours.length) * 100}%"></i></div>
        <p class="doux">${h(t.qui)} te parle.</p>
        <div class="rangee"><button class="bouton" id="reecouter">Réécouter</button>${examen ? '' : '<button class="bouton" id="texte">Afficher le texte</button>'}</div>
        <p class="question courte espace" lang="en" id="replique" hidden>${h(t.en)}</p>
        <p class="consigne">${h(t.consigne)}</p><div id="micro"></div><div id="avis" aria-live="polite"></div>`);
      lire(t.en);
      $('#reecouter').addEventListener('click', () => lire(t.en));
      $('#texte')?.addEventListener('click', (e) => { $('#replique').hidden = false; e.target.remove(); });
      const suivant = () => (i + 1 < tours.length ? poser(i + 1) : fini(tours, reponses));
      micro($('#micro'), {
        secondes: 30,
        reconnaissance: !examen,
        fini: (r) => {
          reponses[i] = r;
          if (examen) return suivant();
          $('#micro').remove();
          $('#avis').innerHTML = `<div class="avis neutre">${r.texte ? `<b class="titre">${r.ecrit ? 'Ta réponse' : 'Ce que le téléphone a compris'}</b><p lang="en">${h(r.texte)}</p>${retours(r.texte, t.attendus)}` : r.url ? `<b class="titre">Ta réponse</b>${ecouteur(r.url)}` : ''}
            ${modele([t.modele])}</div><button class="bouton plein" id="suivant">${i + 1 < tours.length ? 'Continuer' : 'Voir l’échange entier'}</button>`;
          $('#suivant').addEventListener('click', () => { silence(); suivant(); });
          $('#suivant').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        },
      });
    };
    poser(0);
  }

  /* ---------- Parler une minute ---------- */
  function sujet(id) {
    const s = trouver('sujet', id);
    if (!s) return liste('sujet');
    oublierPrises();
    preparerSujet(s, {
      entete: () => retour('#/sujet', 'Quitter'),
      fini: (r) => {
        consigner({ e: 'sujet', i: s.id });
        afficher(`${retour('#/sujet', 'Parler une minute')}<h1 lang="en">${h(s.sujet)}</h1>${bilanSujet(s, r)}
          <div class="pile espace"><button class="bouton" id="toutLire">Écouter le modèle en entier</button><button class="bouton plein" id="encore">Recommencer</button></div>`);
        surSortie(silence);
        $('#toutLire').addEventListener('click', () => lireSuite(s.modele));
        $('#encore').addEventListener('click', () => sujet(id));
      },
    });
  }
  const bilanSujet = (s, r) => `${r.url ? `<h3>Ton enregistrement</h3>${ecouteur(r.url)}` : ''}
    <h3>Réécoute-toi et coche</h3>${cases([...s.points, 'J’ai fait des phrases complètes', 'J’ai parlé presque une minute'])}${modele(s.modele)}`;
  const cases = (points) => `<div class="cases">${points.map((p) => `<label><input type="checkbox"><span>${h(p)}</span></label>`).join('')}</div>`;

  function preparerSujet(s, { entete, fini }) {
    let reste = 30;
    const consignes = `<h1 lang="en">${h(s.sujet)}</h1><ul class="points">${s.points.map((p) => `<li>${h(p)}</li>`).join('')}</ul>`;
    afficher(`${entete()}${consignes}<p class="doux">Pense à une phrase par point. Tu auras une minute pour parler.</p><button class="bouton plein" id="pret">Je suis prêt(e) (0:30)</button>`);
    const parler = () => {
      afficher(`${entete()}${consignes}<div id="micro"></div>`);
      micro($('#micro'), { secondes: 60, reconnaissance: false, fini });
    };
    const minuterie = setInterval(() => { reste--; $('#pret').textContent = `Je suis prêt(e) (${duree(reste)})`; if (reste <= 0) parler(); }, 1000);
    surSortie(() => clearInterval(minuterie));
    $('#pret').addEventListener('click', parler);
  }

  /* ---------- E-mails ---------- */
  const brouillons = () => { try { return JSON.parse(localStorage.getItem(CLE_BROUILLONS)) || {}; } catch { return {}; } };
  const garder = (id, texte) => { try { localStorage.setItem(CLE_BROUILLONS, JSON.stringify({ ...brouillons(), [id]: texte })); } catch { /* le brouillon ne sera pas gardé */ } };
  const compterMots = (t) => t.split(/\s+/).filter((m) => /[a-z0-9]/i.test(m)).length;

  function email(id) {
    const m = trouver('email', id);
    if (!m) return liste('email');
    ecrireEmail(m, {
      entete: () => retour('#/email', 'E-mails'),
      fini: (texte) => {
        consigner({ e: 'email', i: m.id });
        afficher(`${retour('#/email', 'E-mails')}<h1>${h(m.titre)}</h1>${bilanEmail(m, texte)}
          <div class="pile espace"><button class="bouton" id="copier">Copier mon e-mail</button><button class="bouton plein" id="reprendre">Améliorer mon texte</button></div>`);
        $('#copier').addEventListener('click', async (e) => {
          try { await navigator.clipboard.writeText(`${m.titre}\n${m.situation}\n\n${texte}`); e.target.textContent = 'Copié'; }
          catch { e.target.textContent = 'Copie impossible'; }
        });
        $('#reprendre').addEventListener('click', () => email(id));
      },
    });
  }

  // En examen : temps limité, collage désactivé, brouillon non gardé.
  function ecrireEmail(m, { entete, fini, secondes = 0 }) {
    afficher(`${entete()}<h1>${h(m.titre)}</h1><p class="espace">${h(m.situation)}</p>
      ${m.recu ? `<blockquote lang="en">${m.recu.map((p) => `<p>${h(p)}</p>`).join('')}</blockquote>` : ''}
      <ul class="points">${m.points.map((p) => `<li>${h(p)}</li>`).join('')}</ul>
      <textarea class="champ" id="redaction" lang="en" rows="10" aria-label="Ton e-mail, en anglais" placeholder="Ton e-mail, en anglais" autocorrect="off" autocomplete="off" spellcheck="false"></textarea>
      <p class="doux petit"><span id="mots"></span>${secondes ? ' <span id="reste"></span>' : ''}</p>
      <div id="avis" aria-live="polite"></div><button class="bouton plein" id="comparer">${secondes ? 'Terminer' : 'Comparer avec un modèle'}</button>`);
    const zone = $('#redaction');
    if (!secondes) zone.value = brouillons()[m.id] || '';
    const maj = () => { const n = compterMots(zone.value); $('#mots').textContent = `${n} mot${n > 1 ? 's' : ''}.`; };
    maj();
    zone.addEventListener('input', () => { maj(); if (!secondes) garder(m.id, zone.value); });
    $('#comparer').addEventListener('click', () => {
      if (!secondes && compterMots(zone.value) < 10) { $('#avis').innerHTML = '<div class="avis neutre"><p>Écris d’abord quelques phrases : le modèle t’aidera davantage ensuite.</p></div>'; return; }
      fini(zone.value.trim());
    });
    if (!secondes) return;
    zone.addEventListener('paste', (e) => e.preventDefault());
    let reste = secondes;
    const ecrire = () => { $('#reste').textContent = `Temps restant : ${duree(reste)}.`; };
    ecrire();
    const minuterie = setInterval(() => { reste--; ecrire(); if (reste <= 0) fini(zone.value.trim()); }, 1000);
    surSortie(() => clearInterval(minuterie));
  }

  function bilanEmail(m, texte) {
    const minuscule = /(^|[\s(])i(?=['’\s])/.test(texte);
    return `<h3>Ton texte, ${compterMots(texte)} mots</h3><p class="redige" lang="en">${texte ? h(texte) : 'Rien écrit'}</p>
      ${texte ? `<div class="avis neutre">${retours(texte, m.attendus)}${minuscule ? '<p>À vérifier : « i ». Le pronom <b lang="en">I</b> prend toujours une majuscule.</p>' : ''}<p class="petit doux">L'application ne repère que les erreurs les plus fréquentes. Seule ta prof peut corriger tout le texte.</p></div>` : ''}
      <h3>Relis-toi et coche</h3>${cases(m.points)}
      <h3>Un modèle possible</h3><blockquote lang="en">${m.modele.map((p) => `<p>${h(p)}</p>`).join('')}</blockquote>`;
  }

  /* ---------- Entraînement de type examen ---------- */
  // Les parties disponibles selon les leçons choisies ; null s'il en manque une.
  function parties() {
    const comp = lecons().flatMap((l) => (l.comprehension || []).map((c) => ({ ...c, cle: `${l.id}/${c.id}` })));
    const p = { oral: comp.filter((c) => c.sorte !== 'lecture'), lecture: comp.filter((c) => c.sorte === 'lecture'), email: tout('emails'), sujet: tout('exposes'), dialogue: tout('dialogues') };
    return Object.values(p).every((x) => x.length) ? p : null;
  }

  function entrainement() {
    const p = parties();
    oublierPrises();
    if (!p) return afficher(`${retour()}<h1>Entraînement de type examen</h1><p class="espace">Il faut un texte à lire, un message, un dialogue, un e-mail et un sujet. Choisis « Tout le programme » sur l'accueil.</p>`);
    const s = { oral: moinsRecent('texte', p.oral, (c) => c.cle), lecture: moinsRecent('texte', p.lecture, (c) => c.cle), email: moinsRecent('email', p.email), sujet: moinsRecent('sujet', p.sujet), dialogue: moinsRecent('dialogue', p.dialogue) };
    const r = {};
    const entete = (n, titre) => () => `${retour('#/', 'Abandonner')}<p class="doux">Partie ${n} sur 5 : ${titre}</p>`;
    afficher(`${retour()}<h1>Entraînement de type examen</h1>
      <p class="espace">Cinq parties, 30 minutes environ, à faire d'une traite et au calme : comprendre un message, comprendre un texte, écrire un e-mail, parler une minute, répondre à un dialogue.</p>
      <p>Le temps est limité et les corrections arrivent à la fin. L'examen se passe sur ordinateur : entraîne-toi aussi sur un ordinateur.</p>
      <p class="doux">Ce n'est pas le format officiel, qui n'est pas publié en détail. C'est un entraînement aux cinq compétences évaluées.</p>
      <button class="bouton plein" id="commencer">Commencer</button>${suiviExamen()}`);
    const textes = s.oral.paragraphes.map((x) => x.en || x);
    $('#commencer').addEventListener('click', () => {
      let restantes = 2;
      afficher(`${entete(1, 'compréhension orale')()}<h1>Écoute</h1><p class="espace">Tu peux écouter deux fois. Prends des notes si tu veux.</p>
        <div class="pile"><button class="bouton plein" id="ecouter">Écouter (2 écoutes)</button><button class="bouton" id="questions" disabled>Répondre aux ${s.oral.questions.length} questions</button></div>`);
      surSortie(silence);
      const b = $('#ecouter');
      b.addEventListener('click', () => {
        restantes--;
        b.disabled = true;
        b.textContent = 'Écoute en cours…';
        $('#questions').disabled = false;
        lireSuite(textes, () => { if (!b.isConnected) return; b.disabled = !restantes; b.textContent = restantes ? 'Écouter une dernière fois' : 'Plus d’écoute'; });
      });
      $('#questions').addEventListener('click', () => qcm(s.oral, entete(1, 'compréhension orale'), '', 45, (x) => { r.oral = x; lecture(); }));
    });
    const lecture = () => qcm(s.lecture, entete(2, 'compréhension écrite'), `<div class="texte">${s.lecture.paragraphes.map((x) => `<p lang="en">${h(x.en || x)}</p>`).join('')}</div>`, 75, (x) => { r.lecture = x; ecrit(); });
    const ecrit = () => ecrireEmail(s.email, { entete: entete(3, 'expression écrite'), secondes: 600, fini: (x) => { r.email = x; oral(); } });
    const oral = () => preparerSujet(s.sujet, { entete: entete(4, 'expression orale en continu'), fini: (x) => { r.sujet = x; avantDialogue(); } });
    const avantDialogue = () => {
      afficher(`${entete(5, 'expression orale en interaction')()}<h1>Dialogue</h1><p class="espace">${h(s.dialogue.situation)}</p><button class="bouton plein" id="commencer">Commencer</button>`);
      $('#commencer').addEventListener('click', () => jouerDialogue(s.dialogue, { entete: entete(5, 'expression orale en interaction'), examen: true, fini: (tours, reponses) => { r.dialogue = { tours, reponses }; resultat(); } }));
    };
    const resultat = () => {
      const bloc = (titre, c, x) => `<h2>${titre} : ${x.filter((q) => q.juste).length} / ${x.length}</h2>
        ${x.map((q) => `<div class="exemple"><p><b lang="en">${h(q.question)}</b></p><p class="${q.juste ? 'bonne' : 'rate'}">${q.juste ? 'Juste' : q.choisi ? `Ta réponse : <span lang="en">${h(q.choisi)}</span>` : 'Temps écoulé'}</p>${q.juste ? '' : `<p>Réponse : <b lang="en">${h(q.reponse)}</b></p><p class="doux">${h(q.pourquoi)}</p>`}</div>`).join('')}`;
      for (const q of [...r.oral, ...r.lecture]) consigner({ e: 'examen-question', i: q.id, j: q.juste ? 1 : 0, n: 'comprehension', ...(q.juste ? {} : { s: q.choisi || '', a: `${q.question} ${q.reponse}` }) });
      const justes = (x) => x.filter((q) => q.juste).length;
      consigner({ e: 'examen', i: `${s.oral.cle}+${s.lecture.cle}`, p: [`texte:${s.oral.cle}`, `texte:${s.lecture.cle}`, `email:${s.email.id}`, `sujet:${s.sujet.id}`, `dialogue:${s.dialogue.id}`], o: [justes(r.oral), r.oral.length], l: [justes(r.lecture), r.lecture.length] });
      afficher(`${retour()}<h1>Résultat</h1><p class="espace">Les deux premières parties sont corrigées. Pour les trois autres, réécoute-toi, relis-toi et compare. À l'examen, chaque compétence compte séparément.</p>
        ${bloc('Compréhension orale', s.oral, r.oral)}<h3>Le texte entendu</h3>${textes.map(dire).join('')}
        ${bloc('Compréhension écrite', s.lecture, r.lecture)}
        <h2>Expression écrite</h2>${bilanEmail(s.email, r.email)}
        <h2>Parler en continu</h2><p lang="en"><b>${h(s.sujet.sujet)}</b></p>${bilanSujet(s.sujet, r.sujet)}
        <h2>Dialogue</h2>${bilanDialogue(r.dialogue.tours, r.dialogue.reponses)}${suiviExamen()}
        <div class="pile espace"><button class="bouton plein" data-aller="#/">Accueil</button></div>`);
      surSortie(silence);
    };
  }

  // Résultats de compréhension des derniers entraînements, le plus récent d'abord.
  function suiviExamen() {
    const passes = lireHistorique().filter((x) => x.e === 'examen' && x.o && x.l).slice(-6).reverse();
    if (!passes.length) return '';
    const jour = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    return `<h2>Tes derniers entraînements</h2><table class="suivi-examen"><thead><tr><th scope="col">Date</th><th scope="col">Oral</th><th scope="col">Écrit</th></tr></thead>
      <tbody>${passes.map((x) => `<tr><th scope="row">${jour(x.t)}</th><td>${x.o[0]} / ${x.o[1]}</td><td>${x.l[0]} / ${x.l[1]}</td></tr>`).join('')}</tbody></table>
      <p class="doux petit">Compréhension seulement. Les textes changent à chaque fois : regarde la tendance sur plusieurs entraînements, pas un écart d'une question.</p>`;
  }

  // Questions minutées, sans correction immédiate.
  function qcm(c, entete, contexte, secondes, fini) {
    const reponses = [];
    const poser = (i) => {
      const q = c.questions[i];
      let reste = secondes;
      let repondu = false;
      afficher(`${entete()}${contexte}<p class="doux petit">Question ${i + 1} sur ${c.questions.length}. <span id="reste"></span></p><p class="question courte" lang="en">${h(q.question)}</p>
        <div class="pile choix">${melange(q.options).map((o) => `<button class="bouton" data-choix="${h(o)}">${h(o)}</button>`).join('')}</div>`);
      const repondre = (choisi) => {
        if (repondu) return;
        repondu = true;
        reponses.push({ ...q, choisi, juste: choisi === q.reponse });
        if (i + 1 < c.questions.length) poser(i + 1); else fini(reponses);
      };
      const ecrire = () => { $('#reste').textContent = `Temps restant : ${duree(reste)}.`; };
      ecrire();
      const minuterie = setInterval(() => { reste--; ecrire(); if (reste <= 0) repondre(null); }, 1000);
      surSortie(() => { clearInterval(minuterie); silence(); });
      $('.choix').addEventListener('click', (e) => { const b = e.target.closest('[data-choix]'); if (b) repondre(b.dataset.choix); });
    };
    poser(0);
  }

  // La dernière étape de la séance du jour : le genre travaillé il y a le plus longtemps, puis l'activité la moins récente.
  function derniereEtape() {
    const textes = lecons().flatMap((l) => (l.comprehension || []).map((c) => ({ cle: `${l.id}/${c.id}`, c })));
    const genres = [
      ...['dialogue', 'sujet', 'email'].map((g) => ({ g, l: tout(GENRES[g].champ).map((x) => ({ cle: x.id, vers: `#/${g}/${x.id}`, nom: { dialogue: 'un dialogue', sujet: 'parler une minute', email: 'un e-mail' }[g] })) })),
      { g: 'texte', l: textes.map(({ cle, c }) => ({ cle, vers: `#/comprendre/${cle}`, nom: c.sorte === 'lecture' ? 'un texte à lire' : 'un message à écouter' })) },
    ].filter((x) => x.l.length).map((x) => ({ ...x, t: Math.max(...x.l.map((y) => dernierPassage(x.g, y.cle))) }));
    const choisi = melange(genres).sort((a, b) => a.t - b.t)[0];
    return choisi ? moinsRecent(choisi.g, choisi.l, (x) => x.cle) : null;
  }

  return { menu, dialogue, sujet, email, entrainement, derniereEtape };
}
