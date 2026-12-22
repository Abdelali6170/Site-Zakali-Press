/**
 * src/composants/FormulaireDeCompte.tsx
 * Zakali Press — le formulaire de connexion, ou d'inscription.
 *
 * Un vrai formulaire HTML, envoye en POST a sa route (`ACTIONS_DE_COMPTE`) :
 * il marche sans JavaScript. La langue voyage dans un champ cache, le retour
 * aussi — deja verifie par la page, et reverifie par la route.
 *
 * Le message d'erreur vient d'un code de l'adresse, jamais d'un texte : rien
 * de ce que la requete porte ne s'affiche tel quel.
 */

import { ACTIONS_DE_COMPTE, LONGUEUR_MAXIMALE } from '@/comptes/adresses';
import { LONGUEUR_MINIMALE } from '@/comptes/mot-de-passe';
import type { Langue } from '@/i18n/langues';
import { chemin } from '@/i18n/segments';
import { traducteur, type Clef } from '@/i18n/traduire';

type Proprietes = {
  langue: Langue;
  sorte: 'connexion' | 'inscription';
  /** Un code d'erreur deja reconnu, ou `null`. */
  erreur: string | null;
  /** Un chemin interne deja verifie, ou `null`. */
  retour: string | null;
};

export default function FormulaireDeCompte({ langue, sorte, erreur, retour }: Proprietes) {
  const t = traducteur(langue);
  const inscription = sorte === 'inscription';
  const autre = inscription ? 'connexion' : 'inscription';
  const longueurs = { n: erreur === 'mot-de-passe-long' ? LONGUEUR_MAXIMALE : LONGUEUR_MINIMALE };

  return (
    <section className="enveloppe compte-page">
      <h1>{t(inscription ? 'compte.inscriptionTitre' : 'compte.connexionTitre')}</h1>
      {inscription && <p className="compte-intro">{t('compte.inscriptionIntro')}</p>}

      {erreur && (
        <p className="compte-erreur" role="alert">
          {t(`erreur.${erreur}` as Clef, longueurs)}
        </p>
      )}

      <form className="formulaire" method="post" action={ACTIONS_DE_COMPTE[sorte]}>
        <input type="hidden" name="langue" value={langue} />
        {retour && <input type="hidden" name="retour" value={retour} />}

        <label className="champ">
          <span>{t('compte.courriel')}</span>
          <input type="email" name="courriel" autoComplete="email" required maxLength={254} />
        </label>

        <label className="champ">
          <span>{t('compte.motDePasse')}</span>
          <input
            type="password"
            name="mot_de_passe"
            autoComplete={inscription ? 'new-password' : 'current-password'}
            required
            minLength={inscription ? LONGUEUR_MINIMALE : undefined}
            maxLength={LONGUEUR_MAXIMALE}
          />
          {inscription && <small className="champ-aide">{t('compte.motDePasseAide', { n: LONGUEUR_MINIMALE })}</small>}
        </label>

        <button className="bouton bouton-principal" type="submit">
          {t(inscription ? 'compte.creer' : 'compte.seConnecter')}
        </button>
      </form>

      <p className="compte-autre">
        {t(inscription ? 'compte.dejaUnCompte' : 'compte.pasDeCompte')}{' '}
        <a href={chemin(langue, autre, { requete: { retour: retour ?? undefined } })}>
          {t(inscription ? 'compte.seConnecter' : 'compte.creer')}
        </a>
      </p>
    </section>
  );
}
