/**
 * tests/unit/comptes.test.ts
 * Zakali Press — regles 5.1, 5.5, 9.1 et 9.2 : comptes et sessions.
 *
 * Les regles se jouent contre un registre en memoire. La derniere partie
 * rejoue l'essentiel contre la base de `DATABASE_URL`, et s'ignore d'elle-meme
 * quand il n'y en a pas.
 */

import { afterAll, describe, expect, it } from 'vitest';

import { base, fermerLaBase } from '@/base/connexion';
import {
  connecter,
  inscrire,
  lecteurDeLaRequete,
  registreMySQL,
  type Achat,
  type Compte,
  type Registre,
} from '@/comptes/comptes';
import { condensatLeurre, hacher, verifier, verifierOuLeurre } from '@/comptes/mot-de-passe';
import { DUREE_DE_SESSION, lireUneSession, ouvrirUneSession } from '@/comptes/session';

const SECRET = 'un-secret-de-session-de-test-assez-long-pour-tenir';
const MOT_DE_PASSE = 'correct horse battery';

/** Un registre en memoire, qui compte ses appels. */
function registreEnMemoire() {
  const comptes: Compte[] = [];
  const achats = new Map<number, Achat[]>();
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
      if (comptes.some((c) => c.courriel === courriel)) return null;
      const id = comptes.length + 1;
      comptes.push({ id, courriel, condensat, role: 'membre', etat: 'actif' });
      return id;
    },
    async achatsValides(compte) {
      appels += 1;
      return achats.get(compte) ?? [];
    },
    async commandesEnAttente() {
      appels += 1;
      return [];
    },
  };
  return { registre, comptes, achats, appels: () => appels };
}

describe('le mot de passe', () => {
  it('se verifie contre son condensat, et seulement le sien', async () => {
    const condensat = await hacher(MOT_DE_PASSE);
    expect(condensat).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(await verifier(MOT_DE_PASSE, condensat)).toBe(true);
    expect(await verifier('autre chose', condensat)).toBe(false);
    expect(await hacher(MOT_DE_PASSE)).not.toBe(condensat);
  });

  it('un condensat illisible ne verifie rien, sans lever', async () => {
    expect(await verifier(MOT_DE_PASSE, 'pas-un-condensat')).toBe(false);
    expect(await verifier(MOT_DE_PASSE, 'scrypt$x$8$1$abc$def')).toBe(false);
  });
});

describe('regle 9.2 — le leurre de comparaison est un vrai condensat', () => {
  it('le leurre a la forme d’un condensat reel, aux memes parametres', async () => {
    const leurre = await condensatLeurre();
    const vrai = await hacher(MOT_DE_PASSE);
    expect(leurre.split('$').slice(0, 4)).toEqual(vrai.split('$').slice(0, 4));
    expect(leurre.split('$')[5]).toHaveLength(vrai.split('$')[5].length);
  });

  it('une adresse inconnue coute le meme calcul qu’un mauvais mot de passe', async () => {
    const condensat = await hacher(MOT_DE_PASSE);
    await condensatLeurre();
    const chrono = async (f: () => Promise<boolean>) => {
      const debut = performance.now();
      expect(await f()).toBe(false);
      return performance.now() - debut;
    };
    const connu = await chrono(() => verifierOuLeurre('mauvais', condensat));
    const inconnu = await chrono(() => verifierOuLeurre('mauvais', null));
    // Le defaut d'origine repondait en une fraction de milliseconde pour une
    // adresse inconnue. Ici, les deux paient scrypt.
    expect(inconnu).toBeGreaterThan(connu * 0.4);
  });
});

describe('la session', () => {
  it('se relit telle qu’elle a ete ouverte', () => {
    const maintenant = Date.UTC(2026, 10, 19);
    expect(lireUneSession(SECRET, ouvrirUneSession(SECRET, 42, maintenant), maintenant)).toBe(42);
  });

  it('un cookie altere, signe d’un autre secret ou expire ne vaut rien', () => {
    const maintenant = Date.UTC(2026, 10, 19);
    const valeur = ouvrirUneSession(SECRET, 42, maintenant);
    expect(lireUneSession(SECRET, valeur.replace(/^42\./, '43.'), maintenant)).toBeNull();
    expect(lireUneSession(`${SECRET}-autre`, valeur, maintenant)).toBeNull();
    expect(lireUneSession(SECRET, valeur, maintenant + (DUREE_DE_SESSION + 1) * 1000)).toBeNull();
    expect(lireUneSession(SECRET, undefined, maintenant)).toBeNull();
    expect(lireUneSession(SECRET, 'n’importe quoi', maintenant)).toBeNull();
  });

  it('regle 5.5 — le cookie ne porte ni role ni etat', () => {
    const valeur = ouvrirUneSession(SECRET, 42);
    expect(valeur.split('.')).toHaveLength(3);
    expect(valeur).not.toMatch(/admin|membre|actif/);
  });
});

describe('inscrire et connecter', () => {
  it('le courriel est range normalise, et ne sert qu’une fois', async () => {
    const { registre, comptes } = registreEnMemoire();
    expect(await inscrire(registre, '  Lecteur@Exemple.org ', MOT_DE_PASSE)).toEqual({ ok: true, compte: 1 });
    expect(comptes[0].courriel).toBe('lecteur@exemple.org');
    expect(await inscrire(registre, 'lecteur@exemple.org', MOT_DE_PASSE)).toEqual({ ok: false, raison: 'courriel-pris' });
  });

  it('refuse un courriel douteux et un mot de passe trop court', async () => {
    const { registre } = registreEnMemoire();
    expect(await inscrire(registre, 'pas-un-courriel', MOT_DE_PASSE)).toEqual({ ok: false, raison: 'courriel-invalide' });
    expect(await inscrire(registre, 'a@b.org', 'court')).toEqual({ ok: false, raison: 'mot-de-passe-court' });
  });

  it('se connecte avec le bon mot de passe, et pas autrement', async () => {
    const { registre, comptes } = registreEnMemoire();
    await inscrire(registre, 'lecteur@exemple.org', MOT_DE_PASSE);
    expect(await connecter(registre, 'LECTEUR@exemple.org', MOT_DE_PASSE)).toBe(1);
    expect(await connecter(registre, 'lecteur@exemple.org', 'mauvais mot')).toBeNull();
    expect(await connecter(registre, 'inconnu@exemple.org', MOT_DE_PASSE)).toBeNull();
    comptes[0].etat = 'suspendu';
    expect(await connecter(registre, 'lecteur@exemple.org', MOT_DE_PASSE)).toBeNull();
  });
});

describe('le lecteur d’une requete', () => {
  it('regle 9.1 — sans session valide, le registre n’est pas interroge', async () => {
    const { registre, appels } = registreEnMemoire();
    expect(await lecteurDeLaRequete(registre, SECRET, undefined)).toBeNull();
    expect(await lecteurDeLaRequete(registre, SECRET, 'altere')).toBeNull();
    expect(appels()).toBe(0);
  });

  it('regle 5.1 — un compte neuf n’a aucun achat', async () => {
    const { registre } = registreEnMemoire();
    await inscrire(registre, 'lecteur@exemple.org', MOT_DE_PASSE);
    const lecteur = await lecteurDeLaRequete(registre, SECRET, ouvrirUneSession(SECRET, 1));
    expect(lecteur).toEqual({ id: 1, courriel: 'lecteur@exemple.org', role: 'membre', achats: [] });
  });

  it('regle 5.5 — un compte retrograde ou suspendu en cours de session perd tout a la requete suivante', async () => {
    const { registre, comptes } = registreEnMemoire();
    await inscrire(registre, 'editeur@exemple.org', MOT_DE_PASSE);
    comptes[0].role = 'admin';
    const cookie = ouvrirUneSession(SECRET, 1);
    expect((await lecteurDeLaRequete(registre, SECRET, cookie))?.role).toBe('admin');

    comptes[0].role = 'membre';
    expect((await lecteurDeLaRequete(registre, SECRET, cookie))?.role).toBe('membre');

    comptes[0].etat = 'suspendu';
    expect(await lecteurDeLaRequete(registre, SECRET, cookie)).toBeNull();
  });

  it('porte les achats valides du compte', async () => {
    const { registre, achats } = registreEnMemoire();
    await inscrire(registre, 'lecteur@exemple.org', MOT_DE_PASSE);
    achats.set(1, [{ clefDOeuvre: 'biology-2e-vol-1', langue: 'fr' }]);
    const lecteur = await lecteurDeLaRequete(registre, SECRET, ouvrirUneSession(SECRET, 1));
    expect(lecteur?.achats).toEqual([{ clefDOeuvre: 'biology-2e-vol-1', langue: 'fr' }]);
  });
});

function baseDeclaree(): boolean {
  try {
    process.loadEnvFile();
  } catch {
    // Pas de .env : pas de base, et c'est un cas normal.
  }
  return Boolean(process.env.DATABASE_URL?.trim());
}

describe.skipIf(!baseDeclaree())('le registre MySQL, contre la base de DATABASE_URL', () => {
  // Une adresse qui ne peut appartenir a personne (RFC 2606), effacee a la fin.
  const courriel = `essai-${Date.now()}@exemple.invalid`;

  afterAll(async () => {
    await base().query(
      'DELETE commandes FROM commandes JOIN comptes ON comptes.id = commandes.compte_id WHERE comptes.courriel = ?',
      [courriel],
    );
    await base().query('DELETE FROM comptes WHERE courriel = ?', [courriel]);
    await fermerLaBase();
  });

  it('inscrit, refuse le doublon, connecte, et ne voit que les commandes validees', async () => {
    const inscription = await inscrire(registreMySQL, courriel, MOT_DE_PASSE);
    expect(inscription.ok).toBe(true);
    const id = (inscription as { compte: number }).compte;
    expect(await inscrire(registreMySQL, courriel.toUpperCase(), MOT_DE_PASSE)).toEqual({
      ok: false,
      raison: 'courriel-pris',
    });
    expect(await connecter(registreMySQL, courriel, MOT_DE_PASSE)).toBe(id);
    expect(await connecter(registreMySQL, courriel, 'mauvais mot')).toBeNull();

    await base().query(
      "INSERT INTO commandes (compte_id, clef_d_oeuvre, langue, etat) VALUES (?, 'biology-2e-vol-1', 'fr', 'en_attente'), (?, 'biology-2e-vol-2', 'en', 'validee')",
      [id, id],
    );
    const lecteur = await lecteurDeLaRequete(registreMySQL, SECRET, ouvrirUneSession(SECRET, id));
    expect(lecteur?.achats).toEqual([{ clefDOeuvre: 'biology-2e-vol-2', langue: 'en' }]);
    expect(await registreMySQL.commandesEnAttente(id)).toEqual([{ clefDOeuvre: 'biology-2e-vol-1', langue: 'fr' }]);
  });
});
