-- Apply once to an existing database to support Member 3's saved drafts.
-- Fresh installations get BROUILLON from schema.sql.
ALTER TABLE Activite
  MODIFY statut ENUM(
    'BROUILLON',
    'EN_ATTENTE_PARRAINS',
    'REFUSEE_PARRAIN',
    'EN_ATTENTE_ADE',
    'REFUSEE_ADE',
    'EN_ATTENTE_PAPIER',
    'EN_ATTENTE_RVE',
    'ACCEPTEE',
    'REFUSEE_RVE'
  ) NOT NULL DEFAULT 'BROUILLON';
