-- À appliquer une fois sur une base existante : collaboration entre clubs (invitation, acceptation, refus).
-- Les co-organisations déjà enregistrées restent considérées comme acceptées.
ALTER TABLE Organiser
  ADD COLUMN reponse ENUM('ACCEPTEE', 'EN_ATTENTE', 'REFUSEE') NOT NULL DEFAULT 'ACCEPTEE' AFTER est_initiateur,
  ADD COLUMN date_reponse DATETIME NULL AFTER reponse,
  ADD COLUMN id_personne_reponse INT UNSIGNED NULL AFTER date_reponse,
  ADD COLUMN motif_reponse VARCHAR(255) NULL AFTER id_personne_reponse;
ALTER TABLE Notification
  MODIFY type ENUM('workflow','revision','refus','validation','bilan','collaboration') NOT NULL DEFAULT 'workflow';
