/**
 * src/comptes/espace.ts
 * Zakali Press — ce que montre l'espace personnel.
 *
 * Regle 9.4 — il liste ce que la portee ouvre REELLEMENT : sous `work`, un
 * volume achete dans une langue se lit dans toutes ; sous `edition`, dans la
 * seule achetee. Le calcul est celui de la porte (`editionsLisibles`) : ce
 * que l'espace promet est exactement ce qu'elle sert.
 *
 * Regle 5.1 — une commande en attente est montree comme telle, et n'ouvre
 * rien. Celle qui vise une edition deja lisible n'est pas repetee.
 */

import type { Achat, Lecteur, Registre } from '@/comptes/comptes';
import type { Fiche, IndexCharge } from '@/index/index';
import { editionsLisibles } from '@/porte/porte';

export type CommandeEnAttente = {
  achat: Achat;
  /** `null` : l'edition n'est plus dans l'index. La commande reste montree. */
  fiche: Fiche | null;
};

export type EspaceDuLecteur = {
  courriel: string;
  administrateur: boolean;
  lisibles: Fiche[];
  enAttente: CommandeEnAttente[];
};

export async function espaceDuLecteur(
  charge: IndexCharge,
  registre: Registre,
  lecteur: Lecteur,
): Promise<EspaceDuLecteur> {
  const lisibles = editionsLisibles(charge, lecteur);
  const ouvertes = new Set(lisibles.map((fiche) => `${fiche.clefDOeuvre}/${fiche.langue}`));
  const enAttente = (await registre.commandesEnAttente(lecteur.id))
    .filter((achat) => !ouvertes.has(`${achat.clefDOeuvre}/${achat.langue}`))
    .map((achat) => ({ achat, fiche: charge.parEdition.get(`${achat.clefDOeuvre}/${achat.langue}`) ?? null }));
  return { courriel: lecteur.courriel, administrateur: lecteur.role === 'admin', lisibles, enAttente };
}
