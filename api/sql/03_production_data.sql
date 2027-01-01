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
