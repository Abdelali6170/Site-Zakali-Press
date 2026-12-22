/**
 * src/app/[langue]/inscription/page.tsx
 * Zakali Press — creer un compte : `/fr/inscription`, `/en/register`,
 * `/es/registro`.
 *
 * Page privee, comme la connexion, et pour les memes raisons. Un compte ne
 * donne rien par lui-meme (regle 5.1) : seule une commande validee ouvre un
 * volume.
 */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import FormulaireDeCompte from '@/composants/FormulaireDeCompte';
import { ERREURS_D_INSCRIPTION, erreurParmi, retourSur } from '@/comptes/adresses';
import { estLangue } from '@/i18n/langues';
import { traduire } from '@/i18n/traduire';

type Proprietes = {
  params: Promise<{ langue: string }>;
  searchParams: Promise<{ erreur?: string | string[]; retour?: string | string[] }>;
};

export async function generateMetadata({ params }: Proprietes): Promise<Metadata> {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  return { title: `${traduire(langue, 'compte.inscriptionTitre')} — Zakali Press`, robots: { index: false, follow: false } };
}

export default async function Inscription({ params, searchParams }: Proprietes) {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  const requete = await searchParams;
  return (
    <FormulaireDeCompte
      langue={langue}
      sorte="inscription"
      erreur={erreurParmi(ERREURS_D_INSCRIPTION, requete.erreur)}
      retour={retourSur(requete.retour)}
    />
  );
}
