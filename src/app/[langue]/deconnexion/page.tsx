/**
 * src/app/[langue]/deconnexion/page.tsx
 * Zakali Press — `/fr/deconnexion`, `/en/logout`, `/es/cierre-sesion`.
 *
 * Regle 9.3 — la deconnexion est une action, pas un lien. Cette adresse, en
 * GET, ne deconnecte donc personne : elle demande confirmation, et le bouton
 * envoie le POST. Un lien ou une image qui la viserait n'obtient que cette
 * page.
 */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ACTIONS_DE_COMPTE } from '@/comptes/adresses';
import { estLangue } from '@/i18n/langues';
import { chemin } from '@/i18n/segments';
import { traducteur, traduire } from '@/i18n/traduire';

type Proprietes = { params: Promise<{ langue: string }> };

/** Rendue a la demande, comme les autres pages de compte : rien ne la garde (regle 5.7). */
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Proprietes): Promise<Metadata> {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  return { title: `${traduire(langue, 'compte.deconnexionTitre')} — Zakali Press`, robots: { index: false, follow: false } };
}

export default async function Deconnexion({ params }: Proprietes) {
  const { langue } = await params;
  if (!estLangue(langue)) notFound();
  const t = traducteur(langue);

  return (
    <section className="enveloppe compte-page">
      <h1>{t('compte.deconnexionTitre')}</h1>
      <p className="compte-intro">{t('compte.deconnexionQuestion')}</p>
      <form className="formulaire formulaire-en-ligne" method="post" action={ACTIONS_DE_COMPTE.deconnexion}>
        <input type="hidden" name="langue" value={langue} />
        <button className="bouton bouton-principal" type="submit">
          {t('nav.deconnexion')}
        </button>
        <a className="bouton bouton-discret" href={chemin(langue, 'compte')}>
          {t('compte.deconnexionAnnuler')}
        </a>
      </form>
    </section>
  );
}
