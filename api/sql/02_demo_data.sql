-- ============================================================================
-- ENSET - Données de DÉMONSTRATION (à lancer après 01_structure.sql)
--
--   mysql -u root -p --default-character-set=utf8mb4 < 02_demo_data.sql
--
-- ATTENTION : vide d'abord toutes les données (personnes, clubs, activités, salles, budgets…)
-- puis recharge le jeu de démonstration : utile pour remettre la démo à zéro.
-- Ne conserve que les données de référence (étapes du circuit, fiche ADE).
-- Dates relatives à la date d'exécution (CURDATE / NOW) : la démo reste « fraîche ».
-- Mot de passe commun de tous les comptes : Demo@2026 (haché en bcrypt, jamais en clair).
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
SET FOREIGN_KEY_CHECKS = 1;

SET @pwd = '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO';
SET @annee = '2026-2027';

-- ---------- 8.2 Personnes ----------
INSERT INTO `Personne` (`id_personne`,`nom`,`prenom`,`sexe`,`date_naissance`,`cin`,`email`,`telephone`,`mot_de_passe_hash`,`actif`) VALUES
(1,'Bennani','Youssef','M','2003-04-12','AB100001','y.bennani@enset-media.ac.ma','0611000001',@pwd,1),
(2,'El Idrissi','Salma','F','2003-09-21','AB100002','s.elidrissi@enset-media.ac.ma','0611000002',@pwd,1),
(3,'El Amrani','Said','M','1980-02-15','CD200001','s.elamrani@enset-media.ac.ma','0622000001',@pwd,1),
(4,'Tazi','Nadia','F','1983-07-08','CD200002','n.tazi@enset-media.ac.ma','0622000002',@pwd,1),
(5,'Chraibi','Karim','M','1978-11-30','CD200003','k.chraibi@enset-media.ac.ma','0622000003',@pwd,1),
(6,'Mansouri','Amine','M','1999-05-19','EF300001','ade@enset-media.ac.ma','0633000001',@pwd,1),
(7,'Alaoui','Rachid','M','1975-06-10','EF300003','rve@enset-media.ac.ma','0633000003',@pwd,1),
(8,'Idrissi','Khadija','F','1982-03-14','EF300002','admin@enset-media.ac.ma','0633000002',@pwd,1),
(9,'Lahlou','Samira','F','1977-03-03','EF300004','sg@enset-media.ac.ma','0633000004',@pwd,1),
(10,'Lazrak','Othmane','M','2003-04-04','AB100003','othmane.lazrak@enset-media.ac.ma','0600000003',@pwd,1),
(11,'Benjelloun','Imane','F','2004-05-05','AB100004','imane.benjelloun@enset-media.ac.ma','0600000004',@pwd,1),
(12,'Berrada','Anas','M','2005-06-06','AB100005','anas.berrada@enset-media.ac.ma','0600000005',@pwd,1),
(13,'Ouazzani','Kenza','F','2003-07-07','AB100006','kenza.ouazzani@enset-media.ac.ma','0600000006',@pwd,1),
(14,'Tahiri','Mehdi','M','2004-08-08','AB100007','mehdi.tahiri@enset-media.ac.ma','0600000007',@pwd,1),
(15,'Skalli','Hajar','F','2005-09-09','AB100008','hajar.skalli@enset-media.ac.ma','0600000008',@pwd,1),
(16,'Cherkaoui','Ilyas','M','2003-10-10','AB100009','ilyas.cherkaoui@enset-media.ac.ma','0600000009',@pwd,1),
(17,'Idrissi','Sara','F','2004-11-11','AB100010','sara.idrissi@enset-media.ac.ma','0600000010',@pwd,1),
(18,'Kettani','Reda','M','2005-12-12','AB100011','reda.kettani@enset-media.ac.ma','0600000011',@pwd,1),
(19,'Naciri','Lina','F','2003-01-13','AB100012','lina.naciri@enset-media.ac.ma','0600000012',@pwd,1),
(20,'Fennan','Zakaria','M','2004-02-14','AB100013','zakaria.fennan@enset-media.ac.ma','0600000013',@pwd,1),
(21,'Bouzidi','Yasmine','F','2005-03-15','AB100014','yasmine.bouzidi@enset-media.ac.ma','0600000014',@pwd,1),
(22,'Amrani','Soufiane','M','2003-04-16','AB100015','soufiane.amrani@enset-media.ac.ma','0600000015',@pwd,1),
(23,'Sebti','Meryem','F','2004-05-17','AB100016','meryem.sebti@enset-media.ac.ma','0600000016',@pwd,1),
(24,'Alami','Badr','M','2005-06-18','AB100017','badr.alami@enset-media.ac.ma','0600000017',@pwd,1),
(25,'Hajji','Nour','F','2003-07-19','AB100018','nour.hajji@enset-media.ac.ma','0600000018',@pwd,1),
(26,'Lamrani','Ayoub','M','2004-08-20','AB100019','ayoub.lamrani@enset-media.ac.ma','0600000019',@pwd,1),
(27,'Zouiten','Chaimae','F','2005-09-21','AB100020','chaimae.zouiten@enset-media.ac.ma','0600000020',@pwd,1),
(28,'Bennis','Walid','M','2003-10-22','AB100021','walid.bennis@enset-media.ac.ma','0600000021',@pwd,1),
(29,'Filali','Rania','F','2004-11-23','AB100022','rania.filali@enset-media.ac.ma','0600000022',@pwd,1),
(30,'Mernissi','Taha','M','2005-12-24','AB100023','taha.mernissi@enset-media.ac.ma','0600000023',@pwd,1),
(31,'Guessous','Aya','F','2003-01-25','AB100024','aya.guessous@enset-media.ac.ma','0600000024',@pwd,1),
(32,'Tounsi','Hamza','M','2004-02-26','AB100025','hamza.tounsi@enset-media.ac.ma','0600000025',@pwd,1),
(33,'Benslimane','Salwa','F','2005-03-27','AB100026','salwa.benslimane@enset-media.ac.ma','0600000026',@pwd,1),
(34,'Belkhayat','Driss','M','2003-04-01','AB100027','driss.belkhayat@enset-media.ac.ma','0600000027',@pwd,1),
(35,'Sqalli','Ghita','F','2004-05-02','AB100028','ghita.sqalli@enset-media.ac.ma','0600000028',@pwd,1),
(36,'Chami','Younes','M','2005-06-03','AB100029','younes.chami@enset-media.ac.ma','0600000029',@pwd,1),
(37,'Elalami','Mouna','F','2003-07-04','AB100030','mouna.elalami@enset-media.ac.ma','0600000030',@pwd,1);

-- ---------- 8.3 Étudiants (30) ----------
INSERT INTO `Etudiant` (`id_etudiant`,`id_personne`,`cne`,`filiere`,`niveau`,`annee_universitaire`) VALUES
(1,1,'R130000001','II-BDCC','2A',@annee),
(2,2,'R130000002','GTR','2A',@annee),
(3,10,'R130000003','GEER','1A',@annee),
(4,11,'R130000004','GMSI','2A',@annee),
(5,12,'R130000005','GLSID','3A',@annee),
(6,13,'R130000006','II-BDCC','1A',@annee),
(7,14,'R130000007','GTR','2A',@annee),
(8,15,'R130000008','GEER','3A',@annee),
(9,16,'R130000009','GMSI','1A',@annee),
(10,17,'R130000010','GLSID','2A',@annee),
(11,18,'R130000011','II-BDCC','3A',@annee),
(12,19,'R130000012','GTR','1A',@annee),
(13,20,'R130000013','GEER','2A',@annee),
(14,21,'R130000014','GMSI','3A',@annee),
(15,22,'R130000015','GLSID','1A',@annee),
(16,23,'R130000016','II-BDCC','2A',@annee),
(17,24,'R130000017','GTR','3A',@annee),
(18,25,'R130000018','GEER','1A',@annee),
(19,26,'R130000019','GMSI','2A',@annee),
(20,27,'R130000020','GLSID','3A',@annee),
(21,28,'R130000021','II-BDCC','1A',@annee),
(22,29,'R130000022','GTR','2A',@annee),
(23,30,'R130000023','GEER','3A',@annee),
(24,31,'R130000024','GMSI','1A',@annee),
(25,32,'R130000025','GLSID','2A',@annee),
(26,33,'R130000026','II-BDCC','3A',@annee),
(27,34,'R130000027','GTR','1A',@annee),
(28,35,'R130000028','GEER','2A',@annee),
(29,36,'R130000029','GMSI','3A',@annee),
(30,37,'R130000030','GLSID','1A',@annee);

-- ---------- 8.4 Parrains, personnel ----------
INSERT INTO `Parrain` (`id_parrain`,`id_personne`,`grade`,`departement`,`bureau`) VALUES
(1,3,'Professeur Habilité','Génie Électrique','B-104'),
(2,4,'Professeur Assistant','Mathématiques & Informatique','A-208'),
(3,5,'Professeur PES','Humanités & Langues','C-102');

INSERT INTO `Personnel_administratif` (`id_personnel`,`id_personne`,`fonction`,`service`,`bureau`,`telephone_interne`,`role_workflow`) VALUES
(1,6,'Trésorier / Logistique ADE','ADE ENSET','ADE-01','4101','ADE'),
(2,7,'Responsable de la Vie Estudiantine (activités para-universitaires)','Vie Estudiantine','VE-01','4100','RVE'),
(3,8,'Vice-Directeur Vie Étudiante, Entrepreneuriat et Inclusion','Vice-Direction VEEI','ADM-01','4102','ADMINISTRATION'),
(4,9,'Secrétaire générale','Secrétariat général','SG-01','4001','SG');

-- ---------- 8.5 Clubs, parrainages ----------
INSERT INTO `Club` (`id_club`,`nom_club`,`sigle`,`domaine`,`description`,`date_creation`,`email`,`statut`) VALUES
(1,'Club Robotique ENSET','CRENSET','Technologie','Conception de robots autonomes, systèmes embarqués et compétitions.','2018-10-01','robotique@enset-media.ac.ma','ACTIF'),
(2,'Club Informatique & IA','CIIA','Numérique','Développement logiciel, cybersécurité, data science et hackathons.','2019-10-01','ciia@enset-media.ac.ma','ACTIF'),
(3,'Club Arts & Culture ENSET','CAC','Culture','Théâtre, musique, photographie et événements culturels du campus.','2017-10-01','arts@enset-media.ac.ma','ACTIF');

INSERT INTO `Parrainer` (`id_parrain`,`id_club`,`date_debut_parrainage`,`date_fin_parrainage`) VALUES
(3,1,'2023-09-15','2025-09-14'),
(1,1,'2025-09-15',NULL),
(2,2,'2025-09-15',NULL),
(3,3,'2025-09-15',NULL);

-- ---------- 8.6 Bureaux des clubs (mandat en cours) ----------
INSERT INTO `Diriger_club` (`id_etudiant`,`id_club`,`poste`,`annee_poste_club`,`date_debut_poste`,`date_fin_poste`) VALUES
(1,1,'Président',@annee,'2026-09-15',NULL),
(5,1,'Président','2025-2026','2025-09-20','2026-06-30'),
(6,1,'Trésorier','2025-2026','2025-09-20','2026-06-30'),
(3,1,'Vice-président',@annee,'2026-09-15',NULL),
(4,1,'Secrétaire général',@annee,'2026-09-15',NULL),
(5,1,'Trésorier',@annee,'2026-09-15',NULL),
(11,2,'Président',@annee,'2026-09-15',NULL),
(2,2,'Vice-président',@annee,'2026-09-15',NULL),
(12,2,'Secrétaire général',@annee,'2026-09-15',NULL),
(13,2,'Trésorier',@annee,'2026-09-15',NULL),
(19,3,'Président',@annee,'2026-09-15',NULL),
(20,3,'Vice-président',@annee,'2026-09-15',NULL),
(21,3,'Secrétaire général',@annee,'2026-09-15',NULL);

-- ---------- 8.7 Adhésions (le président et le bureau sont aussi adhérents) ----------
-- L'étudiant 9 a quitté le club Robotique en juin puis l'a rejoint : deux périodes conservées.
INSERT INTO `Adhesion` (`id_etudiant`,`id_club`,`fonction`,`date_adhesion`,`date_fin`) VALUES
(1,1,'Président','2026-09-15',NULL),
(3,1,'Vice-président','2026-09-15',NULL),
(4,1,'Secrétaire général','2026-09-15',NULL),
(5,1,'Trésorier','2026-09-15',NULL),
(11,2,'Président','2026-09-15',NULL),
(2,2,'Vice-président','2026-09-15',NULL),
(12,2,'Secrétaire général','2026-09-15',NULL),
(13,2,'Trésorier','2026-09-15',NULL),
(19,3,'Président','2026-09-15',NULL),
(20,3,'Vice-président','2026-09-15',NULL),
(21,3,'Secrétaire général','2026-09-15',NULL),
(6,1,'Membre','2026-09-16',NULL),
(7,1,'Membre','2026-10-17',NULL),
(8,1,'Membre','2026-09-18',NULL),
(9,1,'Membre','2026-10-19',NULL),
(10,1,'Membre','2026-09-20',NULL),
(14,2,'Membre','2026-09-24',NULL),
(15,2,'Membre','2026-10-10',NULL),
(16,2,'Membre','2026-09-11',NULL),
(17,2,'Membre','2026-10-12',NULL),
(18,2,'Membre','2026-09-13',NULL),
(4,2,'Membre','2026-09-14',NULL),
(22,3,'Membre','2026-09-17',NULL),
(23,3,'Membre','2026-10-18',NULL),
(24,3,'Membre','2026-09-19',NULL),
(25,3,'Membre','2026-10-20',NULL),
(9,1,'Membre','2025-10-05','2026-06-30');

-- ---------- 8.8 Bureau de l'ADE (étudiants, mandat en cours) ----------
INSERT INTO `Mandat_ADE` (`id_etudiant`,`poste`,`annee_universitaire`,`date_debut`,`date_fin`) VALUES
(26,'Président','2026-2027','2026-09-20',NULL),
(30,'Président','2025-2026','2025-09-25','2026-06-30'),
(29,'Trésorier','2025-2026','2025-09-25','2026-06-30'),
(27,'Vice-président','2026-2027','2026-09-20',NULL),
(28,'Trésorier','2026-2027','2026-09-20',NULL),
(29,'Responsable événements','2026-2027','2026-09-20',NULL),
(30,'Membre','2026-2027','2026-09-20',NULL);

-- ---------- 8.9 Salles ----------
INSERT INTO `Salle` (`id_salle`,`code`,`nom_salle`,`type`,`capacite`,`batiment`,`equipements`,`disponible`) VALUES
(1,'AMPHI-A','Amphithéâtre A','Amphithéâtre',250,'Bâtiment Principal','Vidéoprojecteur, Sonorisation, Micros HF',1),
(2,'CONF-B1','Salle de Conférences B1','Conférence',120,'Bâtiment B','Vidéoprojecteur, Tableau interactif',1),
(3,'LABO-C2','Laboratoire Robotique C2','Laboratoire',45,'Bâtiment C','Établis, Alimentations, Imprimantes 3D',1),
(4,'POLY-D1','Salle Polyvalente D1','Polyvalente',80,'Bâtiment D','Tables modulaires, Sonorisation portable',1),
(5,'AMPHI-B','Amphithéâtre B','Amphithéâtre',150,'Bâtiment Principal','Vidéoprojecteur, Sonorisation',1),
(6,'LABO-INFO','Laboratoire Informatique E1','Laboratoire',40,'Bâtiment E','40 postes, Vidéoprojecteur (en travaux)',0);

-- ---------- 8.9b Catalogue matériel & logistique ----------
INSERT INTO `Materiel` (`id_materiel`,`categorie`,`designation`) VALUES
(1,'MATERIEL','Vidéoprojecteur'),(2,'MATERIEL','Micro sans fil'),(3,'MATERIEL','Sonorisation portable'),(4,'MATERIEL','Rallonge électrique'),
(5,'MATERIEL','Table pliante'),(6,'MATERIEL','Chaise supplémentaire'),(7,'MATERIEL','Tableau blanc mobile'),(8,'MATERIEL','Ordinateur portable (prêt)'),
(9,'MATERIEL','Banderole / kakémono'),(10,'MATERIEL','Appareil photo'),(11,'MATERIEL','Imprimante 3D'),(12,'MATERIEL','Routeur Wi-Fi'),
(13,'LOGISTIQUE','Restauration / pause café'),(14,'LOGISTIQUE','Eau et boissons'),(15,'LOGISTIQUE','Agents de sécurité'),(16,'LOGISTIQUE','Transport / navette'),
(17,'LOGISTIQUE','Hébergement des invités'),(18,'LOGISTIQUE','Nettoyage après activité'),(19,'LOGISTIQUE','Accès parking invités'),(20,'LOGISTIQUE','Personnel technique (électricien)');

-- ---------- 8.10 Budget ADE ----------
INSERT INTO `Budget_ADE` (`annee_universitaire`,`semestre`,`montant`,`date_debut`,`date_fin`) VALUES
('2025-2026','S2',90000.00,'2026-02-01','2026-07-31'),
('2026-2027','S1',120000.00,'2026-09-01','2027-02-28'),
('2026-2027','S2',100000.00,'2027-03-01','2027-07-31');

-- ---------- 8.11 Activités (un exemple par état du circuit) ----------
INSERT INTO `Activite` (`id_activite`,`reference`,`titre`,`type`,`description`,`objectifs`,`public_cible`,`date_debut`,`date_fin`,`heure_debut`,`heure_fin`,`nb_participants_prevus`,`budget_prevu`,`subvention_accordee`,`intervenants`,`logistique_requise`,`logistique_detail`,`statut`,`date_creation`,`date_soumission`,`id_etudiant_createur`,`id_etape_courante`) VALUES
(1,'ACT-2026-001','Journée Portes Ouvertes Robotique','Journée portes ouvertes','Démonstrations de robots et ateliers d’initiation pour les étudiants de première année.','Faire découvrir la robotique et recruter de nouveaux membres.','Étudiants 1A-2A',CURDATE() - INTERVAL 45 DAY,CURDATE() - INTERVAL 45 DAY,'14:00:00','18:00:00',120,3500.00,2000,'Équipe du club Robotique',0,NULL,'CLOTUREE',CURDATE() - INTERVAL 62 DAY,CURDATE() - INTERVAL 61 DAY,1,6),
(2,'ACT-2026-002','Hackathon IA 48h','Hackathon','48 heures pour concevoir un prototype d’IA au service du campus.','Encourager le travail en équipe et la culture data.','Tous niveaux',CURDATE() + INTERVAL 20 DAY,CURDATE() + INTERVAL 21 DAY,'09:00:00','18:00:00',80,12000.00,7000,'Ingénieurs partenaires, jury externe',1,'Branchements électriques pour 80 postes, 80 repas par jour, connexion Internet renforcée','ACCEPTEE',CURDATE() - INTERVAL 38 DAY,CURDATE() - INTERVAL 37 DAY,11,5),
(3,'ACT-2026-003','Atelier Arduino','Atelier','Initiation à la programmation de microcontrôleurs.','Maîtriser les bases d’Arduino.','1A-2A',CURDATE() + INTERVAL 25 DAY,CURDATE() + INTERVAL 25 DAY,'14:00:00','17:00:00',40,1500.00,NULL,'Membres du club Robotique',0,NULL,'EN_ATTENTE_PARRAINS',CURDATE() - INTERVAL 3 DAY,CURDATE() - INTERVAL 2 DAY,1,2),
(4,'ACT-2026-004','Conférence Cybersécurité','Conférence','Conférence sur les menaces actuelles et les bonnes pratiques.','Sensibiliser aux risques numériques.','Tous niveaux',CURDATE() + INTERVAL 14 DAY,CURDATE() + INTERVAL 14 DAY,'10:00:00','12:00:00',150,2000.00,NULL,'M. Karim Tazi, expert sécurité',0,NULL,'EN_ATTENTE_ADE',CURDATE() - INTERVAL 8 DAY,CURDATE() - INTERVAL 7 DAY,11,3),
(5,'ACT-2026-005','Soirée culturelle de fin de semestre','Soirée','Musique, théâtre et projections organisés par le club Arts & Culture.','Rassembler la communauté étudiante.','Tous niveaux',CURDATE() + INTERVAL 12 DAY,CURDATE() + INTERVAL 12 DAY,'18:00:00','22:00:00',200,6000.00,NULL,'Troupe de théâtre du club',0,NULL,'EN_ATTENTE_ADMINISTRATION',CURDATE() - INTERVAL 14 DAY,CURDATE() - INTERVAL 13 DAY,19,4),
(6,'ACT-2026-006','Tournoi e-sport inter-filières','Compétition','Tournoi amical entre filières (brouillon non encore soumis).','Favoriser la cohésion entre filières.','Tous niveaux',CURDATE() + INTERVAL 18 DAY,CURDATE() + INTERVAL 18 DAY,'13:00:00','19:00:00',60,1800.00,NULL,'Arbitres du club',0,NULL,'BROUILLON',CURDATE() - INTERVAL 1 DAY,NULL,2,1),
(7,'ACT-2026-007','Gala annuel ENSET','Gala','Soirée de gala avec remise de prix et dîner.','Valoriser les réussites de l’année.','Étudiants et invités',CURDATE() + INTERVAL 30 DAY,CURDATE() + INTERVAL 30 DAY,'19:00:00','23:00:00',250,15000.00,NULL,'Présentateur professionnel, traiteur',1,'Traiteur (250 couverts), sécurité, sonorisation et éclairage de scène','EN_ATTENTE_RESPONSABLE',CURDATE() - INTERVAL 25 DAY,CURDATE() - INTERVAL 24 DAY,20,6),
(8,'ACT-2026-008','Collecte de dons solidaire','Action sociale','Collecte de vêtements et de fournitures scolaires.','Soutenir des associations locales.','Tous niveaux',CURDATE() + INTERVAL 8 DAY,CURDATE() + INTERVAL 8 DAY,'10:00:00','16:00:00',40,300.00,NULL,'Bénévoles du club',0,NULL,'REFUSEE_PARRAIN',CURDATE() - INTERVAL 6 DAY,CURDATE() - INTERVAL 5 DAY,19,2),
(9,'ACT-2026-009','Sortie au salon de la robotique','Sortie','Visite d’un salon professionnel avec ateliers.','Rencontrer des entreprises du secteur.','2A-3A',CURDATE() + INTERVAL 16 DAY,CURDATE() + INTERVAL 16 DAY,'08:00:00','18:00:00',25,4000.00,NULL,'Guide du salon',0,NULL,'REFUSEE_ADE',CURDATE() - INTERVAL 12 DAY,CURDATE() - INTERVAL 11 DAY,1,3),
(10,'ACT-2026-010','Workshop Python pour la data','Atelier','Atelier pratique sur pandas et la visualisation.','Acquérir les bases de l’analyse de données.','1A-2A',CURDATE() + INTERVAL 6 DAY,CURDATE() + INTERVAL 6 DAY,'14:00:00','17:00:00',35,500.00,500,'Membres du club Informatique & IA',0,NULL,'ACCEPTEE',CURDATE() - INTERVAL 20 DAY,CURDATE() - INTERVAL 19 DAY,11,6),
(11,'ACT-2026-011','Exposition photo du campus','Exposition','Exposition des meilleurs clichés du concours photo.','Valoriser la création artistique étudiante.','Tous niveaux',CURDATE() + INTERVAL 22 DAY,CURDATE() + INTERVAL 22 DAY,'10:00:00','17:00:00',100,2500.00,NULL,'Photographes du club',0,NULL,'REFUSEE_ADMINISTRATION',CURDATE() - INTERVAL 18 DAY,CURDATE() - INTERVAL 17 DAY,19,4),
(12,'ACT-2026-012','Soirée jeux de société','Soirée','Soirée conviviale ouverte à tous les étudiants.','Créer du lien entre les étudiants.','Tous niveaux',CURDATE() + INTERVAL 40 DAY,CURDATE() + INTERVAL 40 DAY,'18:00:00','22:00:00',90,3000.00,NULL,'Animateurs du club',1,'Sécurité et sonorisation pour la soirée','REFUSEE_SG',CURDATE() - INTERVAL 16 DAY,CURDATE() - INTERVAL 15 DAY,20,5);

INSERT INTO `Organiser` (`id_club`,`id_activite`,`est_initiateur`) VALUES
(1,1,1),
(2,2,1),
(1,2,0),
(1,3,1),
(2,3,0),
(2,4,1),
(3,5,1),
(2,6,1),
(3,7,1),
(3,8,1),
(1,9,1),
(2,10,1),
(3,11,1),
(3,12,1);

-- ---------- 8.12 Historique des décisions (Validation) ----------
INSERT INTO `Validation` (`decision`,`motif_refus`,`date_decision`,`ancien_statut`,`nouveau_statut`,`id_activite`,`id_etape`,`id_personne`,`id_club`) VALUES
('ACCEPTE',NULL,NOW() - INTERVAL 61 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',1,1,1,1),
('ACCEPTE',NULL,NOW() - INTERVAL 60 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',1,2,3,1),
('ACCEPTE',NULL,NOW() - INTERVAL 59 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',1,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 58 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_RESPONSABLE',1,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 57 DAY,'EN_ATTENTE_RESPONSABLE','ACCEPTEE',1,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 37 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',2,1,18,2),
('ACCEPTE',NULL,NOW() - INTERVAL 36 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_PARRAINS',2,2,4,2),
('ACCEPTE',NULL,NOW() - INTERVAL 35 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',2,2,3,1),
('ACCEPTE',NULL,NOW() - INTERVAL 34 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',2,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 33 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_RESPONSABLE',2,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 32 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_SG',2,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 30 DAY,'EN_ATTENTE_SG','ACCEPTEE',2,5,9,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 2 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',3,1,1,1),
('ACCEPTE',NULL,NOW() - INTERVAL 1 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_PARRAINS',3,2,3,1),
('ACCEPTE',NULL,NOW() - INTERVAL 7 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',4,1,18,2),
('ACCEPTE',NULL,NOW() - INTERVAL 6 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',4,2,4,2),
('ACCEPTE',NULL,NOW() - INTERVAL 13 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',5,1,26,3),
('ACCEPTE',NULL,NOW() - INTERVAL 12 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',5,2,5,3),
('ACCEPTE',NULL,NOW() - INTERVAL 11 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',5,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 24 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',7,1,27,3),
('ACCEPTE',NULL,NOW() - INTERVAL 23 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',7,2,5,3),
('ACCEPTE',NULL,NOW() - INTERVAL 22 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',7,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 20 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_RESPONSABLE',7,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 5 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',8,1,26,3),
('REFUSE','Calendrier chargé : proposer une date après la période des examens.',NOW() - INTERVAL 4 DAY,'EN_ATTENTE_PARRAINS','REFUSEE_PARRAIN',8,2,5,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 11 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',9,1,1,1),
('ACCEPTE',NULL,NOW() - INTERVAL 10 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',9,2,3,1),
('ACCEPTE',NULL,NOW() - INTERVAL 19 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',10,1,18,2),
('ACCEPTE',NULL,NOW() - INTERVAL 18 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',10,2,4,2),
('ACCEPTE',NULL,NOW() - INTERVAL 17 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',10,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 16 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_RESPONSABLE',10,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 15 DAY,'EN_ATTENTE_RESPONSABLE','ACCEPTEE',10,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 17 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',11,1,26,3),
('ACCEPTE',NULL,NOW() - INTERVAL 16 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',11,2,5,3),
('ACCEPTE',NULL,NOW() - INTERVAL 15 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',11,3,6,NULL),
('REFUSE','Dossier incomplet : le programme détaillé et la liste des intervenants sont à compléter.',NOW() - INTERVAL 14 DAY,'EN_ATTENTE_ADMINISTRATION','REFUSEE_ADMINISTRATION',11,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 15 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',12,1,27,3),
('ACCEPTE',NULL,NOW() - INTERVAL 14 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',12,2,5,3),
('ACCEPTE',NULL,NOW() - INTERVAL 13 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_ADMINISTRATION',12,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 12 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_RESPONSABLE',12,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 11 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_SG',12,6,7,NULL),
('REFUSE','Sécurité et sonorisation indisponibles à cette date.',NOW() - INTERVAL 9 DAY,'EN_ATTENTE_SG','REFUSEE_SG',12,5,9,NULL),
('REFUSE','Budget supérieur à l’enveloppe disponible : réduire la demande ou la répartir sur le semestre suivant.',NOW() - INTERVAL 9 DAY,'EN_ATTENTE_ADE','REFUSEE_ADE',9,3,6,NULL);

-- ---------- 8.13 Réservations de salles (confirmées à l'acceptation finale) ----------
INSERT INTO `Reserver` (`id_activite`,`id_salle`,`date_reservation`,`heure_debut_res`,`heure_fin_res`,`statut_reservation`) VALUES
(1,3,CURDATE() - INTERVAL 45 DAY,'14:00:00','18:00:00','CONFIRMEE'),
(2,2,CURDATE() + INTERVAL 20 DAY,'09:00:00','18:00:00','CONFIRMEE'),
(2,2,CURDATE() + INTERVAL 21 DAY,'09:00:00','18:00:00','CONFIRMEE'),
(3,3,CURDATE() + INTERVAL 25 DAY,'14:00:00','17:00:00','EN_ATTENTE'),
(4,1,CURDATE() + INTERVAL 14 DAY,'10:00:00','12:00:00','EN_ATTENTE'),
(5,4,CURDATE() + INTERVAL 12 DAY,'18:00:00','22:00:00','EN_ATTENTE'),
(7,1,CURDATE() + INTERVAL 30 DAY,'19:00:00','23:00:00','CONFIRMEE'),
(8,4,CURDATE() + INTERVAL 8 DAY,'10:00:00','16:00:00','ANNULEE'),
(9,4,CURDATE() + INTERVAL 16 DAY,'08:00:00','18:00:00','ANNULEE'),
(10,3,CURDATE() + INTERVAL 6 DAY,'14:00:00','17:00:00','CONFIRMEE'),
(11,5,CURDATE() + INTERVAL 22 DAY,'10:00:00','17:00:00','ANNULEE'),
(12,1,CURDATE() + INTERVAL 40 DAY,'18:00:00','22:00:00','ANNULEE');

-- ---------- 8.14 Documents (fiche générée par l'ADE, autorisation, affiche versionnée) ----------
-- Les fichiers référencés sont générés par l'API ; les lignes servent à la démonstration de l'historique.
-- Les colonnes de réception papier restent disponibles mais ne font plus partie du circuit.
INSERT INTO `Document` (`type`,`fichier`,`mime`,`taille`,`date_generation`,`version`,`recu_papier`,`date_reception_papier`,`date_depot`,`id_activite`,`id_personnel_emetteur`,`id_etudiant_deposant`,`id_personnel_recepteur`) VALUES
('FICHE_ACTIVITE','storage/documents/fiche_activite_1_v1.html','text/html',6200,NOW() - INTERVAL 59 DAY,1,0,NULL,NULL,1,1,NULL,NULL),
('FICHE_ACTIVITE','storage/documents/fiche_activite_2_v1.html','text/html',6200,NOW() - INTERVAL 34 DAY,1,0,NULL,NULL,2,1,NULL,NULL),
('FICHE_ACTIVITE','storage/documents/fiche_activite_5_v1.html','text/html',6200,NOW() - INTERVAL 11 DAY,1,0,NULL,NULL,5,1,NULL,NULL),
('FICHE_ACTIVITE','storage/documents/fiche_activite_7_v1.html','text/html',6200,NOW() - INTERVAL 22 DAY,1,0,NULL,NULL,7,1,NULL,NULL),
('FICHE_ACTIVITE','storage/documents/fiche_activite_10_v1.html','text/html',6200,NOW() - INTERVAL 17 DAY,1,0,NULL,NULL,10,1,NULL,NULL),
('FICHE_ACTIVITE','storage/documents/fiche_activite_11_v1.html','text/html',6200,NOW() - INTERVAL 15 DAY,1,0,NULL,NULL,11,1,NULL,NULL),
('FICHE_ACTIVITE','storage/documents/fiche_activite_12_v1.html','text/html',6200,NOW() - INTERVAL 13 DAY,1,0,NULL,NULL,12,1,NULL,NULL),
('AUTORISATION','storage/documents/autorisation_1_v1.html','text/html',4800,NOW() - INTERVAL 57 DAY,1,0,NULL,NULL,1,3,NULL,NULL),
('AUTORISATION','storage/documents/autorisation_2_v1.html','text/html',4800,NOW() - INTERVAL 30 DAY,1,0,NULL,NULL,2,4,NULL,NULL),
('AUTORISATION','storage/documents/autorisation_10_v1.html','text/html',4800,NOW() - INTERVAL 15 DAY,1,0,NULL,NULL,10,3,NULL,NULL),
('AFFICHE','storage/documents/affiche_1_v1.pdf','application/pdf',184000,NOW() - INTERVAL 50 DAY,1,0,NULL,NULL,1,1,NULL,NULL),
('AFFICHE','storage/documents/affiche_1_v2.pdf','application/pdf',191000,NOW() - INTERVAL 48 DAY,2,0,NULL,NULL,1,1,NULL,NULL);

-- ---------- 8.15 Bilan, présences, prix, photos (activité 1 clôturée) ----------
INSERT INTO `Bilan` (`id_activite`,`resume`,`points_forts`,`difficultes`,`nb_participants_reel`,`nb_invites`,`budget_reel`,`date_saisie`,`id_etudiant_auteur`) VALUES
(1,'Journée réussie avec huit stands de démonstration et une forte affluence en début d''après-midi.','Stands interactifs, bonne participation des 1A, démonstration du robot suiveur de ligne.','Salle trop petite en fin de journée ; matériel de démonstration arrivé en retard.',96,8,3200.00,NOW() - INTERVAL 43 DAY,1);

INSERT INTO `Participer` (`id_activite`,`id_etudiant`,`present`,`date_pointage`) VALUES
(1,1,1,NOW() - INTERVAL 45 DAY),
(1,3,1,NOW() - INTERVAL 45 DAY),
(1,4,1,NOW() - INTERVAL 45 DAY),
(1,5,1,NOW() - INTERVAL 45 DAY),
(1,6,1,NOW() - INTERVAL 45 DAY),
(1,7,1,NOW() - INTERVAL 45 DAY),
(1,8,0,NOW() - INTERVAL 45 DAY),
(1,9,1,NOW() - INTERVAL 45 DAY),
(1,10,1,NOW() - INTERVAL 45 DAY),
(1,14,1,NOW() - INTERVAL 45 DAY),
(1,15,0,NOW() - INTERVAL 45 DAY),
(1,16,1,NOW() - INTERVAL 45 DAY),
(1,17,1,NOW() - INTERVAL 45 DAY);

INSERT INTO `Prix` (`id_activite`,`intitule`,`rang`,`laureat`,`id_etudiant`,`montant`) VALUES
(1,'Meilleur stand',1,'Équipe Robot suiveur de ligne',5,500.00),
(1,'Prix du public',2,'Équipe Bras robotisé',7,300.00);

INSERT INTO `Photo` (`id_activite`,`fichier`,`legende`,`mime`,`taille`,`date_ajout`) VALUES
(1,'storage/photos/act1_stand1.jpg','Stand de démonstration du robot suiveur de ligne','image/jpeg',412000,NOW() - INTERVAL 43 DAY),
(1,'storage/photos/act1_foule.jpg','Affluence en début d''après-midi','image/jpeg',388000,NOW() - INTERVAL 43 DAY);


-- ---------- Événement organisé directement par l'ADE (sans club ni parrain) ----------
INSERT INTO `Activite` (`id_activite`,`reference`,`titre`,`type`,`description`,`objectifs`,`public_cible`,`date_debut`,`date_fin`,`heure_debut`,`heure_fin`,`nb_participants_prevus`,`budget_prevu`,`intervenants`,`logistique_requise`,`logistique_detail`,`statut`,`date_creation`,`date_soumission`,`organisateur_type`,`id_etudiant_createur`,`id_personnel_createur`,`id_etape_courante`) VALUES
(13,'ACT-2026-013','Journée d’intégration des nouveaux étudiants','Journée d’intégration','Journée d’accueil, visite du campus et présentation des clubs aux nouveaux étudiants.','Faciliter l’intégration des étudiants de première année.','Étudiants 1A',CURDATE() + INTERVAL 35 DAY,CURDATE() + INTERVAL 35 DAY,'09:00:00','16:00:00',180,5000.00,'Bureau de l’ADE',1,'Sonorisation, rafraîchissements et signalétique pour 180 personnes','EN_ATTENTE_SG',CURDATE() - INTERVAL 2 DAY,CURDATE() - INTERVAL 2 DAY,'ADE',NULL,1,5);
INSERT INTO `Validation` (`decision`,`motif_refus`,`date_decision`,`ancien_statut`,`nouveau_statut`,`id_activite`,`id_etape`,`id_personne`,`id_club`) VALUES
('ACCEPTE',NULL,NOW() - INTERVAL 2 DAY,NULL,'EN_ATTENTE_ADMINISTRATION',13,1,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 2 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_RESPONSABLE',13,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 1 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_SG',13,6,7,NULL);
INSERT INTO `Reserver` (`id_activite`,`id_salle`,`date_reservation`,`heure_debut_res`,`heure_fin_res`,`statut_reservation`) VALUES
(13,4,CURDATE() + INTERVAL 35 DAY,'09:00:00','16:00:00','CONFIRMEE');
INSERT INTO `Document` (`type`,`fichier`,`mime`,`taille`,`date_generation`,`version`,`recu_papier`,`id_activite`,`id_personnel_emetteur`) VALUES
('FICHE_ACTIVITE','storage/documents/fiche_activite_13_v1.html','text/html',6200,NOW() - INTERVAL 2 DAY,1,0,13,1);

-- ---------- 8.16 Notifications ----------
INSERT INTO `Notification` (`id_personne`,`id_activite`,`type`,`message`,`lu`,`date_creation`) VALUES
(4,3,'workflow','Nouvelle activité à examiner : « Atelier Arduino » (club Robotique).',0,NOW() - INTERVAL 3 DAY),
(1,3,'workflow','Le parrain du club Robotique a accepté « Atelier Arduino » ; l’avis du club Informatique & IA est attendu.',0,NOW() - INTERVAL 2 DAY),
(6,4,'workflow','Nouvelle activité à vérifier : « Conférence Cybersécurité ».',0,NOW() - INTERVAL 6 DAY),
(8,5,'workflow','« Soirée culturelle de fin de semestre » est à valider : matériel et salle.',0,NOW() - INTERVAL 11 DAY),
(7,7,'workflow','« Gala annuel ENSET » a été accepté par la Vice-Direction : décision finale attendue.',0,NOW() - INTERVAL 20 DAY),
(9,13,'workflow','Visa logistique requis pour « Journée d’intégration des nouveaux étudiants » (sonorisation, signalétique).',0,NOW() - INTERVAL 1 DAY),
(26,8,'refus','« Collecte de dons solidaire » a été refusée par le parrain : calendrier chargé.',0,NOW() - INTERVAL 5 DAY),
(1,9,'refus','« Sortie au salon de la robotique » a été refusée par l’ADE : budget supérieur à l’enveloppe.',1,NOW() - INTERVAL 9 DAY),
(26,11,'refus','« Exposition photo du campus » a été refusée par la Vice-Direction : dossier incomplet.',0,NOW() - INTERVAL 16 DAY),
(27,12,'refus','« Soirée jeux de société » a été refusée par le Secrétariat général.',0,NOW() - INTERVAL 13 DAY),
(18,2,'validation','« Hackathon IA 48h » est validée. Vous pouvez imprimer l’autorisation.',1,NOW() - INTERVAL 26 DAY),
(1,1,'bilan','Le bilan de « Journée Portes Ouvertes Robotique » a été archivé.',1,NOW() - INTERVAL 43 DAY);

-- ---------- 8.17 Journal d'audit ----------
INSERT INTO `Journal_audit` (`date_evenement`,`id_personne`,`action`,`cible`,`detail`) VALUES
(NOW() - INTERVAL 1 DAY,1,'login.ok','y.bennani@enset-media.ac.ma',NULL),
(NOW() - INTERVAL 2 DAY,3,'login.ok','s.elamrani@enset-media.ac.ma',NULL),
(NOW() - INTERVAL 2 DAY,NULL,'login.fail','inconnu@enset-media.ac.ma','compte inconnu'),
(NOW() - INTERVAL 3 DAY,6,'login.ok','ade@enset-media.ac.ma',NULL),
(NOW() - INTERVAL 26 DAY,8,'workflow.decision','ACT-2026-002','VALIDATION_ADMINISTRATION : ACCEPTE'),
(NOW() - INTERVAL 24 DAY,9,'workflow.decision','ACT-2026-002','VISA_SG : ACCEPTE'),
(NOW() - INTERVAL 5 DAY,3,'workflow.decision','ACT-2026-008','AVIS_PARRAIN : REFUSE'),
(NOW() - INTERVAL 40 DAY,7,'budget.update','2026-2027 S1','enveloppe 120000');

-- ---------- 8.18 Créneaux bloqués par l'Administration ----------
INSERT INTO `Creneau_bloque` (`id_salle`,`date_blocage`,`heure_debut`,`heure_fin`,`motif`,`id_personne`) VALUES
(1, CURDATE() + INTERVAL 10 DAY, '08:00:00', '12:00:00', 'Examens du semestre', 8),
(4, CURDATE() + INTERVAL 14 DAY, '14:00:00', '18:00:00', 'Maintenance vidéoprojecteur', 8);

-- Besoins des activités (2 et 13 : accordés par la Vice-Direction ; 3 : en attente d'examen ; 5 : retenus par l'ADE, décision de la Vice-Direction attendue)
INSERT INTO `Besoin_activite` (`id_activite`,`id_materiel`,`quantite`,`approuve`,`quantite_approuvee`,`approuve_admin`) VALUES
(2,1,2,1,2,1),(2,12,1,1,1,1),(2,8,10,1,6,1),(2,13,1,1,1,1),
(3,4,5,NULL,NULL,NULL),(3,5,6,NULL,NULL,NULL),
(5,3,1,1,1,NULL),(5,2,4,1,4,NULL),(5,15,2,1,2,NULL),
(13,1,1,1,1,1),(13,9,3,1,3,1),(13,14,1,1,1,1);

-- Fin du script.
