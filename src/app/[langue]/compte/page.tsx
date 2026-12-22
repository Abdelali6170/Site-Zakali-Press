/**
 * src/app/[langue]/compte/page.tsx
 * Zakali Press — l'espace personnel : `/fr/compte`, `/en/account`,
 * `/es/cuenta`.
 *
 * Regle 9.1 — sans cookie de session, renvoi a la connexion, sans toucher ni
 * le secret ni la base. Avec, le compte est relu en base (regle 5.5).
 *
 * Regle 9.4 — la liste est celle que la porte sert : `espaceDuLecteur` passe
 * par `editionsLisibles`.
 */

import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import EspacePersonnel from '@/composants/EspacePersonnel';
import { registreMySQL } from '@/comptes/comptes';
import { espaceDuLecteur } from '@/comptes/espace';
import { lecteurDeLaPage } from '@/comptes/lecteur-de-la-page';
import { indexDuSite } from '@/index/charge';
import { estLangue } from '@/i18n/langues';
import { chemin } from '@/i18n/segments';
import { traduire } from '@/i18n/traduire';

type Proprietes = { params: Promise<{ langue: string }> };

export async function generateMetadata({ params }: Proprietes): Promise<Metadata> {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  return { title: `${traduire(langue, 'compte.titre')} — Zakali Press`, robots: { index: false, follow: false } };
}

export default async function Compte({ params }: Proprietes) {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();

  const lecteur = await lecteurDeLaPage();
  if (!lecteur) redirect(chemin(langue, 'connexion', { requete: { retour: chemin(langue, 'compte') } }));

  return <EspacePersonnel langue={langue} espace={await espaceDuLecteur(indexDuSite(), registreMySQL, lecteur)} />;
}
