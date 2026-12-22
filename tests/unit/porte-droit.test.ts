/**
 * tests/unit/porte-droit.test.ts
 * Zakali Press — regle 5 : le droit de lire, dans la porte.
 *
 * Les quatre questions — offert ? connecte ? administrateur ? commande
 * validee selon la portee ? — se jouent contre le quai d'essai et un
 * registre en memoire, qui compte ses appels. Puis les regles 9.1 et 5.7
 * contre la route elle-meme et les deux manieres de servir.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { GET } from '@/app/contenu/[...adresse]/route';
import {
  lecteurDeLaRequete,
  type Achat,
  type Compte,
  type Lecteur,
  type Registre,
} from '@/comptes/comptes';
import { cookieDeSession, NOM_DU_COOKIE, ouvrirUneSession } from '@/comptes/session';
import { indexDuSite } from '@/index/charge';
import { fabriquerIndex } from '@/index/fabriquer';
import { chargerIndex, type EntreeDIndex, type IndexCharge } from '@/index/index';
import type { Langue } from '@/i18n/langues';
import { lireManifeste } from '@/ouvrages/manifeste';
import { CACHE_DE_L_OFFERT, CACHE_DU_RESERVE } from '@/porte/livraison';
import { deciderPourLeLecteur, droitDeLire, editionsLisibles } from '@/porte/porte';
import { servirDepuisLeQuai } from '@/porte/stockage-local';
import { MANIFESTE_DOUBLE, monterLeQuaiDEssai, type QuaiDEssai } from '../aides/quai-essai';

const SECRET = 'un-secret-de-session-de-test-assez-long-pour-tenir';

type Commande = Achat & { compte: number; etat: 'en_attente' | 'validee' };

/** Un registre en memoire, qui compte ses appels. */
function registreEnMemoire() {
  const comptes: Compte[] = [];
  const commandes: Commande[] = [];
  let appels = 0;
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
      const id = comptes.length + 1;
      comptes.push({ id, courriel, condensat, role: 'membre', etat: 'actif' });
      return id;
    },
    async achatsValides(compte) {
      appels += 1;
      return commandes
        .filter((c) => c.compte === compte && c.etat === 'validee')
        .map(({ clefDOeuvre, langue }) => ({ clefDOeuvre, langue }));
    },
    async commandesEnAttente(compte) {
      appels += 1;
      return commandes
        .filter((c) => c.compte === compte && c.etat === 'en_attente')
        .map(({ clefDOeuvre, langue }) => ({ clefDOeuvre, langue }));
    },
  };

  /** Un compte actif, et le cookie de sa session. */
  function compte(role: Compte['role'] = 'membre') {
    const id = comptes.length + 1;
    comptes.push({ id, courriel: `lecteur-${id}@exemple.invalid`, condensat: 'x', role, etat: 'actif' });
    return { id, cookie: ouvrirUneSession(SECRET, id), fiche: comptes[id - 1] };
  }

  function commander(id: number, clefDOeuvre: string, langue: Langue, etat: Commande['etat'] = 'validee') {
    commandes.push({ compte: id, clefDOeuvre, langue, etat });
  }

  return { registre, compte, commander, appels: () => appels };
}

let quai: QuaiDEssai;
/** Le quai d'essai tel quel : essai-double est vendu sous la portee `work`. */
let sousWork: IndexCharge;
/** Le meme quai, essai-double vendu sous la portee `edition`. */
let sousEdition: IndexCharge;

beforeAll(() => {
  quai = monterLeQuaiDEssai();
  const fabriqueLe = '2026-12-20T00:00:00.000Z';
  sousWork = chargerIndex(fabriquerIndex(quai.racine, quai.manifestes, fabriqueLe).index);
  const parEdition = lireManifeste(
    { ...MANIFESTE_DOUBLE, settings: { ...MANIFESTE_DOUBLE.settings, purchaseScope: 'edition' } },
    'essai-double.json',
  );
  sousEdition = chargerIndex(
    fabriquerIndex(
      quai.racine,
      quai.manifestes.map((m) => (m.id === 'essai-double' ? parEdition : m)),
      fabriqueLe,
    ).index,
  );
});

afterAll(() => quai.demonter());

/** Une entree reservee de cette edition : la premiere que l'index connait. */
function reservee(charge: IndexCharge, edition: string): EntreeDIndex {
  const entree = charge.index.entrees.find((e) => e.acces === 'reserve' && e.adresse.startsWith(`${edition}/`));
  if (!entree) throw new Error(`aucune entree reservee pour ${edition}`);
  return entree;
}

function offerte(charge: IndexCharge, edition: string): EntreeDIndex {
  const entree = charge.index.entrees.find((e) => e.acces === 'offert' && e.adresse.startsWith(`${edition}/`));
  if (!entree) throw new Error(`aucune entree offerte pour ${edition}`);
  return entree;
}

/** Le statut que la porte rend a ce cookie pour cette adresse. */
async function statut(
  charge: IndexCharge,
  registre: Registre,
  adresse: string,
  cookie: string | undefined,
): Promise<number> {
  const decision = await deciderPourLeLecteur(charge, adresse, () => lecteurDeLaRequete(registre, SECRET, cookie));
  return decision.statut;
}

describe('regle 5, question 1 — l’offert passe sans compte', () => {
  it('servi a l’anonyme, et le lecteur n’est meme pas cherche — avec ou sans cookie', async () => {
    const adresse = offerte(sousWork, 'essai-double-vol-1/fr').adresse;
    let cherche = 0;
    const lireLecteur = async () => {
      cherche += 1;
      return null;
    };
    expect(await deciderPourLeLecteur(sousWork, adresse, lireLecteur)).toMatchObject({ statut: 200, reserve: false });
    expect(cherche).toBe(0);
  });
});

describe('regle 5, question 2 — sans lecteur connecte, le reserve repond 403', () => {
  it('regle 9.1 — anonyme ou cookie altere : 403, et le registre n’est jamais interroge', async () => {
    const { registre, appels } = registreEnMemoire();
    const adresse = reservee(sousWork, 'essai-double-vol-1/fr').adresse;
    expect(await statut(sousWork, registre, adresse, undefined)).toBe(403);
    expect(await statut(sousWork, registre, adresse, 'altere')).toBe(403);
    expect(await statut(sousWork, registre, adresse, ouvrirUneSession(`${SECRET}-autre`, 1))).toBe(403);
    expect(appels()).toBe(0);
  });
});

describe('regle 5.1 — un compte ne donne rien par lui-meme', () => {
  it('un compte sans commande : 403', async () => {
    const { registre, compte } = registreEnMemoire();
    const { cookie } = compte();
    expect(await statut(sousWork, registre, reservee(sousWork, 'essai-double-vol-1/fr').adresse, cookie)).toBe(403);
  });

  it('une commande en attente : 403', async () => {
    const { registre, compte, commander } = registreEnMemoire();
    const { id, cookie } = compte();
    commander(id, 'essai-double-vol-1', 'fr', 'en_attente');
    expect(await statut(sousWork, registre, reservee(sousWork, 'essai-double-vol-1/fr').adresse, cookie)).toBe(403);
  });
});

describe('regle 5, question 3 — l’administrateur lit tout', () => {
  it('sans aucune commande, toutes les editions de tous les ouvrages', async () => {
    const { registre, compte } = registreEnMemoire();
    const { cookie } = compte('admin');
    for (const edition of ['essai-double-vol-1/fr', 'essai-double-vol-1/en', 'essai-double-vol-2/fr', 'essai-simple/fr']) {
      expect(await statut(sousWork, registre, reservee(sousWork, edition).adresse, cookie), edition).toBe(200);
    }
  });

  it('regle 5.5 — retrograde ou suspendu en cours de session, il perd l’acces a la requete suivante', async () => {
    const { registre, compte } = registreEnMemoire();
    const { cookie, fiche } = compte('admin');
    const adresse = reservee(sousWork, 'essai-double-vol-1/fr').adresse;
    expect(await statut(sousWork, registre, adresse, cookie)).toBe(200);
    fiche.role = 'membre';
    expect(await statut(sousWork, registre, adresse, cookie)).toBe(403);
    fiche.role = 'admin';
    fiche.etat = 'suspendu';
    expect(await statut(sousWork, registre, adresse, cookie)).toBe(403);
  });
});

describe('regle 5, question 4 — la portee de l’ouvrage', () => {
  it('sous « work », une commande validee en fr ouvre toutes les langues du volume', async () => {
    const { registre, compte, commander } = registreEnMemoire();
    const { id, cookie } = compte();
    commander(id, 'essai-double-vol-1', 'fr');
    const fr = reservee(sousWork, 'essai-double-vol-1/fr');
    const en = reservee(sousWork, 'essai-double-vol-1/en');
    expect(await statut(sousWork, registre, fr.adresse, cookie)).toBe(200);
    expect(await statut(sousWork, registre, en.adresse, cookie)).toBe(200);
  });

  it('sous « edition », la meme commande n’ouvre que le fr', async () => {
    const { registre, compte, commander } = registreEnMemoire();
    const { id, cookie } = compte();
    commander(id, 'essai-double-vol-1', 'fr');
    expect(sousEdition.index.fiches.find((f) => f.clefDOeuvre === 'essai-double-vol-1')?.portee).toBe('edition');
    const fr = reservee(sousEdition, 'essai-double-vol-1/fr');
    const en = reservee(sousEdition, 'essai-double-vol-1/en');
    expect(await statut(sousEdition, registre, fr.adresse, cookie)).toBe(200);
    expect(await statut(sousEdition, registre, en.adresse, cookie)).toBe(403);
  });

  it('regle 5.3 — chaque fichier revérifie : le volume achete n’ouvre ni l’autre volume ni l’autre ouvrage', async () => {
    const { registre, compte, commander } = registreEnMemoire();
    const { id, cookie } = compte();
    commander(id, 'essai-double-vol-1', 'fr');
    expect(await statut(sousWork, registre, reservee(sousWork, 'essai-double-vol-2/fr').adresse, cookie)).toBe(403);
    expect(await statut(sousWork, registre, reservee(sousWork, 'essai-simple/fr').adresse, cookie)).toBe(403);
  });

  it('un fichier ouvert par le droit est marque reserve, pour que rien ne le garde (regle 5.7)', async () => {
    const { registre, compte, commander } = registreEnMemoire();
    const { id, cookie } = compte();
    commander(id, 'essai-double-vol-1', 'fr');
    const decision = await deciderPourLeLecteur(sousWork, reservee(sousWork, 'essai-double-vol-1/fr').adresse, () =>
      lecteurDeLaRequete(registre, SECRET, cookie),
    );
    expect(decision).toMatchObject({ statut: 200, reserve: true });
  });
});

describe('regle 9.4 — ce que la portee ouvre, et ce que la porte sert, sont la meme chose', () => {
  /** Les editions `<clef>/<langue>` que l'espace personnel listerait. */
  function lisibles(charge: IndexCharge, lecteur: Lecteur | null): string[] {
    return editionsLisibles(charge, lecteur).map((f) => `${f.clefDOeuvre}/${f.langue}`);
  }

  const membre = (achats: Achat[]): Lecteur => ({ id: 1, courriel: 'l@exemple.invalid', role: 'membre', achats });

  it('sous « edition », la seule edition achetee ; sous « work », toutes les langues du volume', () => {
    const achat = membre([{ clefDOeuvre: 'essai-double-vol-1', langue: 'fr' }]);
    expect(lisibles(sousEdition, achat)).toEqual(['essai-double-vol-1/fr']);
    const langues = sousWork.index.fiches.filter((f) => f.clefDOeuvre === 'essai-double-vol-1').map((f) => f.langue);
    expect(langues.length).toBeGreaterThan(1);
    expect(lisibles(sousWork, achat).sort()).toEqual(langues.map((l) => `essai-double-vol-1/${l}`).sort());
  });

  it('personne, rien ; un compte sans achat, rien ; un administrateur, tout', () => {
    expect(lisibles(sousWork, null)).toEqual([]);
    expect(lisibles(sousWork, membre([]))).toEqual([]);
    expect(editionsLisibles(sousWork, { ...membre([]), role: 'admin' })).toHaveLength(sousWork.index.fiches.length);
  });

  it('chaque edition listee ouvre ses fichiers reserves a la porte, et aucune autre', () => {
    const lecteur = membre([{ clefDOeuvre: 'essai-double-vol-1', langue: 'fr' }]);
    for (const charge of [sousWork, sousEdition]) {
      const listees = new Set(lisibles(charge, lecteur));
      for (const entree of charge.index.entrees.filter((e) => e.acces === 'reserve')) {
        const [clef, langue] = entree.adresse.split('/');
        expect(droitDeLire(charge, entree, lecteur), entree.adresse).toBe(listees.has(`${clef}/${langue}`));
      }
    }
  });
});

describe('regle 5.7 — le reserve servi depuis le quai ne se met pas en cache', () => {
  it('reserve : « private, no-store » ; offert : une heure de cache public', () => {
    const avant = process.env.LIVRES_DIR;
    process.env.LIVRES_DIR = quai.racine;
    try {
      const reserve = reservee(sousWork, 'essai-double-vol-1/fr');
      expect(servirDepuisLeQuai(reserve, null, undefined, true).headers.get('cache-control')).toBe(CACHE_DU_RESERVE);
      expect(servirDepuisLeQuai(reserve, 'bytes=0-3', undefined, true).headers.get('cache-control')).toBe(
        CACHE_DU_RESERVE,
      );
      const offert = offerte(sousWork, 'essai-double-vol-1/fr');
      expect(servirDepuisLeQuai(offert, null).headers.get('cache-control')).toBe(CACHE_DE_L_OFFERT);
    } finally {
      if (avant === undefined) delete process.env.LIVRES_DIR;
      else process.env.LIVRES_DIR = avant;
    }
  });
});

describe('le cookie de session dans l’en-tete', () => {
  it('se trouve parmi les autres, et son absence vaut `undefined`', () => {
    expect(cookieDeSession(`a=1; ${NOM_DU_COOKIE}=42.1.abc; b=2`)).toBe('42.1.abc');
    expect(cookieDeSession('a=1; b=2')).toBeUndefined();
    expect(cookieDeSession(null)).toBeUndefined();
    expect(cookieDeSession(`x${NOM_DU_COOKIE}=1`)).toBeUndefined();
  });
});

describe('la route, contre l’index versionne', () => {
  /** Sans base ni secret de session : le parcours public doit tenir (regle 9.1). */
  async function sansBaseNiSecret<T>(f: () => Promise<T>): Promise<T> {
    const avant = { base: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET };
    delete process.env.DATABASE_URL;
    delete process.env.SESSION_SECRET;
    try {
      return await f();
    } finally {
      if (avant.base !== undefined) process.env.DATABASE_URL = avant.base;
      if (avant.secret !== undefined) process.env.SESSION_SECRET = avant.secret;
    }
  }

  const pdf = indexDuSite().index.entrees.find((e) => e.acces === 'reserve' && e.sorte === 'pdf')!;

  function demander(adresse: string, entetes: Record<string, string> = {}) {
    return GET(new Request(`https://0.0.0.0:3000/contenu/${adresse}`, { headers: entetes }), {
      params: Promise.resolve({ adresse: adresse.split('/') }),
    });
  }

  it('regle 9.1 — sans cookie, le reserve repond 403 sans base ni secret de session', async () => {
    const reponse = await sansBaseNiSecret(() => demander(pdf.adresse));
    expect(reponse.status).toBe(403);
    // La meme adresse servira le fichier a un acheteur : le refus non plus ne se garde pas.
    expect(reponse.headers.get('cache-control')).toBe(CACHE_DU_RESERVE);
  });

  it('regle 5.3 — venir de la page de lecture n’accorde rien', async () => {
    const reponse = await sansBaseNiSecret(() =>
      demander(pdf.adresse, { Referer: 'https://zakalipress.com/fr/lire/biologie-volume-i' }),
    );
    expect(reponse.status).toBe(403);
  });

  it('un cookie sans secret de session sur le serveur : une erreur 500, jamais un anonyme deguise', async () => {
    const reponse = await sansBaseNiSecret(() =>
      demander(pdf.adresse, { Cookie: `${NOM_DU_COOKIE}=${ouvrirUneSession(SECRET, 1)}` }),
    );
    expect(reponse.status).toBe(500);
    expect(reponse.headers.get('cache-control')).toBe(CACHE_DU_RESERVE);
  });
});
