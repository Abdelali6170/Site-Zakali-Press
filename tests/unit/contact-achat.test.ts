/**
 * tests/unit/contact-achat.test.ts
 * Zakali Press — « Pour acheter ce volume, ecrivez-nous » (palier 1).
 *
 * Le lien dit a l'editeur quel volume, dans quelle langue : c'est ce qu'il
 * faut pour accorder la commande. Il ne cree rien et n'ouvre rien.
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import ContactDAchat, { lienDAchat } from '@/composants/ContactDAchat';
import { COURRIEL_DE_CONTACT } from '@/contenu/editorial';
import { CODES } from '@/i18n/langues';

describe('le contact d’achat', () => {
  it('l’adresse vient du contenu editorial, et d’un seul endroit', () => {
    expect(COURRIEL_DE_CONTACT).toBe('zakalipress@gmail.com');
  });

  it('l’objet porte le volume et la langue de son edition, dans la langue de la page', () => {
    const lien = new URL(lienDAchat('en', 'Biology — Volume I', 'en'));
    expect(lien.protocol).toBe('mailto:');
    expect(lien.pathname).toBe(COURRIEL_DE_CONTACT);
    expect(lien.searchParams.get('subject')).toBe('Purchase — Biology — Volume I (English)');
    expect(lien.searchParams.get('body')).toMatch(/account: \n$/);
    expect(new URL(lienDAchat('fr', 'Biologie — Volume I', 'fr')).searchParams.get('subject')).toBe(
      'Achat — Biologie — Volume I (Français)',
    );
  });

  it('se rend dans chaque langue, sans clef brute, et l’objet est echappe dans l’adresse', () => {
    for (const langue of CODES) {
      const html = renderToStaticMarkup(createElement(ContactDAchat, { langue, titre: 'A & B', langueDeLEdition: langue }));
      expect(html).toContain(`>${COURRIEL_DE_CONTACT}</a>`);
      expect(html).not.toMatch(/achat\.(ecrire|objet|corps)/);
      expect(html).toContain('A%20%26%20B');
    }
  });
});
