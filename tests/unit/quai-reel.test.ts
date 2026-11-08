/**
 * tests/unit/quai-reel.test.ts
 * Zakali Press — la fabrication, contre le QUAI REEL.
 *
 * Les ouvrages d'essai figent les regles sur un quai qu'on a ecrit soi-meme,
 * donc sur un quai qui dit ce qu'on croit. Celui-ci n'a pas ete ecrit pour
 * nous : c'est lui qui a appris les regles au projet, et c'est contre lui
 * qu'elles doivent tenir.
 *
 * ── Ces tests s'ignorent d'eux-memes quand le quai n'est pas la ────────────
 *
 * Le quai n'est pas versionne (plusieurs gigaoctets) et n'existe pas sur un
 * poste neuf ni sur le serveur. Un test qui exigerait sa presence serait rouge
 * partout ailleurs que sur le poste de l'editeur — et un test rouge par
 * conception finit par ne plus etre lu.
 *
 * ── Les chiffres sont des reperes, pas des cibles ──────────────────────────
 *
 * Ils changent si le quai change. Ce qui est fige ici, ce sont les RAPPORTS
 * entre les chiffres : une video par figure, deux chapitres pour un dossier
 * de medias sans figure comptee deux fois, un chapitre qui sert les figures
 * d'un autre dossier. Ces rapports-la sont la raison d'etre des regles 3.1,
 * 2.3 et 3.5, et ils ne doivent pas changer en silence. Les comptages par
 * volume sont ceux que l'editeur a valides pour la V2.
 */

import fs from 'node:fs';
import path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { fabriquerIndex, type Fabrication } from '@/index/fabriquer';
import { nombreDeChapitres } from '@/index/index';
import { lireManifestes } from '@/ouvrages/catalogue';

/** Le quai, s'il est declare ET pose. Sinon, ces tests ne tournent pas. */
function racineSiPresente(): string | null {
  try {
    process.loadEnvFile();
  } catch {
    // Pas de .env : le quai n'est pas declare, et c'est un cas normal.
  }
  const declare = process.env.LIVRES_DIR?.trim();
  if (!declare) return null;
  const racine = path.resolve(declare);
  return fs.existsSync(path.join(racine, 'biology-2e')) ? racine : null;
}

const RACINE = racineSiPresente();

describe.skipIf(RACINE === null)('le quai reel — biology-2e', () => {
  let fabrication: Fabrication;

  beforeAll(() => {
    fabrication = fabriquerIndex(RACINE!, lireManifestes(), '2026-08-28T00:00:00.000Z');
  });

  const fiches = () => fabrication.index.fiches.filter((f) => f.ouvrage === 'biology-2e');
  const adresses = () => fabrication.index.entrees.map((e) => e.adresse);

  it('lit les quinze editions — cinq volumes, trois langues', () => {
    expect(fiches()).toHaveLength(15);
    expect(new Set(fiches().map((f) => f.volume))).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(new Set(fiches().map((f) => f.langue))).toEqual(new Set(['fr', 'en', 'es']));
  });

  it('regle 3.1 — 379 narrations, 379 figures indexees, chacune avec sa video', () => {
    // La livraison V2 du 8 novembre 2026, nettoyee par l'atelier : plus de
    // doublon video ni de narration orpheline. Le cas du doublon est fige sur
    // le quai d'essai (index-fabrication.test.ts).
    const compter = (sorte: string) =>
      fs
        .readdirSync(path.join(RACINE!, 'biology-2e', 'media', 'fr', sorte))
        .reduce(
          (somme, chapitre) =>
            somme + fs.readdirSync(path.join(RACINE!, 'biology-2e', 'media', 'fr', sorte, chapitre)).length,
          0,
        );
    const indexees = adresses().filter((a) => /^biology-2e-vol-\d+\/fr\/media\/video\//.test(a));

    expect(compter('narration')).toBe(379);
    expect(indexees).toHaveLength(379);
    expect(fiches().filter((f) => f.langue === 'fr').reduce((s, f) => s + f.figures, 0)).toBe(379);
  });

  it('les comptages de reference de l’editeur, volume par volume', () => {
    // 42 chapitres, volumes recomposes. Le volume IV en a 14 : le chapitre 7
    // est en deux parties, `chapter_31a` et `chapter_31b` (regle 2.3).
    const attendus = [
      { volume: 1, chapitres: 9, figures: 91 },
      { volume: 2, chapitres: 7, figures: 46 },
      { volume: 3, chapitres: 8, figures: 53 },
      { volume: 4, chapitres: 14, figures: 140 },
      { volume: 5, chapitres: 4, figures: 49 },
    ];
    for (const fiche of fiches()) {
      const attendu = attendus.find((a) => a.volume === fiche.volume)!;
      expect(nombreDeChapitres(fiche.chapitres), `${fiche.volume} ${fiche.langue}`).toBe(attendu.chapitres);
      expect(fiche.figures, `${fiche.volume} ${fiche.langue}`).toBe(attendu.figures);
    }
  });

  it('regle 3.5 — le chapitre fondu compte et sert les figures d’un autre dossier', () => {
    // Le chapitre 3 du volume I est `chapter_03` ; il affiche aussi les
    // figures de `ch04`, dont le fichier de chapitre n'existe plus.
    const volume = fiches().find((f) => f.volume === 1 && f.langue === 'fr')!;
    expect(volume.chapitres[2].numero).toBe(3);
    expect(volume.chapitres[2].figures).toBe(22);
    expect(adresses().filter((a) => a.startsWith('biology-2e-vol-1/fr/media/video/ch04/'))).toHaveLength(7);
    expect(fabrication.rapport.filter((l) => l.includes('affichee par aucun chapitre'))).toEqual([]);
  });

  it('regles 2.3 et 3.5 — 31a et 31b se partagent ch31 sans compter deux fois', () => {
    // `chapter_31a` et `chapter_31b` sont deux chapitres du sommaire, et un
    // seul dossier de medias `ch31`. Rattacher les figures au dossier leur
    // donnait tout `ch31` a chacun : 150 figures pour 137. Chacun ne compte
    // plus que celles que sa page affiche (regle 3.5).
    const volume = fiches().find((f) => f.volume === 4 && f.langue === 'fr')!;
    const parChapitre = volume.chapitres.reduce((somme, c) => somme + c.figures, 0);

    expect(volume.chapitres.filter((c) => c.numero === 31).map((c) => c.suffixe)).toEqual(['a', 'b']);
    expect(volume.chapitres.filter((c) => c.numero === 31).every((c) => c.figures > 0)).toBe(true);
    expect(parChapitre).toBe(volume.figures);
    expect(volume.chapitres).toHaveLength(15);
  });

  it('regle 3.4 — les trois langues s’accordent sur les comptages', () => {
    for (const numero of [1, 2, 3, 4, 5]) {
      const duVolume = fiches().filter((f) => f.volume === numero);
      expect(new Set(duVolume.map((f) => f.figures)).size).toBe(1);
      expect(new Set(duVolume.map((f) => f.chapitres.length)).size).toBe(1);
    }
    expect(fabrication.rapport.filter((l) => l.includes('ne s’accordent pas'))).toEqual([]);
  });

  it('regle 1.9 — la licence est lue dans la preface, dans les trois langues', () => {
    for (const fiche of fiches()) {
      expect(fiche.licence, `${fiche.volume} ${fiche.langue}`).toContain('CC BY 4.0');
    }
    // Chaque langue rend SA phrase, jamais une traduction fabriquee.
    const vol1 = (langue: string) => fiches().find((f) => f.volume === 1 && f.langue === langue)!;
    expect(vol1('fr').licence).toContain('s’inspire');
    expect(vol1('en').licence).toContain('is inspired by');
    expect(vol1('es').licence).toContain('se inspira');
  });

  it('regle 1.2 bis — les trois langues rangent leurs chapitres autrement', () => {
    // `chapters/`, `chapitres_fr/`, `chapitres_es/` : trois arborescences, et
    // aucune n'est ecrite dans le code. Le sommaire donne l'adresse.
    const chemin = (langue: string) =>
      fiches().find((f) => f.volume === 1 && f.langue === langue)!.chapitres[0].adresse;
    expect(chemin('en')).toContain('/chapters/');
    expect(chemin('fr')).toContain('/chapitres_fr/');
    expect(chemin('es')).toContain('/chapitres_es/');
  });

  it('regle 4.3 — le chapitre offert est le premier, le reste est reserve', () => {
    for (const fiche of fiches()) {
      expect(fiche.chapitres.filter((c) => c.offert)).toHaveLength(1);
      expect(fiche.chapitres[0].offert).toBe(true);
      expect(fiche.chapitres.slice(1).every((c) => !c.offert)).toBe(true);
    }
  });

  it('regle 4.3 — le texte integral du volume n’est jamais indexe', () => {
    // `search.json` porte le texte des chapitres reserves.
    expect(adresses().filter((a) => a.endsWith('search.json'))).toEqual([]);
  });

  it('regle 1.8 — aucun audio n’est indexe', () => {
    // `figureAudio: false` dans le manifeste. Depuis la livraison du 24 octobre
    // 2026, le quai reel ne porte plus d'audio du tout ; le cas « pose mais
    // ignore » est fige sur le quai d'essai (index-fabrication.test.ts).
    expect(adresses().filter((a) => a.includes('/media/audio/'))).toEqual([]);
  });

  it('regle 4.2 — chaque adresse est prefixee de sa clef d’oeuvre et de sa langue', () => {
    const attendu = /^biology-2e-vol-[1-5]\/(fr|en|es)\//;
    expect(adresses().filter((a) => !attendu.test(a))).toEqual([]);
  });

  it('regle 4.6 — le rapport nomme ce qui cloche, sans faire tomber le reste', () => {
    // Le quai a de vrais defauts : des liens vers des PDF qui n'y sont pas.
    // Aucun n'empeche l'index d'exister.
    expect(fabrication.rapport.length).toBeGreaterThan(0);
    expect(fiches()).toHaveLength(15);
    expect(fabrication.rapport.some((l) => l.includes('lien mort'))).toBe(true);
  });
});
