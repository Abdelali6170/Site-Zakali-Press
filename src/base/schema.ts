/**
 * src/base/schema.ts
 * Zakali Press — les deux tables, et rien d'autre (regle 9.1).
 *
 * Le catalogue vient de l'index, le contenu editorial des fichiers, les
 * sessions d'un cookie signe. La base ne garde que ce qui ne se lit nulle part
 * ailleurs : qui a un compte, et ce qu'il a commande.
 *
 * Regle 5.6 — une commande designe un volume par sa CLEF D'OEUVRE
 * (`biology-2e-vol-1`) et sa langue, telles que les adresses du contenu les
 * portent. Pas par une clef de ligne : il n'y a pas de table des ouvrages, et
 * la clef d'oeuvre se recalcule a l'identique depuis le manifeste.
 *
 * Les instructions sont rejouables (`IF NOT EXISTS`) et n'effacent jamais
 * rien : une table deja la reste telle qu'elle est.
 */

export const TABLES = ['comptes', 'commandes'] as const;

export const SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS comptes (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    courriel   VARCHAR(254) NOT NULL,
    condensat  VARCHAR(255) NOT NULL,
    role       ENUM('membre', 'admin') NOT NULL DEFAULT 'membre',
    etat       ENUM('actif', 'suspendu') NOT NULL DEFAULT 'actif',
    cree_le    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY courriel (courriel)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS commandes (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    compte_id      INT UNSIGNED NOT NULL,
    clef_d_oeuvre  VARCHAR(120) NOT NULL,
    langue         CHAR(2) NOT NULL,
    etat           ENUM('en_attente', 'validee', 'annulee') NOT NULL DEFAULT 'en_attente',
    cree_le        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    validee_le     DATETIME(3) NULL,
    PRIMARY KEY (id),
    KEY compte_etat (compte_id, etat),
    CONSTRAINT commandes_compte FOREIGN KEY (compte_id) REFERENCES comptes (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];
