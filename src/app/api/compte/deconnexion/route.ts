/**
 * src/app/api/compte/deconnexion/route.ts
 * Zakali Press — la deconnexion.
 *
 * Regle 9.3 — POST seulement : il n'y a pas de GET ici, et Next repond 405 a
 * un lien ou a une image qui viserait cette adresse.
 */

import { traiterDeconnexion } from '@/comptes/formulaires';

export async function POST(requete: Request) {
  return traiterDeconnexion(requete, { production: process.env.NODE_ENV === 'production' });
}
