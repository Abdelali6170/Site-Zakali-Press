/**
 * tests/unit/portee-biology.test.ts
 * Zakali Press — regle 5, question 4, sur l'index versionne : Biology 2e se
 * vend langue par langue.
 *
 * Decision de l'editeur (21 decembre 2026) : un acheteur du Volume I en
 * francais lit le Volume I en francais, et rien d'autre. C'est la portee
 * `edition` du manifeste — un reglage, pas du code (regle 1.7).
 */

import { describe, expect, it } from 'vitest';

import type { Lecteur } from '@/comptes/comptes';
import { indexDuSite } from '@/index/charge';
import { deciderPourLeLecteur } from '@/porte/porte';

const charge = indexDuSite();

const acheteur: Lecteur = {
  id: 1,
  courriel: 'acheteur@exemple.invalid',
  role: 'membre',
  achats: [{ clefDOeuvre: 'biology-2e-vol-1', langue: 'fr' }],
};

function reservee(edition: string): string {
  const entree = charge.index.entrees.find((e) => e.acces === 'reserve' && e.adresse.startsWith(`${edition}/`));
  if (!entree) throw new Error(`aucune entree reservee pour ${edition}`);
  return entree.adresse;
}

const statut = async (adresse: string) => (await deciderPourLeLecteur(charge, adresse, async () => acheteur)).statut;

describe('Biology 2e — un achat ouvre une langue d’un volume, et elle seule', () => {
  it('chaque fiche de Biology 2e porte la portee « edition »', () => {
    const fiches = charge.index.fiches.filter((f) => f.ouvrage === 'biology-2e');
    expect(fiches).toHaveLength(15);
    for (const fiche of fiches) expect(fiche.portee, `${fiche.clefDOeuvre}/${fiche.langue}`).toBe('edition');
  });

  it('le Volume I achete en francais s’ouvre en francais', async () => {
    expect(await statut(reservee('biology-2e-vol-1/fr'))).toBe(200);
  });

  it('ni en anglais ni en espagnol', async () => {
    expect(await statut(reservee('biology-2e-vol-1/en'))).toBe(403);
    expect(await statut(reservee('biology-2e-vol-1/es'))).toBe(403);
  });

  it('ni un autre volume, dans aucune langue', async () => {
    for (const langue of ['fr', 'en', 'es']) {
      expect(await statut(reservee(`biology-2e-vol-2/${langue}`)), langue).toBe(403);
    }
  });
});
