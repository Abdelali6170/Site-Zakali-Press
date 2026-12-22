/**
 * tests/unit/commandes.test.ts
 * Zakali Press — accorder et annuler une commande a la main (palier 1) :
 * regles 5.1, 5.6 et 9.4.
 *
 * Contre le quai d'essai et un registre en memoire. La derniere partie rejoue
 * l'essentiel contre la base de `DATABASE_URL`, et s'ignore d'elle-meme quand
 * il n'y en a pas.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { base, fermerLaBase } from '@/base/connexion';
import {
  accorder,
  editionDepuisSlug,
  preparerUnAccord,
  preparerUneAnnulation,
  registreDesCommandesMySQL,
} from '@/comptes/commandes';
import { inscrire, lecteurDeLaRequete } from '@/comptes/comptes';
import { ouvrirUneSession } from '@/comptes/session';
import { fabriquerIndex } from '@/index/fabriquer';
import { chargerIndex, type IndexCharge } from '@/index/index';
import { indexDuSite } from '@/index/charge';
import { lireManifeste } from '@/ouvrages/manifeste';
import { deciderPourLeLecteur } from '@/porte/porte';
import { MANIFESTE_DOUBLE, monterLeQuaiDEssai, type QuaiDEssai } from '../aides/quai-essai';
import { registreEnMemoire } from '../aides/registre-memoire';

const SECRET = 'un-secret-de-session-de-test-assez-long-pour-tenir';
const LECTEUR = 'lecteur@exemple.invalid';

let quai: QuaiDEssai;
let sousWork: IndexCharge;
let sousEdition: IndexCharge;

beforeAll(() => {
  quai = monterLeQuaiDEssai();
  const fabriqueLe = '2026-12-23T00:00:00.000Z';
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

/** Le premier fichier reserve d'une edition, et ce que la porte en dit a ce lecteur. */
async function statutPour(charge: IndexCharge, registre: Parameters<typeof lecteurDeLaRequete>[0], id: number, edition: string) {
  const entree = charge.index.entrees.find((e) => e.acces === 'reserve' && e.adresse.startsWith(`${edition}/`))!;
  const decision = await deciderPourLeLecteur(charge, entree.adresse, () =>
    lecteurDeLaRequete(registre, SECRET, ouvrirUneSession(SECRET, id)),
  );
  return decision.statut;
}

describe('regle 5.6 — le volume se designe par l’identifiant de sa fiche', () => {
  it('l’identifiant d’adresse donne la clef d’oeuvre et la langue', () => {
    const trouvee = editionDepuisSlug(sousWork, 'the-double-book-1');
    expect(trouvee.ok && { clef: trouvee.fiche.clefDOeuvre, langue: trouvee.fiche.langue }).toEqual({
      clef: 'essai-double-vol-1',
      langue: 'en',
    });
    expect(editionDepuisSlug(sousWork, 'n-existe-pas')).toMatchObject({ ok: false, raison: 'volume-inconnu' });
  });

  it('contre l’index versionne : les fiches de Biology 2e se trouvent par leur adresse', () => {
    const trouvee = editionDepuisSlug(indexDuSite(), 'biology-volume-i');
    expect(trouvee.ok && `${trouvee.fiche.clefDOeuvre}/${trouvee.fiche.langue}`).toBe('biology-2e-vol-1/en');
  });
});

describe('accorder un volume', () => {
  it('refuse un volume inconnu, un courriel sans compte, un compte suspendu', async () => {
    const memoire = registreEnMemoire();
    expect(await preparerUnAccord(sousWork, memoire.registre, LECTEUR, 'le-double-tome-1')).toMatchObject({
      ok: false,
      raison: 'sans-compte',
    });
    const compte = await memoire.compte(LECTEUR, 'correct horse battery');
    expect(await preparerUnAccord(sousWork, memoire.registre, LECTEUR, 'inconnu')).toMatchObject({
      ok: false,
      raison: 'volume-inconnu',
    });
    compte.etat = 'suspendu';
    expect(await preparerUnAccord(sousWork, memoire.registre, LECTEUR, 'le-double-tome-1')).toMatchObject({
      ok: false,
      raison: 'compte-suspendu',
    });
  });

  it('preparer n’ecrit rien ; accorder cree une commande validee, et la porte s’ouvre (regle 5.1)', async () => {
    const memoire = registreEnMemoire();
    const { id } = await memoire.compte(LECTEUR, 'correct horse battery');
    expect(await statutPour(sousEdition, memoire.registre, id, 'essai-double-vol-1/fr')).toBe(403);

    const accord = await preparerUnAccord(sousEdition, memoire.registre, ' Lecteur@Exemple.invalid ', 'le-double-tome-1');
    expect(accord.ok).toBe(true);
    expect(memoire.commandes).toHaveLength(0);

    await accorder(memoire.registre, accord as Extract<typeof accord, { ok: true }>);
    expect(memoire.commandes).toMatchObject([{ compte: id, clefDOeuvre: 'essai-double-vol-1', langue: 'fr', etat: 'validee' }]);
    expect(memoire.commandes[0].valideeLe).toBeInstanceOf(Date);
    expect(await statutPour(sousEdition, memoire.registre, id, 'essai-double-vol-1/fr')).toBe(200);
    // Sous « edition », l'autre langue reste fermee.
    expect(await statutPour(sousEdition, memoire.registre, id, 'essai-double-vol-1/en')).toBe(403);
  });

  it('regle 9.4 — un acces deja ouvert n’est pas accorde deux fois : meme langue, ou autre langue sous « work »', async () => {
    const memoire = registreEnMemoire();
    const { id } = await memoire.compte(LECTEUR, 'correct horse battery');
    memoire.commander(id, 'essai-double-vol-1', 'fr');
    expect(await preparerUnAccord(sousEdition, memoire.registre, LECTEUR, 'le-double-tome-1')).toMatchObject({
      ok: false,
      raison: 'deja-lisible',
    });
    expect(await preparerUnAccord(sousWork, memoire.registre, LECTEUR, 'the-double-book-1')).toMatchObject({
      ok: false,
      raison: 'deja-lisible',
    });
    expect((await preparerUnAccord(sousEdition, memoire.registre, LECTEUR, 'the-double-book-1')).ok).toBe(true);
  });

  it('un administrateur lit deja tout : rien a lui accorder', async () => {
    const memoire = registreEnMemoire();
    await memoire.compte(LECTEUR, 'correct horse battery', 'admin');
    expect(await preparerUnAccord(sousWork, memoire.registre, LECTEUR, 'le-double-tome-1')).toMatchObject({
      raison: 'deja-lisible',
    });
  });
});

describe('annuler une commande', () => {
  it('l’annulation garde la commande, et referme la porte', async () => {
    const memoire = registreEnMemoire();
    const { id } = await memoire.compte(LECTEUR, 'correct horse battery');
    const numero = memoire.commander(id, 'essai-double-vol-1', 'fr');
    expect(await statutPour(sousEdition, memoire.registre, id, 'essai-double-vol-1/fr')).toBe(200);

    const annulation = await preparerUneAnnulation(memoire.registre, numero);
    expect(annulation.ok).toBe(true);
    expect(memoire.commandes[0].etat).toBe('validee');

    await memoire.registre.annulerUneCommande(numero);
    expect(memoire.commandes).toHaveLength(1);
    expect(memoire.commandes[0].etat).toBe('annulee');
    expect(await statutPour(sousEdition, memoire.registre, id, 'essai-double-vol-1/fr')).toBe(403);
    expect(await preparerUneAnnulation(memoire.registre, numero)).toMatchObject({ ok: false, raison: 'deja-annulee' });
  });

  it('un numero inconnu ou douteux ne designe rien', async () => {
    const { registre } = registreEnMemoire();
    for (const numero of [99, 0, -1, Number.NaN, 1.5]) {
      expect(await preparerUneAnnulation(registre, numero)).toMatchObject({ ok: false, raison: 'commande-inconnue' });
    }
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

describe.skipIf(!baseDeclaree())('le registre des commandes, contre la base de DATABASE_URL', () => {
  // Une adresse qui ne peut appartenir a personne (RFC 2606), effacee a la fin.
  const courriel = `commande-${Date.now()}@exemple.invalid`;

  afterAll(async () => {
    await base().query(
      'DELETE commandes FROM commandes JOIN comptes ON comptes.id = commandes.compte_id WHERE comptes.courriel = ?',
      [courriel],
    );
    await base().query('DELETE FROM comptes WHERE courriel = ?', [courriel]);
    await fermerLaBase();
  });

  it('accorde, liste, annule — sans jamais effacer', async () => {
    const registre = registreDesCommandesMySQL;
    const inscription = await inscrire(registre, courriel, 'correct horse battery');
    expect(inscription.ok).toBe(true);

    const accord = await preparerUnAccord(indexDuSite(), registre, courriel, 'biology-volume-i');
    expect(accord.ok).toBe(true);
    const numero = await accorder(registre, accord as Extract<typeof accord, { ok: true }>);

    const [commande] = await registre.commandes(courriel);
    expect(commande).toMatchObject({ id: numero, courriel, clefDOeuvre: 'biology-2e-vol-1', langue: 'en', etat: 'validee' });
    expect(commande.valideeLe).not.toBeNull();
    expect((await preparerUnAccord(indexDuSite(), registre, courriel, 'biology-volume-i')).ok).toBe(false);

    await registre.annulerUneCommande(numero);
    expect(await registre.commandeParId(numero)).toMatchObject({ etat: 'annulee' });
    expect(await registre.commandes(courriel)).toHaveLength(1);
  });
});
