/**
 * src/porte/signature.ts
 * Zakali Press — l'adresse signee vers le site de fichiers.
 *
 * Le site de fichiers ne connait ni l'index ni les droits : il sert ce que le
 * site a signe, et rien d'autre. La signature couvre trois choses, et le
 * script `fichiers/porte.php` recompose exactement le meme message, quelle que
 * soit la forme de l'adresse qui la porte :
 *
 *   <adresse d'index> \n <expiration> \n <nom de telechargement, ou vide>
 *
 * L'adresse signee est l'adresse d'index elle-meme (regle 4.2) : c'est aussi
 * la clef du fichier sur le site de fichiers. Le nom est signe parce qu'il
 * decide de l'en-tete `Content-Disposition` : sans cela, n'importe qui
 * pourrait le changer dans une adresse partagee.
 */

import { createHmac } from 'node:crypto';

/** HMAC-SHA256, en hexadecimal minuscule — ce que `hash_hmac` rend en PHP. */
export function signer(secret: string, adresse: string, expiration: number, nom?: string): string {
  return createHmac('sha256', secret)
    .update(`${adresse}\n${expiration}\n${nom ?? ''}`)
    .digest('hex');
}

/**
 * `<base>/z.<expiration>.<signature>[.<nom en base64url>]/<adresse>`
 *
 * Tout tient dans le CHEMIN, rien dans la chaine de requete : chez Hostinger,
 * LiteSpeed la retire des adresses d'images avant qu'elle atteigne
 * `porte.php`. Toutes les figures et toutes les couvertures en ont ete
 * refusees (constate le 20 decembre 2026), alors que videos et PDF passaient.
 *
 * Chaque segment de l'adresse est encode a part : la forme de chemin survit,
 * et un caractere reserve d'un nom de fichier ne devient pas un separateur.
 */
export function adresseSignee(
  base: string,
  secret: string,
  adresse: string,
  { duree, nom, maintenant = Date.now() }: { duree: number; nom?: string; maintenant?: number },
): string {
  const expiration = Math.floor(maintenant / 1000) + duree;
  const jeton = ['z', expiration, signer(secret, adresse, expiration, nom)];
  if (nom) jeton.push(Buffer.from(nom, 'utf8').toString('base64url'));
  const chemin = adresse.split('/').map(encodeURIComponent).join('/');
  return `${base}/${jeton.join('.')}/${chemin}`;
}

/** Ce que le site de fichiers relit d'une adresse signee — pour les tests et la verification. */
export function lireAdresseSignee(
  url: string,
): { adresse: string; expiration: number; signature: string; nom?: string } | null {
  const [premier, ...reste] = new URL(url).pathname.slice(1).split('/');
  const jeton = /^z\.(\d+)\.([0-9a-f]{64})(?:\.([A-Za-z0-9_-]+))?$/.exec(premier ?? '');
  if (!jeton || reste.length === 0) return null;
  return {
    adresse: reste.map(decodeURIComponent).join('/'),
    expiration: Number(jeton[1]),
    signature: jeton[2],
    nom: jeton[3] === undefined ? undefined : Buffer.from(jeton[3], 'base64url').toString('utf8'),
  };
}
