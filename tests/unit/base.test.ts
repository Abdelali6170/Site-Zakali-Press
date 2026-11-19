/**
 * tests/unit/base.test.ts
 * Zakali Press — regles 9.1 et 5.6 : deux tables, et une commande qui designe
 * un volume par sa clef d'oeuvre.
 *
 * Le schema se lit sans base. La seconde moitie le joue contre une vraie base
 * MySQL — celle de `DATABASE_URL` — et s'ignore d'elle-meme quand il n'y en a
 * pas, pour qu'un poste neuf ne soit pas rouge par conception.
 */

import { afterAll, describe, expect, it } from 'vitest';

import { base, fermerLaBase } from '@/base/connexion';
import { SCHEMA, TABLES } from '@/base/schema';

function adresseSiDeclaree(): string | null {
  try {
    process.loadEnvFile();
  } catch {
    // Pas de .env : pas de base, et c'est un cas normal.
  }
  return process.env.DATABASE_URL?.trim() || null;
}

const tablesCreees = SCHEMA.map((i) => /CREATE TABLE IF NOT EXISTS (\w+)/.exec(i)?.[1]);

describe('regle 9.1 — deux tables, et rien d’autre', () => {
  it('le schema cree exactement les comptes et les commandes', () => {
    expect(TABLES).toEqual(['comptes', 'commandes']);
    expect(tablesCreees).toEqual([...TABLES]);
  });

  it('il n’efface ni ne modifie jamais rien : chaque instruction est rejouable', () => {
    for (const instruction of SCHEMA) {
      expect(instruction).toMatch(/^CREATE TABLE IF NOT EXISTS /);
      expect(instruction).not.toMatch(/\b(DROP|ALTER|TRUNCATE|DELETE)\b/i);
    }
  });

  it('sans DATABASE_URL, la connexion refuse au lieu d’inventer une base', () => {
    const avant = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect(() => base()).toThrow(/DATABASE_URL/);
    } finally {
      if (avant !== undefined) process.env.DATABASE_URL = avant;
    }
  });
});

describe('regle 5.6 — une commande designe un volume par sa clef d’oeuvre', () => {
  it('pas de table des ouvrages : la commande porte la clef et la langue', () => {
    const commandes = SCHEMA[TABLES.indexOf('commandes')];
    expect(commandes).toMatch(/clef_d_oeuvre\s+VARCHAR/);
    expect(commandes).toMatch(/langue\s+CHAR\(2\)/);
    expect(commandes).not.toMatch(/REFERENCES (?!comptes)/);
  });
});

describe.skipIf(adresseSiDeclaree() === null)('regle 9.1 — contre la base de DATABASE_URL', () => {
  afterAll(() => fermerLaBase());

  it('le schema s’y joue, deux fois sans dommage, et y laisse les deux tables', async () => {
    for (const instruction of [...SCHEMA, ...SCHEMA]) await base().query(instruction);
    const [lignes] = await base().query(
      'SELECT table_name AS nom FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY nom',
    );
    expect((lignes as { nom: string }[]).map((l) => l.nom)).toEqual(['commandes', 'comptes']);
  });
});
