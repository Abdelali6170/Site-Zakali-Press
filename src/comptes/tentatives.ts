/**
 * src/comptes/tentatives.ts
 * Zakali Press — freiner qui essaie des mots de passe.
 *
 * Un compteur EN MEMOIRE, par courriel normalise : passe un certain nombre
 * d'echecs dans la fenetre, les essais sur cette adresse sont refuses sans
 * meme calculer scrypt, jusqu'a ce que les plus anciens sortent de la fenetre.
 *
 * Pourquoi en memoire — regle 9.1 : deux tables, et rien d'autre. Le compteur
 * n'a pas a survivre : il freine, il ne prouve rien. Ses limites sont donc
 * assumees, et notees dans `docs/REGLES.md` (ce qui reste ouvert) :
 *
 *   - il repart de zero a chaque deploiement, et ne vaut que pour un
 *     processus ;
 *   - il ne compte pas par adresse IP : derriere le proxy de Hostinger, rien
 *     ne dit encore quelle valeur de `X-Forwarded-For` est fiable ;
 *   - un tiers peut bloquer un temps l'adresse de quelqu'un d'autre. Le blocage
 *     se leve seul, et vaut aussi pour une adresse sans compte : il ne dit pas
 *     si l'adresse en a un (regle 9.2).
 */

export const TENTATIVES_PERMISES = 10;
/** Quinze minutes. */
export const FENETRE_DES_TENTATIVES = 15 * 60 * 1000;
/** Au-dela, les adresses dont la fenetre est passee sont oubliees. */
const ADRESSES_SUIVIES = 10_000;

export type CompteurDeTentatives = {
  /** Cette adresse a-t-elle epuise ses essais ? */
  bloque(clef: string, maintenant?: number): boolean;
  echec(clef: string, maintenant?: number): void;
  reussite(clef: string): void;
};

export function compteurDeTentatives(
  permises = TENTATIVES_PERMISES,
  fenetre = FENETRE_DES_TENTATIVES,
): CompteurDeTentatives {
  const echecs = new Map<string, number[]>();

  const recents = (clef: string, maintenant: number): number[] => {
    const dates = (echecs.get(clef) ?? []).filter((date) => maintenant - date < fenetre);
    if (dates.length) echecs.set(clef, dates);
    else echecs.delete(clef);
    return dates;
  };

  return {
    bloque(clef, maintenant = Date.now()) {
      return recents(clef, maintenant).length >= permises;
    },

    echec(clef, maintenant = Date.now()) {
      echecs.set(clef, [...recents(clef, maintenant), maintenant].slice(-permises));
      if (echecs.size <= ADRESSES_SUIVIES) return;
      for (const autre of [...echecs.keys()]) recents(autre, maintenant);
      // Toutes encore actives : on oublie les plus anciennes inscrites.
      for (const autre of echecs.keys()) {
        if (echecs.size <= ADRESSES_SUIVIES) break;
        echecs.delete(autre);
      }
    },

    reussite(clef) {
      echecs.delete(clef);
    },
  };
}
