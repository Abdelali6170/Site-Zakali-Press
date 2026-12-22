/**
 * src/composants/ContactDAchat.tsx
 * Zakali Press — « Pour acheter ce volume, ecrivez-nous » (palier 1).
 *
 * Tant que l'achat se fait a la main, la fiche dit a qui ecrire. Le lien
 * `mailto` pre-remplit l'objet — le volume et sa langue — et laisse au
 * lecteur la ligne de l'adresse de son compte : c'est ce qu'il faut a
 * l'editeur pour lancer `npm run commande -- --accorder`.
 *
 * Ce lien ne cree rien et n'ouvre rien (regle 5.3).
 */

import { COURRIEL_DE_CONTACT } from '@/contenu/editorial';
import { langue as decrire, type Langue } from '@/i18n/langues';
import { traducteur } from '@/i18n/traduire';

type Proprietes = {
  /** La langue de la page. */
  langue: Langue;
  /** Le volume, et la langue de SON edition. */
  titre: string;
  langueDeLEdition: Langue;
};

export function lienDAchat(langue: Langue, titre: string, langueDeLEdition: Langue): string {
  const t = traducteur(langue);
  const objet = t('achat.objet', { titre, langue: decrire(langueDeLEdition).libelle });
  return `mailto:${COURRIEL_DE_CONTACT}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(t('achat.corps'))}`;
}

export default function ContactDAchat({ langue, titre, langueDeLEdition }: Proprietes) {
  const t = traducteur(langue);
  return (
    <p className="contact-achat">
      {t('achat.ecrire')} <a href={lienDAchat(langue, titre, langueDeLEdition)}>{COURRIEL_DE_CONTACT}</a>
    </p>
  );
}
