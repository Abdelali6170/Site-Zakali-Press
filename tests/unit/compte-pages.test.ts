/**
 * tests/unit/compte-pages.test.ts
 * Zakali Press — les pages de compte : regles 9.1, 9.4, 7.1 et 7.4.
 *
 * Les pages sont appelees comme Next les appelle, avec `cookies()` simule et
 * le registre de la base remplace par un registre en memoire qui compte ses
 * appels. Le rendu passe par `react-dom/server`.
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import ConnexionPage from '@/app/[langue]/connexion/page';
import ComptePage from '@/app/[langue]/compte/page';
import DeconnexionPage from '@/app/[langue]/deconnexion/page';
import InscriptionPage from '@/app/[langue]/inscription/page';
import EspacePersonnel from '@/composants/EspacePersonnel';
import {
  ACTIONS_DE_COMPTE,
  ERREURS_D_INSCRIPTION,
  ERREURS_DE_CONNEXION,
  PAGES_PRIVEES,
} from '@/comptes/adresses';
import type { Registre } from '@/comptes/comptes';
import { espaceDuLecteur } from '@/comptes/espace';
import { lecteurDeLaPage } from '@/comptes/lecteur-de-la-page';
import { NOM_DU_COOKIE, ouvrirUneSession } from '@/comptes/session';
import { fabriquerIndex } from '@/index/fabriquer';
import { chargerIndex, type IndexCharge } from '@/index/index';
import { CODES, type Langue } from '@/i18n/langues';
import { chemin, routeDe, segmentDe } from '@/i18n/segments';
import en from '@/i18n/dictionnaires/en.json';
import es from '@/i18n/dictionnaires/es.json';
import fr from '@/i18n/dictionnaires/fr.json';
import { lireManifeste } from '@/ouvrages/manifeste';
import { proxy } from '@/proxy';
import { MANIFESTE_DOUBLE, monterLeQuaiDEssai, type QuaiDEssai } from '../aides/quai-essai';
import { registreEnMemoire } from '../aides/registre-memoire';

const SECRET = 'un-secret-de-session-de-test-assez-long-pour-tenir';

/** Ce que voient les pages : le cookie de session, et le registre de « la base ». */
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

/** Sans base ni secret de session : le parcours public doit tenir (regle 9.1). */
const avant = { base: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET };
function sansBaseNiSecret() {
  delete process.env.DATABASE_URL;
  delete process.env.SESSION_SECRET;
}

afterEach(() => {
  etat.cookie = undefined;
  etat.registre = null;
  if (avant.base !== undefined) process.env.DATABASE_URL = avant.base;
  if (avant.secret !== undefined) process.env.SESSION_SECRET = avant.secret;
  else delete process.env.SESSION_SECRET;
});

const parametres = (langue: string) => ({ params: Promise.resolve({ langue }) });
const avecRequete = (langue: string, requete: Record<string, string> = {}) => ({
  ...parametres(langue),
  searchParams: Promise.resolve(requete),
});

/** Le renvoi qu'une page a demande a Next, ou `null`. */
async function renvoiDe(page: Promise<unknown>): Promise<string | null> {
  try {
    await page;
    return null;
  } catch (erreur) {
    const digest = String((erreur as { digest?: string }).digest ?? '');
    if (!digest.startsWith('NEXT_REDIRECT')) throw erreur;
    return digest.split(';')[2];
  }
}

describe('regle 9.1 — un anonyme ne touche jamais la base', () => {
  it('sans cookie, le lecteur de la page est `null` sans secret ni base', async () => {
    sansBaseNiSecret();
    expect(await lecteurDeLaPage()).toBeNull();
  });

  it('les pages de connexion, d’inscription et de deconnexion se rendent sans base ni secret', async () => {
    sansBaseNiSecret();
    for (const langue of CODES) {
      for (const page of [ConnexionPage(avecRequete(langue)), InscriptionPage(avecRequete(langue)), DeconnexionPage(parametres(langue))]) {
        expect(renderToStaticMarkup(await page)).toContain('<form');
      }
    }
  });

  it('l’espace personnel, sans cookie, renvoie a la connexion sans base ni secret', async () => {
    sansBaseNiSecret();
    expect(await renvoiDe(ComptePage(parametres('es')))).toBe(
      chemin('es', 'connexion', { requete: { retour: chemin('es', 'compte') } }),
    );
  });
});

describe('les formulaires', () => {
  it('visent leur route en POST, et portent la langue de la page', async () => {
    const html = renderToStaticMarkup(await ConnexionPage(avecRequete('en')));
    expect(html).toContain(`<form class="formulaire" action="${ACTIONS_DE_COMPTE.connexion}" method="post">`);
    expect(html).toContain('name="langue" value="en"');
    expect(html).toMatch(/autocomplete="current-password"/i);
  });

  it('regle 9.3 — la page de deconnexion, en GET, ne fait que proposer le bouton', async () => {
    const html = renderToStaticMarkup(await DeconnexionPage(parametres('fr')));
    expect(html).toContain(`action="${ACTIONS_DE_COMPTE.deconnexion}" method="post"`);
  });

  it('chaque code d’erreur a son message dans les trois langues, jamais la clef brute', async () => {
    const dictionnaires: Record<Langue, Record<string, string>> = { fr, en, es };
    for (const langue of CODES) {
      for (const code of new Set([...ERREURS_DE_CONNEXION, ...ERREURS_D_INSCRIPTION])) {
        expect(dictionnaires[langue][`erreur.${code}`], `${langue} : ${code}`).toBeTruthy();
      }
      for (const code of ERREURS_DE_CONNEXION) {
        const html = renderToStaticMarkup(await ConnexionPage(avecRequete(langue, { erreur: code })));
        expect(html).toContain('role="alert"');
        expect(html).not.toContain(`erreur.${code}`);
      }
      for (const code of ERREURS_D_INSCRIPTION) {
        const html = renderToStaticMarkup(await InscriptionPage(avecRequete(langue, { erreur: code })));
        expect(html).toContain('role="alert"');
        expect(html).not.toContain(`erreur.${code}`);
      }
    }
  });

  it('un code inconnu n’affiche rien, et un retour douteux n’est pas repris', async () => {
    const html = renderToStaticMarkup(
      await ConnexionPage(avecRequete('fr', { erreur: '<script>', retour: '//evil.example' })),
    );
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('evil.example');
    const bon = renderToStaticMarkup(await ConnexionPage(avecRequete('fr', { retour: '/fr/lire/x?chapitre=2' })));
    expect(bon).toContain('name="retour" value="/fr/lire/x?chapitre=2"');
  });
});

describe('regle 9.4 — l’espace personnel liste ce que la portee ouvre reellement', () => {
  let quai: QuaiDEssai;
  let sousWork: IndexCharge;
  let sousEdition: IndexCharge;

  beforeAll(() => {
    quai = monterLeQuaiDEssai();
    const fabriqueLe = '2026-12-22T00:00:00.000Z';
    sousWork = chargerIndex(fabriquerIndex(quai.racine, quai.manifestes, fabriqueLe).index);
    const parEdition = lireManifeste(
      { ...MANIFESTE_DOUBLE, settings: { ...MANIFESTE_DOUBLE.settings, purchaseScope: 'edition' } },
      'essai-double.json',
    );
    sousEdition = chargerIndex(
      fabriquerIndex(quai.racine, quai.manifestes.map((m) => (m.id === 'essai-double' ? parEdition : m)), fabriqueLe).index,
    );
  });
  afterAll(() => quai.demonter());

  /** Les editions affichees, et celles qui portent un lien de lecture. */
  function lu(html: string) {
    const editions = [...html.matchAll(/<li class="espace-edition( est-en-attente)?" data-edition="([^"]+)">(.*?)<\/li>/g)];
    return {
      lisibles: editions.filter((e) => !e[1]).map((e) => e[2]),
      enAttente: editions.filter((e) => e[1]).map((e) => e[2]),
      avecLien: editions.filter((e) => /\/(lire|read|leer)\//.test(e[3])).map((e) => e[2]),
    };
  }

  async function espace(charge: IndexCharge, commandes: [string, Langue, 'validee' | 'en_attente'][], role: 'membre' | 'admin' = 'membre') {
    const memoire = registreEnMemoire();
    const { id } = await memoire.compte('lecteur@exemple.invalid', 'correct horse battery', role);
    for (const [clef, langue, etatDeCommande] of commandes) memoire.commander(id, clef, langue, etatDeCommande);
    const lecteur = { id, courriel: 'lecteur@exemple.invalid', role, achats: await memoire.registre.achatsValides(id) };
    const contenu = await espaceDuLecteur(charge, memoire.registre, lecteur);
    return lu(renderToStaticMarkup(createElement(EspacePersonnel, { langue: 'fr', espace: contenu })));
  }

  it('sous « edition », la seule edition achetee', async () => {
    const vu = await espace(sousEdition, [['essai-double-vol-1', 'fr', 'validee']]);
    expect(vu.lisibles).toEqual(['essai-double-vol-1/fr']);
    expect(vu.avecLien).toEqual(['essai-double-vol-1/fr']);
  });

  it('sous « work », toutes les langues du volume, chacune vers la liseuse de sa langue', async () => {
    const langues = sousWork.index.fiches.filter((f) => f.clefDOeuvre === 'essai-double-vol-1').map((f) => f.langue);
    expect(langues.length).toBeGreaterThan(1);
    const memoire = registreEnMemoire();
    const { id } = await memoire.compte('l@exemple.invalid', 'correct horse battery');
    const contenu = await espaceDuLecteur(sousWork, memoire.registre, {
      id,
      courriel: 'l@exemple.invalid',
      role: 'membre',
      achats: [{ clefDOeuvre: 'essai-double-vol-1', langue: 'fr' }],
    });
    const html = renderToStaticMarkup(createElement(EspacePersonnel, { langue: 'fr', espace: contenu }));
    expect(lu(html).lisibles.sort()).toEqual(langues.map((l) => `essai-double-vol-1/${l}`).sort());
    for (const fiche of contenu.lisibles) expect(html).toContain(`href="${chemin(fiche.langue, 'lire', { slug: fiche.slug })}"`);
  });

  it('une commande en attente est listee, sans lien de lecture', async () => {
    const vu = await espace(sousEdition, [
      ['essai-double-vol-1', 'fr', 'validee'],
      ['essai-double-vol-2', 'fr', 'en_attente'],
    ]);
    expect(vu.enAttente).toEqual(['essai-double-vol-2/fr']);
    expect(vu.avecLien).toEqual(['essai-double-vol-1/fr']);
  });

  it('une commande en attente sur une edition deja ouverte par la portee n’est pas repetee', async () => {
    const autre = sousWork.index.fiches.find((f) => f.clefDOeuvre === 'essai-double-vol-1' && f.langue !== 'fr')!;
    const vu = await espace(sousWork, [
      ['essai-double-vol-1', 'fr', 'validee'],
      ['essai-double-vol-1', autre.langue, 'en_attente'],
    ]);
    expect(vu.enAttente).toEqual([]);
  });

  it('un administrateur est montre comme tel, et lit tout', async () => {
    const memoire = registreEnMemoire();
    const contenu = await espaceDuLecteur(sousWork, memoire.registre, { id: 1, courriel: 'a@exemple.invalid', role: 'admin', achats: [] });
    const html = renderToStaticMarkup(createElement(EspacePersonnel, { langue: 'fr', espace: contenu }));
    expect(html).toContain(fr['compte.administrateur']);
    expect(lu(html).lisibles).toHaveLength(sousWork.index.fiches.length);
  });

  it('la page entiere, avec une session : relue en base, et la portee de Biology 2e (edition)', async () => {
    const memoire = registreEnMemoire();
    const { id } = await memoire.compte('lecteur@exemple.invalid', 'correct horse battery');
    memoire.commander(id, 'biology-2e-vol-1', 'fr');
    memoire.commander(id, 'biology-2e-vol-2', 'en', 'en_attente');
    memoire.commander(id, 'biology-2e-vol-3', 'es', 'annulee');
    etat.registre = memoire.registre;
    etat.cookie = ouvrirUneSession(SECRET, id);
    process.env.SESSION_SECRET = SECRET;

    const vu = lu(renderToStaticMarkup(await ComptePage(parametres('fr'))));
    expect(vu.lisibles).toEqual(['biology-2e-vol-1/fr']);
    expect(vu.enAttente).toEqual(['biology-2e-vol-2/en']);
    expect(vu.avecLien).toEqual(['biology-2e-vol-1/fr']);
  });

  it('un cookie altere renvoie a la connexion, sans interroger la base', async () => {
    const memoire = registreEnMemoire();
    etat.registre = memoire.registre;
    etat.cookie = `${ouvrirUneSession(SECRET, 1)}0`;
    process.env.SESSION_SECRET = SECRET;
    expect(await renvoiDe(ComptePage(parametres('fr')))).toMatch(/^\/fr\/connexion\?/);
    expect(memoire.appels()).toBe(0);
  });
});

describe('regles 7.1 et 7.4 — les pages de compte ont leurs adresses dans les trois langues', () => {
  const pages = [...PAGES_PRIVEES];

  it('chaque page a son mot dans chaque langue, que le selecteur traduit', () => {
    expect(pages.sort()).toEqual(['compte', 'connexion', 'deconnexion', 'inscription']);
    for (const page of pages) {
      for (const langue of CODES) {
        const adresse = chemin(langue, page);
        expect(routeDe(adresse)?.page, adresse).toBe(page);
        for (const autre of CODES) {
          // Ce que fait l'en-tete : meme page, autre langue.
          expect(chemin(autre, routeDe(adresse)!.page!)).toBe(`/${autre}/${segmentDe(page, autre)}`);
        }
      }
    }
    expect(chemin('en', 'connexion')).toBe('/en/login');
    expect(chemin('es', 'inscription')).toBe('/es/registro');
  });

  it('le proxy les sert sous leur adresse traduite, privees et non indexees', () => {
    for (const page of pages) {
      for (const langue of CODES) {
        const reponse = proxy(new NextRequest(`https://zakalipress.com${chemin(langue, page)}`));
        expect(reponse.headers.get('cache-control'), `${langue}/${page}`).toBe('private, no-store');
        expect(reponse.headers.get('x-robots-tag')).toBe('noindex, nofollow');
        const reecrite = reponse.headers.get('x-middleware-rewrite');
        if (reecrite) expect(new URL(reecrite).pathname).toBe(`/${langue}/${page}`);
      }
    }
  });

  it('le mot d’une autre langue ne designe rien, et une page publique n’est pas privee', () => {
    const egaree = proxy(new NextRequest('https://zakalipress.com/es/login'));
    expect(new URL(egaree.headers.get('x-middleware-rewrite')!).pathname).toBe('/es/_introuvable');
    const catalogue = proxy(new NextRequest('https://zakalipress.com/fr/catalogue'));
    expect(catalogue.headers.get('cache-control')).toBeNull();
  });

  it('le cookie de session porte le nom que les pages lisent', () => {
    expect(NOM_DU_COOKIE).toBe('zakali_session');
  });
});
