/**
 * src/app/[langue]/connexion/page.tsx
 * Zakali Press — se connecter : `/fr/connexion`, `/en/login`, `/es/acceso`.
 *
 * Page privee : `private, no-store` et `noindex`, poses par le proxy. Elle ne
 * lit aucun cookie et ne touche pas la base (regle 9.1) : c'est la route du
 * formulaire qui le fait.
 */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import FormulaireDeCompte from '@/composants/FormulaireDeCompte';
import { ERREURS_DE_CONNEXION, erreurParmi, retourSur } from '@/comptes/adresses';
import { estLangue } from '@/i18n/langues';
import { traduire } from '@/i18n/traduire';

type Proprietes = {
  params: Promise<{ langue: string }>;
  searchParams: Promise<{ erreur?: string | string[]; retour?: string | string[] }>;
};

export async function generateMetadata({ params }: Proprietes): Promise<Metadata> {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  return { title: `${traduire(langue, 'compte.connexionTitre')} — Zakali Press`, robots: { index: false, follow: false } };
}

export default async function Connexion({ params, searchParams }: Proprietes) {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  const requete = await searchParams;
  return (
    <FormulaireDeCompte
      langue={langue}
      sorte="connexion"
      erreur={erreurParmi(ERREURS_DE_CONNEXION, requete.erreur)}
      retour={retourSur(requete.retour)}
    />
  );
}
