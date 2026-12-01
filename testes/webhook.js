// Testes do webhook da Cakto: assinatura (certa, errada, velha, sem cabeçalho), só o produto do Nexo, aviso guardado antes de processar.
// O código de verdade (supabase/functions/cakto-webhook/index.ts) roda aqui no Node, com o fetch trocado por chamadas ao PostgreSQL local.
// Chamado no fim de ponta-a-ponta.js (e dá para rodar sozinho: node testes/webhook.js, depois de preparar.sh). Tudo é desfeito no final.
const { Client } = require('pg');
const crypto = require('crypto');
const path = require('path');
const PRODUTO = '026c6c42-bb99-40ea-827b-fa13a5cfbcfe';

module.exports = async function webhook(ok) {
  const { veioDaCakto, tratar } = await import(path.join(__dirname, '..', 'supabase', 'functions', 'cakto-webhook', 'index.ts'));
  const c = new Client({ host: process.env.PGHOST || '/var/lib/postgresql/nexo-teste', port: 5544, user: 'postgres', database: process.env.CTDB || 'ct3' });
  await c.connect();
  const SEGREDO = 'segredo-de-teste-' + crypto.randomBytes(6).toString('hex');
  const assina = (corpo, ts) => 'v1=' + crypto.createHmac('sha256', SEGREDO).update(`${ts}.`).update(corpo).digest('hex');
  const agora = () => Math.floor(Date.now() / 1000);
  const enc = s => new TextEncoder().encode(s);
  const fetchOriginal = globalThis.fetch, errOriginal = console.error;
  let falharEm = [];   // nome da função do banco que deve "dar erro" (simula o banco fora do ar naquela etapa)
  try {
    await c.query('begin');
    await c.query('update ct_plataforma set cakto_segredo = $1, cakto_produto = $2 where id = 1', [SEGREDO, PRODUTO]);
    // O "fetch" do webhook vira uma chamada de função no banco local (como o service_role faria).
    globalThis.fetch = async (url, init) => {
      const nome = String(url).split('/rpc/')[1];
      if (falharEm.includes(nome)) return new Response('{"message":"banco fora do ar"}', { status: 500 });
      const args = JSON.parse(init.body); const ks = Object.keys(args);
      await c.query('savepoint f');
      try {
        const r = await c.query(`select to_json(public.${nome}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}))::text as v`, ks.map(k => typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
        await c.query('release savepoint f');
        return new Response(r.rows[0].v ?? 'null', { status: 200 });
      } catch (e) { await c.query('rollback to savepoint f'); return new Response(JSON.stringify({ message: e.message }), { status: 400 }); }
    };
    console.error = () => {};   // os erros simulados não poluem a saída
    const enviar = async (corpoObj, { ts = agora(), assinatura, semCabecalhos = false } = {}) => {
      const corpo = JSON.stringify(corpoObj);
      const h = { 'content-type': 'application/json' };
      if (!semCabecalhos) { h['x-cakto-timestamp'] = String(ts); h['x-cakto-signature'] = assinatura ?? assina(corpo, ts); }
      return tratar(new Request('https://x/cakto-webhook', { method: 'POST', headers: h, body: corpo }));
    };
    const evento = (id, email, produto = PRODUTO) => ({ event: 'purchase_approved', data: { id, status: 'paid', customer: { email }, product: { id: produto }, subscription: { id: 'sub-' + id } } });
    const linha = async id => (await c.query('select resultado from ct_cakto_eventos where pedido_id = $1', [id])).rows[0];

    // ---------- assinatura ----------
    const corpoTxt = '{"event":"x","data":{}}', ts = agora();
    ok(await veioDaCakto(assina(corpoTxt, ts), String(ts), enc(corpoTxt), SEGREDO) === true, 'webhook: assinatura certa é aceita');
    ok(await veioDaCakto('v1=' + '0'.repeat(64), String(ts), enc(corpoTxt), SEGREDO) === false, 'webhook: assinatura errada é recusada');
    ok(await veioDaCakto(assina(corpoTxt, ts - 3600), String(ts - 3600), enc(corpoTxt), SEGREDO) === false, 'webhook: aviso velho (1 hora) é recusado, mesmo com assinatura certa');
    ok(await veioDaCakto(assina(corpoTxt, ts), String(ts), enc(corpoTxt + ' '), SEGREDO) === false, 'webhook: corpo alterado invalida a assinatura');
    ok(await veioDaCakto(null, null, enc(corpoTxt), SEGREDO) === false && await veioDaCakto(assina(corpoTxt, ts), null, enc(corpoTxt), SEGREDO) === false, 'webhook: sem os cabeçalhos de assinatura é recusado');
    ok((await enviar(evento('w-sem', 'sem@x.com'), { semCabecalhos: true })).status === 401, 'webhook: pedido sem cabeçalhos devolve 401');
    ok((await enviar({ ...evento('w-secret', 'secret@x.com'), secret: SEGREDO }, { semCabecalhos: true })).status === 401, 'webhook: o campo "secret" no corpo não vale mais (sem assinatura, 401)');
    ok((await enviar(evento('w-errada', 'errada@x.com'), { assinatura: 'v1=' + 'a'.repeat(64) })).status === 401 && (await enviar(evento('w-velha', 'velha@x.com'), { ts: ts - 3600 })).status === 401, 'webhook: assinatura errada e aviso velho devolvem 401');
    ok(!(await linha('w-sem')) && !(await linha('w-errada')) && !(await linha('w-velha')), 'webhook: aviso recusado não é gravado');

    // ---------- só o produto do Nexo ----------
    ok((await enviar(evento('w-ok', 'comprou-nexo@x.com'))).status === 200 && /pendente/.test((await linha('w-ok')).resultado), 'webhook: compra do produto do Nexo é aceita e guardada');
    ok((await c.query("select ct_pode_cadastrar('comprou-nexo@x.com') as v")).rows[0].v === true, 'webhook: quem comprou o Nexo pode criar a conta');
    const outro = await enviar(evento('w-outro', 'comprou-outro@x.com', 'outro-produto-qualquer'));
    ok(outro.status === 200 && (await linha('w-outro')).resultado === 'ignorado: outro produto', 'webhook: compra de outro produto é guardada como "ignorado: outro produto" e responde 200');
    ok((await c.query("select ct_pode_cadastrar('comprou-outro@x.com') as v")).rows[0].v === false, 'webhook: quem comprou outro produto NÃO ganha acesso ao Nexo');
    const estA = (await c.query("insert into ct_estudios (nome, isento) values ('Wh A', true) returning id")).rows[0].id;
    await c.query("select ct_srv_cakto_pendentes($1, 'comprou-outro@x.com')", [estA]);
    ok((await linha('w-outro')).resultado === 'ignorado: outro produto', 'webhook: criar a conta depois não aplica compra de outro produto');
    const rep = await enviar(evento('w-ok', 'comprou-nexo@x.com'));
    ok(rep.status === 200 && (await c.query("select count(*)::int n from ct_cakto_eventos where pedido_id = 'w-ok'")).rows[0].n === 1, 'webhook: aviso repetido não duplica');

    // ---------- guardar antes de processar ----------
    falharEm = ['ct_srv_cakto_processar', 'ct_srv_cakto_reprocessar'];   // banco "fora do ar" nas duas etapas
    const f1 = await enviar(evento('w-falha', 'falha@x.com'));
    ok(f1.status === 200 && (await linha('w-falha')).resultado === 'recebido', 'webhook: processamento falhou, mas o aviso ficou guardado ("recebido") e a resposta foi 200');
    falharEm = [];
    await enviar(evento('w-depois', 'depois@x.com'));   // um aviso novo faz o banco tentar de novo os que ficaram para trás
    ok(/pendente/.test((await linha('w-falha')).resultado), 'webhook: o aviso que tinha ficado "recebido" é processado no aviso seguinte');
    falharEm = ['ct_srv_cakto_guardar'];
    const f2 = await enviar(evento('w-nao-guarda', 'naoguarda@x.com'));
    ok(f2.status === 500 && !(await linha('w-nao-guarda')), 'webhook: só devolve erro (500) quando nem guardar o aviso deu certo');
    falharEm = [];
  } finally {
    console.error = errOriginal;
    globalThis.fetch = fetchOriginal;
    await c.query('rollback').catch(() => {});
    await c.end();
  }
};

if (require.main === module) {
  const ok = (cond, m) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + m); if (!cond) process.exitCode = 1; };
  module.exports(ok).catch(e => { console.error(e); process.exit(1); });
}
