"""E-mail da Nexo: domínio no Resend (nexostud.com.br) + SMTP e modelos de e-mail no Supabase Auth.
Uso:
  python3 ferramentas/nexo-email.py estado     mostra o status do domínio no Resend e se cada entrada de DNS já aparece (só leitura)
  python3 ferramentas/nexo-email.py verificar  pede ao Resend para verificar o domínio de novo
  python3 ferramentas/nexo-email.py ativar     (só com OK do CEO e domínio "verified") cria uma chave de envio no Resend e liga SMTP + modelos
                                          de supabase/emails/*.html no Supabase. A chave nunca é impressa nem gravada: vai direto do Resend ao Supabase.
As credenciais do Resend e do Supabase são injetadas pelo ambiente (por isso o 'Bearer x'). O Supabase Auth é compartilhado com o
app Montra 3D: os modelos falam só de "conta Nexo"."""
import json, os, re, ssl, sys, time, urllib.parse, urllib.request, urllib.error
DOMINIO_ID = '885247f1-4e0e-41c1-a40e-36128000bdd9'
REF = 'rdpraovrcfiiryklybiy'
REMETENTE, NOME, LIMITE_HORA = 'nao-responda@nexostud.com.br', 'Nexo', 100
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
# arquivo -> campos do Supabase Auth
MODELOS = {'confirmar-cadastro': 'confirmation', 'recuperar-senha': 'recovery', 'convite': 'invite',
           'link-magico': 'magic_link', 'trocar-email': 'email_change'}
ca = os.environ.get('SSL_CERT_FILE') or ('/root/.ccr/ca-bundle.crt' if os.path.exists('/root/.ccr/ca-bundle.crt') else None)
ctx = ssl.create_default_context(cafile=ca)

def http(metodo, url, corpo=None, auth=True):
    h = {'content-type': 'application/json', 'user-agent': 'curl/8.5.0'}
    if auth:
        h['Authorization'] = 'Bearer x'
    req = urllib.request.Request(url, data=None if corpo is None else json.dumps(corpo).encode(), headers=h, method=metodo)
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=60) as r:
            return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:  # não imprime o corpo enviado (pode ter a chave)
        try:
            return e.code, json.loads(e.read() or b'null')
        except Exception:
            return e.code, None

def dominio():
    st, d = http('GET', f'https://api.resend.com/domains/{DOMINIO_ID}')
    if st != 200:
        sys.exit(f'ERRO ao ler o domínio no Resend (HTTP {st}): {d}')
    return d

def dns(nome, tipo):
    st, d = http('GET', 'https://dns.google/resolve?' + urllib.parse.urlencode({'name': nome, 'type': tipo}), auth=False)
    return [a['data'] for a in (d or {}).get('Answer', [])] if st == 200 else []

def limpa(s):
    return re.sub(r'["\s]', '', s).rstrip('.').lower()

def entrada_ok(reg, base):
    nome = f"{reg['name']}.{base}" if reg['name'] not in ('@', '') else base
    achados = dns(nome, reg['type'])
    esperado = limpa(reg['value'])
    for a in achados:
        a = a.split(' ', 1)[1] if reg['type'] == 'MX' and ' ' in a else a
        if limpa(a) == esperado:
            return True, nome
    return False, nome

def estado():
    d = dominio()
    print(f"Resend: {d['name']} status={d['status']}")
    todas = True
    for r in d['records']:
        ok, nome = entrada_ok(r, d['name'])
        todas &= ok
        print(f"  DNS {r['type']:5} {nome:42} {'aparece' if ok else 'NÃO aparece'}   (Resend: {r['status']})")
    print('Todas as entradas aparecem no DNS.' if todas else 'Faltam entradas no DNS (Registro.br).')
    return d

def verificar():
    st, d = http('POST', f'https://api.resend.com/domains/{DOMINIO_ID}/verify', {})
    print(f'Pedido de verificação: HTTP {st} {d}')
    time.sleep(3)
    print('Status agora:', dominio()['status'])

def ler_modelos():
    out = {}
    for arq, tipo in MODELOS.items():
        html = open(os.path.join(RAIZ, 'supabase', 'emails', arq + '.html'), encoding='utf-8').read()
        m = re.match(r'<!-- assunto: (.+?) -->\n', html)
        if not m:
            sys.exit(f'ERRO: {arq}.html sem a linha "<!-- assunto: ... -->" no começo.')
        out[f'mailer_subjects_{tipo}'] = m.group(1)
        out[f'mailer_templates_{tipo}_content'] = html[m.end():]
    return out

def ativar():
    d = dominio()
    if d['status'] != 'verified':
        sys.exit(f"Domínio ainda está '{d['status']}', não 'verified'. Rode 'estado' e 'verificar' primeiro. Nada foi alterado.")
    modelos = ler_modelos()
    url = f'https://api.supabase.com/v1/projects/{REF}/config/auth'
    st, atual = http('GET', url)
    if st != 200:
        sys.exit(f'ERRO ao ler a configuração atual do Supabase (HTTP {st}).')
    # guarda só o que vai ser trocado (sem a senha do SMTP), para poder voltar atrás
    campos = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_admin_email', 'smtp_sender_name', 'rate_limit_email_sent'] + list(modelos)
    pasta = os.path.expanduser('~/nexo-backups/' + time.strftime('%Y-%m-%d_%H%M%S') + '_auth')
    os.makedirs(pasta, exist_ok=True)
    json.dump({c: atual.get(c) for c in campos}, open(pasta + '/auth-antes.json', 'w'), ensure_ascii=False, indent=1)
    print('Configuração de e-mail anterior guardada em', pasta)
    st, chave = http('POST', 'https://api.resend.com/api-keys', {'name': 'supabase-smtp-nexo', 'permission': 'sending_access', 'domain_id': DOMINIO_ID})
    if st not in (200, 201) or not chave or not chave.get('token'):
        sys.exit(f'ERRO ao criar a chave no Resend (HTTP {st}).')
    cfg = {'smtp_host': 'smtp.resend.com', 'smtp_port': '465', 'smtp_user': 'resend', 'smtp_pass': chave['token'],
           'smtp_admin_email': REMETENTE, 'smtp_sender_name': NOME, 'rate_limit_email_sent': LIMITE_HORA, **modelos}
    st, _ = http('PATCH', url, cfg)
    del cfg, chave
    if st not in (200, 201):
        sys.exit(f'ERRO ao gravar no Supabase (HTTP {st}). A chave criada no Resend ficou sem uso: apague-a no painel do Resend.')
    print(f'Supabase atualizado (HTTP {st}): SMTP smtp.resend.com:465, remetente {NOME} <{REMETENTE}>, {LIMITE_HORA} e-mails/hora, 5 modelos.')

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'estado': estado, 'verificar': verificar, 'ativar': ativar}.get(cmd, lambda: sys.exit(__doc__))()
