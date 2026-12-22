/**
 * src/comptes/adresses.ts
 * Zakali Press — ce que les pages et l'en-tete savent des formulaires de
 * compte, sans rien importer du serveur : ce module part aussi au navigateur.
 */

import { CODES } from '@/i18n/langues';
import type { Page } from '@/i18n/segments';

/** Les pages qui parlent d'un compte : jamais en cache, jamais indexees. Le proxy le leur impose. */
export const PAGES_PRIVEES: ReadonlySet<Page> = new Set<Page>(['compte', 'connexion', 'inscription', 'deconnexion']);

/**
 * Ou les formulaires sont envoyes. Ce ne sont pas des pages : elles n'ont ni
 * langue ni segment traduit (regle 7.1), et le proxy des langues ne les voit
 * pas. La langue voyage dans le formulaire.
 */
export const ACTIONS_DE_COMPTE = {
  connexion: '/api/compte/connexion',
  inscription: '/api/compte/inscription',
  deconnexion: '/api/compte/deconnexion',
} as const;

/**
 * Un indicateur NON SECRET, pose a cote du cookie de session et lisible par
 * la page : l'en-tete du site s'en sert pour montrer « Mon espace » sans que
 * les pages pre-rendues aient a lire un cookie. Il n'accorde rien (regle 5.3) :
 * faux ou perime, il mene a l'espace personnel, qui renvoie a la connexion.
 */
export const NOM_DE_L_INDICATEUR = 'zakali_connecte';

/** Regle 9.2 — `identifiants` vaut pour une adresse inconnue comme pour un mauvais mot de passe. */
export const ERREURS_DE_CONNEXION = ['identifiants', 'trop-de-tentatives', 'indisponible'] as const;
export const ERREURS_D_INSCRIPTION = [
  'courriel-invalide',
  'mot-de-passe-court',
  'mot-de-passe-long',
  'courriel-pris',
  'indisponible',
] as const;

export type ErreurDeConnexion = (typeof ERREURS_DE_CONNEXION)[number];
export type ErreurDInscription = (typeof ERREURS_D_INSCRIPTION)[number];

/** Au-dela, un mot de passe n'est pas un mot de passe : il ne coutera pas un scrypt. */
export const LONGUEUR_MAXIMALE = 200;

/**
 * Ou revenir apres la connexion : un chemin INTERNE, prefixe d'une langue du
 * site, ou rien. Aucune adresse d'un autre site, aucun `//hote`, aucune barre
 * inverse : un lien de connexion ne doit pas devenir une porte de sortie.
 */
export function retourSur(saisi: unknown): string | null {
  if (typeof saisi !== 'string' || saisi.length > 500) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(saisi) || saisi.includes('//')) return null;
  const langues = CODES.join('|');
  return new RegExp(`^/(?:${langues})(?:[/?#]|$)`).test(saisi) ? saisi : null;
}

/** Le code d'erreur de l'adresse, s'il en est un de cette liste. */
export function erreurParmi<T extends string>(liste: readonly T[], saisi: unknown): T | null {
  return typeof saisi === 'string' && (liste as readonly string[]).includes(saisi) ? (saisi as T) : null;
}
