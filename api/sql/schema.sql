-- ============================================================================
-- ENSET - Gestion des activités parauniversitaires des clubs
-- Script de création de la base de données (MySQL 8+ / InnoDB / utf8mb4)
-- Conforme au MCD : MCD_Module_Suivi_Dossier_v2_workflow.cdm
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `n7sl`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `n7sl`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `Reserver`;
DROP TABLE IF EXISTS `Diriger_club`;
DROP TABLE IF EXISTS `Parrainer`;
DROP TABLE IF EXISTS `Organiser`;
DROP TABLE IF EXISTS `Validation`;
DROP TABLE IF EXISTS `Document`;
DROP TABLE IF EXISTS `Salle`;
DROP TABLE IF EXISTS `Activite`;
DROP TABLE IF EXISTS `Etape`;
DROP TABLE IF EXISTS `Club`;
DROP TABLE IF EXISTS `Personnel_administratif`;
DROP TABLE IF EXISTS `Parrain`;
DROP TABLE IF EXISTS `Etudiant`;
DROP TABLE IF EXISTS `Personne`;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. Personne (entité mère)
-- ----------------------------------------------------------------------------
CREATE TABLE `Personne` (
  `id_personne`        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nom`                VARCHAR(100) NOT NULL,
  `prenom`             VARCHAR(50)  NOT NULL,
  `sexe`               CHAR(1)      NULL,
  `date_naissance`     DATE         NULL,
  `cin`                VARCHAR(10)  NULL,
  `email`              VARCHAR(100) NOT NULL,
  `telephone`          VARCHAR(20)  NULL,
  `photo`              VARCHAR(255) NULL,
  `mot_de_passe_hash`  VARCHAR(255) NOT NULL,
  `actif`              TINYINT(1)   NOT NULL DEFAULT 1,
  `derniere_connexion` DATETIME     NULL,
  PRIMARY KEY (`id_personne`),
  UNIQUE KEY `uq_personne_email` (`email`),
  UNIQUE KEY `uq_personne_cin` (`cin`),
  CONSTRAINT `chk_personne_sexe` CHECK (`sexe` IS NULL OR `sexe` IN ('M', 'F'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Etudiant (héritage 0,1 -- 1,1 de Personne via ETRE_ETUDIANT)
-- ----------------------------------------------------------------------------
CREATE TABLE `Etudiant` (
  `id_etudiant`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_personne`         INT UNSIGNED NOT NULL,
  `cne`                 VARCHAR(20)  NOT NULL,
  `filiere`             VARCHAR(100) NULL,
  `niveau`              VARCHAR(20)  NULL,
  `annee_universitaire` VARCHAR(9)   NULL,
  PRIMARY KEY (`id_etudiant`),
  UNIQUE KEY `uq_etudiant_personne` (`id_personne`),
  UNIQUE KEY `uq_etudiant_cne` (`cne`),
  CONSTRAINT `fk_etudiant_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Parrain (héritage 0,1 -- 1,1 de Personne via ETRE_PARRAIN)
-- ----------------------------------------------------------------------------
CREATE TABLE `Parrain` (
  `id_parrain`  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_personne` INT UNSIGNED NOT NULL,
  `grade`       VARCHAR(50)  NULL,
  `departement` VARCHAR(100) NULL,
  `bureau`      VARCHAR(20)  NULL,
  PRIMARY KEY (`id_parrain`),
  UNIQUE KEY `uq_parrain_personne` (`id_personne`),
  CONSTRAINT `fk_parrain_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Personnel_administratif (héritage 0,1 -- 1,1 via ETRE_PERSONNEL)
-- ----------------------------------------------------------------------------
CREATE TABLE `Personnel_administratif` (
  `id_personnel`      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_personne`       INT UNSIGNED NOT NULL,
  `fonction`          VARCHAR(100) NULL,
  `service`           VARCHAR(100) NULL,
  `bureau`            VARCHAR(20)  NULL,
  `telephone_interne` VARCHAR(20)  NULL,
  `role_workflow`     ENUM('ADE', 'RESP_ACTIVITES', 'RVE') NOT NULL,
  PRIMARY KEY (`id_personnel`),
  UNIQUE KEY `uq_personnel_personne` (`id_personne`),
  CONSTRAINT `fk_personnel_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Club
-- ----------------------------------------------------------------------------
CREATE TABLE `Club` (
  `id_club`       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nom_club`      VARCHAR(100) NOT NULL,
  `sigle`         VARCHAR(20)  NOT NULL,
  `domaine`       VARCHAR(50)  NULL,
  `description`   TEXT         NULL,
  `date_creation` DATE         NULL,
  `logo`          VARCHAR(255) NULL,
  `email`         VARCHAR(100) NULL,
  `statut`        VARCHAR(30)  NOT NULL DEFAULT 'ACTIF',
  PRIMARY KEY (`id_club`),
  UNIQUE KEY `uq_club_sigle` (`sigle`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Etape (référentiel des 5 étapes du workflow)
-- ----------------------------------------------------------------------------
CREATE TABLE `Etape` (
  `id_etape`      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code_etape`    ENUM('CREATION', 'AVIS_PARRAIN', 'VERIF_ADE', 'RECEPTION_PAPIER', 'DECISION_RVE') NOT NULL,
  `ordre_etape`   TINYINT UNSIGNED NOT NULL,
  `libelle_etape` VARCHAR(100) NOT NULL,
  `role_attendu`  ENUM('PRESIDENT_OU_VICE', 'PARRAIN', 'ADE', 'RESP_ACTIVITES', 'RVE') NOT NULL,
  PRIMARY KEY (`id_etape`),
  UNIQUE KEY `uq_etape_code` (`code_etape`),
  UNIQUE KEY `uq_etape_ordre` (`ordre_etape`),
  CONSTRAINT `chk_etape_ordre` CHECK (`ordre_etape` BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Activite (Saisir -> Etudiant, Se_trouver_a_etape -> Etape)
-- ----------------------------------------------------------------------------
CREATE TABLE `Activite` (
  `id_activite`            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `titre`                  VARCHAR(150)  NOT NULL,
  `type`                   VARCHAR(50)   NOT NULL,
  `description`            TEXT          NULL,
  `objectifs`              TEXT          NULL,
  `public_cible`           VARCHAR(100)  NULL,
  `date_debut`             DATE          NOT NULL,
  `date_fin`               DATE          NOT NULL,
  `heure_debut`            TIME          NOT NULL,
  `heure_fin`              TIME          NOT NULL,
  `nb_participants_prevus` INT UNSIGNED  NULL,
  `budget_prevu`           DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `intervenants`           TEXT          NULL,
  `statut`                 ENUM(
    'BROUILLON',
    'EN_ATTENTE_PARRAINS',
    'REFUSEE_PARRAIN',
    'EN_ATTENTE_ADE',
    'REFUSEE_ADE',
    'EN_ATTENTE_PAPIER',
    'EN_ATTENTE_RVE',
    'ACCEPTEE',
    'REFUSEE_RVE'
  ) NOT NULL DEFAULT 'BROUILLON',
  `date_creation`          DATE          NOT NULL,
  `date_soumission`        DATE          NULL,
  `id_etudiant_createur`   INT UNSIGNED  NOT NULL,
  `id_etape_courante`      INT UNSIGNED  NOT NULL,
  PRIMARY KEY (`id_activite`),
  KEY `idx_activite_statut` (`statut`),
  KEY `idx_activite_etape` (`id_etape_courante`),
  CONSTRAINT `fk_activite_createur`
    FOREIGN KEY (`id_etudiant_createur`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_activite_etape_courante`
    FOREIGN KEY (`id_etape_courante`) REFERENCES `Etape` (`id_etape`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_activite_dates` CHECK (`date_fin` >= `date_debut`),
  CONSTRAINT `chk_activite_budget` CHECK (`budget_prevu` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Salle
-- ----------------------------------------------------------------------------
CREATE TABLE `Salle` (
  `id_salle`    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`        VARCHAR(20)  NOT NULL,
  `nom_salle`   VARCHAR(100) NOT NULL,
  `type`        VARCHAR(50)  NULL,
  `capacite`    INT UNSIGNED NOT NULL,
  `batiment`    VARCHAR(50)  NULL,
  `equipements` TEXT         NULL,
  `disponible`  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id_salle`),
  UNIQUE KEY `uq_salle_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Document (Generer -> Activite, Emettre -> Personnel, Deposer -> Etudiant, Receptionner -> Personnel)
-- ----------------------------------------------------------------------------
CREATE TABLE `Document` (
  `id_document`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `type`                   VARCHAR(50)  NOT NULL DEFAULT 'FICHE_ACTIVITE',
  `fichier`                VARCHAR(255) NOT NULL,
  `date_generation`        DATETIME     NOT NULL,
  `version`                INT UNSIGNED NOT NULL DEFAULT 1,
  `recu_papier`            TINYINT(1)   NOT NULL DEFAULT 0,
  `date_reception_papier`  DATETIME     NULL,
  `date_depot`             DATETIME     NULL,
  `id_activite`            INT UNSIGNED NOT NULL,
  `id_personnel_emetteur`  INT UNSIGNED NOT NULL,
  `id_etudiant_deposant`   INT UNSIGNED NULL,
  `id_personnel_recepteur` INT UNSIGNED NULL,
  PRIMARY KEY (`id_document`),
  KEY `idx_document_activite` (`id_activite`),
  CONSTRAINT `fk_document_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_document_emetteur`
    FOREIGN KEY (`id_personnel_emetteur`) REFERENCES `Personnel_administratif` (`id_personnel`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_document_deposant`
    FOREIGN KEY (`id_etudiant_deposant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_document_recepteur`
    FOREIGN KEY (`id_personnel_recepteur`) REFERENCES `Personnel_administratif` (`id_personnel`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Validation
-- Contrainte UNIQUE (id_activite, id_etape, id_club) : empêche un doublon de
-- décision pour un même club à l'étape AVIS_PARRAIN (id_club NOT NULL).
-- ----------------------------------------------------------------------------
CREATE TABLE `Validation` (
  `id_validation` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `decision`      ENUM('ACCEPTE', 'REFUSE', 'EN_ATTENTE') NOT NULL,
  `motif_refus`   TEXT         NULL,
  `date_decision` DATETIME     NOT NULL,
  `ancien_statut` VARCHAR(30)  NULL,
  `nouveau_statut` VARCHAR(30) NOT NULL,
  `id_activite`   INT UNSIGNED NOT NULL,
  `id_etape`      INT UNSIGNED NOT NULL,
  `id_personne`   INT UNSIGNED NOT NULL,
  `id_club`       INT UNSIGNED NULL,
  PRIMARY KEY (`id_validation`),
  UNIQUE KEY `uq_validation_activite_etape_club` (`id_activite`, `id_etape`, `id_club`),
  KEY `idx_validation_activite_date` (`id_activite`, `date_decision`),
  CONSTRAINT `fk_validation_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_validation_etape`
    FOREIGN KEY (`id_etape`) REFERENCES `Etape` (`id_etape`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_validation_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_validation_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Tables d'association (N:N)
-- ----------------------------------------------------------------------------

-- Organiser : Club (0,n) -- Activite (1,n)
CREATE TABLE `Organiser` (
  `id_club`        INT UNSIGNED NOT NULL,
  `id_activite`    INT UNSIGNED NOT NULL,
  `est_initiateur` TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id_club`, `id_activite`),
  CONSTRAINT `fk_organiser_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_organiser_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Parrainer : Parrain (0,n) -- Club (1,n)
CREATE TABLE `Parrainer` (
  `id_parrain`            INT UNSIGNED NOT NULL,
  `id_club`               INT UNSIGNED NOT NULL,
  `date_debut_parrainage` DATE         NOT NULL,
  `date_fin_parrainage`   DATE         NULL,
  PRIMARY KEY (`id_parrain`, `id_club`, `date_debut_parrainage`),
  CONSTRAINT `fk_parrainer_parrain`
    FOREIGN KEY (`id_parrain`) REFERENCES `Parrain` (`id_parrain`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_parrainer_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Diriger_club : Etudiant (0,n) -- Club (0,n)
CREATE TABLE `Diriger_club` (
  `id_etudiant`      INT UNSIGNED NOT NULL,
  `id_club`          INT UNSIGNED NOT NULL,
  `poste`            VARCHAR(50)  NOT NULL,
  `annee_poste_club` VARCHAR(9)   NOT NULL,
  `date_debut_poste` DATE         NOT NULL,
  `date_fin_poste`   DATE         NULL,
  PRIMARY KEY (`id_etudiant`, `id_club`, `annee_poste_club`),
  CONSTRAINT `fk_diriger_etudiant`
    FOREIGN KEY (`id_etudiant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_diriger_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reserver : Activite (0,n) -- Salle (0,n)
CREATE TABLE `Reserver` (
  `id_activite`        INT UNSIGNED NOT NULL,
  `id_salle`           INT UNSIGNED NOT NULL,
  `date_reservation`   DATE         NOT NULL,
  `heure_debut_res`    TIME         NOT NULL,
  `heure_fin_res`      TIME         NOT NULL,
  `statut_reservation` ENUM('EN_ATTENTE', 'CONFIRMEE', 'ANNULEE') NOT NULL DEFAULT 'EN_ATTENTE',
  PRIMARY KEY (`id_activite`, `id_salle`, `date_reservation`, `heure_debut_res`),
  KEY `idx_reserver_salle_date` (`id_salle`, `date_reservation`, `statut_reservation`),
  CONSTRAINT `fk_reserver_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_reserver_salle`
    FOREIGN KEY (`id_salle`) REFERENCES `Salle` (`id_salle`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_reserver_heures` CHECK (`heure_fin_res` > `heure_debut_res`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
