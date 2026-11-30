// Imita o Supabase (Auth + PostgREST) por cima do PostgreSQL local, com papéis e regras de verdade.
const http = require('http');
const { Pool } = require('pg');
const pool = new Pool({ host: process.env.PGHOST || '/var/lib/postgresql/nexo-teste', port: 5544, user: 'postgres', database: process.env.CTDB || 'ct3' });
const KEY = 'chave-publica-teste';
const users = {}, tokens = {};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };
const send = (res, st, body) => { res.writeHead(st, { ...cors, 'content-type': 'application/json' }); res.end(body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)); };
const sessao = email => { const t = 'tok-' + Math.random().toString(36).slice(2); tokens[t] = email; return { access_token: t, refresh_token: 'ref-' + email, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email } }; };
async function comoUsuario(email, sql, params) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(email ? 'set local role authenticated' : 'set local role anon');
    await c.query("select set_config('request.jwt.claims', $1, true)", [email ? JSON.stringify({ email }) : '']);
    const r = await c.query(sql, params);
    await c.query('commit');
    return r;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
const COLS = ['titulo', 'tipo', 'cliente', 'telefone', 'quantidade', 'feitos', 'etapa', 'inicio', 'prazo_horas', 'mensagem', 'notas', 'valor', 'pago', 'envio', 'whatsapp_atendimento', 'chapas', 'por_chapa', 'horas_chapa', 'frete', 'sinal_pct', 'sinal_pago', 'quitado', 'cores', 'foto_mini', 'pai_id'];
http.createServer((req, res) => {
  let body = ''; req.on('data', c => { body += c; }); req.on('end', async () => {
    if (req.method === 'OPTIONS') return send(res, 204);
    if (req.headers.apikey !== KEY) return send(res, 401, { message: 'No API key found in request' });
    const u = new URL(req.url, 'http://x'); const b = body ? JSON.parse(body) : {};
    const tok = (req.headers.authorization || '').replace('Bearer ', ''); const email = tokens[tok] || null;
    try {
      if (u.pathname === '/__usuario') { users[b.email] = { pw: b.password }; return send(res, 200, {}); }
      if (u.pathname === '/__tempo') { const r = await pool.query(b.sql, b.params || []); return send(res, 200, { linhas: r.rowCount }); }
      if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') {
        const us = users[b.email]; if (!us || us.pw !== b.password) return send(res, 400, { msg: 'Invalid login credentials' });
        return send(res, 200, sessao(b.email));
      }
      if (u.pathname === '/auth/v1/token') return send(res, 200, sessao(String(b.refresh_token).replace('ref-', '')));
      if (u.pathname === '/auth/v1/logout') return send(res, 204);
      if (u.pathname === '/auth/v1/recover' || u.pathname === '/auth/v1/signup') return send(res, 200, {});
      if (u.pathname.startsWith('/rest/v1/') && req.headers.authorization && !email) return send(res, 401, { message: 'JWT expired' });
      const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
      if (rpc) {
        const ks = Object.keys(b);
        const r = await comoUsuario(email, 'select public.' + rpc[1] + '(' + ks.map((k, i) => k + ' => $' + (i + 1)).join(', ') + ')::text as v', ks.map(k => b[k]));
        return send(res, 200, r.rows[0].v == null ? 'null' : r.rows[0].v);
      }
      const id = (u.searchParams.get('id') || '').replace(/^eq\./, '');
      if (u.pathname === '/rest/v1/ct_pedidos') {
        if (req.method === 'GET') return send(res, 200, (await comoUsuario(email, "select coalesce(json_agg(t order by t.criado_em desc), '[]')::text as v from (select * from ct_pedidos) t")).rows[0].v);
        if (req.method === 'DELETE') { await comoUsuario(email, 'delete from ct_pedidos where id = $1', [id]); return send(res, 204); }
        const cols = Object.keys(b).filter(k => COLS.includes(k));
        const vals = cols.map(k => (b[k] !== null && typeof b[k] === 'object') ? JSON.stringify(b[k]) : b[k]);
        const sql = req.method === 'POST'
          ? `with t as (insert into ct_pedidos (${cols.join(',')}) values (${cols.map((_, i) => '$' + (i + 1)).join(',')}) returning *) select coalesce(json_agg(t), '[]')::text as v from t`
          : `with t as (update ct_pedidos set ${cols.map((k, i) => `${k} = $${i + 1}`).join(', ')} where id = $${cols.length + 1} returning *) select coalesce(json_agg(t), '[]')::text as v from t`;
        return send(res, req.method === 'POST' ? 201 : 200, (await comoUsuario(email, sql, req.method === 'POST' ? vals : [...vals, id])).rows[0].v);
      }
      if (u.pathname === '/rest/v1/ct_config') {
        if (req.method === 'GET') return send(res, 200, (await comoUsuario(email, "select coalesce(json_agg(t), '[]')::text as v from (select * from ct_config) t")).rows[0].v);
        const cols = Object.keys(b).filter(k => ['nome_estudio', 'whatsapp', 'cor', 'atualizado_em'].includes(k));
        return send(res, 200, (await comoUsuario(email, `with t as (update ct_config set ${cols.map((k, i) => `${k} = $${i + 1}`).join(', ')} where id = 1 returning *) select coalesce(json_agg(t), '[]')::text as v from t`, cols.map(k => b[k]))).rows[0].v);
      }
      return send(res, 404, { message: 'not found ' + u.pathname });
    } catch (e) {
      return send(res, /permission denied/.test(e.message) ? 401 : 400, { code: e.code, message: e.message });
    }
  });
}).listen(8803, '127.0.0.1', () => console.log('fake studioct :8803'));
