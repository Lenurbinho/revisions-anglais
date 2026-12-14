// Ouvre le contenu chiffré avec le code d'accès. Même format que outils/publier.mjs.

const octets = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export const nettoyerCode = (code) => code.toLowerCase().replace(/[^a-z0-9]/g, '');

export async function ouvrir(coffre, code) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(nettoyerCode(code)), 'PBKDF2', false, ['deriveKey']);
  const cle = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: octets(coffre.sel), iterations: coffre.tours },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
  // Un mauvais code fait échouer decrypt : il n'y a rien d'autre à comparer.
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: octets(coffre.iv) }, cle, octets(coffre.donnees));
  return JSON.parse(new TextDecoder().decode(clair));
}
