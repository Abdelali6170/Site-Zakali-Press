/**
 * src/comptes/formulaires.ts
 * Zakali Press — ce que recoivent les formulaires de compte : inscription,
 * connexion, deconnexion.
 *
 * Trois routes POST sous `/api/compte/…`, et non des Server Actions : le
 * controle d'origine de Next compare `Origin` a l'en-tete `Host`, et derriere
 * le proxy de Hostinger l'application se voit a `https://0.0.0.0:3000`. Le
 * controle est donc ecrit ici, contre ce que le navigateur seul peut dire
 * (`Sec-Fetch-Site`) ou contre l'adresse declaree du site (`Origin`).
 *
 * Les traitements recoivent le registre et le compteur : la route branche la
 * base, les tests un tableau. Chaque reponse est un 303 a l'adresse RELATIVE
 * (voir CLAUDE.md) : le formulaire marche sans JavaScript.
 *
 *   - regle 9.2 — une adresse inconnue et un mauvais mot de passe recoivent
 *     le meme message ;
 *   - regle 9.3 — la deconnexion n'existe qu'en POST : ni un lien ni une
 *     image ne la declenchent, et une autre origine est refusee.
 */

import { connecter, inscrire, normaliserCourriel, registreMySQL, type Registre } from '@/comptes/comptes';
import { DUREE_DE_SESSION, NOM_DU_COOKIE, ouvrirUneSession, secretDeSession } from '@/comptes/session';
import { compteurDeTentatives, type CompteurDeTentatives } from '@/comptes/tentatives';
import { CODES, estLangue, LANGUE_PAR_DEFAUT, type Langue } from '@/i18n/langues';
import { chemin } from '@/i18n/segments';

/**
 * Un indicateur NON SECRET, pose a cote du cookie de session et lisible par
 * la page : l'en-tete du site s'en sert pour montrer « Mon espace » sans que
 * les pages pre-rendues aient a lire un cookie. Il n'accorde rien (regle 5.3) :
 * faux ou perime, il mene a l'espace personnel, qui renvoie a la connexion.
 */
export const NOM_DE_L_INDICATEUR = 'zakali_connecte';

/** Les reponses des formulaires ne se gardent nulle part. */
const PRIVE = 'private, no-store';

/** Au-dela, un mot de passe n'est pas un mot de passe : il ne coutera pas un scrypt. */
export const LONGUEUR_MAXIMALE = 200;

export type ErreurDeConnexion = 'identifiants' | 'trop-de-tentatives' | 'indisponible';
export type ErreurDInscription =
  | 'courriel-invalide'
  | 'mot-de-passe-court'
  | 'mot-de-passe-long'
  | 'courriel-pris'
  | 'indisponible';

// ─────────────────────────────────────────────────────────────────────────────
//  Les garde-fous
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Le formulaire vient-il de ce site ?
 *
 * `Sec-Fetch-Site` est pose par le navigateur, et aucune page ne peut le
 * forger : `same-origin` suffit, toute autre valeur refuse — `same-site`
 * compris, le site de fichiers etant un sous-domaine. Sans lui (navigateur
 * ancien), `Origin` doit etre exactement l'adresse declaree du site.
 */
export function origineAdmise(requete: Request, siteUrl = process.env.NEXT_PUBLIC_SITE_URL): boolean {
  const site = requete.headers.get('sec-fetch-site');
  if (site === 'same-origin') return true;
  if (site) return false;
  const origine = requete.headers.get('origin');
  if (!origine || !siteUrl) return false;
  try {
    return new URL(siteUrl).origin === origine;
  } catch {
    return false;
  }
}

/**
 * Ou revenir apres la connexion : un chemin INTERNE, prefixe d'une langue du
 * site, ou rien. Aucune adresse d'un autre site, aucun `//hote`, aucune barre
 * inverse : un lien de connexion ne doit pas devenir une porte de sortie.
 */
export function retourSur(saisi: unknown): string | null {
  if (typeof saisi !== 'string' || saisi.length > 500) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(saisi) || saisi.includes('//')) return null;
  const langues = CODES.join('|');
  return new RegExp(`^/(?:${langues})(?:[/?#]|$)`).test(saisi) ? saisi : null;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Les cookies
// ─────────────────────────────────────────────────────────────────────────────

function attributs(production: boolean, duree: number): string {
  return `; Path=/; Max-Age=${duree}; SameSite=Lax${production ? '; Secure' : ''}`;
}

/** Les deux `Set-Cookie` d'une session ouverte : la session, HttpOnly, et l'indicateur. */
export function cookiesDeSession(valeur: string, production: boolean): string[] {
  return [
    `${NOM_DU_COOKIE}=${valeur}${attributs(production, DUREE_DE_SESSION)}; HttpOnly`,
    `${NOM_DE_L_INDICATEUR}=1${attributs(production, DUREE_DE_SESSION)}`,
  ];
}

/** Les deux `Set-Cookie` qui les effacent. */
export function cookiesEffaces(production: boolean): string[] {
  return [
    `${NOM_DU_COOKIE}=${attributs(production, 0)}; HttpOnly`,
    `${NOM_DE_L_INDICATEUR}=${attributs(production, 0)}`,
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
//  Les traitements
// ─────────────────────────────────────────────────────────────────────────────

export type Contexte = {
  registre: Registre;
  /** Lu a la demande : son absence est une faute du serveur, pas un refus. */
  secret: () => string;
  compteur: CompteurDeTentatives;
  production: boolean;
};

/** Le contexte en ligne : la base, `SESSION_SECRET`, un compteur par processus. */
let contexte: Contexte | null = null;
export function contexteDuSite(): Contexte {
  contexte ??= {
    registre: registreMySQL,
    secret: secretDeSession,
    compteur: compteurDeTentatives(),
    production: process.env.NODE_ENV === 'production',
  };
  return contexte;
}

/** Un renvoi 303, a une adresse RELATIVE, jamais composee sur `requete.url`. */
function renvoyer(vers: string, cookies: string[] = []): Response {
  const entetes = new Headers({ Location: vers, 'Cache-Control': PRIVE });
  for (const cookie of cookies) entetes.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers: entetes });
}

function refuserLOrigine(): Response {
  return new Response('Formulaire refusé : il ne vient pas de ce site.', {
    status: 403,
    headers: { 'Cache-Control': PRIVE },
  });
}

type Saisie = { langue: Langue; courriel: string; motDePasse: string; retour: string | null };

async function lireLaSaisie(requete: Request): Promise<Saisie | null> {
  let donnees: FormData;
  try {
    donnees = await requete.formData();
  } catch {
    return null;
  }
  const texte = (nom: string) => {
    const valeur = donnees.get(nom);
    return typeof valeur === 'string' ? valeur : '';
  };
  const langue = texte('langue');
  return {
    langue: estLangue(langue) ? langue : LANGUE_PAR_DEFAUT,
    courriel: texte('courriel'),
    motDePasse: texte('mot_de_passe'),
    retour: retourSur(texte('retour')),
  };
}

const formulaireIllisible = () =>
  new Response('Formulaire illisible.', { status: 400, headers: { 'Cache-Control': PRIVE } });

export async function traiterConnexion(requete: Request, ctx: Contexte): Promise<Response> {
  if (!origineAdmise(requete)) return refuserLOrigine();
  const saisie = await lireLaSaisie(requete);
  if (!saisie) return formulaireIllisible();
  const { langue, courriel, motDePasse, retour } = saisie;

  const erreur = (code: ErreurDeConnexion) =>
    renvoyer(chemin(langue, 'connexion', { requete: { erreur: code, retour: retour ?? undefined } }));

  const clef = normaliserCourriel(courriel);
  if (ctx.compteur.bloque(clef)) return erreur('trop-de-tentatives');
  if (!clef || !motDePasse || [...motDePasse].length > LONGUEUR_MAXIMALE) {
    ctx.compteur.echec(clef);
    return erreur('identifiants');
  }

  let compte: number | null;
  let secret: string;
  try {
    secret = ctx.secret();
    compte = await connecter(ctx.registre, courriel, motDePasse);
  } catch (faute) {
    console.error('[compte] connexion impossible :', faute);
    return erreur('indisponible');
  }

  if (compte === null) {
    ctx.compteur.echec(clef);
    return erreur('identifiants');
  }
  ctx.compteur.reussite(clef);
  return renvoyer(retour ?? chemin(langue, 'compte'), cookiesDeSession(ouvrirUneSession(secret, compte), ctx.production));
}

export async function traiterInscription(requete: Request, ctx: Contexte): Promise<Response> {
  if (!origineAdmise(requete)) return refuserLOrigine();
  const saisie = await lireLaSaisie(requete);
  if (!saisie) return formulaireIllisible();
  const { langue, courriel, motDePasse, retour } = saisie;

  const erreur = (code: ErreurDInscription) =>
    renvoyer(chemin(langue, 'inscription', { requete: { erreur: code, retour: retour ?? undefined } }));

  if ([...motDePasse].length > LONGUEUR_MAXIMALE) return erreur('mot-de-passe-long');

  let secret: string;
  let resultat: Awaited<ReturnType<typeof inscrire>>;
  try {
    secret = ctx.secret();
    resultat = await inscrire(ctx.registre, courriel, motDePasse);
  } catch (faute) {
    console.error('[compte] inscription impossible :', faute);
    return erreur('indisponible');
  }
  if (!resultat.ok) return erreur(resultat.raison);

  // Le compte est cree : la session s'ouvre aussitot.
  return renvoyer(
    retour ?? chemin(langue, 'compte'),
    cookiesDeSession(ouvrirUneSession(secret, resultat.compte), ctx.production),
  );
}

/**
 * Regle 9.3 — la deconnexion : un POST de ce site, et rien d'autre. Elle ne
 * touche ni la base ni le secret : effacer deux cookies suffit.
 */
export async function traiterDeconnexion(requete: Request, ctx: Pick<Contexte, 'production'>): Promise<Response> {
  if (!origineAdmise(requete)) return refuserLOrigine();
  const saisie = await lireLaSaisie(requete);
  const langue = saisie?.langue ?? LANGUE_PAR_DEFAUT;
  return renvoyer(chemin(langue, 'accueil'), cookiesEffaces(ctx.production));
}
