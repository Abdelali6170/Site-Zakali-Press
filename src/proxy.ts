/**
 * src/proxy.ts
 * Zakali Press — la porte d'entree des adresses.
 *
 * Trois choses, plus les en-tetes des pages de compte :
 *
 *   1. une arrivee sans prefixe de langue est redirigee UNE FOIS vers la
 *      meilleure langue, en conservant le chemin demande ;
 *   2. un segment traduit est reecrit vers la clef interne de sa page —
 *      /es/catalogo devient /es/catalogue, que le routeur de Next sait servir ;
 *   3. un segment qui n'appartient PAS a cette langue ne designe rien, et
 *      obtient un 404 franc.
 *
 * Le troisieme point est la raison d'etre de ce fichier. Sans lui,
 * /es/catalogue servirait la page espagnole sous une adresse francaise :
 * le routeur de Next trouverait le dossier `catalogue` et ne verrait pas le
 * probleme. C'est ici, et seulement ici, que le 404 est prononce.
 *
 * `/contenu/…` ne passe pas par ce proxy : ces adresses portent deja leur
 * langue a l'interieur, et une page de chapitre appelle ses images en relatif —
 * un prefixe les casserait.
 *
 * Next 16 appelle « proxy » ce qu'il appelait « middleware », et ne garde
 * l'ancien nom que deprecie. Le proxy tourne sur Node, comme le reste du site.
 */

import { NextResponse, type NextRequest } from 'next/server';

import { estLangue, negocier, type Langue } from '@/i18n/langues';
import { PAGES_PRIVEES } from '@/comptes/adresses';
import { pageDepuisSegment } from '@/i18n/segments';

const COOKIE_LANGUE = 'zk.langue';

/** Le segment survit aux deux decodages que Next lui fera subir. */
function seDecodeProprement(segment: string): boolean {
  try {
    decodeURIComponent(decodeURIComponent(segment));
    return true;
  } catch {
    return false;
  }
}

export function proxy(requete: NextRequest) {
  const { pathname, search } = requete.nextUrl;
  const morceaux = pathname.split('/').filter(Boolean);
  const [premier, deuxieme, ...reste] = morceaux;

  // ── 1. Arrivee sans prefixe de langue ─────────────────────────────────────
  // Seuls GET et HEAD sont rediriges : un POST egare n'a pas a etre rejoue
  // ailleurs.
  if (!estLangue(premier)) {
    if (requete.method !== 'GET' && requete.method !== 'HEAD') {
      return NextResponse.next();
    }
    const choisie = negocier({
      cookie: requete.cookies.get(COOKIE_LANGUE)?.value,
      accepteLangues: requete.headers.get('accept-language'),
    });
    const cible = new URL(`/${choisie}${pathname === '/' ? '' : pathname}${search}`, requete.url);
    return NextResponse.redirect(cible);
  }

  const langue = premier as Langue;

  // ── 2. L'accueil de la langue ─────────────────────────────────────────────
  if (!deuxieme) return NextResponse.next();

  // ── 3. Le segment appartient-il a CETTE langue ? ──────────────────────────
  const page = pageDepuisSegment(langue, deuxieme);
  // Un identifiant qui ne se decode pas proprement ne designe rien non plus.
  // Next decode les parametres de route une seconde fois, et `100%25` ou
  // `%E9t%E9` le font echouer en 500 (« failed to decode param ») avant que la
  // page ait pu repondre 404.
  if (!page || !reste.every(seDecodeProprement)) {
    // Aucune page ne porte ce mot dans cette langue. On reecrit vers une
    // adresse sans route : Next rend alors sa page « introuvable ».
    return NextResponse.rewrite(new URL(`/${langue}/_introuvable`, requete.url));
  }

  // ── 4. Reecriture vers la clef interne ────────────────────────────────────
  //
  // La barre de navigation a besoin de savoir quelle page est courante, pour
  // marquer le lien actif et pour que le selecteur de langue mene a la MEME
  // page traduite (regle 7.4). Elle ne l'apprend PAS d'ici : un en-tete pose
  // par le proxy forcerait l'enveloppe a se rendre a chaque requete, et
  // ferait perdre la generation statique de toutes les pages. Elle lit le
  // chemin cote navigateur, ou l'adresse est celle que le visiteur voit —
  // /es/catalogo, et non la clef interne.
  const interne = ['', langue, page, ...reste].join('/');
  const reponse =
    interne === pathname ? NextResponse.next() : NextResponse.rewrite(new URL(interne + search, requete.url));

  // ── 5. Les pages de compte sont privees ───────────────────────────────────
  // Ni un cache partage — le CDN de Hostinger est devant le site — ni un
  // moteur ne doivent les garder, que l'indexation soit ouverte ou non.
  if (PAGES_PRIVEES.has(page)) {
    reponse.headers.set('Cache-Control', 'private, no-store');
    reponse.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return reponse;
}

export const config = {
  matcher: [
    // Tout, sauf : les fichiers de Next, la porte du contenu des ouvrages,
    // les routes serveur, et les fichiers servis tels quels.
    '/((?!_next/|contenu/|api/|favicon\\.ico|robots\\.txt|sitemap\\.xml|images/).*)',
  ],
};
