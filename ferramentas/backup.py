"""Backup das tabelas ct_* do Nexo no banco de VERDADE. Duas cópias:
  1. JSON local em ~/nexo-backups/<AAAA-MM-DD_HHMMSS>/ (fora do Git: tem dados de clientes; some quando o container acaba);
  2. dentro do próprio Supabase, no schema `nexo_backup`: uma tabela <tabela>_<AAAAMMDD_HHMMSS> por tabela (sobrevive ao container).
O schema nexo_backup fica fechado para o site (anon/authenticated sem acesso; RLS ligada). Guarda só os 10 backups mais recentes por
tabela e só apaga dentro de nexo_backup, nunca em public. No fim confere que cada cópia tem as mesmas linhas da original.
Uso: python3 ferramentas/backup.py"""
import json, os, re, ssl, sys, time, urllib.request
REF = 'rdpraovrcfiiryklybiy'
GUARDAR = 10
ca = '/root/.ccr/ca-bundle.crt' if os.path.exists('/root/.ccr/ca-bundle.crt') else None
def q(sql):
    req = urllib.request.Request(f'https://api.supabase.com/v1/projects/{REF}/database/query', data=json.dumps({'query': sql}).encode(),
                                 headers={'Authorization': 'Bearer x', 'content-type': 'application/json', 'user-agent': 'curl/8.5.0'}, method='POST')
    return json.loads(urllib.request.urlopen(req, context=ssl.create_default_context(cafile=ca), timeout=300).read() or b'[]')
# todas as tabelas ct_* de public (assim tabela nova entra sozinha)
TABELAS = [r['table_name'] for r in q("select table_name from information_schema.tables where table_schema = 'public' "
                                      "and table_type = 'BASE TABLE' and table_name like 'ct\\_%' order by 1")]
for obrigatoria in ('ct_pedidos', 'ct_pedido_fotos'):
    if obrigatoria not in TABELAS:
        sys.exit(f'ERRO: tabela {obrigatoria} não encontrada em public; backup cancelado.')
carimbo = time.strftime('%Y%m%d_%H%M%S')
pasta = os.path.expanduser('~/nexo-backups/' + time.strftime('%Y-%m-%d_%H%M%S'))
os.makedirs(pasta, exist_ok=True)
# 1) JSON local
for t in TABELAS:
    linhas = q(f'select * from public.{t}')
    json.dump(linhas, open(f'{pasta}/{t}.json', 'w'), ensure_ascii=False, default=str)
# 2) cópia dentro do Supabase, schema fechado para o site
q('create schema if not exists nexo_backup; revoke all on schema nexo_backup from public, anon, authenticated')
for t in TABELAS:
    nome = f'{t}_{carimbo}'
    q(f'create table nexo_backup.{nome} as select * from public.{t}; '
      f'alter table nexo_backup.{nome} enable row level security; '
      f'revoke all on table nexo_backup.{nome} from public, anon, authenticated')
# 3) poda: só os GUARDAR mais recentes por tabela (somente em nexo_backup)
existentes = [r['table_name'] for r in q("select table_name from information_schema.tables where table_schema = 'nexo_backup'")]
for t in TABELAS:
    copias = sorted(n for n in existentes if re.fullmatch(re.escape(t) + r'_\d{8}_\d{6}', n))
    for velho in copias[:-GUARDAR]:
        q(f'drop table nexo_backup.{velho}')
        print(f'  (apagado backup antigo nexo_backup.{velho})')
# 4) conferência: linhas e permissões
erros = []
print(f'Backup {carimbo} (nexo_backup.<tabela>_{carimbo}):')
for t in TABELAS:
    orig = q(f'select count(*) as n from public.{t}')[0]['n']
    copia = q(f'select count(*) as n from nexo_backup.{t}_{carimbo}')[0]['n']
    ok = orig == copia
    if not ok:
        erros.append(t)
    print(f'  {t}: original {orig} | cópia {copia} | {"OK" if ok else "DIFERENTE"}')
perm = q("select has_schema_privilege('anon','nexo_backup','usage') as anon_schema, has_schema_privilege('authenticated','nexo_backup','usage') as auth_schema, "
         "(select count(*) from information_schema.role_table_grants where table_schema = 'nexo_backup' and grantee in ('anon','authenticated','PUBLIC')) as grants_site")[0]
print(f'  acesso do site ao nexo_backup: schema anon={perm["anon_schema"]}, authenticated={perm["auth_schema"]}, permissões em tabelas={perm["grants_site"]} (esperado: false, false, 0)')
if perm['anon_schema'] or perm['auth_schema'] or perm['grants_site']:
    erros.append('permissões')
print('Backup local em', pasta)
if erros:
    sys.exit('ERRO: conferir ' + ', '.join(map(str, erros)))
