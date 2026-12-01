// Verificações de segurança do banco (rodam no PostgreSQL local, com os papéis anon/authenticated de verdade).
// Chamado no fim de ponta-a-ponta.js (e dá para rodar sozinho: node testes/seguranca.js, depois de preparar.sh).
// Tudo acontece dentro de uma transação que é desfeita no final: não deixa dados no banco de teste.
const { Client } = require('pg');
const PUBLICAS_ANON = ['ct_checkout_publico', 'ct_pedido_publico', 'ct_pode_cadastrar'];   // as únicas funções abertas a visitantes
const TABELAS_AUTH = { ct_pedidos: 'CRUD do próprio estúdio (RLS)', ct_eventos: 'leitura do próprio estúdio (RLS)', ct_config: 'só o dono da plataforma (RLS)' };
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBD';

module.exports = async function seguranca(ok) {
  const c = new Client({ host: process.env.PGHOST || '/var/lib/postgresql/nexo-teste', port: 5544, user: 'postgres', database: process.env.CTDB || 'ct3' });
  await c.connect();
  let n = 0;
  // Executa como o papel/e-mail pedido (como o PostgREST faz) e desfaz; devolve { rows, rowCount, code }.
  const como = async (email, sql, params = []) => {
    await c.query(`savepoint s${++n}`);
    try {
      await c.query(email === null ? 'set local role anon' : 'set local role authenticated');
      await c.query("select set_config('request.jwt.claims', $1, true)", [email ? JSON.stringify({ email }) : '']);
      const r = await c.query(sql, params);
      return { rows: r.rows, rowCount: r.rowCount, code: null };
    } catch (e) { return { rows: [], rowCount: 0, code: e.code, msg: e.message };
    } finally { await c.query(`rollback to savepoint s${n}`); await c.query(`release savepoint s${n}`); }
  };
  const negado = r => r.code === '42501' || /permission denied|Sem permiss/.test(r.msg || '');
  try {
    await c.query('begin');
    // ---------- dois estúdios (A e B) com pedidos, foto e e-mails de membros ----------
    const est = async (nome, email) => {
      const e = (await c.query("insert into ct_estudios (nome, isento) values ($1, true) returning id", [nome])).rows[0].id;
      await c.query('insert into ct_membros (email, estudio_id) values ($1, $2)', [email, e]);
      const p = (await c.query("insert into ct_pedidos (estudio_id, titulo, quantidade, prazo_horas, cliente) values ($1, $2, 1, 24, 'Cliente') returning id", [e, 'Pedido ' + nome])).rows[0].id;
      await c.query('insert into ct_pedido_fotos (pedido_id, foto) values ($1, $2)', [p, FOTO]);
      return { e, p };
    };
    const A = await est('Seg A', 'a@seg.test'), B = await est('Seg B', 'b@seg.test');
    const EA = 'a@seg.test';

    // ---------- 1) Visitante (anon): nenhuma tabela ct_* ----------
    const tabelas = (await c.query("select c.relname, c.relrowsecurity rls, c.relforcerowsecurity forcada from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'ct\\_%' order by 1")).rows;
    const grantsAnon = (await c.query("select table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name like 'ct\\_%' and grantee in ('anon', 'PUBLIC')")).rows;
    ok(tabelas.length >= 10 && grantsAnon.length === 0, 'segurança: visitante (anon) não tem permissão em nenhuma tabela ct_* ' + JSON.stringify(grantsAnon));
    const lidas = [];
    for (const t of tabelas) { const r = await como(null, `select * from ${t.relname} limit 1`); if (!negado(r)) lidas.push(t.relname); }
    ok(lidas.length === 0, 'segurança: visitante não consegue ler nenhuma tabela ct_* ' + lidas.join(','));
    const alt = await como(null, "update ct_pedidos set titulo = 'x'");
    ok(negado(alt), 'segurança: visitante não consegue alterar pedidos');
    ok(tabelas.every(t => t.rls && t.forcada), 'segurança: todas as tabelas ct_* com RLS ligada e forçada ' + tabelas.filter(t => !(t.rls && t.forcada)).map(t => t.relname).join(','));

    // ---------- 2) Funções: lista de abertas a visitantes, search_path, gatilhos, serviço ----------
    const fn = (await c.query(`select p.proname, p.prosecdef secdef, p.prorettype = 'trigger'::regtype gatilho,
        exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search_path=%') fixo,
        has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ct\\_%'`)).rows;
    const abertas = fn.filter(f => f.anon).map(f => f.proname).sort();
    ok(JSON.stringify(abertas) === JSON.stringify(PUBLICAS_ANON), 'segurança: só estas funções ct_* ficam abertas a visitantes: ' + PUBLICAS_ANON.join(', ') + ' (achou: ' + abertas.join(', ') + ')');
    ok(fn.filter(f => !f.fixo).length === 0, 'segurança: toda função ct_* tem search_path fixo ' + fn.filter(f => !f.fixo).map(f => f.proname).join(','));
    ok(fn.filter(f => f.proname.startsWith('ct_srv_') && f.auth).length === 0 && fn.filter(f => f.gatilho && f.auth).length === 0, 'segurança: funções de serviço (ct_srv_*) e de gatilho não ficam abertas a quem está logado');
    for (const f of ['ct_plat_estudios()', 'ct_plat_sugestoes()', 'ct_plat_liberados()', 'ct_plat_cobranca()', 'ct_srv_cakto_segredo()']) {
      const r = await como(EA, `select ${'public.' + f}`);
      ok(negado(r), `segurança: estúdio comum não executa ${f}`);
    }
    ok(negado(await como(EA, "select ct_plat_salvar_cobranca(1, 1, 'x', 'segredo-do-atacante')")) && negado(await como(EA, "select ct_plat_liberar('x@y.com', 'gratis', 30, '')")), 'segurança: estúdio comum não altera cobrança nem libera e-mails');

    // ---------- 3) Logado: o estúdio A não vê nem mexe no B ----------
    const doA = (await como(EA, 'select id, estudio_id from ct_pedidos')).rows;
    ok(doA.length === 1 && doA[0].estudio_id === A.e, 'segurança: estúdio A só enxerga os pedidos dele');
    ok((await como(EA, 'select 1 from ct_eventos where pedido_id = $1', [B.p])).rowCount === 0 && (await como(EA, 'select 1 from ct_eventos where pedido_id = $1', [A.p])).rowCount > 0, 'segurança: estúdio A só enxerga o histórico dos pedidos dele');
    ok((await como(EA, "update ct_pedidos set titulo = 'invadido' where id = $1", [B.p])).rowCount === 0, 'segurança: estúdio A não altera pedido do B');
    ok((await como(EA, 'delete from ct_pedidos where id = $1', [B.p])).rowCount === 0, 'segurança: estúdio A não apaga pedido do B');
    const ins = await como(EA, "insert into ct_pedidos (estudio_id, titulo, quantidade, prazo_horas) values ($1, 'plantado', 1, 24)", [B.e]);
    ok(ins.code !== null && ins.rowCount === 0, 'segurança: estúdio A não cria pedido dentro do B');
    await como(EA, 'update ct_pedidos set estudio_id = $1 where id = $2', [B.e, A.p]);
    ok((await c.query('select estudio_id from ct_pedidos where id = $1', [A.p])).rows[0].estudio_id === A.e, 'segurança: estúdio A não consegue passar um pedido dele para o B (o estúdio do pedido não muda)');
    ok((await como(EA, 'select ct_foto($1) as f', [B.p])).rows[0].f === null && (await como(EA, 'select ct_foto($1) as f', [A.p])).rows[0].f === FOTO, 'segurança: foto só abre para o estúdio dono do pedido');
    ok(negado(await como(EA, "select ct_salvar_foto($1, $2, $2)", [B.p, FOTO])), 'segurança: estúdio A não troca a foto de pedido do B');
    await como(EA, "select ct_salvar_estudio('Nome do A', '', '#112233', '', 'de 2 a 5 dias', '2 a 3 dias úteis', '', '', 0)");
    ok((await c.query('select nome from ct_estudios where id = $1', [B.e])).rows[0].nome === 'Seg B', 'segurança: salvar o estúdio A não muda o B');
    // tabelas sem acesso direto para quem está logado (só ct_pedidos, ct_eventos e ct_config têm permissão, todas com RLS)
    const abertasAuth = (await c.query("select distinct table_name from information_schema.role_table_grants where table_schema = 'public' and table_name like 'ct\\_%' and grantee = 'authenticated'")).rows.map(r => r.table_name).sort();
    ok(JSON.stringify(abertasAuth) === JSON.stringify(Object.keys(TABELAS_AUTH).sort()), 'segurança: quem está logado só tem permissão direta em ' + Object.keys(TABELAS_AUTH).join(', ') + ' (achou: ' + abertasAuth.join(', ') + ')');
    const lidasAuth = [];
    for (const t of tabelas) if (!TABELAS_AUTH[t.relname]) { const r = await como(EA, `select * from ${t.relname} limit 1`); if (!negado(r)) lidasAuth.push(t.relname); }
    ok(lidasAuth.length === 0, 'segurança: estúdio logado não lê direto ct_estudios, ct_membros, ct_liberados, ct_plataforma (segredo da Cakto), ct_cakto_eventos, ct_apelidos, ct_admins, fotos... ' + lidasAuth.join(','));
    ok((await como(EA, 'select * from ct_config')).rowCount === 0 && (await como(EA, "update ct_config set nome_estudio = 'x'")).rowCount === 0, 'segurança: estúdio comum não lê nem altera a configuração legada (ct_config)');
  } finally {
    await c.query('rollback').catch(() => {});
    await c.end();
  }
};

if (require.main === module) {
  const ok = (cond, m) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + m); if (!cond) process.exitCode = 1; };
  module.exports(ok).catch(e => { console.error(e); process.exit(1); });
}
