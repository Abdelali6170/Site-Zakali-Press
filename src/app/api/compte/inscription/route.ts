/**
 * src/app/api/compte/inscription/route.ts
 * Zakali Press — le formulaire d'inscription. POST seulement.
 */

import { contexteDuSite, traiterInscription } from '@/comptes/formulaires';

export async function POST(requete: Request) {
  return traiterInscription(requete, contexteDuSite());
}
