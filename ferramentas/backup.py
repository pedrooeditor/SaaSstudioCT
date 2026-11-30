"""Backup das tabelas do Nexo no banco de VERDADE, em ~/nexo-backups/<data-hora>/ (fora do Git: tem dados de clientes).
Uso: python3 ferramentas/backup.py"""
import json, os, ssl, time, urllib.request
REF = 'rdpraovrcfiiryklybiy'
TABELAS = ['ct_estudios', 'ct_membros', 'ct_pedidos', 'ct_eventos', 'ct_liberados', 'ct_apelidos', 'ct_plataforma', 'ct_cakto_eventos', 'ct_admins', 'ct_sugestoes']
ca = '/root/.ccr/ca-bundle.crt' if os.path.exists('/root/.ccr/ca-bundle.crt') else None
def q(sql):
    req = urllib.request.Request(f'https://api.supabase.com/v1/projects/{REF}/database/query', data=json.dumps({'query': sql}).encode(),
                                 headers={'Authorization': 'Bearer x', 'content-type': 'application/json', 'user-agent': 'curl/8.5.0'}, method='POST')
    return json.loads(urllib.request.urlopen(req, context=ssl.create_default_context(cafile=ca), timeout=120).read())
pasta = os.path.expanduser('~/nexo-backups/' + time.strftime('%Y-%m-%d_%H%M%S'))
os.makedirs(pasta, exist_ok=True)
for t in TABELAS:
    linhas = q(f'select * from {t}')
    json.dump(linhas, open(f'{pasta}/{t}.json', 'w'), ensure_ascii=False, default=str)
    print(f'{t}: {len(linhas)} linhas')
print('Backup em', pasta)
