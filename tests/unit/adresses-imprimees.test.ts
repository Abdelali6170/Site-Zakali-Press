/**
 * tests/unit/adresses-imprimees.test.ts
 * Zakali Press — regle 4.8 : une adresse imprimee ne cesse jamais de repondre.
 *
 * Chaque adresse gravee dans un QR d'un livre vendu est suivie a travers la
 * porte, contre l'index VERSIONNE — celui que le site deploie. Elle doit mener
 * a une video offerte. Un reglage retire par megarde, une livraison qui
 * renomme une video, un index refait de travers : ce test rougit avant le
 * push, pas apres la plainte d'un lecteur.
 */

import { describe, expect, it } from 'vitest';

import { indexDuSite } from '@/index/charge';
import { decider, type Decision } from '@/porte/porte';
import { adressesImprimees } from '@/verification/adresses-imprimees';

/** Ce que la porte repond, apres les renvois que le telephone suivrait. */
function suivre(demandee: string): Decision {
  let decision = decider(indexDuSite(), demandee);
  for (let renvois = 0; decision.statut === 308 && renvois < 3; renvois += 1) {
    decision = decider(indexDuSite(), decision.vers);
  }
  return decision;
}

describe('regle 4.8 — une adresse imprimee ne cesse jamais de repondre', () => {
  const adresses = adressesImprimees();

  it('les adresses sont la, et chacune une seule fois', () => {
    expect(adresses.length).toBeGreaterThan(0);
    expect(new Set(adresses.map((a) => a.url)).size).toBe(adresses.length);
  });

  it('chacune mene, a travers la porte, a une video offerte de l’index versionne', () => {
    const refusees = adresses.filter(({ demandee }) => {
      const decision = suivre(demandee);
      return !(decision.statut === 200 && decision.entree.sorte === 'video' && !decision.reserve);
    });
    expect(refusees.map((a) => `${a.livre}, p. ${a.page} : ${a.url}`)).toEqual([]);
  });
});
