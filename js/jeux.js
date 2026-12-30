// Trois jeux : logimage, puzzle, enquête. Les règles sont dans logique.js, le contenu dans data/jeux.json.
import { indices, lireGrille, colonnes, regleRespectee } from './logique.js';
import { corrigerVocabulaire } from './correction.js';
import { troisFormes } from './textes.js';
import { choisir, noter } from './progression.js';
import { lire } from './audio.js';
import { consigner } from './suivi.js';
import { SCENES } from './scenes.js';

const CLE = 'anglais-jeux-v1';
let etat = {};
try { etat = JSON.parse(localStorage.getItem(CLE)) || {}; } catch { etat = {}; }
const partie = (jeu, id) => ((etat[jeu] ??= {})[id] ??= {});
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* la partie ne sera pas reprise */ } };

// outils : fonctions d'affichage fournies par app.js
export function creerJeux({ $, h, dire, afficher, retour, entree, jeux, question, vocabulaire, verbes }) {
  const finis = (jeu, liste) => liste.filter((x) => etat[jeu]?.[x.id]?.fini).length;

  const menu = () => entree('#/logimage', 'Logimage', 'Chaque bonne réponse donne un indice', `${finis('logimage', jeux.logimages)} / ${jeux.logimages.length}`)
    + entree('#/puzzle', 'Puzzle', 'Assembler une image avec le vocabulaire ou les verbes')
    + entree('#/enquete', 'Enquête', 'Lire ou écouter des indices, puis déduire', `${finis('enquete', jeux.enquetes)} / ${jeux.enquetes.length}`);

  const statut = (p) => (p?.fini ? 'Terminé' : p?.commence ? 'En cours' : '');

  /* ---------- Logimage ---------- */
  function logimage(id) {
    const i = jeux.logimages.findIndex((x) => x.id === id);
    if (i < 0) {
      return afficher(`${retour()}<h1>Logimage</h1>
        <p class="espace">Les nombres disent combien de cases noircir à la suite, dans l'ordre. Ceux des colonnes sont donnés. Ceux des lignes se gagnent : une bonne réponse en anglais, un indice.</p>
        <div class="liste">${jeux.logimages.map((x, n) => entree(`#/logimage/${x.id}`, etat.logimage?.[x.id]?.fini ? `Grille ${n + 1} : ${h(x.en)}` : `Grille ${n + 1}`, `${x.grille[0].length} × ${x.grille.length}`, statut(etat.logimage?.[x.id]))).join('')}</div>`);
    }
    const jeu = jeux.logimages[i];
    const solution = lireGrille(jeu.grille);
    const [H, L] = [solution.length, solution[0].length];
    const iL = solution.map(indices);
    const iC = colonnes(solution).map(indices);
    const p = partie('logimage', id);
    p.cases ??= '.'.repeat(H * L); // . vide, # noircie, x croix
    p.ouverts ??= [];
    let pinceau = '#';
    const cases = [...p.cases];
    const noir = (y, x) => cases[y * L + x] === '#';
    const ligneFaite = (y) => p.ouverts.includes(y) && indices([...Array(L).keys()].map((x) => noir(y, x))).join() === iL[y].join();
    const colonneFaite = (x) => indices([...Array(H).keys()].map((y) => noir(y, x))).join() === iC[x].join();
    const fini = () => solution.every((l, y) => l.every((c, x) => c === noir(y, x)));
    const NOMS = { '.': 'vide', '#': 'noircie', x: 'croix' };

    if (p.fini) return image();

    function grille() {
      const reste = H - p.ouverts.length;
      afficher(`${retour('#/logimage', 'Logimage')}<h1>Grille ${i + 1}</h1>
        <p class="doux petit" id="aide" style="margin:6px 0 12px" aria-live="polite">${reste ? 'Touche un « ? » pour gagner les nombres de la ligne.' : 'Tous les indices sont là.'}</p>
        <div class="logi" style="--l:${L}">
          <div class="logi-haut"><span></span>${iC.map((n, x) => `<span class="indice-c" data-c="${x}">${n.join('<br>')}</span>`).join('')}</div>
          ${solution.map((l, y) => `<div class="logi-ligne ${y && y % 5 === 0 ? 'cinq' : ''}">${p.ouverts.includes(y)
            ? `<span class="indice-l" data-l="${y}">${iL[y].join(' ')}</span>`
            : `<button class="indice-l ferme" data-ouvrir="${y}" aria-label="Gagner l'indice de la ligne ${y + 1}">?</button>`}${l.map((_, x) => `<button class="case ${x && x % 5 === 0 ? 'cinq' : ''}" data-case="${y * L + x}"></button>`).join('')}</div>`).join('')}
        </div>
        <div class="bascule"><button data-pinceau="#" aria-pressed="true">Noircir</button><button data-pinceau="x" aria-pressed="false">Croix</button></div>
        <div id="avis" aria-live="polite"></div>
        <div class="rangee espace"><button class="bouton" id="controle">Vérifier mes cases</button><button class="bouton" id="vider">Effacer</button></div>`);
      const zone = $('.logi');
      const peindre = (n) => {
        const b = zone.querySelector(`[data-case="${n}"]`);
        b.className = `case ${n % L && (n % L) % 5 === 0 ? 'cinq' : ''} ${cases[n] === '#' ? 'noir' : cases[n] === 'x' ? 'croix' : ''}`;
        b.setAttribute('aria-label', `Ligne ${Math.floor(n / L) + 1}, colonne ${(n % L) + 1}, ${NOMS[cases[n]]}`);
      };
      const marquerIndices = () => {
        zone.querySelectorAll('[data-c]').forEach((e) => e.classList.toggle('fait', colonneFaite(Number(e.dataset.c))));
        zone.querySelectorAll('[data-l]').forEach((e) => e.classList.toggle('fait', ligneFaite(Number(e.dataset.l))));
      };
      const sauver = () => {
        p.cases = cases.join('');
        p.commence = true;
        garder();
        marquerIndices();
        if (fini()) { p.fini = true; garder(); consigner({ e: 'logimage', i: id }); image(true); }
      };
      cases.forEach((_, n) => peindre(n));
      marquerIndices();

      // Un geste qui glisse applique la même valeur à toutes les cases traversées.
      let trait = null;
      const poser = (n) => { if (cases[n] !== trait) { cases[n] = trait; peindre(n); } };
      const sous = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-case]');
      zone.addEventListener('pointerdown', (e) => {
        const b = e.target.closest('[data-case]');
        if (!b) return;
        e.preventDefault();
        $('#avis').innerHTML = '';
        zone.querySelectorAll('.erreur').forEach((x) => x.classList.remove('erreur'));
        trait = cases[b.dataset.case] === pinceau ? '.' : pinceau;
        poser(Number(b.dataset.case));
      });
      zone.addEventListener('pointermove', (e) => { const b = trait !== null && sous(e); if (b) poser(Number(b.dataset.case)); });
      const lever = () => { if (trait !== null) { trait = null; sauver(); } };
      zone.addEventListener('pointerup', lever);
      zone.addEventListener('pointercancel', lever);
      zone.addEventListener('pointerleave', lever);
      zone.addEventListener('click', (e) => {
        const b = e.target.closest('[data-case]');
        if (b && e.detail === 0) { trait = cases[b.dataset.case] === pinceau ? '.' : pinceau; poser(Number(b.dataset.case)); lever(); } // clavier ou VoiceOver
        const o = e.target.closest('[data-ouvrir]');
        if (o) question('<button class="retour" data-grille>‹ Retour à la grille</button>', (juste) => {
          if (juste) { p.ouverts.push(Number(o.dataset.ouvrir)); p.commence = true; garder(); }
          grille();
          $('#aide').textContent = juste ? `Indice gagné : ligne ${Number(o.dataset.ouvrir) + 1}.` : 'Pas cette fois. Retouche un « ? » pour une autre question.';
        }, grille);
      });
      document.querySelectorAll('[data-pinceau]').forEach((b) => b.addEventListener('click', () => {
        pinceau = b.dataset.pinceau;
        document.querySelectorAll('[data-pinceau]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      }));
      $('#controle').addEventListener('click', () => {
        const faux = cases.map((c, n) => [c, n]).filter(([c, n]) => (c === '#' && !solution[Math.floor(n / L)][n % L]) || (c === 'x' && solution[Math.floor(n / L)][n % L])).map(([, n]) => n);
        $('#avis').innerHTML = faux.length
          ? `<div class="avis faux"><b class="titre">${faux.length} case${faux.length > 1 ? 's' : ''} à revoir</b><button class="lien" id="montrer">Me montrer où</button></div>`
          : '<div class="avis juste"><b class="titre">Aucune erreur pour l’instant</b></div>';
        $('#montrer')?.addEventListener('click', () => faux.forEach((n) => zone.querySelector(`[data-case="${n}"]`).classList.add('erreur')));
      });
      let sur = false;
      $('#vider').addEventListener('click', (e) => {
        if (!sur) { sur = true; e.target.textContent = 'Confirmer ?'; return; }
        cases.fill('.');
        p.cases = cases.join('');
        garder();
        grille();
      });
    }

    function image(gagne = false) {
      const suivante = jeux.logimages.find((x) => !etat.logimage?.[x.id]?.fini);
      afficher(`${retour('#/logimage', 'Logimage')}<h1>${gagne ? 'Image terminée' : `Grille ${i + 1}`}</h1>
        <div class="logi-image" style="--l:${L}" role="img" aria-label="Image du logimage">${solution.flat().map((c) => `<i class="${c ? 'noir' : ''}"></i>`).join('')}</div>
        <form id="nommer" class="pile" autocomplete="off"><label for="nom">Qu'est-ce que c'est, en anglais ?</label>
          <input class="champ" id="nom" type="text" lang="en" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done">
          <button class="bouton plein" type="submit">Vérifier</button></form>
        <div id="avis" aria-live="polite"></div>`);
      $('#nommer').addEventListener('submit', (e) => {
        e.preventDefault();
        const saisie = $('#nom').value;
        const { etat: r } = corrigerVocabulaire(saisie, jeu, 'en');
        $('#nommer').remove();
        lire(jeu.phrase);
        $('#avis').innerHTML = `<div class="avis ${r === 'juste' ? 'juste' : 'neutre'}"><b class="titre">${r === 'juste' ? 'Juste' : r === 'presque' ? "Presque, vérifie l'orthographe" : `C'est ${h(jeu.fr)}`}</b>${dire(jeu.en)}${dire(jeu.phrase)}<p>${h(jeu.phraseFr)}</p></div>
          <div class="pile">${suivante ? `<button class="bouton plein" data-aller="#/logimage/${suivante.id}">Grille suivante</button>` : ''}<button class="bouton" id="refaire">Refaire cette grille</button></div>`;
        $('#refaire').addEventListener('click', () => { etat.logimage[id] = {}; garder(); logimage(id); });
      });
    }
    grille();
  }

  /* ---------- Puzzle ---------- */
  const COLS = 3;
  const RANGS = 3;
  const [PL, PH] = [120, 110];
  // Bord d'une pièce. Le profil est symétrique : les deux voisines partagent exactement le même trait.
  const bord = (x0, y0, x1, y1, sens) => {
    const pt = (t, o) => (y0 === y1 ? `${x0 + (x1 - x0) * t} ${y0 + o * sens}` : `${x0 + o * sens} ${y0 + (y1 - y0) * t}`);
    return sens ? `L${pt(0.4, 0)}C${pt(0.28, 25)} ${pt(0.72, 25)} ${pt(0.6, 0)}L${pt(1, 0)}` : `L${pt(1, 0)}`;
  };
  const piece = (n) => {
    const [c, r] = [n % COLS, Math.floor(n / COLS)];
    const [x, y, X, Y] = [c * PL, r * PH, (c + 1) * PL, (r + 1) * PH];
    const s = (k) => (k % 2 ? 1 : -1);
    return `M${x} ${y}${bord(x, y, X, y, r ? s(c + r) : 0)}${bord(X, y, X, Y, c < COLS - 1 ? s(c + r) : 0)}${bord(X, Y, x, Y, r < RANGS - 1 ? s(c + r + 1) : 0)}${bord(x, Y, x, y, c ? s(c - 1 + r) : 0)}Z`;
  };

  const MODES = {
    vocabulaire: {
      titre: 'Vocabulaire', detail: 'Le mot anglais sur sa traduction',
      banque: () => vocabulaire().filter((v) => v.en.length <= 24 && v.fr.length <= 28),
      cle: (v) => v.id + '>fr', case: (v) => h(v.fr), piece: (v) => h(v.en), son: (v) => v.en,
      rappel: (v) => `« ${h(v.en)} » veut dire « ${h(v.fr)} ».`,
      proche: (a, b) => corrigerVocabulaire(a.en, b, 'en').etat !== 'faux' || corrigerVocabulaire(b.en, a, 'en').etat !== 'faux' || a.fr === b.fr,
    },
    verbes: {
      titre: 'Verbes irréguliers', detail: 'Le prétérit et le participe sur le verbe',
      banque: () => verbes().filter((v) => v.usuel),
      cle: (v) => v.id, case: (v) => `<b lang="en">${h(v.base)}</b>${h(v.fr.split(/[,;]/)[0])}`, piece: (v) => `${h(v.passe[0])}, ${h(v.participe[0])}`, son: troisFormes,
      rappel: (v) => `« ${h(v.passe[0])}, ${h(v.participe[0])} » vient de « ${h(v.base)} ».`,
      proche: () => false, reconnaitreSeulement: true,
    },
  };

  function puzzle(mode) {
    const m = MODES[mode];
    if (!m) {
      return afficher(`${retour()}<h1>Puzzle</h1><p class="espace">Choisis une pièce en bas, puis touche sa place. Neuf bonnes réponses, et l'image est complète.</p>
        <div class="liste">${Object.entries(MODES).map(([k, x]) => entree(`#/puzzle/${k}`, x.titre, x.detail)).join('')}</div>`);
    }
    const mots = [];
    const candidats = m.banque();
    for (const v of choisir(candidats, candidats.length, m.cle)) {
      if (mots.length < COLS * RANGS && !mots.some((x) => m.proche(x, v))) mots.push(v);
    }
    const compte = partie('puzzle', 'total');
    const dessin = jeux.puzzles[(compte.n || 0) % jeux.puzzles.length];
    const tirage = choisir(mots, mots.length, () => '');
    const places = new Set();
    const rates = new Set();
    let choisie = null;

    afficher(`${retour('#/puzzle', 'Puzzle')}<h1>${m.titre}</h1>
      <div class="puzzle"><svg viewBox="-2 -2 ${PL * COLS + 4} ${PH * RANGS + 4}" aria-hidden="true"><defs>${mots.map((_, n) => `<clipPath id="p${n}"><path d="${piece(n)}"/></clipPath>`).join('')}<g id="scene">${SCENES[dessin.id]}</g></defs>
        ${mots.map((_, n) => `<path class="fond-piece" d="${piece(n)}"/>`).join('')}<g id="posees"></g></svg>
        <div class="places">${mots.map((v, n) => `<button data-place="${n}">${m.case(v)}</button>`).join('')}</div></div>
      <div id="avis" aria-live="polite"><p class="doux petit">Choisis une pièce, puis sa place.</p></div>
      <div class="mots" id="pieces">${tirage.map((v) => `<button class="mot-tuile" lang="en" data-piece="${mots.indexOf(v)}" aria-pressed="false">${m.piece(v)}</button>`).join('')}</div>`);

    $('#pieces').addEventListener('click', (e) => {
      const b = e.target.closest('[data-piece]');
      if (!b) return;
      choisie = Number(b.dataset.piece);
      $('#pieces').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (mode === 'vocabulaire') lire(m.son(mots[choisie]));
    });
    $('.places').addEventListener('click', (e) => {
      const b = e.target.closest('[data-place]');
      if (!b) return;
      const n = Number(b.dataset.place);
      if (choisie === null) { $('#avis').innerHTML = '<p class="petit">Choisis d’abord une pièce en bas.</p>'; return; }
      const v = mots[choisie];
      if (choisie !== n) {
        for (const k of [choisie, n]) if (!rates.has(k)) { rates.add(k); noter(m.cle(mots[k]), false); }
        // Rappelle le sens de la pièce sans dire où elle va.
        $('#avis').innerHTML = `<p class="petit rate">Pas ici. ${m.rappel(v)}</p>`;
        return;
      }
      places.add(n);
      if (!rates.has(n) && !m.reconnaitreSeulement) noter(m.cle(v), true);
      $('#posees').insertAdjacentHTML('beforeend', `<g clip-path="url(#p${n})"><use href="#scene"/></g><path class="trait-piece" d="${piece(n)}"/>`);
      b.disabled = true;
      b.innerHTML = '';
      $(`[data-piece="${n}"]`).remove();
      choisie = null;
      lire(m.son(v));
      $('#avis').innerHTML = `<p class="petit bonne">${m.rappel(v)}</p>`;
      if (places.size === mots.length) terminer();
    });

    function terminer() {
      compte.n = (compte.n || 0) + 1;
      garder();
      consigner({ e: 'puzzle', i: mode });
      $('#pieces').remove();
      $('.places').remove();
      $('#avis').innerHTML = `<div class="avis juste"><b class="titre">${rates.size ? 'Image terminée' : 'Image terminée, sans erreur'}</b>${dire(dessin.en)}<p>${h(dessin.fr)}</p></div>
        ${rates.size ? `<h3>À revoir</h3>${[...rates].map((n) => `<div class="exemple">${dire(m.son(mots[n]))}<p class="doux">${h(mots[n].fr)}</p></div>`).join('')}` : ''}
        <div class="pile espace"><button class="bouton plein" id="autre">Autre puzzle</button><button class="bouton" data-aller="#/">Accueil</button></div>`;
      $('#autre').addEventListener('click', () => puzzle(mode));
    }
  }

  /* ---------- Enquête ---------- */
  let ecouteSeule = false;
  function enquete(id) {
    const e = jeux.enquetes.find((x) => x.id === id);
    if (!e) {
      return afficher(`${retour()}<h1>Enquête</h1><p class="espace">Chaque indice est en anglais. Croise-les pour remplir la grille : une seule solution est possible.</p>
        <div class="liste">${jeux.enquetes.map((x) => entree(`#/enquete/${x.id}`, `<span lang="en">${h(x.titre)}</span>`, h(x.but), statut(etat.enquete?.[x.id]))).join('')}</div>`);
    }
    const p = partie('enquete', id);
    p.marques ??= {}; // "catégorie-personne-valeur" : v (oui) ou x (non)
    const N = e.personnes.length;
    const cle = (c, y, x) => `${c}-${y}-${x}`;
    const oui = (c, y) => [...Array(N).keys()].find((x) => p.marques[cle(c, y, x)] === 'v');
    const exclu = (c, y, x) => [...Array(N).keys()].some((k) => (k !== x && p.marques[cle(c, y, k)] === 'v') || (k !== y && p.marques[cle(c, k, x)] === 'v'));

    const listeIndices = () => e.indices.map((i, n) => `<li data-indice="${n}">${ecouteSeule
      ? `<button class="dire" data-dire="${h(i.en)}"><span>Écouter l'indice ${n + 1}</span></button>`
      : dire(i.en)}<button class="lien petit" data-traduire="${n}">Traduire</button></li>`).join('');
    const tableau = (c, k) => `<table class="deduction"><caption>${h(c.nom)}</caption><thead><tr><td></td>${c.valeurs.map((v) => `<th scope="col" lang="en">${h(v)}</th>`).join('')}</tr></thead>
      <tbody>${e.personnes.map((q, y) => `<tr><th scope="row" lang="en">${h(q)}</th>${c.valeurs.map((v, x) => `<td><button data-marque="${cle(k, y, x)}" data-nom="${h(q)}, ${h(v)}"></button></td>`).join('')}</tr>`).join('')}</tbody></table>`;

    afficher(`${retour('#/enquete', 'Enquête')}<h1 lang="en">${h(e.titre)}</h1><p style="margin-top:6px">${h(e.but)}</p>
      <div class="bascule"><button data-mode="lire" aria-pressed="${!ecouteSeule}">Lire les indices</button><button data-mode="ecouter" aria-pressed="${ecouteSeule}">Écouter seulement</button></div>
      <ol class="indices-enquete">${listeIndices()}</ol>
      <p class="doux petit">Touche une case : une fois pour une croix, deux fois pour valider.</p>
      ${e.categories.map(tableau).join('')}
      <div id="avis" aria-live="polite"></div>
      <div class="pile espace"><button class="bouton plein" id="controle">Vérifier</button><button class="bouton" id="vider">Effacer</button></div>`);

    const liste = $('.indices-enquete');
    const peindre = () => document.querySelectorAll('[data-marque]').forEach((b) => {
      const [c, y, x] = b.dataset.marque.split('-').map(Number);
      const v = p.marques[b.dataset.marque];
      const auto = !v && exclu(c, y, x);
      b.className = v === 'v' ? 'oui' : v === 'x' ? 'non' : auto ? 'non auto' : '';
      b.textContent = v === 'v' ? '✓' : v === 'x' || auto ? '×' : '';
      b.setAttribute('aria-label', `${b.dataset.nom} : ${v === 'v' ? 'oui' : v === 'x' || auto ? 'non' : 'vide'}`);
    });
    peindre();

    liste.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-traduire]');
      if (b) b.outerHTML = `<p class="doux petit">${h(e.indices[b.dataset.traduire].fr)}</p>`;
    });
    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      ecouteSeule = b.dataset.mode === 'ecouter';
      document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      liste.innerHTML = listeIndices();
    }));
    document.querySelectorAll('.deduction').forEach((t) => t.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-marque]');
      if (!b) return;
      const [c, y, x] = b.dataset.marque.split('-').map(Number);
      const actuel = p.marques[b.dataset.marque];
      if (!actuel) p.marques[b.dataset.marque] = 'x';
      else if (actuel === 'x') {
        for (let k = 0; k < N; k++) for (const q of [cle(c, y, k), cle(c, k, x)]) if (p.marques[q] === 'v') delete p.marques[q];
        p.marques[b.dataset.marque] = 'v';
      } else delete p.marques[b.dataset.marque];
      p.commence = true;
      garder();
      peindre();
      $('#avis').innerHTML = '';
      liste.querySelectorAll('.a-relire').forEach((l) => l.classList.remove('a-relire'));
    }));
    $('#vider').addEventListener('click', () => { p.marques = {}; garder(); peindre(); $('#avis').innerHTML = ''; });
    $('#controle').addEventListener('click', () => {
      const place = Object.fromEntries(e.personnes.map((q, y) => [q, y]));
      e.categories.forEach((c, k) => e.personnes.forEach((_, y) => { const x = oui(k, y); if (x !== undefined) place[c.valeurs[x]] = y; }));
      const complet = e.categories.every((c) => c.valeurs.every((v) => place[v] !== undefined));
      const viole = e.indices.findIndex((i) => i.regles.some((r) => regleRespectee(r, place, e) === false));
      const bloc = (classe, titre, corps = '') => { $('#avis').innerHTML = `<div class="avis ${classe}"><b class="titre">${titre}</b>${corps}</div>`; $('#avis').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      if (viole >= 0) {
        liste.children[viole].classList.add('a-relire');
        return bloc('faux', `L'indice ${viole + 1} n'est pas respecté`, `${ecouteSeule ? '' : `<p>Relis-le avec attention :</p>`}${dire(e.indices[viole].en)}`);
      }
      if (!complet) return bloc('neutre', "Pas d'erreur, mais la grille n'est pas complète", '<p>Il faut une coche par ligne dans chaque tableau.</p>');
      if (!p.fini) consigner({ e: 'enquete', i: id });
      p.fini = true;
      garder();
      bloc('juste', 'Enquête résolue', `${e.personnes.map((q, y) => `<p lang="en"><b>${h(q)}</b> : ${e.categories.map((c, k) => h(c.valeurs[oui(k, y)])).join(', ')}</p>`).join('')}`);
      $('#avis').insertAdjacentHTML('beforeend', `<h3>Les phrases à retenir</h3>${e.indices.map((i) => `<div class="exemple">${dire(i.en)}<p class="doux">${h(i.fr)}</p></div>`).join('')}`);
    });
  }

  return { menu, logimage, puzzle, enquete };
}
