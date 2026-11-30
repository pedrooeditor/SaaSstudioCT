// Confere o site de VERDADE depois de publicar: página inicial, área de membros, um link curto e um link antigo de cliente.
// Uso: node ferramentas/conferir-site.js [https://nexostud.com.br]
const { chromium } = require('playwright');
const SITE = process.argv[2] || 'https://nexostud.com.br';
const CURTO = 'studioct3d/1002-zp7bg', ANTIGO = 'lilian-4722c745ea6c';   // pedidos reais do StudioCT 3D usados como amostra
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'pt-BR' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(SITE + '/?v=' + Date.now(), { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#painelDemo .btn', { timeout: 30000 });
  ok(/nexo/.test(await p.textContent('.marca-topo')), 'página inicial abre com a marca Nexo');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'página inicial sem rolagem lateral no celular');
  await p.goto(SITE + '/entrar/', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#lgEmail', { timeout: 30000 });
  ok(true, 'área de membros abre');
  await p.goto(SITE + '/' + CURTO, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.imp', { timeout: 30000 });
  ok(/Pedido nº/.test(await p.textContent('#app')), 'link curto de cliente abre o pedido');
  await p.goto(SITE + '/p/' + ANTIGO, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.imp', { timeout: 30000 });
  ok(true, 'link antigo (/p/...) continua abrindo');
  ok(errs.length === 0, 'sem erros de JavaScript ' + errs.join(' | '));
  await b.close();
})().catch(e => { console.log('FALHA geral: ' + e.message.split('\n')[0]); process.exit(1); });
