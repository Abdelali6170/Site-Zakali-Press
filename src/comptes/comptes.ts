/**
 * src/comptes/comptes.ts
 * Zakali Press — inscrire, connecter, et reconnaitre le lecteur d'une requete.
 *
 * Tout passe par un REGISTRE : la base en ligne (`registreMySQL`), un tableau
 * dans les tests. Les regles s'ecrivent une fois, contre l'interface.
 *
 *   - regle 5.1 — un compte ne donne rien par lui-meme : `Lecteur` porte les
 *     commandes VALIDEES, et c'est la porte qui en fait un droit ;
 *   - regle 5.5 — `lecteurDeLaRequete` relit le compte en base a chaque
 *     appel : role et etat ne viennent jamais du cookie ;
 *   - regle 9.1 — sans session valide, il rend `null` sans toucher au
 *     registre ;
 *   - regle 9.2 — `connecter` verifie contre le leurre quand l'adresse n'a
 *     pas de compte.
 */

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { base } from '@/base/connexion';
import { hacher, LONGUEUR_MINIMALE, verifierOuLeurre } from '@/comptes/mot-de-passe';
import { lireUneSession } from '@/comptes/session';
import type { Langue } from '@/i18n/langues';

export type Role = 'membre' | 'admin';
export type EtatDeCompte = 'actif' | 'suspendu';

export type Compte = {
  id: number;
  courriel: string;
  condensat: string;
  role: Role;
  etat: EtatDeCompte;
};

/** Ce qu'une commande validee ouvre : un volume, dans une langue (regle 5.6). */
export type Achat = { clefDOeuvre: string; langue: Langue };

export type Lecteur = {
  id: number;
  courriel: string;
  role: Role;
  achats: Achat[];
};

export interface Registre {
  compteParCourriel(courriel: string): Promise<Compte | null>;
  compteParId(id: number): Promise<Compte | null>;
  /** Rend l'identifiant cree, ou `null` si le courriel a deja un compte. */
  creerUnCompte(courriel: string, condensat: string): Promise<number | null>;
  achatsValides(compte: number): Promise<Achat[]>;
  /** Ce qui attend la validation : montre dans l'espace personnel, n'ouvre rien (regle 5.1). */
  commandesEnAttente(compte: number): Promise<Achat[]>;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Les regles
// ─────────────────────────────────────────────────────────────────────────────

/** Le courriel tel qu'on le range et le compare : sans espaces, en minuscules. */
export function normaliserCourriel(saisi: string): string {
  return saisi.trim().toLowerCase();
}

export function courrielValide(courriel: string): boolean {
  return courriel.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel);
}

export type Inscription =
  | { ok: true; compte: number }
  | { ok: false; raison: 'courriel-invalide' | 'mot-de-passe-court' | 'courriel-pris' };

export async function inscrire(registre: Registre, saisi: string, motDePasse: string): Promise<Inscription> {
  const courriel = normaliserCourriel(saisi);
  if (!courrielValide(courriel)) return { ok: false, raison: 'courriel-invalide' };
  if ([...motDePasse].length < LONGUEUR_MINIMALE) return { ok: false, raison: 'mot-de-passe-court' };
  const compte = await registre.creerUnCompte(courriel, await hacher(motDePasse));
  return compte === null ? { ok: false, raison: 'courriel-pris' } : { ok: true, compte };
}

/**
 * L'identifiant du compte, ou `null`. Un compte suspendu ne se connecte pas.
 * Le meme `null` pour une adresse inconnue et un mauvais mot de passe, apres
 * le meme calcul (regle 9.2).
 */
export async function connecter(registre: Registre, saisi: string, motDePasse: string): Promise<number | null> {
  const compte = await registre.compteParCourriel(normaliserCourriel(saisi));
  const reussi = await verifierOuLeurre(motDePasse, compte?.condensat ?? null);
  return reussi && compte && compte.etat === 'actif' ? compte.id : null;
}

export async function lecteurDeLaRequete(
  registre: Registre,
  secret: string,
  cookie: string | undefined,
  maintenant = Date.now(),
): Promise<Lecteur | null> {
  const id = lireUneSession(secret, cookie, maintenant);
  if (id === null) return null;
  const compte = await registre.compteParId(id);
  if (!compte || compte.etat !== 'actif') return null;
  return {
    id: compte.id,
    courriel: compte.courriel,
    role: compte.role,
    achats: await registre.achatsValides(compte.id),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  La base
// ─────────────────────────────────────────────────────────────────────────────

type LigneDeCompte = RowDataPacket & Compte;

export const registreMySQL: Registre = {
  async compteParCourriel(courriel) {
    const [lignes] = await base().query<LigneDeCompte[]>(
      'SELECT id, courriel, condensat, role, etat FROM comptes WHERE courriel = ?',
      [courriel],
    );
    return lignes[0] ?? null;
  },

  async compteParId(id) {
    const [lignes] = await base().query<LigneDeCompte[]>(
      'SELECT id, courriel, condensat, role, etat FROM comptes WHERE id = ?',
      [id],
    );
    return lignes[0] ?? null;
  },

  async creerUnCompte(courriel, condensat) {
    try {
      const [resultat] = await base().query<ResultSetHeader>(
        'INSERT INTO comptes (courriel, condensat) VALUES (?, ?)',
        [courriel, condensat],
      );
      return resultat.insertId;
    } catch (erreur) {
      if ((erreur as { code?: string }).code === 'ER_DUP_ENTRY') return null;
      throw erreur;
    }
  },

  async achatsValides(compte) {
    const [lignes] = await base().query<(RowDataPacket & Achat)[]>(
      "SELECT DISTINCT clef_d_oeuvre AS clefDOeuvre, langue FROM commandes WHERE compte_id = ? AND etat = 'validee'",
      [compte],
    );
    return lignes.map(({ clefDOeuvre, langue }) => ({ clefDOeuvre, langue }));
  },

  async commandesEnAttente(compte) {
    const [lignes] = await base().query<(RowDataPacket & Achat)[]>(
      "SELECT DISTINCT clef_d_oeuvre AS clefDOeuvre, langue FROM commandes WHERE compte_id = ? AND etat = 'en_attente'",
      [compte],
    );
    return lignes.map(({ clefDOeuvre, langue }) => ({ clefDOeuvre, langue }));
  },
};
