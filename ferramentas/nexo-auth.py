"""Endurece o Supabase Auth do Nexo (auditoria de segurança). O projeto Auth também serve o app Montra 3D.
Uso:
  python3 ferramentas/nexo-auth.py estado     mostra os valores de hoje e os que seriam aplicados (só leitura)
  python3 ferramentas/nexo-auth.py aplicar    (só com OK do CEO) guarda os valores antigos e aplica: senha mínima 10, 60 e-mails/hora,
                                              proteção contra senhas vazadas (HIBP). Se o plano não aceitar o HIBP, aplica o resto e avisa.
  python3 ferramentas/nexo-auth.py desfazer   volta aos valores guardados pelo último "aplicar" (a pasta mais recente em ~/nexo-backups/*_auth-seguranca/)
A credencial do Supabase é injetada pelo ambiente (por isso o 'Bearer x'). Nenhum segredo é lido ou guardado aqui."""
import glob, json, os, ssl, sys, time, urllib.error, urllib.request
REF = 'rdpraovrcfiiryklybiy'
URL = f'https://api.supabase.com/v1/projects/{REF}/config/auth'
NOVOS = {'password_min_length': 10, 'rate_limit_email_sent': 60, 'password_hibp_enabled': True}
ca = os.environ.get('SSL_CERT_FILE') or ('/root/.ccr/ca-bundle.crt' if os.path.exists('/root/.ccr/ca-bundle.crt') else None)
ctx = ssl.create_default_context(cafile=ca)

def http(metodo, corpo=None):
    req = urllib.request.Request(URL, data=None if corpo is None else json.dumps(corpo).encode(), method=metodo,
                                 headers={'Authorization': 'Bearer x', 'content-type': 'application/json', 'user-agent': 'curl/8.5.0'})
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=60) as r:
            return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b'null')
        except Exception:
            return e.code, None

def atual():
    st, d = http('GET')
    if st != 200 or not isinstance(d, dict):
        sys.exit(f'ERRO ao ler a configuração do Auth (HTTP {st}).')
    return d

def estado():
    d = atual()
    for k, novo in NOVOS.items():
        print(f'  {k}: hoje {d.get(k)!r} -> {novo!r}' + ('   (já está assim)' if d.get(k) == novo else ''))

def aplicar():
    d = atual()
    pasta = os.path.expanduser('~/nexo-backups/' + time.strftime('%Y-%m-%d_%H%M%S') + '_auth-seguranca')
    os.makedirs(pasta, exist_ok=True)
    antes = {k: d.get(k) for k in NOVOS}
    json.dump(antes, open(pasta + '/auth-antes.json', 'w'), indent=1)
    print('Valores antigos:', json.dumps(antes), '\nGuardados em', pasta)
    st, r = http('PATCH', NOVOS)
    if st in (200, 201):
        print('Aplicado (HTTP %d): %s' % (st, json.dumps(NOVOS)))
    else:
        print(f'PATCH completo recusado (HTTP {st}): {json.dumps(r)[:300]}\nTentando sem a proteção contra senhas vazadas (HIBP), que pode depender do plano...')
        sem = {k: v for k, v in NOVOS.items() if k != 'password_hibp_enabled'}
        st2, r2 = http('PATCH', sem)
        if st2 not in (200, 201):
            sys.exit(f'ERRO ao aplicar (HTTP {st2}): {json.dumps(r2)[:300]}. Nada foi alterado.')
        print(f'Aplicado SEM o HIBP (HTTP {st2}): {json.dumps(sem)}. O HIBP não foi aceito: provavelmente o plano não permite.')
    print('Conferindo:'); estado()

def desfazer():
    pastas = sorted(glob.glob(os.path.expanduser('~/nexo-backups/*_auth-seguranca')))
    if not pastas:
        sys.exit('Não há valores guardados (nenhum "aplicar" anterior neste ambiente).')
    antes = json.load(open(pastas[-1] + '/auth-antes.json'))
    antes = {k: v for k, v in antes.items() if v is not None}
    st, r = http('PATCH', antes)
    print(f'Voltou aos valores de {pastas[-1]} (HTTP {st}): {json.dumps(antes)}')
    if st not in (200, 201):
        sys.exit(json.dumps(r)[:300])

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'estado': estado, 'aplicar': aplicar, 'desfazer': desfazer}.get(cmd, lambda: sys.exit(__doc__))()
