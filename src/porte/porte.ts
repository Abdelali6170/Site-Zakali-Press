/**
 * src/porte/porte.ts
 * Zakali Press — la porte unique du contenu des ouvrages : qui passe.
 *
 * Toute adresse `/contenu/…` arrive ici, et c'est ICI seulement que le droit
 * se decide (regle 5.4) :
 *
 *   - regle 4.1 — une adresse absente de l'index n'atteint rien. Elle est
 *     CHERCHEE, jamais composee en chemin : une adresse malicieuse ne
 *     correspond a rien, sans qu'aucun filtre ait eu a la reconnaitre ;
 *   - regle 4.3 — ce qui est offert l'est par l'index ; le reste est reserve,
 *     et repond 403 a qui n'y a pas droit, pas 404 : le lecteur doit savoir
 *     que la page existe ;
 *   - regle 5 — le reserve s'ouvre en quatre questions : offert ? connecte ?
 *     administrateur ? commande validee selon la portee de l'ouvrage ?
 *   - regle 9.1 — le lecteur n'est cherche QUE pour une entree reservee :
 *     l'offert ne touche jamais la base, meme avec un cookie ;
 *   - regle 5.3 — chaque fichier repasse ici : aucune page n'accorde rien.
 */

import type { Lecteur } from '@/comptes/comptes';
import { entreeDe, ficheDeLEntree, type EntreeDIndex, type Fiche, type IndexCharge } from '@/index/index';

export type Decision =
  | { statut: 404 }
  | { statut: 403; entree: EntreeDIndex }
  /** `reserve` : servi a un lecteur qui y a droit, donc jamais mis en cache (regle 5.7). */
  | { statut: 200; entree: EntreeDIndex; reserve: boolean }
  /** Une adresse de dossier dont la page d'accueil est indexee : on y renvoie. */
  | { statut: 308; vers: string };

/** Ce que dit l'index seul, sans lecteur : le reserve y repond 403. */
export function decider(charge: IndexCharge, adresse: string): Decision {
  const entree = entreeDe(charge, adresse);
  if (!entree) {
    // `quarto-nav.js` retire `index.html` des liens des qu'une page n'est pas
    // ouverte depuis le disque : le lien vers le sommaire devient `…/fr/`. On
    // renvoie vers la page elle-meme plutot que de la servir sous l'adresse du
    // dossier — ses liens relatifs partiraient d'un cran trop haut. L'adresse
    // visee est CHERCHEE dans l'index, comme toute autre (regle 4.1).
    const accueil = `${adresse.replace(/\/+$/, '')}/index.html`;
    if (adresse && entreeDe(charge, accueil)) return { statut: 308, vers: accueil };

    // Regle 4.7 — une page de chapitre calcule l'adresse de ses medias en
    // relatif, depuis SON dossier : `chapitres_fr/media/video/ch01/…`. Le quai
    // les range a l'ouvrage, et l'index les connait a `media/video/ch01/…` de
    // l'edition. On renvoie a cette adresse si elle est indexee — dans la meme
    // edition, et nulle part ailleurs. Le droit s'y verifie ensuite comme pour
    // tout fichier.
    const media = /^([^/]+\/[^/]+)\/.+\/(media\/(?:video|audio|narration)\/ch\d+\/[^/]+)$/.exec(adresse);
    if (media) {
      const canonique = `${media[1]}/${media[2]}`;
      if (entreeDe(charge, canonique)) return { statut: 308, vers: canonique };
    }
    return { statut: 404 };
  }
  if (entree.acces !== 'offert') return { statut: 403, entree };
  return { statut: 200, entree, reserve: false };
}

/**
 * Regle 5, questions 2 a 4 : ce lecteur peut-il lire cette entree reservee ?
 *
 * Une entree dont l'edition n'a pas de fiche est refusee a tout membre : dans
 * le doute, la porte reste fermee.
 */
export function droitDeLire(charge: IndexCharge, entree: EntreeDIndex, lecteur: Lecteur | null): boolean {
  if (!lecteur) return false;
  if (lecteur.role === 'admin') return true;
  const fiche = ficheDeLEntree(charge, entree);
  if (!fiche) return false;
  return droitSurLaFiche(fiche, lecteur);
}

/**
 * Regle 5, questions 2 a 4, pour une edition entiere : ce lecteur peut-il
 * lire le reserve de cette fiche ?
 *
 * C'est la SEULE ecriture de la portee. La porte (`droitDeLire`), la liseuse
 * et l'espace personnel (`editionsLisibles`) passent toutes par ici : ce que
 * l'espace promet est exactement ce que la porte sert (regle 9.4).
 */
export function droitSurLaFiche(fiche: Fiche, lecteur: Lecteur | null): boolean {
  if (!lecteur) return false;
  if (lecteur.role === 'admin') return true;
  return lecteur.achats.some(
    (achat) =>
      achat.clefDOeuvre === fiche.clefDOeuvre && (fiche.portee === 'work' || achat.langue === fiche.langue),
  );
}

/**
 * Regle 9.4 — les editions que ce lecteur peut reellement lire, dans l'ordre
 * de l'index. Sous `work`, un achat en ouvre toutes les langues du volume ;
 * sous `edition`, la seule achetee.
 */
export function editionsLisibles(charge: IndexCharge, lecteur: Lecteur | null): Fiche[] {
  return charge.index.fiches.filter((fiche) => droitSurLaFiche(fiche, lecteur));
}

/**
 * La decision complete. `lireLecteur` n'est appele que pour une entree
 * reservee (regle 9.1) ; ses erreurs — secret de session absent, base
 * injoignable — remontent telles quelles : une faute de configuration ne se
 * deguise pas en refus.
 */
export async function deciderPourLeLecteur(
  charge: IndexCharge,
  adresse: string,
  lireLecteur: () => Promise<Lecteur | null>,
): Promise<Decision> {
  const decision = decider(charge, adresse);
  if (decision.statut !== 403) return decision;
  const { entree } = decision;
  return droitDeLire(charge, entree, await lireLecteur())
    ? { statut: 200, entree, reserve: true }
    : decision;
}
