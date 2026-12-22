/**
 * src/composants/EspacePersonnel.tsx
 * Zakali Press — ce que l'espace personnel montre.
 *
 * Regle 9.4 — chaque edition lisible mene a la liseuse dans SA langue, qui
 * n'est pas forcement celle de la page sous la portee `work`.
 *
 * Regle 5.1 — une commande en attente est montree, sans lien de lecture.
 *
 * La page montre, elle n'accorde pas (regle 5.3) : chaque fichier repasse par
 * la porte.
 */

import { ACTIONS_DE_COMPTE } from '@/comptes/adresses';
import type { EspaceDuLecteur } from '@/comptes/espace';
import { langue as decrire, type Langue } from '@/i18n/langues';
import { chemin, cheminDeLecture } from '@/i18n/segments';
import { traducteur } from '@/i18n/traduire';

export default function EspacePersonnel({ langue, espace }: { langue: Langue; espace: EspaceDuLecteur }) {
  const t = traducteur(langue);

  return (
    <section className="enveloppe espace">
      <header className="espace-tete">
        <h1>{t('compte.titre')}</h1>
        <p className="compte-intro">{t('compte.connecte', { courriel: espace.courriel })}</p>
        {espace.administrateur && (
          <p className="espace-admin">
            <span className="etiquette etiquette-offerte">{t('compte.administrateur')}</span>{' '}
            {t('compte.administrateurNote')}
          </p>
        )}
      </header>

      <h2>{t('compte.lisibles')}</h2>
      {espace.lisibles.length === 0 ? (
        <p className="catalogue-vide">{t('compte.aucun')}</p>
      ) : (
        <ul className="espace-liste">
          {espace.lisibles.map((fiche) => (
            <li
              className="espace-edition"
              key={`${fiche.clefDOeuvre}/${fiche.langue}`}
              data-edition={`${fiche.clefDOeuvre}/${fiche.langue}`}
            >
              <div>
                <p className="espace-titre" lang={decrire(fiche.langue).htmlLang}>
                  {fiche.titre}
                </p>
                <p className="espace-mention">{decrire(fiche.langue).libelle}</p>
              </div>
              <div className="espace-actions">
                <a className="bouton bouton-principal" href={cheminDeLecture(fiche.langue, fiche.slug)}>
                  {t('compte.lire')}
                </a>
                <a className="bouton bouton-discret" href={chemin(fiche.langue, 'catalogue', { slug: fiche.slug })}>
                  {t('compte.fiche')}
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}

      {espace.enAttente.length > 0 && (
        <>
          <h2>{t('compte.enAttente')}</h2>
          <p className="compte-intro">{t('compte.enAttenteNote')}</p>
          <ul className="espace-liste">
            {espace.enAttente.map(({ achat, fiche }) => (
              <li
                className="espace-edition est-en-attente"
                key={`${achat.clefDOeuvre}/${achat.langue}`}
                data-edition={`${achat.clefDOeuvre}/${achat.langue}`}
              >
                <div>
                  <p className="espace-titre">
                    {fiche?.titre ?? t('compte.editionInconnue', { clef: achat.clefDOeuvre, langue: achat.langue })}
                  </p>
                  <p className="espace-mention">{fiche ? decrire(fiche.langue).libelle : achat.langue}</p>
                </div>
                {/* Aucun lien de lecture : une commande en attente n'ouvre rien. */}
                <span className="etiquette">{t('compte.enAttenteBadge')}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <form className="formulaire formulaire-en-ligne espace-sortie" method="post" action={ACTIONS_DE_COMPTE.deconnexion}>
        <input type="hidden" name="langue" value={langue} />
        <button className="bouton bouton-discret" type="submit">
          {t('nav.deconnexion')}
        </button>
      </form>
    </section>
  );
}
