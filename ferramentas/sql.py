"""Roda SQL no banco de VERDADE (Supabase do Nexo) pela Management API.
Uso:  python3 ferramentas/sql.py "select count(*) from ct_pedidos"     |     python3 ferramentas/sql.py -f arquivo.sql
A chave não fica aqui: o ambiente da sessão injeta a credencial do Supabase sozinho (por isso o 'Bearer x').
Leitura (select) pode à vontade. Mudança (create/alter/update/insert/delete, aplicar o studioct.sql) só com o OK do CEO e com backup antes."""
import json, ssl, sys, urllib.request, urllib.error, os
REF = 'rdpraovrcfiiryklybiy'
if len(sys.argv) < 2:
    sys.exit(__doc__)
sql = open(sys.argv[2]).read() if sys.argv[1] == '-f' else sys.argv[1]
req = urllib.request.Request(f'https://api.supabase.com/v1/projects/{REF}/database/query', data=json.dumps({'query': sql}).encode(),
                             headers={'Authorization': 'Bearer x', 'content-type': 'application/json', 'user-agent': 'curl/8.5.0'}, method='POST')
ca = os.environ.get('SSL_CERT_FILE') or ('/root/.ccr/ca-bundle.crt' if os.path.exists('/root/.ccr/ca-bundle.crt') else None)
try:
    with urllib.request.urlopen(req, context=ssl.create_default_context(cafile=ca), timeout=120) as r:
        print(json.dumps(json.loads(r.read() or b'[]'), ensure_ascii=False, indent=1, default=str)[:20000])
except urllib.error.HTTPError as e:
    print('ERRO', e.code, e.read().decode()[:3000]); sys.exit(1)
