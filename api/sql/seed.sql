-- ============================================================================
-- ENSET - Jeu de données de test pour le workflow
-- Président/Vice -> Parrain -> ADE -> Administration -> RVE
-- Mot de passe commun : Demo@2026
-- ============================================================================

USE `n7sl`;

-- ----------------------------------------------------------------------------
-- 1. Les 5 étapes du workflow
-- ----------------------------------------------------------------------------
INSERT INTO `Etape` (`id_etape`, `code_etape`, `ordre_etape`, `libelle_etape`, `role_attendu`) VALUES
(1, 'CREATION',                  1, 'Création de l''activité',       'PRESIDENT_OU_VICE'),
(2, 'AVIS_PARRAIN',              2, 'Avis des parrains',             'PARRAIN'),
(3, 'VERIF_ADE',                 3, 'Vérification ADE & ressources', 'ADE'),
(4, 'VALIDATION_ADMINISTRATION', 4, 'Validation Administration',     'ADMINISTRATION'),
(5, 'DECISION_RVE',              5, 'Décision finale RVE',           'RVE');

-- ----------------------------------------------------------------------------
-- 2. Personnes (1 président, 1 vice-président, 3 parrains, 1 ADE, 1 RVE, 1 Administration)
-- ----------------------------------------------------------------------------
INSERT INTO `Personne` (`id_personne`, `nom`, `prenom`, `sexe`, `date_naissance`, `cin`, `email`, `telephone`, `mot_de_passe_hash`, `actif`) VALUES
(1, 'Bennani',   'Youssef', 'M', '2003-04-12', 'AB100001', 'y.bennani@enset-media.ac.ma',   '0611000001', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(2, 'El Idrissi','Salma',   'F', '2003-09-21', 'AB100002', 's.elidrissi@enset-media.ac.ma', '0611000002', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(3, 'El Amrani', 'Said',    'M', '1980-02-15', 'CD200001', 's.elamrani@enset-media.ac.ma',  '0622000001', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(4, 'Tazi',      'Nadia',   'F', '1983-07-08', 'CD200002', 'n.tazi@enset-media.ac.ma',      '0622000002', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(5, 'Chraibi',   'Karim',   'M', '1978-11-30', 'CD200003', 'k.chraibi@enset-media.ac.ma',   '0622000003', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(6, 'Mansouri',  'Amine',   'M', '1999-05-19', 'EF300001', 'ade@enset-media.ac.ma',         '0633000001', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(7, 'Alaoui',    'Rachid',  'M', '1975-06-10', 'EF300003', 'rve@enset-media.ac.ma',         '0633000003', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1),
(8, 'Idrissi',   'Khadija', 'F', '1982-03-14', 'EF300002', 'admin@enset-media.ac.ma',       '0633000002', '$2y$12$4NgF3P6pwafkAy3haRgG6OKR.ScLgE.i4yY12O6C/EvAk3jhwPlnO', 1);

-- ----------------------------------------------------------------------------
-- 3. Etudiants (1 président, 1 vice-président)
-- ----------------------------------------------------------------------------
INSERT INTO `Etudiant` (`id_etudiant`, `id_personne`, `cne`, `filiere`, `niveau`, `annee_universitaire`) VALUES
(1, 1, 'R130000001', 'GLSID',   '2A', '2025-2026'),
(2, 2, 'R130000002', 'II-BDCC', '2A', '2025-2026');

-- ----------------------------------------------------------------------------
-- 4. Parrains (3 parrains, 1 seul club par parrain)
-- ----------------------------------------------------------------------------
INSERT INTO `Parrain` (`id_parrain`, `id_personne`, `grade`, `departement`, `bureau`) VALUES
(1, 3, 'Professeur Habilité',  'Génie Électrique',     'B-104'),
(2, 4, 'Professeur Assistant', 'Mathématiques & Info', 'A-208'),
(3, 5, 'Professeur PES',       'Humanités & Langues',  'C-102');

-- ----------------------------------------------------------------------------
-- 5. Personnel administratif (1 ADE, 1 RVE, 1 Administration)
-- ----------------------------------------------------------------------------
INSERT INTO `Personnel_administratif` (`id_personnel`, `id_personne`, `fonction`, `service`, `bureau`, `telephone_interne`, `role_workflow`) VALUES
(1, 6, 'Trésorier / Logistique ADE',    'ADE ENSET',                  'ADE-01', '4101', 'ADE'),
(2, 7, 'Responsable Vie Estudiantine',  'Direction Vie Estudiantine', 'VE-01',  '4100', 'RVE'),
(3, 8, 'Responsable Administration',    'Administration ENSET',       'ADM-01', '4102', 'ADMINISTRATION');

-- ----------------------------------------------------------------------------
-- 6. Clubs (3 clubs)
-- ----------------------------------------------------------------------------
INSERT INTO `Club` (`id_club`, `nom_club`, `sigle`, `domaine`, `description`, `date_creation`, `email`, `statut`) VALUES
(1, 'Club Robotique ENSET',      'CRENSET', 'Technologie', 'Conception de robots autonomes, systèmes embarqués et compétitions.', '2018-10-01', 'robotique@enset-media.ac.ma', 'ACTIF'),
(2, 'Club Informatique & IA',    'CIIA',    'Numérique',   'Développement logiciel, cybersécurité, data science et hackathons.',  '2019-10-01', 'ciia@enset-media.ac.ma',      'ACTIF'),
(3, 'Club Arts & Culture ENSET', 'CAC',     'Culture',     'Théâtre, musique, photographie et événements culturels du campus.',   '2017-10-01', 'arts@enset-media.ac.ma',      'ACTIF');

-- ----------------------------------------------------------------------------
-- 7. Parrainer (1 parrain actif par club, 1 club unique par parrain)
-- ----------------------------------------------------------------------------
INSERT INTO `Parrainer` (`id_parrain`, `id_club`, `date_debut_parrainage`, `date_fin_parrainage`) VALUES
(1, 1, '2025-09-15', NULL),
(2, 2, '2025-09-15', NULL),
(3, 3, '2025-09-15', NULL);

-- ----------------------------------------------------------------------------
-- 8. Diriger_club (1 président pour CRENSET, 1 vice-président pour CIIA)
-- ----------------------------------------------------------------------------
INSERT INTO `Diriger_club` (`id_etudiant`, `id_club`, `poste`, `annee_poste_club`, `date_debut_poste`, `date_fin_poste`) VALUES
(1, 1, 'Président',      '2025-2026', '2025-09-15', NULL),
(2, 2, 'Vice-président', '2025-2026', '2025-09-15', NULL);

-- ----------------------------------------------------------------------------
-- 9. Salles (4 salles)
-- ----------------------------------------------------------------------------
INSERT INTO `Salle` (`id_salle`, `code`, `nom_salle`, `type`, `capacite`, `batiment`, `equipements`, `disponible`) VALUES
(1, 'AMPHI-A', 'Amphithéâtre A',          'Amphithéâtre', 250, 'Bâtiment Principal', 'Vidéoprojecteur, Sonorisation, Micros HF', 1),
(2, 'CONF-B1', 'Salle de Conférences B1', 'Conférence',   120, 'Bâtiment B',         'Vidéoprojecteur, Tableau interactif',      1),
(3, 'LABO-C2', 'Laboratoire Robotique C2','Laboratoire',   45, 'Bâtiment C',         'Établis, Alimentations, Imprimantes 3D',   1),
(4, 'POLY-D1', 'Salle Polyvalente D1',    'Polyvalente',   80, 'Bâtiment D',         'Tables modulaires, Sonorisation portable', 1);
