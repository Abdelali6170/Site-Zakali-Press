/**
 * tests/unit/lire-droit.test.ts
 * Zakali Press — la liseuse selon le droit : regles 5.3 et 9.1.
 *
 * La page de lecture MONTRE ce que le droit accorderait : un acheteur voit la
 * liseuse sur un chapitre reserve, les autres la page qui l'explique. Elle
 * n'accorde rien — la porte revérifie chaque fichier, ce que fige
 * `porte-droit.test.ts`. Un anonyme ne touche jamais la base.
 */

import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import Lire from '@/app/[langue]/lire/[slug]/page';
import type { Registre } from '@/comptes/comptes';
import { ouvrirUneSession } from '@/comptes/session';
import Liseuse, { type ChapitreDeLiseuse } from '@/composants/Liseuse';
import { indexDuSite } from '@/index/charge';
import { registreEnMemoire } from '../aides/registre-memoire';

const SECRET = 'un-secret-de-session-de-test-assez-long-pour-tenir';

const etat = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  registre: null as Registre | null,
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (nom: string) => (nom === 'zakali_session' && etat.cookie !== undefined ? { value: etat.cookie } : undefined),
  }),
}));

vi.mock('@/comptes/comptes', async (original) => {
  const vrai = await original<typeof import('@/comptes/comptes')>();
  const sansBase = (): Registre => {
    if (!etat.registre) throw new Error('la base a ete interrogee');
    return etat.registre;
  };
  return {
    ...vrai,
    registreMySQL: {
      compteParCourriel: (c: string) => sansBase().compteParCourriel(c),
      compteParId: (id: number) => sansBase().compteParId(id),
      creerUnCompte: (c: string, h: string) => sansBase().creerUnCompte(c, h),
      achatsValides: (id: number) => sansBase().achatsValides(id),
      commandesEnAttente: (id: number) => sansBase().commandesEnAttente(id),
    } satisfies Registre,
  };
});

const avant = { base: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET };
afterEach(() => {
  etat.cookie = undefined;
  etat.registre = null;
  if (avant.base !== undefined) process.env.DATABASE_URL = avant.base;
  if (avant.secret !== undefined) process.env.SESSION_SECRET = avant.secret;
  else delete process.env.SESSION_SECRET;
});

/** Une edition francaise de l'index versionne, et le rang de son premier chapitre reserve. */
const fiche = indexDuSite().index.fiches.find((f) => f.langue === 'fr' && f.chapitres.some((c) => !c.offert))!;
const rangReserve = fiche.chapitres.findIndex((c) => !c.offert) + 1;

function lire(chapitre?: number) {
  return Lire({
    params: Promise.resolve({ langue: 'fr', slug: fiche.slug }),
    searchParams: Promise.resolve(chapitre ? { chapitre: String(chapitre) } : {}),
  }) as Promise<ReactElement<Record<string, unknown>>>;
}

const nom = (element: ReactElement) => (element.type as { name?: string }).name;

/** Un lecteur connecte, avec ces commandes validees. */
async function connecter(achats: [string, 'fr' | 'en' | 'es'][]) {
  const memoire = registreEnMemoire();
  const { id } = await memoire.compte('lecteur@exemple.invalid', 'correct horse battery');
  for (const [clef, langue] of achats) memoire.commander(id, clef, langue);
  etat.registre = memoire.registre;
  etat.cookie = ouvrirUneSession(SECRET, id);
  process.env.SESSION_SECRET = SECRET;
  return memoire;
}

describe('regle 9.1 — un anonyme lit sans que la base soit touchee', () => {
  it('sans base ni secret : sommaire et chapitre offert dans la liseuse, chapitre reserve explique', async () => {
    delete process.env.DATABASE_URL;
    delete process.env.SESSION_SECRET;
    const sommaire = await lire();
    expect(sommaire.type).toBe(Liseuse);
    expect((sommaire.props.chapitres as ChapitreDeLiseuse[]).every((c) => c.ouvert === c.offert)).toBe(true);

    const reserve = await lire(rangReserve);
    expect(nom(reserve)).toBe('ChapitreReserve');
    // Sans session, la page propose de se connecter.
    expect(reserve.props.connecte).toBe(false);
  });
});

describe('regle 5.3 — la page montre ce que le droit accorderait', () => {
  it('a l’acheteur de cette edition, le chapitre reserve s’ouvre dans la liseuse', async () => {
    await connecter([[fiche.clefDOeuvre, 'fr']]);
    const page = await lire(rangReserve);
    expect(page.type).toBe(Liseuse);
    expect(page.props.rangInitial).toBe(rangReserve);
    expect((page.props.chapitres as ChapitreDeLiseuse[]).every((c) => c.ouvert)).toBe(true);
  });

  it('un compte sans commande, ou qui a achete une autre langue sous « edition », voit la page du reserve', async () => {
    expect(fiche.portee).toBe('edition');
    for (const achats of [[], [[fiche.clefDOeuvre, 'en']]] as [string, 'fr' | 'en'][][]) {
      await connecter(achats);
      const page = await lire(rangReserve);
      expect(nom(page), JSON.stringify(achats)).toBe('ChapitreReserve');
      // Connecte : on ne lui propose pas de se connecter.
      expect(page.props.connecte).toBe(true);
    }
  });

  it('dans la liseuse d’un compte sans droit, le reserve reste marque et ferme', async () => {
    await connecter([]);
    const page = await lire();
    const chapitres = page.props.chapitres as ChapitreDeLiseuse[];
    expect(chapitres.filter((c) => !c.ouvert).length).toBeGreaterThan(0);
    expect(chapitres.every((c) => c.ouvert === c.offert)).toBe(true);
  });
});
