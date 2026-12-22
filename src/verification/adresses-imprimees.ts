/**
 * src/verification/adresses-imprimees.ts
 * Zakali Press — les adresses gravees dans les QR des livres imprimes.
 *
 * Regle 4.8 — une adresse imprimee ne cesse jamais de repondre. Ces adresses
 * viennent du livre, pas de l'index : c'est ce qui permet de verifier que
 * l'index, lui, les sert encore. Le test les suit dans l'index versionne,
 * `npm run verifier` les demande au site en ligne.
 *
 * Le site ne lit pas ce fichier : il ne sert qu'a la verification.
 */

import donnees from '../../donnees/adresses-imprimees.json';

/** Le prefixe de toute adresse imprimee : la porte du contenu, sur le domaine grave. */
export const PREFIXE_IMPRIME = 'https://zakalipress.com/contenu/';

export type AdresseImprimee = {
  livre: string;
  page: number;
  /** L'adresse telle que le QR la porte. */
  url: string;
  /** Ce que la porte recoit : l'adresse sans le prefixe, encore a chercher dans l'index. */
  demandee: string;
};

export function adressesImprimees(): AdresseImprimee[] {
  return donnees.livres.flatMap((livre) =>
    livre.adresses.map(({ page, adresse }) => {
      if (!adresse.startsWith(PREFIXE_IMPRIME)) {
        throw new Error(`${livre.livre}, page ${page} : adresse imprimee hors de la porte — ${adresse}`);
      }
      return { livre: livre.livre, page, url: adresse, demandee: adresse.slice(PREFIXE_IMPRIME.length) };
    }),
  );
}
