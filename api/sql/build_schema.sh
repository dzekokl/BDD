#!/bin/sh
# schema.sql = structure + données de démonstration (import en une commande, utilisé par les tests et la CI).
# À relancer après toute modification de 01_structure.sql ou 02_demo_data.sql.
cd "$(dirname "$0")" && cat 01_structure.sql 02_demo_data.sql > schema.sql
# production.sql = structure + données de départ (comptes, club N7GD, salles, catalogue) SANS données de démonstration.
cat 01_structure.sql 03_production_data.sql > production.sql
