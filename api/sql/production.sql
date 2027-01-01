-- ============================================================================
-- ENSET - Gestion des activités parauniversitaires des clubs
-- Structure (DDL) + données de référence (étapes du circuit, fiche ADE)
-- Les données de démonstration sont dans 02_demo_data.sql ; schema.sql = les deux (voir build_schema.sh)
-- MySQL 8+ / MariaDB 10.5+ · InnoDB · utf8mb4
--
-- Import :   mysql -u root -p --default-character-set=utf8mb4 < 01_structure.sql
-- ATTENTION : le script SUPPRIME les tables existantes de la base n7sl.
--
-- Comptes de démonstration (mot de passe commun : Demo@2026)
--   y.bennani@enset-media.ac.ma       Président du club Robotique        -> portail club
--   s.elidrissi@enset-media.ac.ma     Vice-présidente du club Info & IA  -> portail club
--   s.elamrani@enset-media.ac.ma      Parrain (Robotique)                -> portail parrain
--   n.tazi@enset-media.ac.ma          Parrain (Informatique & IA)        -> portail parrain
--   k.chraibi@enset-media.ac.ma       Parrain (Arts & Culture)           -> portail parrain
--   ade@enset-media.ac.ma             ADE (vérification, salles)         -> portail ade
--   admin@enset-media.ac.ma           Personnel de l'Administration      -> portail direction
--   sg@enset-media.ac.ma              Secrétaire générale (si logistique)-> portail direction
--   rve@enset-media.ac.ma             Responsable Vie Étudiante          -> portail vie-etudiante
--   (+ présidents / vice-présidents des 3 clubs : voir section 8)
--
-- Circuit d'une activité :
--   Club (brouillon puis soumission) > Parrain(s) > ADE > Administration
--   > Secrétariat général (UNIQUEMENT si logistique_requise = 1) > ACCEPTEE
--   Le RVE n'intervient pas dans le circuit : il suit les dossiers, tient le registre
--   étudiant, le budget ADE, les salles et le journal.
--
-- Règles portées par la base : email / CNE / CIN / code salle uniques ;
-- une personne = un seul profil (étudiant, parrain ou personnel) ;
-- un étudiant ne peut pas être à la fois dans un club et à l'ADE (déclencheurs).
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `n7sl`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `n7sl`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `Journal_audit`;
DROP TABLE IF EXISTS `Besoin_activite`;
DROP TABLE IF EXISTS `Materiel`;
DROP TABLE IF EXISTS `Reinit_mdp`;
DROP TABLE IF EXISTS `Limite_connexion`;
DROP TABLE IF EXISTS `Profil_ADE`;
DROP TABLE IF EXISTS `Notification`;
DROP TABLE IF EXISTS `Photo`;
DROP TABLE IF EXISTS `Prix`;
DROP TABLE IF EXISTS `Participer`;
DROP TABLE IF EXISTS `Bilan`;
DROP TABLE IF EXISTS `Budget_ADE`;
DROP TABLE IF EXISTS `Mandat_ADE`;
DROP TABLE IF EXISTS `Adhesion`;
DROP TABLE IF EXISTS `Creneau_bloque`;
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

-- ============================================================================
-- 1. PERSONNES
-- ============================================================================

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
  `preferences`        VARCHAR(500) NULL,
  `mot_de_passe_hash`  VARCHAR(255) NOT NULL,
  `actif`              TINYINT(1)   NOT NULL DEFAULT 1,
  `doit_changer_mdp`   TINYINT(1)   NOT NULL DEFAULT 0,
  `tentatives_echec`   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `verrouille_jusqua`  DATETIME     NULL,
  `derniere_connexion` DATETIME     NULL,
  PRIMARY KEY (`id_personne`),
  UNIQUE KEY `uq_personne_email` (`email`),
  UNIQUE KEY `uq_personne_cin` (`cin`),
  CONSTRAINT `chk_personne_sexe` CHECK (`sexe` IS NULL OR `sexe` IN ('M', 'F'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fiche de l'association (une seule ligne, id = 1)
CREATE TABLE `Profil_ADE` (
  `id`                  TINYINT UNSIGNED NOT NULL,
  `nom`                 VARCHAR(100) NOT NULL,
  `sigle`               VARCHAR(12)  NULL,
  `annee_mandat`        VARCHAR(9)   NULL,
  `email`               VARCHAR(100) NULL,
  `description`         VARCHAR(600) NULL,
  `logo`                VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_profil_ade_id` CHECK (`id` = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Profil_ADE` (`id`, `nom`, `sigle`, `annee_mandat`, `email`, `description`)
VALUES (1, 'Association des Étudiants de l’ENSET', 'ADE', '2026-2027', 'ade@enset-media.ac.ma',
        'Association représentant les étudiants de l’ENSET Mohammedia et coordonnant la vie des clubs.');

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

-- role_workflow : ADE, RVE (contrôle du dossier), ADMINISTRATION = Vice-Direction (salles et validation) et SG (visa logistique)
CREATE TABLE `Personnel_administratif` (
  `id_personnel`      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_personne`       INT UNSIGNED NOT NULL,
  `fonction`          VARCHAR(100) NULL,
  `service`           VARCHAR(100) NULL,
  `bureau`            VARCHAR(20)  NULL,
  `telephone_interne` VARCHAR(20)  NULL,
  `role_workflow`     ENUM('ADE', 'ADMINISTRATION', 'SG', 'RVE') NOT NULL,
  PRIMARY KEY (`id_personnel`),
  UNIQUE KEY `uq_personnel_personne` (`id_personne`),
  CONSTRAINT `fk_personnel_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. CLUBS, ADHÉSIONS, BUREAUX, ADE, PARRAINAGES
-- ============================================================================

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
  UNIQUE KEY `uq_club_sigle` (`sigle`),
  UNIQUE KEY `uq_club_nom` (`nom_club`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Adhesion : une ligne par période. Départ = date_fin renseignée ;
-- retour = nouvelle ligne (l'historique est conservé).
CREATE TABLE `Adhesion` (
  `id_adhesion`   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_etudiant`   INT UNSIGNED NOT NULL,
  `id_club`       INT UNSIGNED NOT NULL,
  `fonction`      VARCHAR(50)  NOT NULL DEFAULT 'Membre',
  `date_adhesion` DATE         NOT NULL,
  `date_fin`      DATE         NULL,
  PRIMARY KEY (`id_adhesion`),
  UNIQUE KEY `uq_adhesion_periode` (`id_etudiant`, `id_club`, `date_adhesion`),
  KEY `idx_adhesion_club` (`id_club`, `date_fin`),
  CONSTRAINT `fk_adhesion_etudiant`
    FOREIGN KEY (`id_etudiant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_adhesion_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  -- date_fin = veille de date_adhesion : adhésion terminée le jour même de son début (conservée dans l'historique)
  CONSTRAINT `chk_adhesion_dates` CHECK (`date_fin` IS NULL OR `date_fin` >= (`date_adhesion` - INTERVAL 1 DAY))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bureau d'un club (mandat). Un poste n'est occupé que par une personne par année.
CREATE TABLE `Diriger_club` (
  `id_etudiant`      INT UNSIGNED NOT NULL,
  `id_club`          INT UNSIGNED NOT NULL,
  `poste`            VARCHAR(50)  NOT NULL,
  `annee_poste_club` VARCHAR(9)   NOT NULL,
  `date_debut_poste` DATE         NOT NULL,
  `date_fin_poste`   DATE         NULL,
  PRIMARY KEY (`id_etudiant`, `id_club`, `annee_poste_club`),
  KEY `idx_diriger_poste` (`id_club`, `poste`, `annee_poste_club`),
  CONSTRAINT `fk_diriger_etudiant`
    FOREIGN KEY (`id_etudiant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_diriger_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bureau de l'ADE (mandat étudiant). Distinct du compte ADE du personnel.
CREATE TABLE `Mandat_ADE` (
  `id_mandat_ade`    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_etudiant`      INT UNSIGNED NOT NULL,
  `poste`            VARCHAR(50)  NOT NULL,
  `annee_universitaire` VARCHAR(9) NOT NULL,
  `date_debut`       DATE         NOT NULL,
  `date_fin`         DATE         NULL,
  PRIMARY KEY (`id_mandat_ade`),
  UNIQUE KEY `uq_mandat_ade` (`id_etudiant`, `annee_universitaire`),
  CONSTRAINT `fk_mandat_ade_etudiant`
    FOREIGN KEY (`id_etudiant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  -- date_fin = veille de date_debut : mandat terminé le jour même de son début (conservé dans l'historique)
  CONSTRAINT `chk_mandat_ade_dates` CHECK (`date_fin` IS NULL OR `date_fin` >= (`date_debut` - INTERVAL 1 DAY))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- ============================================================================
-- 3. WORKFLOW : ÉTAPES, ACTIVITÉS, VALIDATIONS
-- ============================================================================

CREATE TABLE `Etape` (
  `id_etape`      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code_etape`    ENUM('CREATION', 'AVIS_PARRAIN', 'VERIF_ADE', 'CONTROLE_RESPONSABLE', 'VALIDATION_ADMINISTRATION', 'VISA_SG') NOT NULL,
  `ordre_etape`   TINYINT UNSIGNED NOT NULL,
  `libelle_etape` VARCHAR(100) NOT NULL,
  `role_attendu`  ENUM('PRESIDENT_OU_VICE', 'PARRAIN', 'ADE', 'RVE', 'ADMINISTRATION', 'SG') NOT NULL,
  PRIMARY KEY (`id_etape`),
  UNIQUE KEY `uq_etape_code` (`code_etape`),
  UNIQUE KEY `uq_etape_ordre` (`ordre_etape`),
  CONSTRAINT `chk_etape_ordre` CHECK (`ordre_etape` BETWEEN 1 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Activite` (
  `id_activite`            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `reference`              VARCHAR(20)   NULL,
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
  `subvention_accordee`    DECIMAL(10,2) NULL,
  `intervenants`           TEXT          NULL,
  `lieu_autre`             VARCHAR(120)  NULL,
  `materiel_ade`           TEXT          NULL,
  `nb_affiches`            INT UNSIGNED  NULL,
  `logistique_requise`     TINYINT(1)    NOT NULL DEFAULT 0,
  `logistique_detail`      TEXT          NULL,
  `statut`                 ENUM(
    'BROUILLON',
    'EN_ATTENTE_PARRAINS',
    'REFUSEE_PARRAIN',
    'EN_ATTENTE_ADE',
    'REFUSEE_ADE',
    'EN_ATTENTE_RESPONSABLE',
    'REFUSEE_RESPONSABLE',
    'EN_ATTENTE_ADMINISTRATION',
    'REFUSEE_ADMINISTRATION',
    'EN_ATTENTE_SG',
    'REFUSEE_SG',
    'ACCEPTEE',
    'CLOTUREE'
  ) NOT NULL DEFAULT 'BROUILLON',
  `date_creation`          DATE          NOT NULL,
  `date_soumission`        DATE          NULL,
  `organisateur_type`      ENUM('CLUB', 'ADE') NOT NULL DEFAULT 'CLUB',
  `id_etudiant_createur`   INT UNSIGNED  NULL,
  `id_personnel_createur`  INT UNSIGNED  NULL,
  `id_etape_courante`      INT UNSIGNED  NOT NULL,
  PRIMARY KEY (`id_activite`),
  UNIQUE KEY `uq_activite_reference` (`reference`),
  KEY `idx_activite_statut` (`statut`),
  KEY `idx_activite_etape` (`id_etape_courante`),
  KEY `idx_activite_dates` (`date_debut`, `date_fin`),
  CONSTRAINT `fk_activite_createur`
    FOREIGN KEY (`id_etudiant_createur`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_activite_personnel_createur`
    FOREIGN KEY (`id_personnel_createur`) REFERENCES `Personnel_administratif` (`id_personnel`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_activite_etape_courante`
    FOREIGN KEY (`id_etape_courante`) REFERENCES `Etape` (`id_etape`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_activite_dates` CHECK (`date_fin` >= `date_debut`),
  CONSTRAINT `chk_activite_heures` CHECK (`date_fin` > `date_debut` OR `heure_fin` > `heure_debut`),
  CONSTRAINT `chk_activite_budget` CHECK (`budget_prevu` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Organiser` (
  `id_club`        INT UNSIGNED NOT NULL,
  `id_activite`    INT UNSIGNED NOT NULL,
  `est_initiateur` TINYINT(1)   NOT NULL DEFAULT 0,
  -- Collaboration : le club initiateur invite les autres clubs ; chacun doit accepter avant d'être consulté (parrain) et compté.
  `reponse`        ENUM('ACCEPTEE', 'EN_ATTENTE', 'REFUSEE') NOT NULL DEFAULT 'ACCEPTEE',
  `date_reponse`   DATETIME     NULL,
  `id_personne_reponse` INT UNSIGNED NULL,
  `motif_reponse`  VARCHAR(255) NULL,
  PRIMARY KEY (`id_club`, `id_activite`),
  CONSTRAINT `fk_organiser_club`
    FOREIGN KEY (`id_club`) REFERENCES `Club` (`id_club`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_organiser_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- UNIQUE (id_activite, id_etape, id_club) : un seul avis par club à l'étape parrain.
CREATE TABLE `Validation` (
  `id_validation`  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `decision`       ENUM('ACCEPTE', 'REFUSE', 'EN_ATTENTE') NOT NULL,
  `motif_refus`    TEXT         NULL,
  `date_decision`  DATETIME     NOT NULL,
  `ancien_statut`  VARCHAR(30)  NULL,
  `nouveau_statut` VARCHAR(30)  NOT NULL,
  `id_activite`    INT UNSIGNED NOT NULL,
  `id_etape`       INT UNSIGNED NOT NULL,
  `id_personne`    INT UNSIGNED NOT NULL,
  `id_club`        INT UNSIGNED NULL,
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

-- ============================================================================
-- 4. SALLES ET RÉSERVATIONS
-- ============================================================================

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

-- Confirmée à l'acceptation finale ; annulée en cas de refus. Une ligne par salle et par jour (activité sur plusieurs jours = plusieurs lignes).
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

-- Catalogue du matériel et de la logistique (géré par la Vice-Direction). Les clubs et l'ADE choisissent dans cette liste.
CREATE TABLE `Materiel` (
  `id_materiel` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `categorie`   ENUM('MATERIEL', 'LOGISTIQUE') NOT NULL,
  `designation` VARCHAR(120) NOT NULL,
  `actif`       TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id_materiel`),
  UNIQUE KEY `uq_materiel` (`categorie`, `designation`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ressources demandées pour une activité (tableaux « Matériel » et « Logistique » de l'imprimé d'activité).
-- approuve : NULL tant que l'ADE n'a pas examiné la demande ; 1 = retenu (quantité approuvée), 0 = non retenu.
CREATE TABLE `Besoin_activite` (
  `id_besoin`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_activite`        INT UNSIGNED NOT NULL,
  `id_materiel`        INT UNSIGNED NOT NULL,
  `quantite`           INT UNSIGNED NOT NULL DEFAULT 1,
  `approuve`           TINYINT(1)   NULL,
  `quantite_approuvee` INT UNSIGNED NULL,
  `approuve_admin`        TINYINT(1)   NULL,
  PRIMARY KEY (`id_besoin`),
  UNIQUE KEY `uq_besoin` (`id_activite`, `id_materiel`),
  CONSTRAINT `fk_besoin_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_besoin_materiel`
    FOREIGN KEY (`id_materiel`) REFERENCES `Materiel` (`id_materiel`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_besoin_qte` CHECK (`quantite` BETWEEN 1 AND 9999)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. DOCUMENTS, BILAN, PRÉSENCES, PRIX, PHOTOS
-- ============================================================================

-- type : FICHE_ACTIVITE, AUTORISATION, AFFICHE, BILAN, PIECE_JOINTE.
-- Une nouvelle version ajoute une ligne : les précédentes restent consultables.
CREATE TABLE `Document` (
  `id_document`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `type`                   VARCHAR(50)  NOT NULL DEFAULT 'FICHE_ACTIVITE',
  `fichier`                VARCHAR(255) NOT NULL,
  `mime`                   VARCHAR(100) NULL,
  `taille`                 INT UNSIGNED NULL,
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
  UNIQUE KEY `uq_document_version` (`id_activite`, `type`, `version`),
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

-- Bilan : résumé obligatoire ; difficultes remplace l'ancien champ « recommandations ».
CREATE TABLE `Bilan` (
  `id_bilan`             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `id_activite`          INT UNSIGNED  NOT NULL,
  `resume`               TEXT          NOT NULL,
  `points_forts`         TEXT          NULL,
  `difficultes`          TEXT          NULL,
  `nb_participants_reel` INT UNSIGNED  NOT NULL,
  `nb_invites`           INT UNSIGNED  NOT NULL DEFAULT 0,
  `budget_reel`          DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `date_saisie`          DATETIME      NOT NULL,
  `id_etudiant_auteur`   INT UNSIGNED  NOT NULL,
  PRIMARY KEY (`id_bilan`),
  UNIQUE KEY `uq_bilan_activite` (`id_activite`),
  CONSTRAINT `fk_bilan_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_bilan_auteur`
    FOREIGN KEY (`id_etudiant_auteur`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_bilan_budget` CHECK (`budget_reel` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Présence nominative (Participer)
CREATE TABLE `Participer` (
  `id_activite`   INT UNSIGNED NOT NULL,
  `id_etudiant`   INT UNSIGNED NOT NULL,
  `present`       TINYINT(1)   NOT NULL DEFAULT 1,
  `date_pointage` DATETIME     NULL,
  PRIMARY KEY (`id_activite`, `id_etudiant`),
  CONSTRAINT `fk_participer_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_participer_etudiant`
    FOREIGN KEY (`id_etudiant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Prix` (
  `id_prix`     INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `id_activite` INT UNSIGNED  NOT NULL,
  `intitule`    VARCHAR(150)  NOT NULL,
  `rang`        TINYINT UNSIGNED NULL,
  `laureat`     VARCHAR(150)  NULL,
  `id_etudiant` INT UNSIGNED  NULL,
  `montant`     DECIMAL(10,2) NULL,
  `description` VARCHAR(300)  NULL,
  PRIMARY KEY (`id_prix`),
  KEY `idx_prix_activite` (`id_activite`),
  CONSTRAINT `fk_prix_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_prix_etudiant`
    FOREIGN KEY (`id_etudiant`) REFERENCES `Etudiant` (`id_etudiant`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Photo` (
  `id_photo`    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_activite` INT UNSIGNED NOT NULL,
  `fichier`     VARCHAR(255) NOT NULL,
  `legende`     VARCHAR(200) NULL,
  `mime`        VARCHAR(100) NULL,
  `taille`      INT UNSIGNED NULL,
  `date_ajout`  DATETIME     NOT NULL,
  PRIMARY KEY (`id_photo`),
  KEY `idx_photo_activite` (`id_activite`),
  CONSTRAINT `fk_photo_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. BUDGET ADE, NOTIFICATIONS, JOURNAL
-- ============================================================================

CREATE TABLE `Budget_ADE` (
  `id_budget`           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `annee_universitaire` VARCHAR(9)    NOT NULL,
  `semestre`            ENUM('S1', 'S2') NOT NULL,
  `montant`             DECIMAL(12,2) NOT NULL,
  `date_debut`          DATE          NOT NULL,
  `date_fin`            DATE          NOT NULL,
  PRIMARY KEY (`id_budget`),
  UNIQUE KEY `uq_budget_periode` (`annee_universitaire`, `semestre`),
  CONSTRAINT `chk_budget_montant` CHECK (`montant` > 0),
  CONSTRAINT `chk_budget_dates` CHECK (`date_fin` > `date_debut`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Notification` (
  `id_notification` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_personne`     INT UNSIGNED NOT NULL,
  `id_activite`     INT UNSIGNED NULL,
  `type`            ENUM('workflow','revision','refus','validation','bilan','collaboration') NOT NULL DEFAULT 'workflow',
  `message`         VARCHAR(255) NOT NULL,
  `lu`              TINYINT(1)   NOT NULL DEFAULT 0,
  `date_creation`   DATETIME     NOT NULL,
  PRIMARY KEY (`id_notification`),
  KEY `idx_notification_personne` (`id_personne`, `lu`, `date_creation`),
  CONSTRAINT `fk_notification_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_notification_activite`
    FOREIGN KEY (`id_activite`) REFERENCES `Activite` (`id_activite`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Anti-force-brute : une ligne par échec (connexion, demande de réinitialisation…), purgée au fil de l'eau
CREATE TABLE `Limite_connexion` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ip`             VARCHAR(45)  NOT NULL,
  `type`           VARCHAR(20)  NOT NULL,
  `date_tentative` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_limite` (`ip`, `type`, `date_tentative`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Jetons de réinitialisation de mot de passe (seul le hash SHA-256 est conservé)
CREATE TABLE `Reinit_mdp` (
  `id_reinit`       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_personne`     INT UNSIGNED NOT NULL,
  `token_hash`      CHAR(64)     NOT NULL,
  `date_creation`   DATETIME     NOT NULL,
  `date_expiration` DATETIME     NOT NULL,
  `utilise`         TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id_reinit`),
  UNIQUE KEY `uq_reinit_token` (`token_hash`),
  KEY `idx_reinit_personne` (`id_personne`),
  CONSTRAINT `fk_reinit_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Journal_audit` (
  `id_journal`     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `date_evenement` DATETIME     NOT NULL,
  `id_personne`    INT UNSIGNED NULL,
  `action`         VARCHAR(60)  NOT NULL,
  `cible`          VARCHAR(100) NULL,
  `detail`         VARCHAR(255) NULL,
  PRIMARY KEY (`id_journal`),
  KEY `idx_journal_date` (`date_evenement`),
  KEY `idx_journal_action` (`action`),
  CONSTRAINT `fk_journal_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Créneaux bloqués par l'Administration (examens, maintenance…) : aucune activité ne peut y être placée
CREATE TABLE `Creneau_bloque` (
  `id_blocage`    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_salle`      INT UNSIGNED NOT NULL,
  `date_blocage`  DATE         NOT NULL,
  `heure_debut`   TIME         NOT NULL,
  `heure_fin`     TIME         NOT NULL,
  `motif`         VARCHAR(120) NOT NULL,
  `id_personne`   INT UNSIGNED NULL,
  `date_creation` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_blocage`),
  KEY `idx_blocage_salle_date` (`id_salle`, `date_blocage`),
  CONSTRAINT `fk_blocage_salle`
    FOREIGN KEY (`id_salle`) REFERENCES `Salle` (`id_salle`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_blocage_personne`
    FOREIGN KEY (`id_personne`) REFERENCES `Personne` (`id_personne`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_blocage_heures` CHECK (`heure_fin` > `heure_debut`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. DÉCLENCHEURS (règles d'exclusivité)
-- ============================================================================
DELIMITER $$

-- Une activité est soit un événement de club (étudiant créateur), soit un événement ADE (personnel ADE créateur).
CREATE TRIGGER `trg_activite_organisateur` BEFORE INSERT ON `Activite`
FOR EACH ROW
BEGIN
  IF NEW.organisateur_type = 'CLUB' AND NEW.id_etudiant_createur IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Une activité de club doit avoir un étudiant créateur.';
  END IF;
  IF NEW.organisateur_type = 'ADE' AND (NEW.id_personnel_createur IS NULL OR NEW.id_etudiant_createur IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Une activité ADE doit avoir un personnel ADE créateur et aucun étudiant.';
  END IF;
END$$

-- Un membre de l'ADE ne peut ni adhérer à un club ni diriger un club.
CREATE TRIGGER `trg_adhesion_exclusive_ade` BEFORE INSERT ON `Adhesion`
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM `Mandat_ADE` WHERE `id_etudiant` = NEW.`id_etudiant`
              AND (`date_fin` IS NULL OR `date_fin` >= CURDATE())) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Un membre du bureau ADE ne peut pas adhérer à un club.';
  END IF;
END$$

CREATE TRIGGER `trg_diriger_exclusive_ade` BEFORE INSERT ON `Diriger_club`
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM `Mandat_ADE` WHERE `id_etudiant` = NEW.`id_etudiant`
              AND (`date_fin` IS NULL OR `date_fin` >= CURDATE())) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Un membre du bureau ADE ne peut pas diriger un club.';
  END IF;
END$$

CREATE TRIGGER `trg_mandat_ade_exclusive_club` BEFORE INSERT ON `Mandat_ADE`
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM `Adhesion` WHERE `id_etudiant` = NEW.`id_etudiant`
              AND (`date_fin` IS NULL OR `date_fin` >= CURDATE()))
     OR EXISTS (SELECT 1 FROM `Diriger_club` WHERE `id_etudiant` = NEW.`id_etudiant`
              AND (`date_fin_poste` IS NULL OR `date_fin_poste` >= CURDATE())) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cet étudiant est membre d''un club : il ne peut pas entrer au bureau ADE.';
  END IF;
END$$

-- Une personne n'a qu'un seul profil : étudiant, parrain ou personnel administratif.
CREATE TRIGGER `trg_etudiant_un_seul_profil` BEFORE INSERT ON `Etudiant`
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM `Parrain` WHERE `id_personne` = NEW.`id_personne`)
     OR EXISTS (SELECT 1 FROM `Personnel_administratif` WHERE `id_personne` = NEW.`id_personne`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cette personne possède déjà un autre profil.';
  END IF;
END$$

CREATE TRIGGER `trg_parrain_un_seul_profil` BEFORE INSERT ON `Parrain`
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM `Etudiant` WHERE `id_personne` = NEW.`id_personne`)
     OR EXISTS (SELECT 1 FROM `Personnel_administratif` WHERE `id_personne` = NEW.`id_personne`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cette personne possède déjà un autre profil.';
  END IF;
END$$

CREATE TRIGGER `trg_personnel_un_seul_profil` BEFORE INSERT ON `Personnel_administratif`
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM `Etudiant` WHERE `id_personne` = NEW.`id_personne`)
     OR EXISTS (SELECT 1 FROM `Parrain` WHERE `id_personne` = NEW.`id_personne`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cette personne possède déjà un autre profil.';
  END IF;
END$$

DELIMITER ;

-- ============================================================================
-- 8. DONNÉES DE RÉFÉRENCE (nécessaires au fonctionnement)
-- ============================================================================
-- Étapes du circuit de validation
INSERT INTO `Etape` (`id_etape`,`code_etape`,`ordre_etape`,`libelle_etape`,`role_attendu`) VALUES
(1,'CREATION',1,'Création de l''activité','PRESIDENT_OU_VICE'),
(2,'AVIS_PARRAIN',2,'Avis des parrains','PARRAIN'),
(3,'VERIF_ADE',3,'Information et vérification ADE','ADE'),
(4,'VALIDATION_ADMINISTRATION',4,'Validation par la Vice-Direction (matériel et salles)','ADMINISTRATION'),
(6,'CONTROLE_RESPONSABLE',5,'Décision de la Responsable de la Vie Estudiantine','RVE'),
(5,'VISA_SG',6,'Visa du Secrétariat général (si logistique requise)','SG');


-- Fin de la structure.
-- ============================================================================
-- Données de DÉPART pour la mise en production (à lancer après 01_structure.sql)
--   mysql -u root -p --default-character-set=utf8mb4 < production.sql
--
-- Aucune activité, aucun bilan, aucun document : seulement
--   * un compte par rôle (club N7GD, parrain, ADE, Vice-Direction, SG, RVE),
--   * le club N7GD (bureau : son président), son parrain,
--   * les salles et le catalogue matériel/logistique de base (à adapter dans l'application),
--   * la fiche de l'ADE et les étapes du circuit (déjà dans 01_structure.sql).
-- Comptes de démonstration (audit, tests) : mot de passe Demo@2026, AUCUN changement imposé (doit_changer_mdp = 0).
-- Pour imposer le changement : UPDATE Personne SET doit_changer_mdp = 1;
-- ============================================================================
USE `n7sl`;
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE `Notification`;
TRUNCATE TABLE `Journal_audit`;
TRUNCATE TABLE `Photo`;
TRUNCATE TABLE `Prix`;
TRUNCATE TABLE `Participer`;
TRUNCATE TABLE `Bilan`;
TRUNCATE TABLE `Document`;
TRUNCATE TABLE `Reserver`;
TRUNCATE TABLE `Creneau_bloque`;
TRUNCATE TABLE `Validation`;
TRUNCATE TABLE `Organiser`;
TRUNCATE TABLE `Activite`;
TRUNCATE TABLE `Parrainer`;
TRUNCATE TABLE `Diriger_club`;
TRUNCATE TABLE `Adhesion`;
TRUNCATE TABLE `Mandat_ADE`;
TRUNCATE TABLE `Budget_ADE`;
TRUNCATE TABLE `Salle`;
TRUNCATE TABLE `Club`;
TRUNCATE TABLE `Personnel_administratif`;
TRUNCATE TABLE `Parrain`;
TRUNCATE TABLE `Etudiant`;
TRUNCATE TABLE `Reinit_mdp`;
TRUNCATE TABLE `Limite_connexion`;
TRUNCATE TABLE `Personne`;
DELETE FROM `Besoin_activite`;
DELETE FROM `Materiel`;
SET FOREIGN_KEY_CHECKS = 1;

SET @pwd = '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO';
SET @annee = '2026-2027';

INSERT INTO `Personne` (`id_personne`,`nom`,`prenom`,`sexe`,`date_naissance`,`cin`,`email`,`telephone`,`mot_de_passe_hash`,`actif`,`doit_changer_mdp`) VALUES
(1,'N7GD','Président','M','2003-01-01','PR000001','president.n7gd@enset-media.ac.ma','0600000001',@pwd,1,0),
(3,'Parrain','N7GD','M','1980-01-01','PR000003','parrain.n7gd@enset-media.ac.ma','0600000003',@pwd,1,0),
(6,'ADE','Bureau','M','1999-01-01','PR000006','ade@enset-media.ac.ma','0600000006',@pwd,1,0),
(7,'Vie Estudiantine','Responsable','F','1975-01-01','PR000007','rve@enset-media.ac.ma','0600000007',@pwd,1,0),
(8,'Vice-Direction','Administration','F','1975-01-01','PR000008','admin@enset-media.ac.ma','0600000008',@pwd,1,0),
(9,'Général','Secrétariat','F','1975-01-01','PR000009','sg@enset-media.ac.ma','0600000009',@pwd,1,0);

INSERT INTO `Etudiant` (`id_etudiant`,`id_personne`,`cne`,`filiere`,`niveau`,`annee_universitaire`) VALUES
(1,1,'N7GD000001','II-BDCC','2A',@annee);

INSERT INTO `Parrain` (`id_parrain`,`id_personne`,`grade`,`departement`,`bureau`) VALUES
(1,3,'Professeur','Département','B-104');

INSERT INTO `Personnel_administratif` (`id_personnel`,`id_personne`,`fonction`,`service`,`bureau`,`telephone_interne`,`role_workflow`) VALUES
(1,6,'Bureau de l''ADE','ADE ENSET','ADE-01','4101','ADE'),
(2,7,'Responsable de la Vie Estudiantine (activités para-universitaires)','Vie Estudiantine','VE-01','4100','RVE'),
(3,8,'Vice-Directeur Vie Étudiante, Entrepreneuriat et Inclusion','Vice-Direction VEEI','ADM-01','4102','ADMINISTRATION'),
(4,9,'Secrétaire générale','Secrétariat général','SG-01','4001','SG');

INSERT INTO `Club` (`id_club`,`nom_club`,`sigle`,`domaine`,`description`,`date_creation`,`email`,`statut`) VALUES
(1,'Club N7GD','N7GD','Technologie','Club N7GD de l''ENSET Mohammedia.',CURDATE(),'n7gd@enset-media.ac.ma','ACTIF');
INSERT INTO `Parrainer` (`id_parrain`,`id_club`,`date_debut_parrainage`,`date_fin_parrainage`) VALUES (1,1,CURDATE(),NULL);
INSERT INTO `Diriger_club` (`id_etudiant`,`id_club`,`poste`,`annee_poste_club`,`date_debut_poste`,`date_fin_poste`) VALUES (1,1,'Président',@annee,CURDATE(),NULL);
INSERT INTO `Adhesion` (`id_etudiant`,`id_club`,`fonction`,`date_adhesion`,`date_fin`) VALUES (1,1,'Président',CURDATE(),NULL);

INSERT INTO `Salle` (`id_salle`,`code`,`nom_salle`,`type`,`capacite`,`batiment`,`equipements`,`disponible`) VALUES
(1,'AMPHI-A','Amphithéâtre A','Amphithéâtre',250,'Bâtiment Principal','Vidéoprojecteur, Sonorisation, Micros HF',1),
(2,'CONF-B1','Salle de Conférences B1','Conférence',120,'Bâtiment B','Vidéoprojecteur, Tableau interactif',1),
(3,'LABO-C2','Laboratoire Robotique C2','Laboratoire',45,'Bâtiment C','Établis, Alimentations, Imprimantes 3D',1),
(4,'POLY-D1','Salle Polyvalente D1','Polyvalente',80,'Bâtiment D','Tables modulaires, Sonorisation portable',1),
(5,'AMPHI-B','Amphithéâtre B','Amphithéâtre',150,'Bâtiment Principal','Vidéoprojecteur, Sonorisation',1),
(6,'LABO-INFO','Laboratoire Informatique E1','Laboratoire',40,'Bâtiment E','40 postes, Vidéoprojecteur',1);

INSERT INTO `Materiel` (`id_materiel`,`categorie`,`designation`) VALUES
(1,'MATERIEL','Vidéoprojecteur'),(2,'MATERIEL','Micro sans fil'),(3,'MATERIEL','Sonorisation portable'),(4,'MATERIEL','Rallonge électrique'),
(5,'MATERIEL','Table pliante'),(6,'MATERIEL','Chaise supplémentaire'),(7,'MATERIEL','Tableau blanc mobile'),(8,'MATERIEL','Ordinateur portable (prêt)'),
(9,'MATERIEL','Banderole / kakémono'),(10,'MATERIEL','Appareil photo'),(11,'MATERIEL','Imprimante 3D'),(12,'MATERIEL','Routeur Wi-Fi'),
(13,'LOGISTIQUE','Restauration / pause café'),(14,'LOGISTIQUE','Eau et boissons'),(15,'LOGISTIQUE','Agents de sécurité'),(16,'LOGISTIQUE','Transport / navette'),
(17,'LOGISTIQUE','Hébergement des invités'),(18,'LOGISTIQUE','Nettoyage après activité'),(19,'LOGISTIQUE','Accès parking invités'),(20,'LOGISTIQUE','Personnel technique (électricien)');

-- Budget de l'ADE : à saisir dans l'application (aucune ligne au départ).
