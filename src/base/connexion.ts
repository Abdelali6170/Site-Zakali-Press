/**
 * src/base/connexion.ts
 * Zakali Press — la connexion a la base MySQL.
 *
 * Ouverte a la PREMIERE demande, jamais au demarrage : un visiteur anonyme ne
 * fait aucune requete en base (regle 9.1), et le parcours public doit tenir
 * sans elle — y compris quand `DATABASE_URL` n'est pas renseignee.
 */

import mysql from 'mysql2/promise';

let reserve: mysql.Pool | null = null;

export function base(): mysql.Pool {
  if (reserve) return reserve;
  const adresse = process.env.DATABASE_URL?.trim();
  if (!adresse) throw new Error('DATABASE_URL n’est pas renseigne : voir .env.example.');
  reserve = mysql.createPool({ uri: adresse, connectionLimit: 5, timezone: 'Z' });
  return reserve;
}

/** Pour les outils et les tests : rend la main au processus. */
export async function fermerLaBase(): Promise<void> {
  if (!reserve) return;
  const ouverte = reserve;
  reserve = null;
  await ouverte.end();
}
