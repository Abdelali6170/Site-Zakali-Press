/**
 * outils/commande.ts
 * Zakali Press — les commandes, a la main (palier 1).
 *
 * Blanc par defaut : il dit ce qu'il ferait. Il n'ecrit qu'avec --appliquer.
 * Une commande ne s'efface jamais : annulee, elle reste.
 *
 * La base visee est celle de DATABASE_URL — celle du poste par defaut. Elle
 * s'affiche en tete, pour qu'on sache toujours ou l'on ecrit.
 *
 * Usage :
 *   npm run commande -- --lister [courriel]
 *   npm run commande -- --accorder <courriel> <volume> [--appliquer]
 *   npm run commande -- --annuler <numero> [--appliquer]
 *
 * <volume> est l'identifiant de la fiche, tel que l'adresse le porte :
 * `biologie-volume-i` (francais), `biology-volume-i` (anglais)…
 */

import fs from 'node:fs';
import path from 'node:path';

import { fermerLaBase } from '@/base/connexion';
import {
  accorder,
  preparerUnAccord,
  preparerUneAnnulation,
  registreDesCommandesMySQL as registre,
  type Commande,
} from '@/comptes/commandes';
import { chargerIndex, type Index, type IndexCharge } from '@/index/index';

const USAGE = `Usage :
  npm run commande -- --lister [courriel]
  npm run commande -- --accorder <courriel> <volume> [--appliquer]
  npm run commande -- --annuler <numero> [--appliquer]`;

const RAISONS: Record<string, string> = {
  'volume-inconnu': 'aucune fiche ne porte cet identifiant. Il se lit dans l’adresse de la fiche : /fr/catalogue/<volume>.',
  'volume-ambigu': 'plusieurs editions portent cet identifiant.',
  'sans-compte': 'aucun compte a cette adresse. Le lecteur doit d’abord creer son compte sur le site.',
  'compte-suspendu': 'ce compte est suspendu.',
  'deja-lisible': 'ce lecteur peut deja lire ce volume — rien a accorder.',
  'commande-inconnue': 'aucune commande ne porte ce numero.',
  'deja-annulee': 'cette commande est deja annulee.',
};

/** L'hote et la base de DATABASE_URL, jamais le mot de passe. */
function baseVisee(): string {
  const adresse = process.env.DATABASE_URL?.trim();
  if (!adresse) throw new Error('DATABASE_URL n’est pas renseigne : voir .env.example.');
  const url = new URL(adresse);
  return `${url.hostname}:${url.port || '3306'}${url.pathname}`;
}

function date(valeur: Date | null): string {
  return valeur ? new Date(valeur).toISOString().slice(0, 16).replace('T', ' ') : '—';
}

function afficher(commandes: Commande[], charge: IndexCharge): void {
  if (commandes.length === 0) {
    console.log('Aucune commande.');
    return;
  }
  for (const c of commandes) {
    const titre = charge.parEdition.get(`${c.clefDOeuvre}/${c.langue}`)?.titre ?? `${c.clefDOeuvre} (${c.langue})`;
    console.log(
      `  n° ${String(c.id).padEnd(5)} ${c.etat.padEnd(10)} ${c.courriel.padEnd(32)} ${titre} [${c.langue}]` +
        `  creee ${date(c.creeLe)}, validee ${date(c.valideeLe)}`,
    );
  }
}

async function principal(): Promise<void> {
  const args = process.argv.slice(2);
  const appliquer = args.includes('--appliquer');
  const [action, ...reste] = args.filter((a) => a !== '--appliquer');

  const charge = chargerIndex(
    JSON.parse(fs.readFileSync(path.join(process.cwd(), 'donnees', 'index.json'), 'utf8')) as Index,
  );
  console.log(`Base     : ${baseVisee()}`);

  if (action === '--lister') {
    console.log('');
    afficher(await registre.commandes(reste[0]), charge);
    return;
  }

  if (action === '--accorder' && reste.length === 2) {
    const [courriel, slug] = reste;
    console.log(appliquer ? 'Mode     : ECRITURE\n' : 'Mode     : blanc — rien ne sera ecrit\n');
    const accord = await preparerUnAccord(charge, registre, courriel, slug);
    if (!accord.ok) {
      process.exitCode = 1;
      console.log(`Refuse : ${RAISONS[accord.raison]}`);
      return;
    }
    console.log(`Accorder : ${accord.fiche.titre} [${accord.fiche.langue}]`);
    console.log(`A        : ${accord.compte.courriel} (compte n° ${accord.compte.id})`);
    console.log(`Commande : ${accord.fiche.clefDOeuvre} / ${accord.fiche.langue}, validee`);
    if (!appliquer) {
      console.log('\nRelancer avec --appliquer pour l’ecrire.');
      return;
    }
    console.log(`\nCommande n° ${await accorder(registre, accord)} creee et validee. La lecture est ouverte.`);
    return;
  }

  if (action === '--annuler' && reste.length === 1) {
    console.log(appliquer ? 'Mode     : ECRITURE\n' : 'Mode     : blanc — rien ne sera ecrit\n');
    const annulation = await preparerUneAnnulation(registre, Number(reste[0]));
    if (!annulation.ok) {
      process.exitCode = 1;
      console.log(`Refuse : ${RAISONS[annulation.raison]}`);
      return;
    }
    afficher([annulation.commande], charge);
    if (!appliquer) {
      console.log('\nRelancer avec --appliquer pour l’annuler.');
      return;
    }
    await registre.annulerUneCommande(annulation.commande.id);
    console.log('\nCommande annulee. Elle reste en base, et n’ouvre plus rien.');
    return;
  }

  process.exitCode = 1;
  console.log(USAGE);
}

process.loadEnvFile();
principal()
  .catch((erreur: unknown) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => fermerLaBase());
