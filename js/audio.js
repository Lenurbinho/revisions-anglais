// Écoute (voix du téléphone), reconnaissance vocale et enregistrement.

const synthese = window.speechSynthesis;
const Reconnaissance = window.SpeechRecognition || window.webkitSpeechRecognition;

export const capacites = {
  voix: !!synthese,
  reconnaissance: !!Reconnaissance,
  micro: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  enregistrement: !!window.MediaRecorder,
};

export function voixBritanniques() {
  if (!synthese) return [];
  return synthese.getVoices().filter((v) => /^en[-_]GB/i.test(v.lang));
}

function meilleureVoix() {
  const voix = voixBritanniques();
  const note = (v) => (/premium/i.test(v.voiceURI + v.name) ? 3 : /enhanced|améliorée/i.test(v.voiceURI + v.name) ? 2 : /daniel|kate|serena|martha|arthur/i.test(v.name) ? 1 : 0);
  return voix.sort((a, b) => note(b) - note(a))[0];
}
if (synthese) {
  synthese.getVoices(); // la liste se charge en différé
  synthese.addEventListener?.('voiceschanged', () => {});
}

function lireSynthese(texte, vitesse, fin) {
  if (!synthese) return fin?.();
  synthese.cancel();
  const e = new SpeechSynthesisUtterance(texte);
  const v = meilleureVoix();
  if (v) e.voice = v;
  e.lang = 'en-GB';
  e.rate = vitesse * 0.95;
  e.onend = () => fin?.();
  synthese.speak(e);
}

/* Voix intégrée : sons préparés d'avance, réunis en paquets. Sans eux, on garde la voix du téléphone. */
const lecteur = new Audio();
let index = {}; // texte -> [paquet, début, longueur]
let lents = {}; // même chose, lu lentement
let noms = [];
const paquets = new Map();
let adresse = null;
let tour = 0; // change à chaque lecture : une suite interrompue ne reprend pas

export async function chargerSons(sons, lirePaquet) {
  index = sons.index;
  lents = sons.lents || {};
  noms = sons.paquets;
  for (const [i, nom] of noms.entries()) {
    for (const pause of [0, 3000, 15000]) { // réseau instable : deux nouveaux essais
      if (pause) await new Promise((r) => setTimeout(r, pause));
      try { paquets.set(i, await lirePaquet(nom)); break; } catch { /* sans ce paquet, la voix du téléphone prend le relais */ }
    }
  }
}
export const etatSons = () => (noms.length ? `${paquets.size} paquets sur ${noms.length}` : 'absente');

function jouer(texte, fin, liste = index) {
  const s = liste[texte];
  if (!s || !paquets.has(s[0])) return lireSynthese(texte, liste === lents ? 0.5 : 1, fin);
  document.dispatchEvent(new Event('activite')); // compte dans le temps actif
  if (adresse) URL.revokeObjectURL(adresse);
  adresse = URL.createObjectURL(new Blob([paquets.get(s[0]).slice(s[1], s[1] + s[2])], { type: 'audio/mpeg' }));
  lecteur.src = adresse;
  lecteur.onended = () => fin?.();
  lecteur.play().catch(() => { /* lecture refusée sans geste : le bouton Écouter reste disponible */ });
}

export function lire(texte) {
  silence();
  jouer(texte);
}

// De vrais enregistrements lents : ralentir un son normal le fait grésiller.
export function lireLentement(texte) {
  silence();
  jouer(texte, null, lents);
}

export function lireSuite(textes, fini) {
  silence();
  const monTour = tour;
  const suite = (i) => {
    if (monTour !== tour) return;
    if (i >= textes.length) return fini?.();
    jouer(textes[i], () => setTimeout(() => suite(i + 1), 350));
  };
  suite(0);
}

export function silence() {
  ecouteEnCours?.();
  tour++;
  lecteur.onended = null;
  lecteur.pause();
  synthese?.cancel();
}

const ANDROID = /Android/i.test(navigator.userAgent);
const ERREURS = {
  'not-allowed': ANDROID
    ? 'Le micro est bloqué. Autorise-le quand le téléphone le demande, ou dans ses réglages : Applications, Chrome, Autorisations, Micro.'
    : 'Le micro est bloqué. Autorise-le quand le téléphone le demande, ou dans Réglages.',
  'service-not-allowed': ANDROID
    ? "La reconnaissance vocale est refusée. Vérifie que l'application Google est installée, activée et à jour."
    : 'La reconnaissance vocale est refusée. Vérifie que la Dictée est activée : Réglages, Général, Clavier.',
  'language-not-supported': "La reconnaissance vocale de l'anglais n'est pas disponible sur ce téléphone.",
  'no-speech': "Rien entendu. Parle juste après avoir appuyé, près du téléphone.",
  'audio-capture': "Le micro n'est pas disponible. Ferme les autres apps qui l'utilisent.",
  network: 'La reconnaissance a besoin d’une connexion internet.',
};
export const messageErreur = (code) => ERREURS[code] || `La reconnaissance vocale n'a pas fonctionné (${code}).`;

// Un son lancé pendant l'écoute peut bloquer la reconnaissance sur iPhone : silence() coupe donc l'écoute d'abord.
let ecouteEnCours = null;

// Défaut d'iOS 27 (WebKit 321436) : après une première écoute, les suivantes n'entendent plus rien jusqu'à la
// fermeture de l'app. Contournement confirmé par deux développeurs, dont chaque point compte : faire parler le
// téléphone juste avant, écouter une seule phrase, et ne jamais couper une écoute (ni stop, ni abort).
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
// Les iPhone sous iOS 26 n'ont pas ce défaut : ils gardent le fonctionnement normal. Le navigateur annonce « Version/27.x ».
export const SANS_COUPURE = IOS && Number(navigator.userAgent.match(/Version\/(\d+)/)?.[1]) >= 27;
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
let derniereFin = Promise.resolve(); // une écoute abandonnée se termine seule : la suivante l'attend

const annoncer = () => new Promise((ok) => {
  if (!synthese) return ok();
  const e = new SpeechSynthesisUtterance('Your turn.');
  const v = meilleureVoix();
  if (v) e.voice = v;
  e.lang = 'en-GB';
  e.onend = e.onerror = ok;
  setTimeout(ok, 4000); // le téléphone n'annonce pas toujours la fin
  synthese.speak(e);
});

// Renvoie { arreter, resultat } ; resultat = promesse du texte compris, ou erreur avec un code.
// surEcoute est appelée quand l'élève peut parler.
export function ecouter(dureeMax = 9000, longue = false, surEcoute = () => {}) {
  silence();
  const r = new Reconnaissance();
  r.lang = 'en-GB';
  r.continuous = longue && !ANDROID && !IOS; // sur Android, ce mode répète les mots ; sur iPhone, il bloque les écoutes suivantes
  r.interimResults = true; // sur iPhone, le résultat « final » n'arrive pas toujours
  r.maxAlternatives = 1;
  let texte = '';
  let termine = false;
  let minuterie;
  let secours;
  const couper = () => { try { r.abort(); } catch { /* déjà arrêté */ } };
  let arreter = () => {
    if (termine) return; // recouper une écoute finie peut rendre la suivante sourde sur iPhone
    clearTimeout(minuterie);
    try { r.stop(); } catch { /* déjà arrêté */ }
    secours = setTimeout(() => { couper(); r.onend?.(); }, 1500);
  };
  if (SANS_COUPURE) arreter = () => {}; // l'écoute s'arrête seule après la phrase
  const resultat = new Promise((ok, ko) => {
    const finir = (f) => {
      if (termine) return;
      termine = true;
      clearTimeout(minuterie);
      if (!SANS_COUPURE) clearTimeout(secours);
      r.onerror = r.onresult = null;
      if (!SANS_COUPURE) r.onend = null;
      ecouteEnCours = null;
      f();
    };
    ecouteEnCours = () => finir(() => { if (!SANS_COUPURE) couper(); ko(new Error('interrompu')); });
    r.onresult = (e) => { texte = Array.from(e.results, (x) => x[0].transcript).join(' ').trim(); };
    r.onerror = (e) => { if (!texte) finir(() => ko(new Error(e.error === 'aborted' ? 'no-speech' : e.error))); };
    const conclure = () => finir(() => (texte ? ok(texte) : ko(new Error('no-speech'))));
    r.onend = conclure;
    const lancer = () => {
      if (termine) return;
      try { r.start(); surEcoute(); } catch (e) { finir(() => ko(new Error(e.name))); return; }
      if (!SANS_COUPURE) { minuterie = setTimeout(arreter, dureeMax); return; }
      derniereFin = new Promise((fin) => {
        r.onend = () => { clearTimeout(secours); fin(); conclure(); };
        secours = setTimeout(() => { couper(); fin(); conclure(); }, Math.max(dureeMax, 20000)); // dernier recours
      });
    };
    if (SANS_COUPURE) Promise.race([derniereFin, attendre(8000)]).then(() => !termine && annoncer()).then(lancer);
    else lancer();
  });
  return { arreter, resultat };
}

// Faux si le son ne contient rien d'écoutable. Sans réponse du téléphone, on laisse le bénéfice du doute.
const ecoutable = (url) => new Promise((ok) => {
  const a = new Audio();
  a.onloadedmetadata = () => ok(true);
  a.onerror = () => ok(false);
  setTimeout(() => ok(true), 2000);
  a.preload = 'metadata';
  a.src = url;
  a.load();
});

// Un très court enregistrement pour savoir si le micro donne vraiment du son.
const essaiMicro = (flux) => new Promise((ok) => {
  const m = new MediaRecorder(flux);
  const morceaux = [];
  m.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
  m.onerror = () => ok({ bon: false, taille: 0 });
  m.onstop = async () => {
    const son = new Blob(morceaux, { type: m.mimeType });
    const url = URL.createObjectURL(son);
    const bon = son.size > 0 && await ecoutable(url);
    URL.revokeObjectURL(url);
    ok({ bon, taille: son.size });
  };
  m.start();
  setTimeout(() => m.state !== 'inactive' && m.stop(), 500);
});

// Sur iPhone, un son joué juste avant peut laisser le micro muet : on libère le lecteur, on vérifie, on redemande.
async function microVerifie() {
  lecteur.removeAttribute('src');
  lecteur.load();
  const essais = [];
  for (const pause of [300, 800, 1500]) {
    await attendre(pause);
    const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
    const [piste] = flux.getAudioTracks();
    const muet = !!piste?.muted;
    if (muet) await Promise.race([new Promise((ok) => piste.addEventListener('unmute', ok, { once: true })), attendre(1500)]);
    const { bon, taille } = await essaiMicro(flux);
    if (bon) return flux;
    essais.push(`${muet ? 'muet ' : ''}${taille} o`);
    flux.getTracks().forEach((t) => t.stop());
  }
  throw Object.assign(new Error('vide'), { detail: `essais ${essais.join(', ')}` });
}

// Renvoie { arreter, resultat } ; resultat = promesse de l'adresse du son enregistré, ou erreur « vide ».
export async function enregistrer(dureeMax = 60000, verifier = false) {
  silence();
  const flux = verifier ? await microVerifie() : await navigator.mediaDevices.getUserMedia({ audio: true });
  const m = new MediaRecorder(flux);
  const morceaux = [];
  const resultat = new Promise((ok, ko) => {
    m.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    m.onerror = () => { flux.getTracks().forEach((t) => t.stop()); ko(new Error('enregistrement')); };
    m.onstop = async () => {
      flux.getTracks().forEach((t) => t.stop()); // libère le micro
      const son = new Blob(morceaux, { type: m.mimeType });
      const url = URL.createObjectURL(son);
      if (son.size && (!verifier || await ecoutable(url))) return ok(url);
      URL.revokeObjectURL(url);
      ko(Object.assign(new Error('vide'), { detail: `prise ${son.size} o, ${m.mimeType}` }));
    };
  });
  m.start();
  const minuterie = setTimeout(() => m.state !== 'inactive' && m.stop(), dureeMax);
  return { resultat, arreter: () => { clearTimeout(minuterie); if (m.state !== 'inactive') m.stop(); } };
}

// Quoi dire quand le micro n'a rien donné.
export const MICRO_BLOQUE = 'Le micro du téléphone semble bloqué. Ferme complètement l’application, puis rouvre-la.';
