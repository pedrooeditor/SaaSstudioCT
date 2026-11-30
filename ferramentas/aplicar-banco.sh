#!/bin/bash
# Aplica supabase/studioct.sql no banco de VERDADE: backup antes, aplica, confere que só as funções públicas estão abertas para visitantes.
# Só rode com o OK do CEO.   Uso: bash ferramentas/aplicar-banco.sh
set -e
R="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$R/ferramentas/backup.py"
echo "Aplicando supabase/studioct.sql..."
python3 "$R/ferramentas/sql.py" -f "$R/supabase/studioct.sql" > /tmp/nexo-aplicar.log || { cat /tmp/nexo-aplicar.log; exit 1; }
echo "Funções ct_ abertas para visitantes (esperado: ct_checkout_publico, ct_pedido_publico, ct_pode_cadastrar):"
python3 "$R/ferramentas/sql.py" "select string_agg(p.proname, ', ' order by p.proname) as abertas from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ct\_%' and has_function_privilege('anon', p.oid, 'execute')"
