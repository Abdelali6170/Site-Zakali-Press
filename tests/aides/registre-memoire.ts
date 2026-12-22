/**
 * tests/aides/registre-memoire.ts
 * Zakali Press — un registre de comptes et de commandes en memoire, qui
 * compte ses appels.
 *
 * Il sert aux tests des formulaires, des pages de compte et des commandes :
 * la regle 9.1 se verifie en comptant qu'aucun appel n'a eu lieu.
 */

import type { Commande, EtatDeCommande, RegistreDesCommandes } from '@/comptes/commandes';
import type { Compte } from '@/comptes/comptes';
import { hacher } from '@/comptes/mot-de-passe';
import type { Langue } from '@/i18n/langues';

export type CommandeEnMemoire = {
  id: number;
  compte: number;
  clefDOeuvre: string;
  langue: Langue;
  etat: EtatDeCommande;
  creeLe: Date;
  valideeLe: Date | null;
};

export function registreEnMemoire() {
  const comptes: Compte[] = [];
  const commandes: CommandeEnMemoire[] = [];
  let appels = 0;

  const achats = (compte: number, etat: EtatDeCommande) =>
    commandes
      .filter((c) => c.compte === compte && c.etat === etat)
      .map(({ clefDOeuvre, langue }) => ({ clefDOeuvre, langue }));

  const vue = (c: CommandeEnMemoire): Commande => ({
    id: c.id,
    courriel: comptes.find((compte) => compte.id === c.compte)!.courriel,
    clefDOeuvre: c.clefDOeuvre,
    langue: c.langue,
    etat: c.etat,
    creeLe: c.creeLe,
    valideeLe: c.valideeLe,
  });

  function commander(id: number, clefDOeuvre: string, langue: Langue, etat: EtatDeCommande = 'validee') {
    const maintenant = new Date();
    commandes.push({
      id: commandes.length + 1,
      compte: id,
      clefDOeuvre,
      langue,
      etat,
      creeLe: maintenant,
      valideeLe: etat === 'validee' ? maintenant : null,
    });
    return commandes.length;
  }

  const registre: RegistreDesCommandes = {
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
    async commandes(courriel) {
      appels += 1;
      return commandes
        .map(vue)
        .filter((c) => courriel === undefined || c.courriel === courriel)
        .reverse();
    },
    async commandeParId(id) {
      appels += 1;
      const commande = commandes.find((c) => c.id === id);
      return commande ? vue(commande) : null;
    },
    async accorderUneCommande(compte, clefDOeuvre, langue) {
      appels += 1;
      return commander(compte, clefDOeuvre, langue, 'validee');
    },
    async annulerUneCommande(id) {
      appels += 1;
      const commande = commandes.find((c) => c.id === id);
      if (commande) commande.etat = 'annulee';
    },
  };

  /** Un compte actif, avec ce mot de passe. */
  async function compte(courriel: string, motDePasse: string, role: Compte['role'] = 'membre') {
    const id = comptes.length + 1;
    comptes.push({ id, courriel, condensat: await hacher(motDePasse), role, etat: 'actif' });
    return comptes[id - 1];
  }

  return { registre, comptes, commandes, compte, commander, appels: () => appels };
}
