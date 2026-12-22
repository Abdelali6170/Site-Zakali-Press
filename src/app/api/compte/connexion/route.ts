/**
 * src/app/api/compte/connexion/route.ts
 * Zakali Press — le formulaire de connexion. POST seulement.
 */

import { contexteDuSite, traiterConnexion } from '@/comptes/formulaires';

export async function POST(requete: Request) {
  return traiterConnexion(requete, contexteDuSite());
}
