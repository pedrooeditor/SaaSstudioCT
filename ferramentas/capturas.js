// Capturas de tela do site de TESTE (depois de bash testes/preparar.sh e, para ter dados, node testes/ponta-a-ponta.js).
// Uso: node ferramentas/capturas.js <caminho> [--entrar email senha] [--clicar "seletor"]...
// Ex.: node ferramentas/capturas.js /entrar/ --entrar ze@maker.com senhaDoZe123 --clicar "#btnAnalise"
// Saem em testes/saida/capturas/ (celular 390 px e computador 1280 px), página inteira.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const BASE = 'http://localhost:8793/SaaSstudioCT';
const args = process.argv.slice(2), caminho = args[0] || '/';
const entrar = args.indexOf('--entrar') >= 0 ? args.slice(args.indexOf('--entrar') + 1, args.indexOf('--entrar') + 3) : null;
const cliques = args.map((a, i) => a === '--clicar' ? args[i + 1] : null).filter(Boolean);
const OUT = path.join(__dirname, '..', 'testes', 'saida', 'capturas'); fs.mkdirSync(OUT, { recursive: true });
const nome = (caminho.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'inicio') + (cliques.length ? '-' + cliques.join('-').replace(/[^a-z0-9]+/gi, '') : '');
(async () => {
  try { await fetch(BASE + '/'); } catch (_) { console.log('O site de teste não está ligado. Rode antes: bash testes/preparar.sh (e node testes/ponta-a-ponta.js para ter dados).'); process.exit(1); }
  const b = await chromium.launch();
  for (const [tipo, ctx] of [['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['computador', { viewport: { width: 1280, height: 860 } }]]) {
    const p = await (await b.newContext(ctx)).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    if (entrar) {
      await p.goto(BASE + '/entrar/'); await p.waitForSelector('#lgEmail');
      await p.fill('#lgEmail', entrar[0]); await p.fill('#lgSenha', entrar[1]); await p.click('button[type=submit]'); await p.waitForTimeout(1500);
    }
    if (!entrar || caminho !== '/entrar/') await p.goto(BASE + caminho);
    await p.waitForTimeout(1200);
    for (const c of cliques) { await p.click(c); await p.waitForTimeout(700); }
    const arq = path.join(OUT, `${nome}-${tipo}.png`);
    await p.screenshot({ path: arq, fullPage: true });
    const lateral = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log(arq, lateral ? '· ATENÇÃO: rolagem lateral' : '', errs.length ? '· erros: ' + errs.join(' | ') : '');
  }
  await b.close();
})();
