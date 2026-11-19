/**
 * src/comptes/mot-de-passe.ts
 * Zakali Press — le condensat d'un mot de passe, et sa verification.
 *
 * scrypt, celui de Node : aucune dependance. Le condensat se lit seul — il
 * porte ses parametres et son sel — pour qu'un reglage plus dur demain ne
 * rende pas illisibles les comptes d'hier :
 *
 *   scrypt$<N>$<r>$<p>$<sel base64url>$<condensat base64url>
 *
 * Regle 9.2 — quand le compte n'existe pas, la verification se fait contre un
 * LEURRE qui est un vrai condensat, calcule ici au chargement. Elle coute donc
 * le meme scrypt qu'une vraie : la duree de la reponse ne dit pas si
 * l'adresse a un compte.
 */

import { randomBytes, scrypt as scryptRappel, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const N = 2 ** 15;
const R = 8;
const P = 1;
const LONGUEUR = 64;
/** 128 × N × r = 32 Mio : le plafond par defaut de Node, juste en dessous. */
const MEMOIRE = 64 * 1024 * 1024;

export const LONGUEUR_MINIMALE = 10;

function scrypt(motDePasse: string, sel: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resoudre, rejeter) => {
    scryptRappel(motDePasse.normalize('NFC'), sel, LONGUEUR, options, (erreur, cle) =>
      erreur ? rejeter(erreur) : resoudre(cle),
    );
  });
}

export async function hacher(motDePasse: string): Promise<string> {
  const sel = randomBytes(16);
  const cle = await scrypt(motDePasse, sel, { N, r: R, p: P, maxmem: MEMOIRE });
  return ['scrypt', N, R, P, sel.toString('base64url'), cle.toString('base64url')].join('$');
}

/** Un condensat illisible ne verifie rien — il ne leve pas non plus. */
export async function verifier(motDePasse: string, condensat: string): Promise<boolean> {
  const [nom, n, r, p, sel, attendu] = condensat.split('$');
  if (nom !== 'scrypt' || !sel || !attendu) return false;
  const options = { N: Number(n), r: Number(r), p: Number(p), maxmem: MEMOIRE };
  if (![options.N, options.r, options.p].every(Number.isSafeInteger)) return false;
  const cle = await scrypt(motDePasse, Buffer.from(sel, 'base64url'), options);
  const reference = Buffer.from(attendu, 'base64url');
  return reference.length === cle.length && timingSafeEqual(reference, cle);
}

/** Regle 9.2 — un vrai condensat, d'un mot de passe que personne ne connait. */
const leurre: Promise<string> = hacher(randomBytes(32).toString('base64url'));

export function condensatLeurre(): Promise<string> {
  return leurre;
}

/**
 * Verifie contre le condensat du compte, ou contre le leurre s'il n'y en a
 * pas. Rend toujours `false` dans le second cas — apres le meme calcul.
 */
export async function verifierOuLeurre(motDePasse: string, condensat: string | null): Promise<boolean> {
  const reussi = await verifier(motDePasse, condensat ?? (await leurre));
  return condensat !== null && reussi;
}
