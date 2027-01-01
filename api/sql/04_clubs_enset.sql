-- ============================================================================
-- ENSET Mohammedia - Jeu de test COMPLÉMENTAIRE : clubs réels, noms marocains
--
--   mysql -u root -p --default-character-set=utf8mb4 < 04_clubs_enset.sql
--
-- À lancer APRÈS 01_structure.sql + 02_demo_data.sql (ou schema.sql). Il AJOUTE des données
-- sans rien effacer du jeu de démonstration ; il est relançable (il retire d'abord ses propres
-- lignes : identifiants >= 101 pour les clubs, parrains, activités ; >= 201 pour les personnes étudiantes).
--
-- Contenu : 7 clubs, 7 parrains, 7 bureaux de 5 membres, des adhérents, et 12 activités réparties sur
-- tous les états du circuit (brouillon, attente parrains/ADE/Administration/SG, acceptée, refusées, clôturée).
-- Réutilise le personnel de la démo (ADE, RVE, Administration, SG) et les salles 1 à 5.
-- Mot de passe commun : Demo@2026 (bcrypt). Adresses : prenom.nom@enset-media.ac.ma
--
-- Clubs inspirés de clubs réels de l'ENSET Mohammedia : GDG on Campus, ENSPEC, Mechatronics Club,
-- Enactus, Rotaract, ENSET Podcast. « Club Sportif ENSET » est générique : à confirmer/renommer.
-- Les personnes, adresses, CIN et CNE sont FICTIFS.
-- ============================================================================
USE `n7sl`;
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
DELETE FROM `Notification` WHERE `id_activite` >= 101 OR `id_personne` >= 101;
DELETE FROM `Journal_audit` WHERE `id_personne` >= 101;
DELETE FROM `Participer` WHERE `id_activite` >= 101;
DELETE FROM `Bilan` WHERE `id_activite` >= 101;
DELETE FROM `Prix` WHERE `id_activite` >= 101;
DELETE FROM `Photo` WHERE `id_activite` >= 101;
DELETE FROM `Document` WHERE `id_activite` >= 101;
DELETE FROM `Reserver` WHERE `id_activite` >= 101;
DELETE FROM `Validation` WHERE `id_activite` >= 101;
DELETE FROM `Organiser` WHERE `id_activite` >= 101 OR `id_club` >= 101;
DELETE FROM `Activite` WHERE `id_activite` >= 101;
DELETE FROM `Adhesion` WHERE `id_club` >= 101;
DELETE FROM `Diriger_club` WHERE `id_club` >= 101;
DELETE FROM `Parrainer` WHERE `id_club` >= 101;
DELETE FROM `Club` WHERE `id_club` >= 101;
DELETE FROM `Etudiant` WHERE `id_etudiant` >= 101;
DELETE FROM `Parrain` WHERE `id_parrain` >= 101;
DELETE FROM `Personne` WHERE `id_personne` >= 101;
SET FOREIGN_KEY_CHECKS = 1;

SET @pwd = '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO';
SET @annee = '2026-2027';

-- ---------- Parrains (personnes 101-107, parrains 101-107) ----------
INSERT INTO `Personne` (`id_personne`,`nom`,`prenom`,`sexe`,`date_naissance`,`cin`,`email`,`telephone`,`mot_de_passe_hash`,`actif`) VALUES
(101,'Benhaddou','Abdelilah','M','1976-03-21','PA400001','abdelilah.benhaddou@enset-media.ac.ma','0660000000',@pwd,1),
(102,'El Ouazzani','Fatima Zahra','F','1984-09-02','PA400002','fatimazahra.elouazzani@enset-media.ac.ma','0660000001',@pwd,1),
(103,'Lakhdar','Hicham','M','1979-12-11','PA400003','hicham.lakhdar@enset-media.ac.ma','0660000002',@pwd,1),
(104,'Moutawakil','Latifa','F','1981-05-27','PA400004','latifa.moutawakil@enset-media.ac.ma','0660000003',@pwd,1),
(105,'El Fassi','Driss','M','1974-08-16','PA400005','driss.elfassi@enset-media.ac.ma','0660000004',@pwd,1),
(106,'Benkirane','Najat','F','1986-01-30','PA400006','najat.benkirane@enset-media.ac.ma','0660000005',@pwd,1),
(107,'Ziani','Abderrahim','M','1982-10-09','PA400007','abderrahim.ziani@enset-media.ac.ma','0660000006',@pwd,1);
INSERT INTO `Parrain` (`id_parrain`,`id_personne`,`grade`,`departement`,`bureau`) VALUES
(101,101,'Professeur Habilité','Génie Électrique','B-110'),
(102,102,'Professeur Assistant','Mathématiques & Informatique','A-212'),
(103,103,'Professeur Habilité','Génie Mécanique','B-205'),
(104,104,'Professeur PES','Langues & Communication','C-104'),
(105,105,'Professeur PES','Management & Économie','D-102'),
(106,106,'Professeur Assistant','Humanités & Langues','C-108'),
(107,107,'Professeur Assistant','Génie Électrique','B-114');

-- ---------- Clubs et parrainages ----------
INSERT INTO `Club` (`id_club`,`nom_club`,`sigle`,`domaine`,`description`,`date_creation`,`email`,`statut`) VALUES
(101,'GDG on Campus ENSET Mohammedia','GDG','Numérique','Communauté étudiante Google Developer Groups : conférences, study jams, DevFest et ateliers cloud, web et IA.','2019-10-01','gdg@enset-media.ac.ma','ACTIF'),
(102,'English Speaking Club ENSET (ENSPEC)','ENSPEC','Langues','Pratique de l’anglais : débats, public speaking, ateliers d’écriture et soirées thématiques.','2018-10-01','enspec@enset-media.ac.ma','ACTIF'),
(103,'Mechatronics Club ENSET Mohammedia','MECHA','Technologie','Mécatronique, robotique, impression 3D et participation aux compétitions techniques.','2017-10-01','mechatronics@enset-media.ac.ma','ACTIF'),
(104,'Enactus ENSET Mohammedia','ENACTUS','Entrepreneuriat','Projets entrepreneuriaux à impact social et participation aux compétitions nationales Enactus.','2020-10-01','enactus@enset-media.ac.ma','ACTIF'),
(105,'Rotaract ENSET Mohammedia','ROTARACT','Action sociale','Service à la communauté : campagnes de don de sang, collectes solidaires et actions citoyennes.','2018-10-01','rotaract@enset-media.ac.ma','ACTIF'),
(106,'ENSET Podcast','N7POD','Médias','Podcast étudiant : interviews d’ingénieurs, retours d’expérience et vie du campus.','2021-10-01','podcast@enset-media.ac.ma','ACTIF'),
(107,'Club Sportif ENSET','CSE','Sport','Tournois inter-filières, courses solidaires et pratique sportive régulière sur le campus.','2019-10-01','sport@enset-media.ac.ma','ACTIF');
INSERT INTO `Parrainer` (`id_parrain`,`id_club`,`date_debut_parrainage`,`date_fin_parrainage`) VALUES
(102,101,'2025-09-15',NULL),
(104,102,'2025-09-15',NULL),
(101,103,'2025-09-15',NULL),
(103,103,'2025-09-15',NULL),
(105,104,'2025-09-15',NULL),
(106,105,'2025-09-15',NULL),
(106,106,'2025-09-15',NULL),
(102,106,'2025-09-15',NULL),
(107,107,'2025-09-15',NULL);

-- ---------- Étudiants (personnes 201+, étudiants 101+) ----------
INSERT INTO `Personne` (`id_personne`,`nom`,`prenom`,`sexe`,`date_naissance`,`cin`,`email`,`telephone`,`mot_de_passe_hash`,`actif`) VALUES
(201,'Amrani','Youssef','M','2002-01-01','BK500001','youssef.amrani@enset-media.ac.ma','0670000000',@pwd,1),
(202,'Tazi','Salma','F','2003-06-08','BK500002','salma.tazi@enset-media.ac.ma','0670000001',@pwd,1),
(203,'Alaoui','Ayoub','M','2004-11-15','BK500003','ayoub.alaoui@enset-media.ac.ma','0670000002',@pwd,1),
(204,'Chraibi','Imane','F','2005-04-22','BK500004','imane.chraibi@enset-media.ac.ma','0670000003',@pwd,1),
(205,'Benjelloun','Mehdi','M','2002-09-01','BK500005','mehdi.benjelloun@enset-media.ac.ma','0670000004',@pwd,1),
(206,'Bouazza','Kenza','F','2003-02-08','BK500006','kenza.bouazza@enset-media.ac.ma','0670000005',@pwd,1),
(207,'Amghar','Reda','M','2004-07-15','BK500007','reda.amghar@enset-media.ac.ma','0670000006',@pwd,1),
(208,'Bouhlal','Hajar','F','2005-12-22','BK500008','hajar.bouhlal@enset-media.ac.ma','0670000007',@pwd,1),
(209,'El Khattabi','Anas','M','2002-05-01','BK500009','anas.elkhattabi@enset-media.ac.ma','0670000008',@pwd,1),
(210,'Ait Lahcen','Sara','F','2003-10-08','BK500010','sara.aitlahcen@enset-media.ac.ma','0670000009',@pwd,1),
(211,'Zerouali','Hamza','M','2004-03-15','BK500011','hamza.zerouali@enset-media.ac.ma','0670000010',@pwd,1),
(212,'Benali','Lina','F','2005-08-22','BK500012','lina.benali@enset-media.ac.ma','0670000011',@pwd,1),
(213,'Haddad','Zakaria','M','2002-01-01','BK500013','zakaria.haddad@enset-media.ac.ma','0670000012',@pwd,1),
(214,'El Mejjati','Yasmine','F','2003-06-08','BK500014','yasmine.elmejjati@enset-media.ac.ma','0670000013',@pwd,1),
(215,'Ouahbi','Oussama','M','2004-11-15','BK500015','oussama.ouahbi@enset-media.ac.ma','0670000014',@pwd,1),
(216,'Lamghari','Meryem','F','2005-04-22','BK500016','meryem.lamghari@enset-media.ac.ma','0670000015',@pwd,1),
(217,'Boukhari','Soufiane','M','2002-09-01','BK500017','soufiane.boukhari@enset-media.ac.ma','0670000016',@pwd,1),
(218,'Er-Rachidi','Nour','F','2003-02-08','BK500018','nour.errachidi@enset-media.ac.ma','0670000017',@pwd,1),
(219,'Maaroufi','Yassine','M','2004-07-15','BK500019','yassine.maaroufi@enset-media.ac.ma','0670000018',@pwd,1),
(220,'Tadlaoui','Chaimae','F','2005-12-22','BK500020','chaimae.tadlaoui@enset-media.ac.ma','0670000019',@pwd,1),
(221,'Chakir','Ilyas','M','2002-05-01','BK500021','ilyas.chakir@enset-media.ac.ma','0670000020',@pwd,1),
(222,'El Gharbi','Rania','F','2003-10-08','BK500022','rania.elgharbi@enset-media.ac.ma','0670000021',@pwd,1),
(223,'Moussaoui','Amine','M','2004-03-15','BK500023','amine.moussaoui@enset-media.ac.ma','0670000022',@pwd,1),
(224,'Sabri','Aya','F','2005-08-22','BK500024','aya.sabri@enset-media.ac.ma','0670000023',@pwd,1),
(225,'Bakkali','Hicham','M','2002-01-01','BK500025','hicham.bakkali@enset-media.ac.ma','0670000024',@pwd,1),
(226,'Daoudi','Salwa','F','2003-06-08','BK500026','salwa.daoudi@enset-media.ac.ma','0670000025',@pwd,1),
(227,'Fassi Fihri','Badr','M','2004-11-15','BK500027','badr.fassifihri@enset-media.ac.ma','0670000026',@pwd,1),
(228,'Jabri','Ghita','F','2005-04-22','BK500028','ghita.jabri@enset-media.ac.ma','0670000027',@pwd,1),
(229,'Karimi','Taha','M','2002-09-01','BK500029','taha.karimi@enset-media.ac.ma','0670000028',@pwd,1),
(230,'Lahrach','Zineb','F','2003-02-08','BK500030','zineb.lahrach@enset-media.ac.ma','0670000029',@pwd,1),
(231,'Mouhsine','Mohamed Amine','M','2004-07-15','BK500031','mohamedamine.mouhsine@enset-media.ac.ma','0670000030',@pwd,1),
(232,'Nejjar','Soukaina','F','2005-12-22','BK500032','soukaina.nejjar@enset-media.ac.ma','0670000031',@pwd,1),
(233,'Ouali','Abdelhak','M','2002-05-01','BK500033','abdelhak.ouali@enset-media.ac.ma','0670000032',@pwd,1),
(234,'Raji','Ikram','F','2003-10-08','BK500034','ikram.raji@enset-media.ac.ma','0670000033',@pwd,1),
(235,'Slimani','Nabil','M','2004-03-15','BK500035','nabil.slimani@enset-media.ac.ma','0670000034',@pwd,1),
(236,'Tijani','Btissam','F','2005-08-22','BK500036','btissam.tijani@enset-media.ac.ma','0670000035',@pwd,1),
(237,'Yacoubi','Walid','M','2002-01-01','BK500037','walid.yacoubi@enset-media.ac.ma','0670000036',@pwd,1),
(238,'Zniber','Houda','F','2003-06-08','BK500038','houda.zniber@enset-media.ac.ma','0670000037',@pwd,1),
(239,'El Hamdaoui','Imad','M','2004-11-15','BK500039','imad.elhamdaoui@enset-media.ac.ma','0670000038',@pwd,1),
(240,'Boussouf','Fatima Ezzahra','F','2005-04-22','BK500040','fatimaezzahra.boussouf@enset-media.ac.ma','0670000039',@pwd,1),
(241,'Hilali','Brahim','M','2002-09-01','BK500041','brahim.hilali@enset-media.ac.ma','0670000040',@pwd,1),
(242,'Benzakour','Asmae','F','2003-02-08','BK500042','asmae.benzakour@enset-media.ac.ma','0670000041',@pwd,1),
(243,'Charaf','Saad','M','2004-07-15','BK500043','saad.charaf@enset-media.ac.ma','0670000042',@pwd,1),
(244,'El Yousfi','Khadija','F','2005-12-22','BK500044','khadija.elyousfi@enset-media.ac.ma','0670000043',@pwd,1),
(245,'Aboulkacem','Marouane','M','2002-05-01','BK500045','marouane.aboulkacem@enset-media.ac.ma','0670000044',@pwd,1),
(246,'Ghanimi','Wiam','F','2003-10-08','BK500046','wiam.ghanimi@enset-media.ac.ma','0670000045',@pwd,1),
(247,'Mekouar','Khalid','M','2004-03-15','BK500047','khalid.mekouar@enset-media.ac.ma','0670000046',@pwd,1),
(248,'Rhazi','Oumaima','F','2005-08-22','BK500048','oumaima.rhazi@enset-media.ac.ma','0670000047',@pwd,1),
(249,'Sefrioui','Younes','M','2002-01-01','BK500049','younes.sefrioui@enset-media.ac.ma','0670000048',@pwd,1),
(250,'Taoufik','Hafsa','F','2003-06-08','BK500050','hafsa.taoufik@enset-media.ac.ma','0670000049',@pwd,1);
INSERT INTO `Etudiant` (`id_etudiant`,`id_personne`,`cne`,`filiere`,`niveau`,`annee_universitaire`) VALUES
(101,201,'R132000001','II-BDCC','1A',@annee),
(102,202,'R132000002','GTR','1A',@annee),
(103,203,'R132000003','GEER','2A',@annee),
(104,204,'R132000004','GMSI','2A',@annee),
(105,205,'R132000005','GLSID','3A',@annee),
(106,206,'R132000006','II-BDCC','3A',@annee),
(107,207,'R132000007','GTR','1A',@annee),
(108,208,'R132000008','GEER','1A',@annee),
(109,209,'R132000009','GMSI','2A',@annee),
(110,210,'R132000010','GLSID','2A',@annee),
(111,211,'R132000011','II-BDCC','3A',@annee),
(112,212,'R132000012','GTR','3A',@annee),
(113,213,'R132000013','GEER','1A',@annee),
(114,214,'R132000014','GMSI','1A',@annee),
(115,215,'R132000015','GLSID','2A',@annee),
(116,216,'R132000016','II-BDCC','2A',@annee),
(117,217,'R132000017','GTR','3A',@annee),
(118,218,'R132000018','GEER','3A',@annee),
(119,219,'R132000019','GMSI','1A',@annee),
(120,220,'R132000020','GLSID','1A',@annee),
(121,221,'R132000021','II-BDCC','2A',@annee),
(122,222,'R132000022','GTR','2A',@annee),
(123,223,'R132000023','GEER','3A',@annee),
(124,224,'R132000024','GMSI','3A',@annee),
(125,225,'R132000025','GLSID','1A',@annee),
(126,226,'R132000026','II-BDCC','1A',@annee),
(127,227,'R132000027','GTR','2A',@annee),
(128,228,'R132000028','GEER','2A',@annee),
(129,229,'R132000029','GMSI','3A',@annee),
(130,230,'R132000030','GLSID','3A',@annee),
(131,231,'R132000031','II-BDCC','1A',@annee),
(132,232,'R132000032','GTR','1A',@annee),
(133,233,'R132000033','GEER','2A',@annee),
(134,234,'R132000034','GMSI','2A',@annee),
(135,235,'R132000035','GLSID','3A',@annee),
(136,236,'R132000036','II-BDCC','3A',@annee),
(137,237,'R132000037','GTR','1A',@annee),
(138,238,'R132000038','GEER','1A',@annee),
(139,239,'R132000039','GMSI','2A',@annee),
(140,240,'R132000040','GLSID','2A',@annee),
(141,241,'R132000041','II-BDCC','3A',@annee),
(142,242,'R132000042','GTR','3A',@annee),
(143,243,'R132000043','GEER','1A',@annee),
(144,244,'R132000044','GMSI','1A',@annee),
(145,245,'R132000045','GLSID','2A',@annee),
(146,246,'R132000046','II-BDCC','2A',@annee),
(147,247,'R132000047','GTR','3A',@annee),
(148,248,'R132000048','GEER','3A',@annee),
(149,249,'R132000049','GMSI','1A',@annee),
(150,250,'R132000050','GLSID','1A',@annee);

-- ---------- Bureaux ----------
INSERT INTO `Diriger_club` (`id_etudiant`,`id_club`,`poste`,`annee_poste_club`,`date_debut_poste`,`date_fin_poste`) VALUES
(101,101,'Président',@annee,'2026-09-15',NULL),
(102,101,'Vice-président',@annee,'2026-09-15',NULL),
(103,101,'Secrétaire général',@annee,'2026-09-15',NULL),
(104,101,'Trésorier',@annee,'2026-09-15',NULL),
(105,101,'Responsable communication',@annee,'2026-09-15',NULL),
(106,102,'Président',@annee,'2026-09-15',NULL),
(107,102,'Vice-président',@annee,'2026-09-15',NULL),
(108,102,'Secrétaire général',@annee,'2026-09-15',NULL),
(109,102,'Trésorier',@annee,'2026-09-15',NULL),
(110,102,'Responsable communication',@annee,'2026-09-15',NULL),
(111,103,'Président',@annee,'2026-09-15',NULL),
(112,103,'Vice-président',@annee,'2026-09-15',NULL),
(113,103,'Secrétaire général',@annee,'2026-09-15',NULL),
(114,103,'Trésorier',@annee,'2026-09-15',NULL),
(115,103,'Responsable communication',@annee,'2026-09-15',NULL),
(116,104,'Président',@annee,'2026-09-15',NULL),
(117,104,'Vice-président',@annee,'2026-09-15',NULL),
(118,104,'Secrétaire général',@annee,'2026-09-15',NULL),
(119,104,'Trésorier',@annee,'2026-09-15',NULL),
(120,104,'Responsable communication',@annee,'2026-09-15',NULL),
(121,105,'Président',@annee,'2026-09-15',NULL),
(122,105,'Vice-président',@annee,'2026-09-15',NULL),
(123,105,'Secrétaire général',@annee,'2026-09-15',NULL),
(124,105,'Trésorier',@annee,'2026-09-15',NULL),
(125,105,'Responsable communication',@annee,'2026-09-15',NULL),
(126,106,'Président',@annee,'2026-09-15',NULL),
(127,106,'Vice-président',@annee,'2026-09-15',NULL),
(128,106,'Secrétaire général',@annee,'2026-09-15',NULL),
(129,106,'Trésorier',@annee,'2026-09-15',NULL),
(130,106,'Responsable communication',@annee,'2026-09-15',NULL),
(131,107,'Président',@annee,'2026-09-15',NULL),
(132,107,'Vice-président',@annee,'2026-09-15',NULL),
(133,107,'Secrétaire général',@annee,'2026-09-15',NULL),
(134,107,'Trésorier',@annee,'2026-09-15',NULL),
(135,107,'Responsable communication',@annee,'2026-09-15',NULL);

-- ---------- Adhésions (le bureau est aussi adhérent) ----------
INSERT INTO `Adhesion` (`id_etudiant`,`id_club`,`fonction`,`date_adhesion`,`date_fin`) VALUES
(101,101,'Président','2026-09-15',NULL),
(102,101,'Vice-président','2026-09-15',NULL),
(103,101,'Secrétaire général','2026-09-15',NULL),
(104,101,'Trésorier','2026-09-15',NULL),
(105,101,'Responsable communication','2026-09-15',NULL),
(106,102,'Président','2026-09-15',NULL),
(107,102,'Vice-président','2026-09-15',NULL),
(108,102,'Secrétaire général','2026-09-15',NULL),
(109,102,'Trésorier','2026-09-15',NULL),
(110,102,'Responsable communication','2026-09-15',NULL),
(111,103,'Président','2026-09-15',NULL),
(112,103,'Vice-président','2026-09-15',NULL),
(113,103,'Secrétaire général','2026-09-15',NULL),
(114,103,'Trésorier','2026-09-15',NULL),
(115,103,'Responsable communication','2026-09-15',NULL),
(116,104,'Président','2026-09-15',NULL),
(117,104,'Vice-président','2026-09-15',NULL),
(118,104,'Secrétaire général','2026-09-15',NULL),
(119,104,'Trésorier','2026-09-15',NULL),
(120,104,'Responsable communication','2026-09-15',NULL),
(121,105,'Président','2026-09-15',NULL),
(122,105,'Vice-président','2026-09-15',NULL),
(123,105,'Secrétaire général','2026-09-15',NULL),
(124,105,'Trésorier','2026-09-15',NULL),
(125,105,'Responsable communication','2026-09-15',NULL),
(126,106,'Président','2026-09-15',NULL),
(127,106,'Vice-président','2026-09-15',NULL),
(128,106,'Secrétaire général','2026-09-15',NULL),
(129,106,'Trésorier','2026-09-15',NULL),
(130,106,'Responsable communication','2026-09-15',NULL),
(131,107,'Président','2026-09-15',NULL),
(132,107,'Vice-président','2026-09-15',NULL),
(133,107,'Secrétaire général','2026-09-15',NULL),
(134,107,'Trésorier','2026-09-15',NULL),
(135,107,'Responsable communication','2026-09-15',NULL),
(136,101,'Membre','2026-09-16',NULL),
(136,104,'Membre','2026-10-05',NULL),
(137,102,'Membre','2026-09-17',NULL),
(138,103,'Membre','2026-09-18',NULL),
(139,104,'Membre','2026-09-19',NULL),
(139,107,'Membre','2026-10-08',NULL),
(140,105,'Membre','2026-09-20',NULL),
(141,106,'Membre','2026-09-21',NULL),
(142,107,'Membre','2026-09-22',NULL),
(142,103,'Membre','2026-10-11',NULL),
(143,101,'Membre','2026-09-23',NULL),
(144,102,'Membre','2026-09-24',NULL),
(145,103,'Membre','2026-09-25',NULL),
(145,106,'Membre','2026-10-14',NULL),
(146,104,'Membre','2026-09-26',NULL),
(147,105,'Membre','2026-09-27',NULL),
(148,106,'Membre','2026-09-16',NULL),
(148,102,'Membre','2026-10-17',NULL),
(149,107,'Membre','2026-09-17',NULL),
(150,101,'Membre','2026-09-18',NULL);

-- ---------- Activités (dates relatives à CURDATE) ----------
INSERT INTO `Activite` (`id_activite`,`reference`,`titre`,`type`,`description`,`objectifs`,`public_cible`,`date_debut`,`date_fin`,`heure_debut`,`heure_fin`,`nb_participants_prevus`,`budget_prevu`,`subvention_accordee`,`intervenants`,`logistique_requise`,`logistique_detail`,`statut`,`date_creation`,`date_soumission`,`id_etudiant_createur`,`id_etape_courante`) VALUES
(101,'ACT-2026-101','DevFest ENSET Mohammedia','Conférence','Journée de conférences et d’ateliers Google Developer Groups sur le cloud, le web et l’IA.','Réunir la communauté tech de l’école et des invités du secteur.','Tous niveaux',CURDATE() + INTERVAL 27 DAY,CURDATE() + INTERVAL 27 DAY,'09:00:00','18:00:00',200,9000.00,5000,'Speakers GDG Casablanca et Rabat',1,'Sonorisation, captation vidéo et déjeuner pour 200 personnes','ACCEPTEE',CURDATE() - INTERVAL 40 DAY,CURDATE() - INTERVAL 39 DAY,101,5),
(102,'ACT-2026-102','Study Jam Google Cloud','Atelier','Atelier guidé pour obtenir ses premiers badges Google Cloud Skills Boost.','Initier les étudiants au cloud computing.','1A-2A',CURDATE() + INTERVAL 9 DAY,CURDATE() + INTERVAL 9 DAY,'14:00:00','17:00:00',40,300.00,NULL,'Membres du GDG',0,NULL,'EN_ATTENTE_ADE',CURDATE() - INTERVAL 8 DAY,CURDATE() - INTERVAL 7 DAY,101,3),
(103,'ACT-2026-103','English Debate Night','Compétition','Soirée de débats en anglais entre filières, avec jury enseignant.','Développer l’aisance orale en anglais.','Tous niveaux',CURDATE() + INTERVAL 11 DAY,CURDATE() + INTERVAL 11 DAY,'18:00:00','21:00:00',80,1200.00,800,'Jury : enseignants du département Langues',0,NULL,'ACCEPTEE',CURDATE() - INTERVAL 25 DAY,CURDATE() - INTERVAL 24 DAY,106,4),
(104,'ACT-2026-104','Public Speaking Workshop','Atelier','Atelier pratique de prise de parole en public et de storytelling.','Gagner en confiance pour les soutenances et entretiens.','2A-3A',CURDATE() + INTERVAL 19 DAY,CURDATE() + INTERVAL 19 DAY,'14:00:00','17:00:00',30,400.00,NULL,'Coach externe bénévole',0,NULL,'EN_ATTENTE_PARRAINS',CURDATE() - INTERVAL 3 DAY,CURDATE() - INTERVAL 2 DAY,106,2),
(105,'ACT-2026-105','Concours de robots suiveurs de ligne','Compétition','Compétition inter-écoles de robots suiveurs de ligne avec remise de prix.','Promouvoir la robotique et la mécatronique.','Étudiants et lycéens',CURDATE() + INTERVAL 28 DAY,CURDATE() + INTERVAL 28 DAY,'09:00:00','17:00:00',90,6500.00,NULL,'Jury : enseignants de Génie Électrique et Mécanique',0,NULL,'EN_ATTENTE_ADMINISTRATION',CURDATE() - INTERVAL 15 DAY,CURDATE() - INTERVAL 14 DAY,111,4),
(106,'ACT-2026-106','Atelier impression 3D','Atelier','Initiation à la modélisation et à l’impression 3D de pièces mécaniques.','Maîtriser la chaîne CAO vers impression 3D.','1A-2A',CURDATE() + INTERVAL 5 DAY,CURDATE() + INTERVAL 5 DAY,'14:00:00','17:00:00',25,600.00,600,'Membres du Mechatronics Club',0,NULL,'ACCEPTEE',CURDATE() - INTERVAL 22 DAY,CURDATE() - INTERVAL 21 DAY,111,4),
(107,'ACT-2026-107','Pitch Day Entrepreneuriat','Conférence','Présentation de projets étudiants devant un panel d’entrepreneurs et d’investisseurs.','Encourager l’esprit d’entreprendre et l’impact social.','Tous niveaux',CURDATE() + INTERVAL 23 DAY,CURDATE() + INTERVAL 23 DAY,'10:00:00','16:00:00',120,5000.00,NULL,'Entrepreneurs et mentors du réseau Enactus',1,'Sonorisation, scène, accueil et pause café pour 120 personnes','EN_ATTENTE_SG',CURDATE() - INTERVAL 20 DAY,CURDATE() - INTERVAL 19 DAY,116,5),
(108,'ACT-2026-108','Marché solidaire des artisans','Action sociale','Vente de produits de coopératives locales au profit d’un projet social.','Soutenir des coopératives de la région.','Tous niveaux',CURDATE() + INTERVAL 15 DAY,CURDATE() + INTERVAL 15 DAY,'10:00:00','16:00:00',60,800.00,NULL,'Représentantes de coopératives',0,NULL,'REFUSEE_PARRAIN',CURDATE() - INTERVAL 9 DAY,CURDATE() - INTERVAL 8 DAY,116,2),
(109,'ACT-2026-109','Campagne de don de sang','Action sociale','Collecte de sang avec le centre régional de transfusion sanguine.','Sensibiliser au don de sang et collecter des poches.','Tous niveaux',CURDATE() + INTERVAL 4 DAY,CURDATE() + INTERVAL 4 DAY,'09:00:00','15:00:00',150,500.00,500,'Équipe mobile du centre de transfusion',0,NULL,'ACCEPTEE',CURDATE() - INTERVAL 28 DAY,CURDATE() - INTERVAL 27 DAY,121,4),
(110,'ACT-2026-110','Gala caritatif Rotaract','Gala','Dîner de gala dont les recettes financent des fournitures scolaires en milieu rural.','Collecter des fonds pour une action de solidarité.','Étudiants et invités',CURDATE() + INTERVAL 33 DAY,CURDATE() + INTERVAL 33 DAY,'19:00:00','23:00:00',150,14000.00,NULL,'Traiteur et animateur professionnel',0,NULL,'REFUSEE_ADE',CURDATE() - INTERVAL 14 DAY,CURDATE() - INTERVAL 13 DAY,121,3),
(111,'ACT-2026-111','Enregistrement live : parcours d’ingénieurs','Conférence','Enregistrement public d’un épisode avec trois anciens de l’école.','Partager des retours d’expérience avec les futurs ingénieurs.','Tous niveaux',CURDATE() + INTERVAL 17 DAY,CURDATE() + INTERVAL 17 DAY,'15:00:00','17:00:00',60,300.00,NULL,'Anciens lauréats (invités)',0,NULL,'BROUILLON',CURDATE() - INTERVAL 1 DAY,NULL,126,1),
(112,'ACT-2026-112','Tournoi d’échecs inter-filières','Compétition','Tournoi d’échecs par équipes de filière.','Favoriser la cohésion entre filières.','Tous niveaux',CURDATE() - INTERVAL 30 DAY,CURDATE() - INTERVAL 30 DAY,'14:00:00','18:00:00',48,400.00,400,'Arbitres du club',0,NULL,'CLOTUREE',CURDATE() - INTERVAL 52 DAY,CURDATE() - INTERVAL 51 DAY,131,4);
INSERT INTO `Organiser` (`id_club`,`id_activite`,`est_initiateur`) VALUES
(101,101,1),
(101,102,1),
(102,103,1),
(102,104,1),
(103,105,1),
(103,106,1),
(104,107,1),
(104,108,1),
(105,109,1),
(105,110,1),
(106,111,1),
(107,112,1);

-- ---------- Historique des décisions ----------
INSERT INTO `Validation` (`decision`,`motif_refus`,`date_decision`,`ancien_statut`,`nouveau_statut`,`id_activite`,`id_etape`,`id_personne`,`id_club`) VALUES
('ACCEPTE',NULL,NOW() - INTERVAL 39 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',101,1,201,101),
('ACCEPTE',NULL,NOW() - INTERVAL 38 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',101,2,102,101),
('ACCEPTE',NULL,NOW() - INTERVAL 37 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',101,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 37 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',101,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 36 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_SG',101,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 35 DAY,'EN_ATTENTE_SG','ACCEPTEE',101,5,9,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 7 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',102,1,201,101),
('ACCEPTE',NULL,NOW() - INTERVAL 6 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',102,2,102,101),
('ACCEPTE',NULL,NOW() - INTERVAL 24 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',103,1,206,102),
('ACCEPTE',NULL,NOW() - INTERVAL 23 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',103,2,104,102),
('ACCEPTE',NULL,NOW() - INTERVAL 22 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',103,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 22 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',103,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 21 DAY,'EN_ATTENTE_ADMINISTRATION','ACCEPTEE',103,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 2 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',104,1,206,102),
('ACCEPTE',NULL,NOW() - INTERVAL 14 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',105,1,211,103),
('ACCEPTE',NULL,NOW() - INTERVAL 13 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',105,2,101,103),
('ACCEPTE',NULL,NOW() - INTERVAL 12 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',105,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 12 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',105,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 21 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',106,1,211,103),
('ACCEPTE',NULL,NOW() - INTERVAL 20 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',106,2,101,103),
('ACCEPTE',NULL,NOW() - INTERVAL 19 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',106,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 19 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',106,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 18 DAY,'EN_ATTENTE_ADMINISTRATION','ACCEPTEE',106,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 19 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',107,1,216,104),
('ACCEPTE',NULL,NOW() - INTERVAL 18 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',107,2,105,104),
('ACCEPTE',NULL,NOW() - INTERVAL 17 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',107,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 17 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',107,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 16 DAY,'EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_SG',107,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 8 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',108,1,216,104),
('REFUSE','Dossier à compléter : préciser le programme et proposer une date hors période d’examens.',NOW() - INTERVAL 7 DAY,'EN_ATTENTE_PARRAINS','REFUSEE_PARRAIN',108,2,105,104),
('ACCEPTE',NULL,NOW() - INTERVAL 27 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',109,1,221,105),
('ACCEPTE',NULL,NOW() - INTERVAL 26 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',109,2,106,105),
('ACCEPTE',NULL,NOW() - INTERVAL 25 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',109,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 25 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',109,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 24 DAY,'EN_ATTENTE_ADMINISTRATION','ACCEPTEE',109,4,8,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 13 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',110,1,221,105),
('ACCEPTE',NULL,NOW() - INTERVAL 12 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',110,2,106,105),
('REFUSE','Budget supérieur à l’enveloppe disponible : réduire la demande ou la répartir sur le semestre suivant.',NOW() - INTERVAL 11 DAY,'EN_ATTENTE_ADE','REFUSEE_ADE',110,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 51 DAY,'BROUILLON','EN_ATTENTE_PARRAINS',112,1,231,107),
('ACCEPTE',NULL,NOW() - INTERVAL 50 DAY,'EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE',112,2,107,107),
('ACCEPTE',NULL,NOW() - INTERVAL 49 DAY,'EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE',112,3,6,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 49 DAY,'EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION',112,6,7,NULL),
('ACCEPTE',NULL,NOW() - INTERVAL 48 DAY,'EN_ATTENTE_ADMINISTRATION','ACCEPTEE',112,4,8,NULL);

-- ---------- Réservations de salles ----------
INSERT INTO `Reserver` (`id_activite`,`id_salle`,`date_reservation`,`heure_debut_res`,`heure_fin_res`,`statut_reservation`) VALUES
(101,1,CURDATE() + INTERVAL 27 DAY,'09:00:00','18:00:00','CONFIRMEE'),
(102,2,CURDATE() + INTERVAL 9 DAY,'14:00:00','17:00:00','EN_ATTENTE'),
(103,4,CURDATE() + INTERVAL 11 DAY,'18:00:00','21:00:00','CONFIRMEE'),
(104,2,CURDATE() + INTERVAL 19 DAY,'14:00:00','17:00:00','EN_ATTENTE'),
(105,3,CURDATE() + INTERVAL 28 DAY,'09:00:00','17:00:00','EN_ATTENTE'),
(106,3,CURDATE() + INTERVAL 5 DAY,'14:00:00','17:00:00','CONFIRMEE'),
(107,5,CURDATE() + INTERVAL 23 DAY,'10:00:00','16:00:00','EN_ATTENTE'),
(108,4,CURDATE() + INTERVAL 15 DAY,'10:00:00','16:00:00','ANNULEE'),
(109,4,CURDATE() + INTERVAL 4 DAY,'09:00:00','15:00:00','CONFIRMEE'),
(110,1,CURDATE() + INTERVAL 33 DAY,'19:00:00','23:00:00','ANNULEE'),
(112,4,CURDATE() - INTERVAL 30 DAY,'14:00:00','18:00:00','CONFIRMEE');

-- ---------- Bilan, présences et prix de l'activité clôturée (112) ----------
INSERT INTO `Bilan` (`id_activite`,`resume`,`points_forts`,`difficultes`,`nb_participants_reel`,`nb_invites`,`budget_reel`,`date_saisie`,`id_etudiant_auteur`) VALUES
(112,'Tournoi réussi : douze équipes de filière et une finale très disputée.','Bonne ambiance, arbitrage rigoureux, forte participation des 1A.','Salle un peu juste pour la finale.',46,4,350.00,NOW() - INTERVAL 28 DAY,131);
INSERT INTO `Participer` (`id_activite`,`id_etudiant`,`present`,`date_pointage`) VALUES
(112,131,1,NOW() - INTERVAL 30 DAY),
(112,132,0,NOW() - INTERVAL 30 DAY),
(112,133,1,NOW() - INTERVAL 30 DAY),
(112,134,1,NOW() - INTERVAL 30 DAY),
(112,135,1,NOW() - INTERVAL 30 DAY),
(112,141,1,NOW() - INTERVAL 30 DAY),
(112,142,1,NOW() - INTERVAL 30 DAY),
(112,143,1,NOW() - INTERVAL 30 DAY),
(112,144,0,NOW() - INTERVAL 30 DAY),
(112,145,1,NOW() - INTERVAL 30 DAY),
(112,146,1,NOW() - INTERVAL 30 DAY),
(112,147,1,NOW() - INTERVAL 30 DAY),
(112,148,1,NOW() - INTERVAL 30 DAY);
INSERT INTO `Prix` (`id_activite`,`intitule`,`rang`,`laureat`,`id_etudiant`,`montant`) VALUES
(112,'Champion du tournoi',1,'Équipe GLSID',141,250.00),
(112,'Finaliste',2,'Équipe II-BDCC',143,150.00);

-- ---------- Notifications ----------
INSERT INTO `Notification` (`id_personne`,`id_activite`,`type`,`message`,`lu`,`date_creation`) VALUES
(102,104,'workflow','Nouvelle activité à examiner : « Public Speaking Workshop » (ENSPEC).',0,NOW() - INTERVAL 2 DAY),
(6,102,'workflow','Nouvelle activité à vérifier : « Study Jam Google Cloud » (GDG on Campus).',0,NOW() - INTERVAL 6 DAY),
(8,105,'workflow','« Concours de robots suiveurs de ligne » attend la validation de la Vice-Direction (salles et décision).',0,NOW() - INTERVAL 12 DAY),
(9,107,'workflow','Visa logistique requis pour « Pitch Day Entrepreneuriat » (sonorisation, scène, accueil).',0,NOW() - INTERVAL 3 DAY),
(216,108,'refus','« Marché solidaire des artisans » a été refusée par le parrain : dossier à compléter.',0,NOW() - INTERVAL 8 DAY),
(221,110,'refus','« Gala caritatif Rotaract » a été refusée par l’ADE : budget supérieur à l’enveloppe.',0,NOW() - INTERVAL 10 DAY),
(201,101,'validation','« DevFest ENSET Mohammedia » est validée. Vous pouvez imprimer l’autorisation.',0,NOW() - INTERVAL 30 DAY),
(231,112,'bilan','Le bilan de « Tournoi d’échecs inter-filières » a été archivé.',0,NOW() - INTERVAL 28 DAY);

-- Fin du script.
