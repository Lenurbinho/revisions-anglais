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
    try { paquets.set(i, await lirePaquet(nom)); } catch { /* ce paquet restera lu par le téléphone */ }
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

// Renvoie { arreter, resultat } ; resultat = promesse du texte compris, ou erreur avec un code.
export function ecouter(dureeMax = 9000, longue = false) {
  silence();
  const r = new Reconnaissance();
  r.lang = 'en-GB';
  r.continuous = longue && !ANDROID; // une réponse de deux phrases contient des pauses ; sur Android, ce mode répète les mots
  r.interimResults = true; // sur iPhone, le résultat « final » n'arrive pas toujours
  r.maxAlternatives = 1;
  let texte = '';
  let minuterie;
  let secours;
  const arreter = () => {
    clearTimeout(minuterie);
    try { r.stop(); } catch { /* déjà arrêté */ }
    secours = setTimeout(() => { try { r.abort(); } catch { /* déjà arrêté */ } r.onend?.(); }, 1500);
  };
  const resultat = new Promise((ok, ko) => {
    const finir = (f) => { clearTimeout(minuterie); clearTimeout(secours); r.onend = r.onerror = r.onresult = null; ecouteEnCours = null; f(); };
    ecouteEnCours = () => finir(() => { try { r.abort(); } catch { /* déjà arrêté */ } ko(new Error('interrompu')); });
    r.onresult = (e) => { texte = Array.from(e.results, (x) => x[0].transcript).join(' ').trim(); };
    r.onerror = (e) => { if (!texte) finir(() => ko(new Error(e.error === 'aborted' ? 'no-speech' : e.error))); };
    r.onend = () => finir(() => (texte ? ok(texte) : ko(new Error('no-speech'))));
    try { r.start(); minuterie = setTimeout(arreter, dureeMax); } catch (e) { finir(() => ko(new Error(e.name))); }
  });
  return { arreter, resultat };
}

// Renvoie { arreter, resultat } ; resultat = promesse de l'adresse du son enregistré.
export async function enregistrer(dureeMax = 60000) {
  silence();
  const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
  const m = new MediaRecorder(flux);
  const morceaux = [];
  const resultat = new Promise((ok, ko) => {
    m.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    m.onerror = () => { flux.getTracks().forEach((t) => t.stop()); ko(new Error('enregistrement')); };
    m.onstop = () => {
      flux.getTracks().forEach((t) => t.stop()); // libère le micro
      ok(URL.createObjectURL(new Blob(morceaux, { type: m.mimeType })));
    };
  });
  m.start();
  const minuterie = setTimeout(() => m.state !== 'inactive' && m.stop(), dureeMax);
  return { resultat, arreter: () => { clearTimeout(minuterie); if (m.state !== 'inactive') m.stop(); } };
}
