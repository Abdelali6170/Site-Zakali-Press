/**
 * src/comptes/commandes.ts
 * Zakali Press — accorder et annuler une commande, a la main (palier 1).
 *
 * Tant qu'il y a peu de commandes, l'editeur les traite lui-meme : le lecteur
 * cree son compte sur le site, ecrit, paie hors du site, et l'editeur lui
 * accorde le volume par `npm run commande`. Le site n'importe pas ce module.
 *
 *   - regle 5.6 — une commande designe un volume par sa clef d'oeuvre et sa
 *     langue, retrouvees dans l'INDEX a partir de l'identifiant d'adresse de
 *     la fiche : l'editeur n'a pas a connaitre les clefs internes ;
 *   - regle 5.1 — une commande accordee est VALIDEE : c'est elle qui ouvre ;
 *   - une commande ne s'efface jamais : annulee, elle reste, et n'ouvre plus.
 *
 * Tout se prepare d'abord, sans rien ecrire : l'outil montre ce qu'il ferait,
 * et n'ecrit qu'avec `--appliquer`.
 */

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { base } from '@/base/connexion';
import { normaliserCourriel, registreMySQL, type Compte, type Registre } from '@/comptes/comptes';
import type { Fiche, IndexCharge } from '@/index/index';
import type { Langue } from '@/i18n/langues';
import { droitSurLaFiche } from '@/porte/porte';

export type EtatDeCommande = 'en_attente' | 'validee' | 'annulee';

export type Commande = {
  id: number;
  courriel: string;
  clefDOeuvre: string;
  langue: Langue;
  etat: EtatDeCommande;
  creeLe: Date;
  valideeLe: Date | null;
};

export interface RegistreDesCommandes extends Registre {
  /** Toutes les commandes, ou celles d'un courriel, les plus recentes d'abord. */
  commandes(courriel?: string): Promise<Commande[]>;
  commandeParId(id: number): Promise<Commande | null>;
  /** Cree une commande deja validee ; rend son numero. */
  accorderUneCommande(compte: number, clefDOeuvre: string, langue: Langue): Promise<number>;
  annulerUneCommande(id: number): Promise<void>;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Les regles
// ─────────────────────────────────────────────────────────────────────────────

/** L'edition que designe un identifiant d'adresse — `biologie-volume-i` — ou pourquoi aucune. */
export function editionDepuisSlug(
  charge: IndexCharge,
  slug: string,
): { ok: true; fiche: Fiche } | { ok: false; raison: 'volume-inconnu' | 'volume-ambigu'; candidates: Fiche[] } {
  const candidates = charge.index.fiches.filter((fiche) => fiche.slug === slug.trim());
  if (candidates.length === 1) return { ok: true, fiche: candidates[0] };
  return { ok: false, raison: candidates.length === 0 ? 'volume-inconnu' : 'volume-ambigu', candidates };
}

export type Accord =
  | { ok: true; compte: Compte; fiche: Fiche }
  | { ok: false; raison: 'volume-inconnu' | 'volume-ambigu' | 'sans-compte' | 'compte-suspendu' | 'deja-lisible'; fiche?: Fiche };

/**
 * Ce qu'accorder ferait, sans rien ecrire.
 *
 * Refuse un volume inconnu, un courriel sans compte — le lecteur s'inscrit
 * d'abord sur le site — un compte suspendu, et un acces que le lecteur a deja :
 * sous la portee `work`, un achat dans une autre langue ouvre deja celle-ci.
 * Le droit est calcule comme la porte le calcule (`droitSurLaFiche`).
 */
export async function preparerUnAccord(
  charge: IndexCharge,
  registre: Registre,
  courriel: string,
  slug: string,
): Promise<Accord> {
  const edition = editionDepuisSlug(charge, slug);
  if (!edition.ok) return { ok: false, raison: edition.raison };
  const { fiche } = edition;

  const compte = await registre.compteParCourriel(normaliserCourriel(courriel));
  if (!compte) return { ok: false, raison: 'sans-compte', fiche };
  if (compte.etat !== 'actif') return { ok: false, raison: 'compte-suspendu', fiche };

  const lecteur = { id: compte.id, courriel: compte.courriel, role: compte.role, achats: await registre.achatsValides(compte.id) };
  if (droitSurLaFiche(fiche, lecteur)) return { ok: false, raison: 'deja-lisible', fiche };
  return { ok: true, compte, fiche };
}

export async function accorder(registre: RegistreDesCommandes, accord: Extract<Accord, { ok: true }>): Promise<number> {
  return registre.accorderUneCommande(accord.compte.id, accord.fiche.clefDOeuvre, accord.fiche.langue);
}

export type Annulation =
  | { ok: true; commande: Commande }
  | { ok: false; raison: 'commande-inconnue' | 'deja-annulee'; commande?: Commande };

/** Ce qu'annuler ferait, sans rien ecrire. */
export async function preparerUneAnnulation(registre: RegistreDesCommandes, id: number): Promise<Annulation> {
  const commande = Number.isSafeInteger(id) && id > 0 ? await registre.commandeParId(id) : null;
  if (!commande) return { ok: false, raison: 'commande-inconnue' };
  if (commande.etat === 'annulee') return { ok: false, raison: 'deja-annulee', commande };
  return { ok: true, commande };
}

// ─────────────────────────────────────────────────────────────────────────────
//  La base
// ─────────────────────────────────────────────────────────────────────────────

type LigneDeCommande = RowDataPacket & Commande;

const CHOIX = `SELECT commandes.id, comptes.courriel, commandes.clef_d_oeuvre AS clefDOeuvre, commandes.langue,
  commandes.etat, commandes.cree_le AS creeLe, commandes.validee_le AS valideeLe
  FROM commandes JOIN comptes ON comptes.id = commandes.compte_id`;

export const registreDesCommandesMySQL: RegistreDesCommandes = {
  ...registreMySQL,

  async commandes(courriel) {
    const [lignes] = courriel
      ? await base().query<LigneDeCommande[]>(`${CHOIX} WHERE comptes.courriel = ? ORDER BY commandes.id DESC`, [
          normaliserCourriel(courriel),
        ])
      : await base().query<LigneDeCommande[]>(`${CHOIX} ORDER BY commandes.id DESC`);
    return lignes.map((ligne) => ({ ...ligne }));
  },

  async commandeParId(id) {
    const [lignes] = await base().query<LigneDeCommande[]>(`${CHOIX} WHERE commandes.id = ?`, [id]);
    return lignes[0] ? { ...lignes[0] } : null;
  },

  async accorderUneCommande(compte, clefDOeuvre, langue) {
    const [resultat] = await base().query<ResultSetHeader>(
      "INSERT INTO commandes (compte_id, clef_d_oeuvre, langue, etat, validee_le) VALUES (?, ?, ?, 'validee', CURRENT_TIMESTAMP(3))",
      [compte, clefDOeuvre, langue],
    );
    return resultat.insertId;
  },

  async annulerUneCommande(id) {
    await base().query("UPDATE commandes SET etat = 'annulee' WHERE id = ?", [id]);
  },
};
