/**
 * tests/unit/compte-formulaires.test.ts
 * Zakali Press — les formulaires de compte : regles 9.2 et 9.3, le cookie,
 * l'origine, le retour, et le compteur de tentatives.
 *
 * Contre un registre en memoire : les traitements recoivent le registre, la
 * route branche la base.
 */

import { describe, expect, it } from 'vitest';

import * as routeDeConnexion from '@/app/api/compte/connexion/route';
import * as routeDeDeconnexion from '@/app/api/compte/deconnexion/route';
import * as routeDInscription from '@/app/api/compte/inscription/route';
import {
  cookiesDeSession,
  LONGUEUR_MAXIMALE,
  NOM_DE_L_INDICATEUR,
  origineAdmise,
  retourSur,
  traiterConnexion,
  traiterDeconnexion,
  traiterInscription,
  type Contexte,
} from '@/comptes/formulaires';
import { DUREE_DE_SESSION, lireUneSession, NOM_DU_COOKIE } from '@/comptes/session';
import { compteurDeTentatives, TENTATIVES_PERMISES } from '@/comptes/tentatives';
import { registreEnMemoire } from '../aides/registre-memoire';

const SECRET = 'un-secret-de-session-de-test-assez-long-pour-tenir';
const MOT_DE_PASSE = 'correct horse battery';

function contexte(registre = registreEnMemoire().registre, production = false): Contexte {
  return { registre, secret: () => SECRET, compteur: compteurDeTentatives(), production };
}

/** Un formulaire envoye depuis une page du site. */
function formulaire(
  champs: Record<string, string>,
  entetes: Record<string, string> = { 'Sec-Fetch-Site': 'same-origin' },
): Request {
  return new Request('https://0.0.0.0:3000/api/compte/x', {
    method: 'POST',
    headers: entetes,
    body: new URLSearchParams(champs),
  });
}

/** Le cookie `nom` parmi les `Set-Cookie` d'une reponse. */
function cookie(reponse: Response, nom: string): string | undefined {
  return reponse.headers.getSetCookie().find((c) => c.startsWith(`${nom}=`));
}

describe('regle 9.3 — la deconnexion est une action, pas un lien', () => {
  it('les trois routes n’existent qu’en POST : un lien ou une image recoit un 405', () => {
    for (const route of [routeDeDeconnexion, routeDeConnexion, routeDInscription]) {
      expect(Object.keys(route)).toEqual(['POST']);
    }
  });

  it('un POST d’une autre origine est refuse, et n’efface rien', async () => {
    for (const entetes of <Record<string, string>[]>[
      { 'Sec-Fetch-Site': 'cross-site' },
      { 'Sec-Fetch-Site': 'same-site', Origin: 'https://fichiers.zakalipress.com' },
      { Origin: 'https://ailleurs.example' },
      {},
    ]) {
      const reponse = await traiterDeconnexion(formulaire({ langue: 'fr' }, entetes), { production: true });
      expect(reponse.status, JSON.stringify(entetes)).toBe(403);
      expect(reponse.headers.getSetCookie()).toEqual([]);
    }
  });

  it('un POST du site efface les deux cookies et renvoie, en relatif, a l’accueil de la langue', async () => {
    const reponse = await traiterDeconnexion(formulaire({ langue: 'es' }), { production: true });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get('location')).toBe('/es');
    expect(cookie(reponse, NOM_DU_COOKIE)).toMatch(/Max-Age=0/);
    expect(cookie(reponse, NOM_DE_L_INDICATEUR)).toMatch(/Max-Age=0/);
  });
});

describe('l’origine d’un formulaire', () => {
  const site = 'https://zakalipress.com';
  const requete = (entetes: Record<string, string>) => new Request(`${site}/api`, { method: 'POST', headers: entetes });

  it('Sec-Fetch-Site decide quand il est la ; sinon Origin doit etre le site declare', () => {
    expect(origineAdmise(requete({ 'Sec-Fetch-Site': 'same-origin' }), site)).toBe(true);
    expect(origineAdmise(requete({ 'Sec-Fetch-Site': 'same-site', Origin: site }), site)).toBe(false);
    expect(origineAdmise(requete({ Origin: site }), site)).toBe(true);
    expect(origineAdmise(requete({ Origin: 'https://zakalipress.com.evil.example' }), site)).toBe(false);
    expect(origineAdmise(requete({ Origin: 'null' }), site)).toBe(false);
    expect(origineAdmise(requete({ Origin: site }), undefined)).toBe(false);
  });
});

describe('le cookie de session', () => {
  it('HttpOnly, SameSite=Lax, Path=/, la duree de la session, Secure en production seulement', () => {
    const [session, indicateur] = cookiesDeSession('42.1.abc', true);
    expect(session).toBe(`${NOM_DU_COOKIE}=42.1.abc; Path=/; Max-Age=${DUREE_DE_SESSION}; SameSite=Lax; Secure; HttpOnly`);
    // L'indicateur n'est pas secret : la page le lit, il n'accorde rien.
    expect(indicateur).toBe(`${NOM_DE_L_INDICATEUR}=1; Path=/; Max-Age=${DUREE_DE_SESSION}; SameSite=Lax; Secure`);
    expect(cookiesDeSession('42.1.abc', false)[0]).not.toMatch(/Secure/);
  });

  it('pose a la connexion, il ouvre la session du bon compte', async () => {
    const { registre, compte } = registreEnMemoire();
    const { id } = await compte('lecteur@exemple.invalid', MOT_DE_PASSE);
    const reponse = await traiterConnexion(
      formulaire({ langue: 'en', courriel: 'Lecteur@Exemple.invalid', mot_de_passe: MOT_DE_PASSE }),
      contexte(registre, true),
    );
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get('location')).toBe('/en/account');
    expect(reponse.headers.get('cache-control')).toBe('private, no-store');
    const valeur = /^zakali_session=([^;]+);/.exec(cookie(reponse, NOM_DU_COOKIE)!)![1];
    expect(lireUneSession(SECRET, valeur)).toBe(id);
    expect(cookie(reponse, NOM_DU_COOKIE)).toMatch(/HttpOnly/);
  });
});

describe('regle 9.2 — la connexion ne dit pas si l’adresse a un compte', () => {
  it('le meme renvoi pour une adresse inconnue et un mauvais mot de passe, sans cookie', async () => {
    const { registre, compte } = registreEnMemoire();
    await compte('lecteur@exemple.invalid', MOT_DE_PASSE);
    const ctx = contexte(registre);
    const inconnue = await traiterConnexion(
      formulaire({ langue: 'fr', courriel: 'inconnu@exemple.invalid', mot_de_passe: MOT_DE_PASSE }),
      ctx,
    );
    const mauvais = await traiterConnexion(
      formulaire({ langue: 'fr', courriel: 'lecteur@exemple.invalid', mot_de_passe: 'mauvais mot' }),
      ctx,
    );
    expect(inconnue.headers.get('location')).toBe('/fr/connexion?erreur=identifiants');
    expect(mauvais.headers.get('location')).toBe(inconnue.headers.get('location'));
    expect(inconnue.headers.getSetCookie()).toEqual([]);
    expect(mauvais.headers.getSetCookie()).toEqual([]);
  });

  it('une base injoignable dit « indisponible », jamais « mauvais identifiants »', async () => {
    const { registre } = registreEnMemoire();
    const enPanne = {
      ...registre,
      compteParCourriel: async () => {
        throw new Error('ECONNREFUSED');
      },
    };
    const erreur = console.error;
    console.error = () => {};
    try {
      const reponse = await traiterConnexion(
        formulaire({ langue: 'fr', courriel: 'a@exemple.invalid', mot_de_passe: MOT_DE_PASSE }),
        contexte(enPanne),
      );
      expect(reponse.headers.get('location')).toBe('/fr/connexion?erreur=indisponible');
    } finally {
      console.error = erreur;
    }
  });
});

describe('le compteur de tentatives', () => {
  it('apres dix echecs sur une adresse, la onzieme est refusee sans interroger le registre', async () => {
    const { registre, compte, appels } = registreEnMemoire();
    await compte('lecteur@exemple.invalid', MOT_DE_PASSE);
    const ctx = contexte(registre);
    const essai = (motDePasse: string, courriel = 'lecteur@exemple.invalid') =>
      traiterConnexion(formulaire({ langue: 'fr', courriel, mot_de_passe: motDePasse }), ctx);

    for (let i = 0; i < TENTATIVES_PERMISES; i += 1) {
      expect((await essai('mauvais mot')).headers.get('location')).toBe('/fr/connexion?erreur=identifiants');
    }
    const avant = appels();
    // Meme le bon mot de passe attend : sinon le blocage ne freinerait rien.
    const bloquee = await essai(MOT_DE_PASSE);
    expect(bloquee.headers.get('location')).toBe('/fr/connexion?erreur=trop-de-tentatives');
    expect(bloquee.headers.getSetCookie()).toEqual([]);
    expect(appels()).toBe(avant);
    // Une autre adresse n'est pas touchee.
    expect((await essai(MOT_DE_PASSE, 'autre@exemple.invalid')).headers.get('location')).toBe(
      '/fr/connexion?erreur=identifiants',
    );
  });

  it('le blocage se leve quand la fenetre est passee, et une reussite efface les echecs', () => {
    const compteur = compteurDeTentatives(3, 1000);
    for (const t of [0, 10, 20]) compteur.echec('a', t);
    expect(compteur.bloque('a', 30)).toBe(true);
    expect(compteur.bloque('a', 1015)).toBe(false);
    compteur.echec('b', 0);
    compteur.echec('b', 1);
    compteur.reussite('b');
    compteur.echec('b', 2);
    compteur.echec('b', 3);
    expect(compteur.bloque('b', 4)).toBe(false);
  });
});

describe('l’inscription', () => {
  it('cree le compte, ouvre la session, et mene a l’espace personnel', async () => {
    const { registre, comptes } = registreEnMemoire();
    const reponse = await traiterInscription(
      formulaire({ langue: 'es', courriel: 'nuevo@exemple.invalid', mot_de_passe: MOT_DE_PASSE }),
      contexte(registre),
    );
    expect(comptes).toHaveLength(1);
    expect(reponse.headers.get('location')).toBe('/es/cuenta');
    expect(cookie(reponse, NOM_DU_COOKIE)).toBeDefined();
  });

  it('chaque refus revient au formulaire avec son code, sans cookie', async () => {
    const { registre, compte } = registreEnMemoire();
    await compte('pris@exemple.invalid', MOT_DE_PASSE);
    const ctx = contexte(registre);
    const cas: [string, string, string][] = [
      ['pas-un-courriel', MOT_DE_PASSE, 'courriel-invalide'],
      ['a@exemple.invalid', 'court', 'mot-de-passe-court'],
      ['a@exemple.invalid', 'x'.repeat(LONGUEUR_MAXIMALE + 1), 'mot-de-passe-long'],
      ['pris@exemple.invalid', MOT_DE_PASSE, 'courriel-pris'],
    ];
    for (const [courriel, motDePasse, code] of cas) {
      const reponse = await traiterInscription(formulaire({ langue: 'fr', courriel, mot_de_passe: motDePasse }), ctx);
      expect(reponse.headers.get('location')).toBe(`/fr/inscription?erreur=${code}`);
      expect(reponse.headers.getSetCookie()).toEqual([]);
    }
  });

  it('refuse un formulaire d’une autre origine, sans rien creer', async () => {
    const { registre, appels } = registreEnMemoire();
    const reponse = await traiterInscription(
      formulaire({ langue: 'fr', courriel: 'a@exemple.invalid', mot_de_passe: MOT_DE_PASSE }, { 'Sec-Fetch-Site': 'cross-site' }),
      contexte(registre),
    );
    expect(reponse.status).toBe(403);
    expect(appels()).toBe(0);
  });
});

describe('le retour apres connexion', () => {
  it('un chemin interne prefixe d’une langue du site, rien d’autre', () => {
    expect(retourSur('/fr/lire/biologie-volume-i?chapitre=3')).toBe('/fr/lire/biologie-volume-i?chapitre=3');
    expect(retourSur('/en')).toBe('/en');
    for (const douteux of [
      'https://evil.example/fr',
      '//evil.example',
      '/fr//evil.example',
      '/\\evil.example',
      '/fr\\..\\x',
      '/de/catalogue',
      '/francais',
      'fr/compte',
      '/fr/\r\nSet-Cookie: x',
      42,
      undefined,
    ]) {
      expect(retourSur(douteux), String(douteux)).toBeNull();
    }
  });

  it('se transmet a la connexion reussie, et se conserve sur un echec', async () => {
    const { registre, compte } = registreEnMemoire();
    await compte('lecteur@exemple.invalid', MOT_DE_PASSE);
    const ctx = contexte(registre);
    const retour = '/fr/lire/biologie-volume-i?chapitre=3';
    const echec = await traiterConnexion(
      formulaire({ langue: 'fr', courriel: 'lecteur@exemple.invalid', mot_de_passe: 'mauvais', retour }),
      ctx,
    );
    expect(new URL(echec.headers.get('location')!, 'https://x').searchParams.get('retour')).toBe(retour);
    const reussite = await traiterConnexion(
      formulaire({ langue: 'fr', courriel: 'lecteur@exemple.invalid', mot_de_passe: MOT_DE_PASSE, retour }),
      ctx,
    );
    expect(reussite.headers.get('location')).toBe(retour);
    const ailleurs = await traiterConnexion(
      formulaire({ langue: 'fr', courriel: 'lecteur@exemple.invalid', mot_de_passe: MOT_DE_PASSE, retour: '//evil.example' }),
      ctx,
    );
    expect(ailleurs.headers.get('location')).toBe('/fr/compte');
  });
});
