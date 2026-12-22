/**
 * tests/aides/registre-memoire.ts
 * Zakali Press — un registre de comptes en memoire, qui compte ses appels.
 *
 * Il sert aux tests des formulaires et des pages de compte : la regle 9.1 se
 * verifie en comptant qu'aucun appel n'a eu lieu.
 */

import type { Achat, Compte, Registre } from '@/comptes/comptes';
import { hacher } from '@/comptes/mot-de-passe';
import type { Langue } from '@/i18n/langues';

export type CommandeEnMemoire = Achat & { compte: number; etat: 'en_attente' | 'validee' | 'annulee' };

export function registreEnMemoire() {
  const comptes: Compte[] = [];
  const commandes: CommandeEnMemoire[] = [];
  let appels = 0;

  const achats = (compte: number, etat: CommandeEnMemoire['etat']) =>
    commandes
      .filter((c) => c.compte === compte && c.etat === etat)
      .map(({ clefDOeuvre, langue }) => ({ clefDOeuvre, langue }));

  const registre: Registre = {
    async compteParCourriel(courriel) {
      appels += 1;
      return comptes.find((c) => c.courriel === courriel) ?? null;
    },
    async compteParId(id) {
      appels += 1;
      return comptes.find((c) => c.id === id) ?? null;
    },
    async creerUnCompte(courriel, condensat) {
      appels += 1;
      if (comptes.some((c) => c.courriel === courriel)) return null;
      const id = comptes.length + 1;
      comptes.push({ id, courriel, condensat, role: 'membre', etat: 'actif' });
      return id;
    },
    async achatsValides(compte) {
      appels += 1;
      return achats(compte, 'validee');
    },
    async commandesEnAttente(compte) {
      appels += 1;
      return achats(compte, 'en_attente');
    },
  };

  /** Un compte actif, avec ce mot de passe. */
  async function compte(courriel: string, motDePasse: string, role: Compte['role'] = 'membre') {
    const id = comptes.length + 1;
    comptes.push({ id, courriel, condensat: await hacher(motDePasse), role, etat: 'actif' });
    return comptes[id - 1];
  }

  function commander(id: number, clefDOeuvre: string, langue: Langue, etat: CommandeEnMemoire['etat'] = 'validee') {
    commandes.push({ compte: id, clefDOeuvre, langue, etat });
  }

  return { registre, comptes, compte, commander, appels: () => appels };
}
