#!/bin/sh
# Lance tous les scénarios navigateur contre un serveur déjà démarré (N7_BASE, défaut http://127.0.0.1:8319).
# Chaque scénario suppose une base fraîchement importée : on la réimporte entre chaque (variable RESET_CMD).
cd "$(dirname "$0")/../../.." || exit 1   # racine du dépôt (les scénarios lisent storage/ en relatif)
fail=0
for t in flow dir banner archive sg mgmt mgmt2 mgmt3 mgmt4 bilan docs place profil hist security security_ui blocks public clublogo trombi landing evenement cssaudit responsive; do
  [ -n "$RESET_CMD" ] && sh -c "$RESET_CMD" >/dev/null 2>&1
  if python3 "api/tests/browser/$t.py" >/tmp/n7_$t.log 2>&1; then echo "[PASS] $t"; else echo "[FAIL] $t"; tail -15 /tmp/n7_$t.log; fail=1; fi
done
exit $fail
