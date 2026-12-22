/**
 * src/comptes/lecteur-de-la-page.ts
 * Zakali Press — le lecteur, vu d'une page rendue par le serveur.
 *
 * Regle 9.1 — sans cookie de session, rien n'est touche : ni le secret, ni la
 * base. Seules les pages qui en ont besoin l'appellent — l'espace personnel,
 * et la liseuse devant un chapitre reserve — et jamais l'enveloppe commune :
 * lire un cookie dans le layout rendrait dynamiques toutes les pages
 * aujourd'hui pre-rendues.
 *
 * Un cookie present sans `SESSION_SECRET`, ou une base injoignable, levent :
 * une faute du serveur ne se deguise pas en lecteur anonyme.
 */

import { cookies } from 'next/headers';

import { lecteurDeLaRequete, registreMySQL, type Lecteur, type Registre } from '@/comptes/comptes';
import { NOM_DU_COOKIE, secretDeSession } from '@/comptes/session';

export async function lecteurDeLaPage(registre: Registre = registreMySQL): Promise<Lecteur | null> {
  const valeur = (await cookies()).get(NOM_DU_COOKIE)?.value;
  if (valeur === undefined) return null;
  return lecteurDeLaRequete(registre, secretDeSession(), valeur);
}
