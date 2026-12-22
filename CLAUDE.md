# CLAUDE.md — Zakali Press

Mémoire projet chargée automatiquement. Lire avant toute action.

## Ce qu'est ce site

Une plateforme d'édition qui publie **plusieurs ouvrages**, et dont le catalogue
**se peuple au fil des parutions**. Le nombre n'est pas fixé et ne le sera pas.

Les ouvrages **ne viennent pas d'une seule source**. Biology 2e vient d'OpenStax ;
le livre sur Claude Code n'en vient pas — il ne porte aucun de ses marqueurs.
D'autres origines suivront, avec d'autres chaînes de fabrication.

**Le site n'a donc à connaître aucune origine.** Il connaît le quai, dont la
forme est fixe, et le manifeste de chaque ouvrage.

> **Le critère qui tranche toute décision de structure : ajouter un ouvrage doit
> être écrire un manifeste et poser les fichiers sur le quai. Aucune ligne de
> code à toucher.**

## Trois endroits, une frontière

| | | Le site y touche |
|---|---|---|
| **L'atelier** | la machine de production, où les ouvrages se fabriquent | **jamais** |
| **Le quai** | `LIVRES_DIR` — les ouvrages finis que l'atelier y dépose | lecture seule |
| **La boutique** | ce dépôt | — |

**Aucun fichier de ce dépôt ne porte un chemin de la machine de production, et
aucune commande n'y entre.** Qui remplit le quai ne regarde pas le site.

Le quai a une **forme fixe**, la même pour tous les ouvrages — d'où l'absence de
gabarits de chemin dans les manifestes. Les arborescences de production divergent
d'un ouvrage à l'autre et ne se résorberont pas, d'autant moins que les sources
sont multiples : le site en fixe une, et la vérifie.

## L'ancien projet est une archive, pas un déchet

Ce dépôt succède à `c:\OpenStax\Zakali_Edition`. Ce projet a été mené à bien —
il tourne, il est testé — mais il était parti d'un mauvais modèle : écrit comme
« le site de Biology », puis rattrapé morceau par morceau à chaque besoin
nouveau.

**C'est là que les leçons ont été payées.** On les garde ; c'est le code qu'on
ne reprend pas.

| | |
|---|---|
| **L'archive** | l'ancien dépôt — la trace, et la preuve. On la consulte pour comprendre *pourquoi* une règle existe |
| **La distillation** | **[`docs/REGLES.md`](docs/REGLES.md)** — les 53 règles, chacune avec sa raison et le test qui la fige. **À lire avant d'écrire.** Un test cite sa règle par son numéro |
| **Le résultat** | ce dépôt |

Donc : **ne jamais recopier de code de l'ancien projet** — mais ne jamais le
traiter comme sans valeur non plus. Une question sur le *pourquoi* d'une règle a
souvent sa réponse là-bas, écrite sur place.

## Décisions arrêtées

| | |
|---|---|
| Cadriciel | **Next.js** — l'éditeur le pratique déjà sur deux autres sites |
| Déploiement | **GitHub → Hostinger Web App**, push sur `main`, **sans SSH** |
| Serveur | **jetable** : reconstruit à chaque déploiement, rien de ce qu'il écrit ne survit |
| Base | **MySQL** (choisi le 11 novembre 2026, à la place de Neon) — deux tables : comptes et commandes, créées par `npm run base -- --creer`. Sur le poste : un MariaDB portable dans `C:\OpenStax\BaseLocale\`, sur `127.0.0.1:3307`, lancé à la demande |
| Sessions | **cookie signé** — un visiteur anonyme ne touche jamais la base |
| Contenu éditorial | **dans les fichiers du dépôt**, lu au démarrage. Pas d'administration du contenu |
| Ouvrages | **un manifeste par ouvrage** ; le catalogue vient de l'index. **Il n'y a pas de table des ouvrages** |
| Fichiers d'ouvrage | un **site de fichiers** PHP/HTML sur la même offre Hostinger (Cloud Startup), au disque permanent — **pas de stockage objet**. Voir [`fichiers/LISEZMOI.md`](fichiers/LISEZMOI.md) |
| Langue du code | **français** — identifiants, commentaires, noms de fichiers |
| Interface | **l'identité du site archivé est reprise, la mise en page est revue** |

## L'interface

**L'identité est reprise telle quelle** — bordeaux `#4A0404`, or `#C5A059`,
papier et sable, Playfair Display pour les titres et Inter pour le labeur. Elle
avait été travaillée et validée : ce n'était pas elle le problème. Elle est posée
dans `globals.css`, **avant la première page**, pour qu'aucune page n'invente sa
propre couleur.

**La mise en page, elle, est revue** — parce qu'un catalogue à plusieurs ouvrages
ne se présente pas comme un catalogue à un seul :

- l'ancien affichait quinze fiches qui étaient cinq volumes × trois langues, et
  le filtre de langue masquait la duplication. Avec plusieurs ouvrages,
  **l'œuvre devient un niveau au-dessus de l'édition**, et le catalogue doit le
  montrer ;
- les disciplines étaient décoratives avec un seul ouvrage ; elles deviennent un
  vrai axe de navigation ;
- un ouvrage à cinq volumes et un ouvrage à volume unique ne peuvent pas
  s'afficher de la même façon.

Deux choses que le site archivé n'avait pas tranchées, et qui se décident **avec
les pages, pas avant** : un thème sombre, et une discipline responsive explicite.

Ce qui change et qu'il faut assumer : **la charte n'est plus modifiable depuis une
administration.** Changer le bordeaux est devenu un commit.

## Le piège qui casserait en silence

Une page de chapitre appelle ses images en **relatif**, et une feuille de style
ses polices. Les rediriger vers une adresse signée changerait la base d'adresse
du navigateur : images et polices partiraient droit au site de fichiers, **hors
contrôle d'accès**, et échoueraient.

> **Ce qui porte des liens est RELAYÉ par le site** — pages, feuilles, scripts,
> polices, narration, et les couvertures que lit l'optimiseur d'images. **Le
> poids est REDIRIGÉ** — images, vidéos, PDF — vers une adresse signée
> (règle 8.4).

## Ce qui ne se déclare pas, et ce qui se lit

Le manifeste porte **ce que le quai ne dit pas** : titres et descriptions,
prix, discipline, chapitres offerts, portée de la vente.

Tout le reste est **lu** : les chapitres viennent du sommaire du volume, dans son
ordre ; les figures viennent de la narration ; la licence, quand il y en a une,
vient de la préface.

Rien de tout cela n'est obligatoire. Un ouvrage sans licence amont, sans figures
commentées, sans traduction ou à volume unique est un cas **normal**, pas une
erreur.

## Garde-fous

### TOUJOURS

- Un commit atomique par tâche. `npm run typecheck`, `npm run lint`, `npm test`
  et `npm run build` verts avant de committer.
- Toute règle du domaine qu'on implémente est **figée par un test qui la cite**.
- Stager les fichiers nommément.
- Demander avant toute opération destructive.

### JAMAIS

- Ne jamais committer `.env` ni aucun secret — un dépôt privé n'est pas un coffre.
- Ne jamais versionner le quai : plusieurs gigaoctets d'ouvrages.
- Ne jamais écrire un chemin de la machine de production dans ce dépôt.
- Ne jamais composer un chemin de fichier à partir d'une requête : une adresse
  demandée est **cherchée dans l'index**, jamais concaténée.
- Ne jamais ouvrir une seconde porte vers les fichiers d'ouvrage. Il y en a une,
  elle vérifie le droit, et elle est seule.
- Ne jamais laisser une page accorder un droit : elle montre ce que le droit
  accorderait, et chaque fichier revérifie au moment d'être servi.

## Vocabulaire

Les clefs de route — `catalogue`, `lire`, `compte` — sont des **identifiants
internes** qui ressemblent au français. Ce ne sont pas les adresses françaises,
que porte la table des segments : `/es/catalogo`, `/en/read`.

## Le quai, tel qu'il est aujourd'hui

Un seul ouvrage y est posé, `biology-2e` — sa **V2**, livrée et posée le 8
novembre 2026 : cinq volumes recomposés, 42 chapitres numérotés par volume, 379
figures, trois langues, environ neuf gigaoctets. Le quai vit dans
`c:\OpenStax\Zakali_Edition\Livres` (`LIVRES_DIR`). Les quais précédents sont
conservés dans `C:\OpenStax\Sauvegardes\` : celui d'avant le 24 octobre 2026,
avec ses MP3, la V1 d'avant le 8 novembre 2026, et les PDF et extraits remplacés
le 10 novembre 2026 (ils visaient le miroir). Depuis, les liens vidéo et les QR
des PDF livrés visent `https://zakalipress.com/contenu/<clef>/<langue>/<dossier
de chapitres>/media/video/chNN/<nom>.mp4` : **ce chemin est imprimé, il ne
change plus** sans redirection et sans prévenir l'atelier.

La livraison est désormais **cumulative** : un même dossier, que l'atelier
met à jour lot par lot, chaque lot décrit par une note
`TRANSMISSION_<objet>_<date>.md` posée à côté. Les huit lots du 19 au 28
novembre 2026 (pieds de figure, préface sans section « Source », pastilles
anglaises, nombres insécables, mentions d'OpenStax retirées, marqueur
« (enrich.) », notes du ch. 7, apartés et tableaux) ont été posés le 20
décembre 2026 : 571 fichiers, trouvés par comparaison SHA-256 de toute la
livraison avec le quai ; les anciens sont dans
`Sauvegardes\biology-2e-avant-2026-12-20`. **Aucune mention d'OpenStax** sur
le site ni dans les fichiers servis (décision de l'éditeur, 21 novembre
2026) : le manifeste n'a plus de `sourceWork`, et les fiches n'ont plus de
licence, la préface ne nommant plus de source. **Le nom du dossier d'un
ouvrage EST son identifiant de manifeste** : c'est ce qui permet au manifeste de
ne porter aucun chemin.

La V2 numérote ses fichiers selon l'ancienne numérotation globale :
`chapter_NN` et les dossiers de médias `chNN` ne sont plus contigus dans un
volume, et un chapitre fondu affiche les figures d'un dossier dont le fichier de
chapitre n'existe plus. C'est la page qui dit à quel chapitre une figure
appartient (règle 3.5).

`outils/normaliser-quai.ts` amène une livraison d'atelier à cette forme. Prévu à
usage unique, il sert **à chaque livraison** tant que l'atelier livre dans sa
propre forme (PDF à plat, `html/`, `media/En`, `extraits/`) — celles du 24
octobre, du 8 et du 10 novembre 2026 y sont passées. Il sera supprimé le jour où l'atelier dépose en forme
canonique. Rien du site ne l'importe ; le relancer sur un quai rangé ne fait rien
et le dit. **Il n'écrase jamais rien** : une livraison cumulative sur un quai
déjà rangé se pose donc fichier par fichier, ceux qui diffèrent par empreinte,
selon la même correspondance de chemins — ce qui a été fait le 20 décembre.

### Après chaque livraison, dans cet ordre

```
npm run quai:normaliser -- biology-2e              # à blanc, puis --appliquer
npm run extraits -- --domaine https://zakalipress.com --appliquer
npm run index
npm run verser                                     # à blanc, puis --appliquer
```

Verser **avant** de pousser l'index : le site signe ce que dit son index, et un
fichier indexé mais pas encore versé répond 404.

### Avant chaque sortie d'un livre imprimé (Amazon KDP)

Les QR d'un livre imprimé visent les vidéos de ses figures, à une adresse
gravée qu'aucun compte ne protège (règle 4.8). **Avant** que le livre sorte :

1. déclarer la langue dans `freeFigureVideos` du volume, dans le manifeste ;
2. décoder les QR du PDF intérieur envoyé à KDP, et ajouter leurs adresses à
   `donnees/adresses-imprimees.json` — le test les suit dans l'index ;
3. `npm run index`, `npm run verser` (à blanc, puis `--appliquer`), pousser ;
4. `npm run verifier -- https://zakalipress.com` : les adresses imprimées
   doivent toutes mener à leur vidéo.

Sorti à ce jour : **le Volume I anglais** (livre de cours, 91 QR ; le livre
d'exercices n'en porte aucun). Ses vidéos sont libres depuis le 22 décembre
2026 ; jusque-là, les 84 hors du chapitre 1 répondaient 403 aux acheteurs. Les
autres livres prêts pour KDP — Volume I FR et ES, volumes II à V — ne sont pas
encore déclarés.

Les **extraits PDF** livrés gardent les liens de l'atelier (un miroir appelé à
disparaître, le disque de l'éditeur). `npm run extraits` en fabrique une copie
reliée à la liseuse du site dans `derives/` — hors dépôt, hors quai — et **seule
cette copie est servie** (règle 6.7). Un extrait non relié, ou relié avant sa
livraison, sort de l'index. Le domaine gravé, `https://zakalipress.com`, a été
choisi par l'éditeur : un lien gravé dans un PDF téléchargé ne se corrige plus.

## État

**Phase 1 — le socle.** Routage par langue avec adresses traduites, vérification
continue, premiers tests. Les pages sont provisoires.

**Phase 2 — la chaîne de l'ouvrage.** Le manifeste, chargé et refusé s'il est
douteux. La lecture du quai : chapitres depuis le sommaire, licence depuis la
préface, figures depuis la narration. L'index, avec ses niveaux d'accès, écrit
en artefact versionné dans `donnees/index.json` par `npm run index`.

> Les tests tournent contre les deux ouvrages d'essai **et contre le quai
> réel** — ces derniers s'ignorent d'eux-mêmes quand `LIVRES_DIR` n'est pas là,
> pour qu'un poste neuf ne soit pas rouge par conception.

**Phase 3 — le site public.** L'accueil (textes dans
`src/contenu/editorial/accueil.json`, chiffres et ouvrages depuis l'index), le
catalogue rangé par œuvre, la fiche d'un volume, la **liseuse**
(`/fr/lire/<slug>?chapitre=N&figure=…`) qui montre le volume dans un cadre sous
l'en-tête, la page d'un chapitre réservé, l'extrait PDF à télécharger. Les
disciplines se déduisent de l'index (`src/contenu/disciplines.ts`).

La **porte** `/contenu/<adresse>` (`src/porte/`) décide seule : offert servi,
réservé en 403, hors index en 404.

Deux défauts trouvés en route, et figés par des tests : `<link rel="next">`
offrait le chapitre 2 de chaque édition (règle 4.3) ; aucune vidéo de figure ne
se lisait, la page les cherchant sous son propre dossier (règle 4.7).

**Phase 4 — la mise en ligne. Faite le 25 octobre 2026.** La porte livre selon la
configuration : depuis le quai sur le poste (`stockage-local.ts`), depuis le
**site de fichiers** en ligne (`stockage-distant.ts`, `FICHIERS_URL` et
`FICHIERS_SECRET` ; une seule des deux arrête le démarrage). Le site de
fichiers est `fichiers/porte.php`, déployé à la main : il vérifie une signature
HMAC et sert les plages, les livres rangés hors de `public_html`.
`npm run verser` y envoie le quai par SFTP ; `npm run verifier -- <site>`
contrôle un site en ligne. L'indexation est fermée tant que `INDEXATION` ne
vaut pas `ouverte`. Le proxy de Next 16 est `src/proxy.ts`.

> Les tests de `porte.php` demandent PHP (`PHP_BIN`, ou `php` dans le PATH) ;
> sans lui, ils s'ignorent. Le contrôle continu de GitHub, lui, a PHP : ils y
> tournent à chaque pull request. Sur le poste, un PHP 8.3 portable est dans
> `C:\OpenStax\BaseLocale\php-8.3.38\` : `PHP_BIN` le désigne pour un
> `npm test` complet, à faire avant tout redépôt de `porte.php`.

**Phase 5 — les comptes. En cours.** Faits, en local : la base MySQL et ses
deux tables (`npm run base`), les comptes et la session signée, et **le droit
dans la porte** (règle 5) : le lecteur n'est cherché que pour le réservé, et
tout réservé servi part en `private, no-store`. Un cookie présent sans
`SESSION_SECRET`, ou une base injoignable, répondent 500 — jamais un faux
refus. **Les pages de compte** aussi (22 décembre 2026, en local) : connexion,
inscription, déconnexion et espace personnel, en trois langues ; les
formulaires vont à des routes POST `/api/compte/…`, qui contrôlent l'origine
elles-mêmes (règle 9.3) ; l'en-tête lit l'indicateur non secret
`zakali_connecte` ; la liseuse ouvre le réservé à qui y a droit, la porte
revérifiant chaque fichier. **Les commandes, palier 1** (23 décembre 2026) :
la fiche dit d'écrire à `zakalipress@gmail.com` (adresse dans
`src/contenu/editorial/maison.json`), et l'éditeur accorde le volume à la main :

```
npm run commande -- --lister [courriel]
npm run commande -- --accorder <courriel> <volume>   # a blanc, puis --appliquer
npm run commande -- --annuler <numero>               # a blanc, puis --appliquer
```

`<volume>` est l'identifiant de la fiche, tel que l'adresse le porte
(`biology-volume-i` est l'anglais). Le lecteur doit avoir créé son compte. La
base visée est celle de `DATABASE_URL`, affichée en tête : pour écrire dans
celle de Hostinger, la poser le temps de la commande et autoriser le poste dans
« MySQL à distance » de hPanel. Les paliers suivants sont dans `docs/REGLES.md`
(ce qui reste ouvert). Reste la mise en ligne des comptes (base MySQL
Hostinger, `DATABASE_URL` et `SESSION_SECRET` sur la Web App, versement du
réservé, contrôle du CDN) : sans elle, rien de tout cela ne sert en ligne.

**Biology 2e se vend langue par langue** (décision de l'éditeur, 21 décembre
2026) : portée `edition`, 39 € par langue. Un achat du Volume I en français
n'ouvre ni l'anglais ni l'espagnol.

### Ce qui est en ligne

| | | |
|---|---|---|
| **Le site** | `https://zakalipress.com` | Web App Hostinger (offre Cloud Startup), reliée à `main` : **pousser sur `main` déploie** |
| **Le site de fichiers** | `https://fichiers.zakalipress.com` | site PHP/HTML de la même offre ; les livres dans `livres/`, à côté de `public_html` ; `porte.php` redéposé à la main après chaque changement |
| **Le versé** | la part offerte seule | 822 fichiers (V2, 8 novembre 2026 ; lots du 19 au 28 novembre versés le 20 décembre : 63 fichiers ; les 84 vidéos libérées du Volume I anglais, le 23 décembre : 222,8 Mo) ; le réservé ne part qu'avec `--niveau reserve`. 120 fichiers offerts de la V1, inconnus de l'index et donc inatteignables, y restent : le versement ne les efface pas |

La Web App porte trois variables : `NEXT_PUBLIC_SITE_URL`, `FICHIERS_URL`,
`FICHIERS_SECRET`. `INDEXATION` est absente : le site est fermé aux moteurs.
Les quatre autres Web Apps de l'offre sont d'autres sites, sans lien avec ce
dépôt.

Dans la zone DNS de `zakalipress.com`, **`test` vise le VPS** (186.241.16.104),
qui sert l'ancien site derrière un mot de passe et **porte PickupEat**, en
service : on ne touche jamais à cet enregistrement.

### Trois pièges de la production, que le poste ne montre pas

- **LiteSpeed retire la chaîne de requête des adresses d'images** sur le site
  de fichiers. Une signature en `?e=…&s=…` n'arrivait plus à `porte.php` :
  toutes les figures et couvertures étaient refusées, vidéos et PDF passant.
  Constaté le 20 décembre 2026. La signature voyage depuis **dans le chemin**,
  `/z.<expiration>.<signature>[.<nom>]/<adresse>` ; `porte.php` lit encore
  l'ancienne forme. `npm run verifier` contrôle une figure. Le même
  optimiseur **réduit les PNG servis à 1 600 px et les recompresse** : une
  figure en ligne ne se compare donc pas octet pour octet à la livraison,
  seulement à l'image.
- **La construction de Hostinger remplace `next.config.ts`** par sa propre
  enveloppe, sans export par défaut (un `…next.config.ts` apparaît à côté).
  Un test qui l'importait a fait échouer le déploiement du 20 décembre 2026 :
  **aucun fichier n'importe `next.config.ts`**, ce qu'il configure vit dans
  `src/`.

- **L'application se voit à `https://0.0.0.0:3000`** derrière le proxy de
  Hostinger. Toute adresse composée sur `requete.url` y envoie le navigateur :
  les renvois de la porte sont donc **relatifs**. Ce défaut a privé le site de
  ses vidéos à l'ouverture ; `npm run verifier` le contrôle désormais.
- **Un CDN de Hostinger** (`Server: hcdn`) est devant le site et met des
  réponses en cache. Sans conséquence tant que seul l'offert est servi ; le
  jour où le réservé le sera, vérifier qu'il respecte `private` (règle 5.7).

Le miroir ouvert ne se ferme qu'après que les PDF complets ont été reliés.

Restent : les comptes et l'achat · l'ouverture de l'indexation · le
renouvellement de `FICHIERS_SECRET`, dont une moitié a paru sur une capture.
