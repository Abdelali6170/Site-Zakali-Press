/**
 * outils/base.ts
 * Zakali Press — creer les deux tables de la base (regle 9.1).
 *
 * Blanc par defaut : il se connecte et dit quelles tables manquent. Avec
 * `--creer`, il les cree. Il ne supprime ni ne modifie jamais une table
 * existante : une table deja la reste telle qu'elle est.
 *
 * Usage :
 *   npm run base               -- blanc
 *   npm run base -- --creer    -- cree ce qui manque
 */

import { base, fermerLaBase } from '@/base/connexion';
import { SCHEMA, TABLES } from '@/base/schema';

async function tablesPresentes(): Promise<string[]> {
  const [lignes] = await base().query(
    'SELECT table_name AS nom FROM information_schema.tables WHERE table_schema = DATABASE()',
  );
  return (lignes as { nom: string }[]).map((l) => l.nom);
}

async function principal(): Promise<void> {
  const creer = process.argv.includes('--creer');
  const [[{ nom, version }]] = (await base().query('SELECT DATABASE() AS nom, VERSION() AS version')) as unknown as [
    { nom: string; version: string }[],
  ];
  console.log(`Base     : ${nom} (${version})`);
  console.log(creer ? 'Mode     : CREATION\n' : 'Mode     : blanc — rien ne sera cree\n');

  const presentes = await tablesPresentes();
  const manquantes = TABLES.filter((t) => !presentes.includes(t));
  const autres = presentes.filter((t) => !(TABLES as readonly string[]).includes(t));
  for (const table of TABLES) console.log(`   ${table.padEnd(12)} ${presentes.includes(table) ? 'presente' : 'MANQUANTE'}`);
  if (autres.length > 0) console.log(`\nTables inconnues du schema, laissees en place : ${autres.join(', ')}`);

  if (manquantes.length === 0) {
    console.log('\nRien a creer.');
    return;
  }
  if (!creer) {
    console.log('\nRelancer avec --creer pour les creer.');
    return;
  }
  for (const instruction of SCHEMA) await base().query(instruction);
  const apres = await tablesPresentes();
  console.log(`\nCreees : ${manquantes.filter((t) => apres.includes(t)).join(', ')}`);
}

process.loadEnvFile();
principal()
  .catch((erreur: unknown) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => fermerLaBase());
