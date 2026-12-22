/**
 * src/comptes/session.ts
 * Zakali Press — le cookie de session, signe.
 *
 * Il ne porte QUE l'identifiant du compte et sa date d'emission :
 *
 *   <compte>.<emis le, en secondes>.<HMAC-SHA256 hexadecimal>
 *
 * Regle 5.5 — ni le role ni l'etat du compte n'y sont : ils sont relus en
 * base a chaque requete. Un administrateur retrograde, un compte suspendu,
 * perdent leurs droits a la requete suivante, pas a l'expiration du cookie.
 *
 * Regle 9.1 — sans cookie, ou avec un cookie dont la signature ne tient pas,
 * il n'y a pas de session : la base n'est meme pas interrogee.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export const NOM_DU_COOKIE = 'zakali_session';
/** Trente jours. */
export const DUREE_DE_SESSION = 30 * 24 * 60 * 60;

export function secretDeSession(): string {
  const secret = process.env.SESSION_SECRET?.trim() ?? '';
  if (secret.length < 32) {
    throw new Error('SESSION_SECRET manque ou fait moins de 32 caracteres : voir .env.example.');
  }
  return secret;
}

function signer(secret: string, compte: number, emisLe: number): string {
  return createHmac('sha256', secret).update(`session\n${compte}\n${emisLe}`).digest('hex');
}

export function ouvrirUneSession(secret: string, compte: number, maintenant = Date.now()): string {
  const emisLe = Math.floor(maintenant / 1000);
  return `${compte}.${emisLe}.${signer(secret, compte, emisLe)}`;
}

/** La valeur du cookie de session dans un en-tete `Cookie`, ou `undefined`. */
export function cookieDeSession(entete: string | null): string | undefined {
  for (const morceau of (entete ?? '').split(';')) {
    const egal = morceau.indexOf('=');
    if (egal > 0 && morceau.slice(0, egal).trim() === NOM_DU_COOKIE) return morceau.slice(egal + 1).trim();
  }
  return undefined;
}

/** L'identifiant du compte, ou `null` : cookie absent, altere ou expire. */
export function lireUneSession(secret: string, valeur: string | undefined, maintenant = Date.now()): number | null {
  const morceaux = /^(\d{1,10})\.(\d{1,12})\.([0-9a-f]{64})$/.exec(valeur ?? '');
  if (!morceaux) return null;
  const compte = Number(morceaux[1]);
  const emisLe = Number(morceaux[2]);
  const attendue = Buffer.from(signer(secret, compte, emisLe), 'hex');
  if (!timingSafeEqual(attendue, Buffer.from(morceaux[3], 'hex'))) return null;
  const age = Math.floor(maintenant / 1000) - emisLe;
  if (age < 0 || age > DUREE_DE_SESSION) return null;
  return compte;
}
