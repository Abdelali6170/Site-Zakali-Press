/**
 * tests/unit/videos-libres.test.ts
 * Zakali Press — regle 4.8 : les videos d'une edition imprimee sont libres.
 *
 * Un livre imprime porte des QR vers les videos de ses figures, et un QR ne
 * dit pas qui le scanne. Le manifeste declare donc, volume par volume, les
 * langues dont les videos sont offertes dans tous les chapitres. Rien d'autre
 * ne s'ouvre : ni la page du chapitre, ni sa narration, ni l'autre langue.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { fabriquerIndex } from '@/index/fabriquer';
import { chargerIndex, type IndexCharge } from '@/index/index';
import { lireManifeste, ManifesteDouteux } from '@/ouvrages/manifeste';
import { decider } from '@/porte/porte';
import { MANIFESTE_DOUBLE, monterLeQuaiDEssai, type QuaiDEssai } from '../aides/quai-essai';

/** Le manifeste d'essai, avec ces langues libres sur le volume 1. */
function avecVideosLibres(langues: string[], settings: object = {}) {
  const [premier, ...autres] = MANIFESTE_DOUBLE.volumes;
  return {
    ...MANIFESTE_DOUBLE,
    settings: { ...MANIFESTE_DOUBLE.settings, ...settings },
    volumes: [{ ...premier, freeFigureVideos: langues }, ...autres],
  };
}

describe('regle 4.8 — le manifeste declare les videos libres', () => {
  it('par volume et par langue ; absent, aucune', () => {
    const manifeste = lireManifeste(avecVideosLibres(['en']), 'essai.json');
    expect(manifeste.volumes.map((v) => v.videosLibres)).toEqual([['en'], []]);
    expect(lireManifeste(MANIFESTE_DOUBLE, 'essai.json').volumes[0].videosLibres).toEqual([]);
  });

  it('regle 1.4 — une langue non servie, un doublon, ou des videos retirees du site : fatal, et nomme', () => {
    const refus = (brut: object) => {
      try {
        lireManifeste(brut, 'essai.json');
      } catch (erreur) {
        expect(erreur).toBeInstanceOf(ManifesteDouteux);
        return (erreur as ManifesteDouteux).anomalies.join('\n');
      }
      throw new Error('le manifeste aurait du etre refuse');
    };
    expect(refus(avecVideosLibres(['es']))).toMatch(/volumes\[0\]\.freeFigureVideos\[0\].*« es »/);
    expect(refus(avecVideosLibres(['en', 'en']))).toMatch(/freeFigureVideos\[1\].*deux fois/);
    expect(refus(avecVideosLibres(['en'], { figureVideo: false }))).toMatch(/settings\.figureVideo/);
  });
});

describe('regle 4.8 — l’index en deduit les videos offertes, et rien d’autre', () => {
  let quai: QuaiDEssai;
  let avant: IndexCharge;
  let apres: IndexCharge;

  beforeAll(() => {
    quai = monterLeQuaiDEssai();
    const fabriqueLe = '2026-12-22T00:00:00.000Z';
    avant = chargerIndex(fabriquerIndex(quai.racine, quai.manifestes, fabriqueLe).index);
    const libre = lireManifeste(avecVideosLibres(['en']), 'essai.json');
    apres = chargerIndex(
      fabriquerIndex(quai.racine, quai.manifestes.map((m) => (m.id === libre.id ? libre : m)), fabriqueLe).index,
    );
  });
  afterAll(() => quai.demonter());

  const acces = (charge: IndexCharge, adresse: string) => charge.parAdresse.get(adresse)?.acces;

  it('la video d’un chapitre reserve devient offerte, dans l’edition declaree', () => {
    const video = 'essai-double-vol-1/en/media/video/ch02/fig-c.mp4';
    expect(acces(avant, video)).toBe('reserve');
    expect(acces(apres, video)).toBe('offert');
    expect(decider(apres, video)).toMatchObject({ statut: 200 });
  });

  it('seules ces videos changent : pages, narration, autre langue et autre volume restent tels quels', () => {
    const changees = avant.index.entrees
      .filter((e) => acces(apres, e.adresse) !== e.acces)
      .map((e) => e.adresse);
    expect(changees.length).toBeGreaterThan(0);
    for (const adresse of changees) expect(adresse).toMatch(/^essai-double-vol-1\/en\/media\/video\//);

    expect(acces(apres, 'essai-double-vol-1/en/media/narration/ch02/fig-c.txt')).toBe('reserve');
    expect(apres.index.fiches.find((f) => f.slug === 'the-double-book-1')!.chapitres.map((c) => c.offert)).toEqual(
      avant.index.fiches.find((f) => f.slug === 'the-double-book-1')!.chapitres.map((c) => c.offert),
    );
    expect(apres.index.entrees.length).toBe(avant.index.entrees.length);
  });

  it('regle 4.7 — appelee depuis le dossier des chapitres, comme l’imprime un QR, elle mene a la video offerte', () => {
    const decision = decider(apres, 'essai-double-vol-1/en/chapters/media/video/ch02/fig-c.mp4');
    expect(decision).toEqual({ statut: 308, vers: 'essai-double-vol-1/en/media/video/ch02/fig-c.mp4' });
  });
});
