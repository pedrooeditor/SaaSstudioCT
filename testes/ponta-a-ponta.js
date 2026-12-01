// Teste de ponta a ponta do Nexo: painel, página do cliente, página inicial, assinatura, análise, subpedidos...
// Antes: bash testes/preparar.sh   ·   Rodar: node testes/ponta-a-ponta.js   ·   Capturas em testes/saida/
const { chromium } = require('playwright');
const BASE = 'http://localhost:8793/SaaSstudioCT';
const API = 'http://127.0.0.1:8803';
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, 'saida') + '/'; fs.mkdirSync(OUT, { recursive: true });   // capturas de tela
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) process.exitCode = 1; };
const api = (p, body) => fetch(API + p, { method: 'POST', headers: { apikey: 'chave-publica-teste', 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const esperar = (p, fn, arg, ms = 15000) => p.waitForFunction(fn, arg, { timeout: ms });
// Ações que ficam no "⋯" do cartão (Link do cliente, Editar, Atualizar...)
const opcao = async (p, card, texto) => { await card.locator('button.mais-acoes').first().click(); await esperar(p, () => document.querySelector('#dlgAcoes').open); await p.locator('#dlgAcoes .lista-acoes button', { hasText: texto }).click(); };
const PRODUTO_NEXO = '026c6c42-bb99-40ea-827b-fa13a5cfbcfe';   // produto do Nexo na Cakto (o webhook ignora os outros)
const cod = link => decodeURIComponent(link.slice(BASE.length + 1)); // 'apelido/1001-chave'

(async () => {
  await api('/__usuario', { email: 'psimoes2704@gmail.com', password: 'senhaDoPedro1' });
  await api('/__usuario', { email: 'ana@x.com', password: 'senhaDaAna1' });
  await api('/__usuario', { email: 'estranho@gmail.com', password: 'senhaQualquer1' });
  await api('/__tempo', { sql: "update ct_plataforma set dias_teste = 14" }); // estúdios novos com 14 dias de teste
  const b = await chromium.launch();
  const errs = [];
  const nova = async (mobile) => {
    const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(m.text())) errs.push('CSP: ' + m.text()); });
    p.on('requestfailed', r => { if (/blocked|csp/i.test(String(r.failure() && r.failure().errorText))) errs.push('bloqueado: ' + r.url()); });
    return [c, p];
  };
  const entrar = async (p, email, senha) => {
    await p.goto(BASE + '/administrador/'); await p.waitForSelector('#lgEmail');
    await p.fill('#lgEmail', email); await p.fill('#lgSenha', senha); await p.click('button[type=submit]');
  };
  const novoPedido = async (p, dados) => {
    await p.click('#btnNovo');
    for (const [k, v] of Object.entries(dados)) { if (k === '#pEnvio') await p.selectOption(k, v); else await p.fill(k, v); }
    await p.click('#btnSalvarPedido'); await esperar(p, () => document.querySelector('#dlgLink').open);
    const link = await p.inputValue('#lUrl'); const whats = decodeURIComponent(await p.getAttribute('#btnWhats', 'href'));
    const titulo = await p.textContent('#tLink'), msg = await p.inputValue('#lMsg'), para = await p.textContent('#lPara');
    await p.click('#dlgLink [data-fechar]'); return { link, whats, titulo, msg, para };
  };
  const menu = async (p, botao) => { await p.click('button[aria-label="Menu"]'); await p.click(botao); };

  // ---------- Pedro: o estúdio dele continua igual ----------
  const [, ped] = await nova(true);
  await entrar(ped, 'psimoes2704@gmail.com', 'senhaDoPedro1');
  await ped.waitForSelector('.resumo');
  ok((await ped.textContent('.topo b')) === 'StudioCT 3D' && /logo\.webp/.test(await ped.getAttribute('.topo img', 'src')), 'Pedro entra no StudioCT 3D, com a logo de sempre');
  const pp = await novoPedido(ped, { '#pTitulo': 'Decorações de Natal', '#pQtd': '30', '#pCliente': 'Rafael Gonçalves', '#pTel': '11999990000', '#pPrazo': '10' });
  ok(pp.whats.includes('Aqui é da StudioCT 3D'), 'mensagem do WhatsApp com o nome do estúdio');
  ok(/\/SaaSstudioCT\/studioct3d\/1001-[a-z2-9]{5}$/.test(pp.link), 'link curto com o apelido do estúdio, o número e a chave: ' + pp.link);
  ok(pp.titulo === 'Pedido nº 1001 criado!' && /nº 1001/.test(await ped.textContent('.pedido .sub')), 'pedido novo ganha o número 1001, que aparece no cartão');
  ok(pp.msg === `Olá, Rafael! Aqui é da StudioCT 3D.\n\nAqui está o seu pedido nº 1001 (Decorações de Natal). Você pode acompanhar o andamento por este link:\n${pp.link}`, 'mensagem para o cliente: texto antes e o link no final');
  ok(pp.whats.startsWith('https://wa.me/5511999990000?text=') && pp.whats.endsWith(pp.link) && /\(11\) 99999-0000/.test(pp.para), 'botão do WhatsApp aponta para o número do cliente, que aparece na tela');

  // ---------- Painel do dono: cria o estúdio da Ana ----------
  await menu(ped, '#mPlataforma');
  await ped.waitForSelector('.estudio-cartao');
  ok(/StudioCT 3D/.test(await ped.textContent('.estudio-cartao')) && /1\s*pedidos/.test(await ped.textContent('.estudio-cartao')), 'painel do dono lista o StudioCT 3D com 1 pedido');
  await ped.click('.resumo button:has-text("Novo estúdio")');
  await ped.fill('#nNome', 'Impressões da Ana'); await ped.fill('#nEmail', 'ana@x.com'); await ped.click('#btnCriarEstudio');
  await esperar(ped, () => document.querySelector('#dlgConvite').open);
  const convite = await ped.inputValue('#vTexto');
  ok(/ana@x\.com/.test(convite) && /\/entrar\//.test(convite) && /Criar conta/.test(convite), 'ao criar o estúdio, aparece o convite pronto para mandar');
  await ped.click('#dlgConvite [data-fechar]');
  ok(await ped.$$eval('.estudio-cartao', l => l.length) === 2, 'agora são 2 estúdios');
  await ped.screenshot({ path: OUT + 'ct3-dono.png', fullPage: true });

  // ---------- Ana entra e configura o estúdio dela ----------
  const [, ana] = await nova(true);
  await ana.goto(BASE + '/administrador/'); await ana.waitForSelector('#lgEmail');
  ok(/nexo\.svg$/.test(await ana.getAttribute('.login img', 'src')) && /nexo/.test(await ana.textContent('.login .marca')) && /Área de membros/.test(await ana.textContent('.login h1')) && await ana.isVisible('#abaCriar'), 'login neutro (logo da Nexo) para quem nunca entrou, com as abas Entrar e Criar conta');
  await entrar(ana, 'ana@x.com', 'senhaDaAna1');
  await ana.waitForSelector('.resumo');
  ok((await ana.textContent('.topo b')) === 'Impressões da Ana' && (await ana.textContent('.topo .inicial')) === 'I', 'Ana entra no estúdio dela (sem logo: mostra a inicial)');
  ok(/Nenhum pedido ainda/.test(await ana.textContent('#lista')), 'Ana NÃO vê os pedidos do StudioCT 3D');
  await menu(ana, '#mConfig');
  ok(await ana.isHidden('#mPlataforma'), 'Ana não tem acesso ao painel do dono');
  await ana.fill('#cNome', 'Ana 3D');
  await ana.setInputFiles('#cLogo', path.join(__dirname, '..', 'assets', 'icone-512.png'));
  await esperar(ana, () => document.querySelector('#cLogoPrevia img'));
  await ana.click('#cCores button[aria-label="Azul"]');
  await ana.fill('#cWhats', '(21) 97777-6666'); await ana.fill('#cEntrega', 'de 1 a 3 dias corridos'); await ana.fill('#cCorreios', '1 dia útil');
  ok(await ana.inputValue('#cApelido') === 'impressoesdaana' && /\/impressoesdaana\/1027-k7p2x/.test(await ana.textContent('#cApelidoEx')), 'estúdio novo já nasce com o endereço dos links (impressoesdaana)');
  await ana.fill('#cApelido', 'StudioCT3D'); await ana.click('#btnSalvarConfig');
  await esperar(ana, () => /já é de outro estúdio/.test(document.querySelector('#cErro').textContent));
  ok(await ana.inputValue('#cApelido') === 'studioct3d', 'endereço de outro estúdio: não deixa usar e avisa');
  await ana.fill('#cApelido', 'Ana 3D'); ok(await ana.inputValue('#cApelido') === 'ana-3d', 'o campo do endereço tira acento, maiúscula e espaço sozinho');
  await ana.fill('#cApelido', 'ana3d');
  await ana.click('#btnSalvarConfig'); await esperar(ana, () => document.querySelector('.topo b').textContent === 'Ana 3D');
  ok(/^data:image\/(webp|png)/.test(await ana.getAttribute('.topo img', 'src')), 'logo enviada (reduzida no celular) aparece no painel');
  ok(await ana.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor').trim()) === '#2F6FB0', 'cor azul aplicada no painel');
  await ana.click('#btnNovo');
  ok(/de 1 a 3 dias corridos/.test(await ana.textContent('#pEnvio')) && !(await ana.$('#pAtend')), 'formulário usa os prazos do estúdio e não pede mais o WhatsApp de atendimento (fica nas Configurações)');
  await ana.click('#dlgPedido [data-fechar]');
  const pa = await novoPedido(ana, { '#pTitulo': 'Vasos geométricos', '#pQtd': '12', '#pCliente': 'Bia Costa', '#pPrazo': '6' });
  ok(pa.whats.includes('Aqui é da Ana 3D'), 'mensagem do WhatsApp da Ana com o nome dela');
  ok(/\/SaaSstudioCT\/ana3d\/1001-[a-z2-9]{5}$/.test(pa.link), 'link da Ana com o endereço novo dela: ' + pa.link);
  const velho = await api('/rest/v1/rpc/ct_pedido_publico', { p_codigo: cod(pa.link).replace('ana3d/', 'impressoesdaana/') });
  ok(velho && velho.titulo === 'Vasos geométricos', 'o endereço antigo do estúdio continua abrindo o mesmo pedido');
  const errado = await api('/rest/v1/rpc/ct_pedido_publico', { p_codigo: cod(pa.link).replace(/-[a-z2-9]{5}$/, '-aaaaa') });
  const outro = await api('/rest/v1/rpc/ct_pedido_publico', { p_codigo: cod(pa.link).replace('ana3d/', 'studioct3d/') });
  ok(errado === null && outro === null, 'sem a chave certa (ou com o apelido de outro estúdio) não abre nada');
  ok(pa.titulo === 'Pedido nº 1001 criado!' && pa.whats.startsWith('https://wa.me/?text=') && /sem o WhatsApp do cliente/.test(pa.para), 'numeração da Ana é só dela (também começa em 1001); sem telefone, escolhe o contato no WhatsApp');
  ok(await ana.$$eval('.pedido', l => l.length) === 1, 'Ana vê só o pedido dela');
  await ana.click('.pedido button:has-text("+1")'); await ana.waitForTimeout(400);
  await ana.screenshot({ path: OUT + 'ct3-ana-painel.png', fullPage: true });

  // Sugestão
  await ana.click('.mais-sugestao button'); await ana.fill('#sTexto', 'Queria poder anexar uma foto do pedido.'); await ana.click('#btnEnviarSug');
  await esperar(ana, () => /Sugestão enviada/.test(document.querySelector('#aviso').textContent));
  ok(true, 'Ana envia sugestão pelo painel');

  // ---------- Página do cliente da Ana ----------
  const [, cli] = await nova(true);
  await cli.goto(pa.link); await cli.waitForSelector('.imp');
  const t = await cli.textContent('#app');
  ok(/Ana 3D/.test(t) && /^data:image/.test(await cli.getAttribute('.topo img', 'src')), 'cliente da Ana vê a logo e o nome da Ana 3D');
  ok(/de 1 a 3 dias corridos após o término/.test(t) && !/StudioCT/.test(t), 'cliente vê o prazo da Ana e nada do StudioCT');
  ok((await cli.getAttribute('.btn-whats', 'href')).startsWith('https://wa.me/5521977776666'), 'botão do WhatsApp vai para a Ana');
  ok(/Pedido nº 1001/.test(await cli.textContent('.numero')), 'cliente vê o número do pedido');
  ok(decodeURIComponent((await cli.getAttribute('.btn-whats', 'href')).split('?text=')[1]) === 'Oi, tudo bem? Meu pedido é o nº 1001 (Vasos geométricos).', 'mensagem do cliente curta, com o número do pedido e sem link');
  ok(await cli.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor').trim()) === '#2F6FB0', 'página do cliente na cor da Ana');
  ok(await cli.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cliente: sem rolagem lateral no celular');
  await cli.screenshot({ path: OUT + 'ct3-cliente-ana.png', fullPage: true });
  // A logo só é baixada na primeira vez: as atualizações seguintes mandam o md5 e recebem logo vazia.
  const codAna = cod(pa.link);
  const r1 = await api('/rest/v1/rpc/ct_pedido_publico', { p_codigo: codAna });
  const r2 = await api('/rest/v1/rpc/ct_pedido_publico', { p_codigo: codAna, p_logo_tenho: r1.estudio.logo_md5 });
  ok(/^data:image/.test(r1.estudio.logo) && r2.estudio.logo === null && r2.estudio.nome === 'Ana 3D', 'servidor manda a logo só na primeira vez');
  const corpos = []; cli.on('request', r => { if (/ct_pedido_publico/.test(r.url())) corpos.push(r.postData() || ''); });
  await cli.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await cli.waitForTimeout(900);
  ok(corpos.some(c => /p_logo_tenho/.test(c)) && /^data:image/.test(await cli.getAttribute('.topo img', 'src')) && /Ana 3D/.test(await cli.textContent('#app')), 'página do cliente atualiza sem baixar a logo de novo, e a logo continua na tela');

  // Cliente do Pedro continua igual
  await cli.goto(pp.link); await cli.waitForSelector('.imp');
  ok(/logo\.webp/.test(await cli.getAttribute('.topo img', 'src')) && /de 2 a 5 dias corridos/.test(await cli.textContent('#app')), 'cliente do StudioCT 3D continua com a logo e os prazos de sempre');
  ok(await cli.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor').trim()) === '#B8862B', 'e com o dourado de sempre');
  await cli.screenshot({ path: OUT + 'ct3-cliente-pedro.png', fullPage: true });

  // ---------- Dono vê o uso e a sugestão; pausa a Ana ----------
  await ped.reload(); await ped.waitForSelector('.resumo');
  await menu(ped, '#mPlataforma'); await ped.waitForSelector('.estudio-cartao');
  const cartaoAna = ped.locator('.estudio-cartao', { hasText: 'Ana 3D' });
  ok(/1\s*pedidos/.test(await cartaoAna.textContent()) && /ana@x\.com/.test(await cartaoAna.textContent()), 'dono vê o estúdio da Ana com 1 pedido e o e-mail dela');
  ok(/anexar uma foto/.test(await ped.textContent('#app')), 'dono lê a sugestão da Ana');
  await cartaoAna.locator('button:has-text("Pausar acesso")').click(); await ped.click('#confSim'); await ped.waitForTimeout(500);
  ok(/Pausado/.test(await ped.locator('.estudio-cartao', { hasText: 'Ana 3D' }).textContent()), 'dono pausa o estúdio da Ana');
  await ped.screenshot({ path: OUT + 'ct3-dono-depois.png', fullPage: true });
  await ana.reload(); await ana.waitForSelector('.login h1');
  ok(/Acesso pausado/.test(await ana.textContent('.login h1')), 'Ana vê "Acesso pausado"');
  await cli.goto(pa.link); await cli.waitForSelector('.imp');
  ok(true, 'link do cliente da Ana continua abrindo com o estúdio pausado');
  await ped.locator('.estudio-cartao', { hasText: 'Ana 3D' }).locator('button:has-text("Reativar acesso")').click(); await ped.waitForTimeout(500);
  await ana.reload(); await ana.waitForSelector('.resumo');
  ok(true, 'reativado: Ana volta a entrar');

  // Login lembra a marca da Ana
  await menu(ana, '#btnSair'); await ana.waitForSelector('.login');
  ok(/Ana 3D/.test(await ana.textContent('.login h1')) && await ana.isVisible('.login img'), 'tela de login lembra a logo e o nome da Ana');

  // ---------- Telefone do cliente, clique no WhatsApp e busca pelo número do pedido ----------
  const [cT, tel] = await nova(true);
  await entrar(tel, 'psimoes2704@gmail.com', 'senhaDoPedro1'); await tel.waitForSelector('.resumo');
  await tel.click('#btnNovo');
  await tel.fill('#pTel', '11 5057-4561');
  ok(/telefone fixo/.test(await tel.textContent('#pTelDica')) && await tel.$eval('#pTelDica', d => d.classList.contains('dica-alerta')), 'número com 10 dígitos: avisa que parece telefone fixo');
  await tel.fill('#pTel', '(11) 8765-4321');
  ok(/Celular: \(11\) 98765-4321/.test(await tel.textContent('#pTelDica')), 'celular digitado sem o 9: o 9 é acrescentado');
  await tel.fill('#pTitulo', 'Miniaturas'); await tel.fill('#pQtd', '20'); await tel.fill('#pCliente', 'João Pedro'); await tel.fill('#pPrazo', '8');
  await tel.click('#btnSalvarPedido'); await esperar(tel, () => document.querySelector('#dlgLink').open);
  ok((await tel.textContent('#tLink')) === 'Pedido nº 1002 criado!' && (await tel.getAttribute('#btnWhats', 'href')).startsWith('https://wa.me/5511987654321?text='), 'segundo pedido do estúdio: nº 1002, WhatsApp com o 9 e o 55');
  await cT.route(/wa\.me|whatsapp\.com/, r => r.fulfill({ contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  const [aba] = await Promise.all([cT.waitForEvent('page', { timeout: 10000 }).catch(() => null), tel.tap('#btnWhats')]);
  ok(aba && /wa\.me|whatsapp\.com/.test(aba.url()), 'tocar no botão abre o WhatsApp em nova aba' + (aba ? '' : ' (não abriu)'));
  if (aba) await aba.close();
  await tel.click('#btnCopiarMsg'); await esperar(tel, () => /copiad|Selecione/.test(document.querySelector('#aviso').textContent));
  ok(true, 'botão "Copiar mensagem" responde');
  await tel.click('#dlgLink [data-fechar]');
  await tel.locator('.pedido', { hasText: 'Miniaturas' }).locator('button:has-text("✓ Pronto")').click(); await tel.waitForTimeout(500);
  ok(!/Miniaturas/.test(await tel.textContent('#lista')), 'pedido pronto sai da aba "Em andamento"');
  await tel.fill('.busca input', '1002');
  ok(await tel.$$eval('.pedido', l => l.length) === 1 && /Miniaturas/.test(await tel.textContent('.pedido')), 'buscar "1002" leva direto ao pedido, mesmo estando em outra aba');
  await tel.fill('.busca input', 'nº 1001');
  ok(await tel.$$eval('.pedido', l => l.length) === 1 && /Decorações de Natal/.test(await tel.textContent('.pedido')), 'buscar "nº 1001" acha o primeiro pedido');
  await tel.fill('.busca input', 'joão');
  ok(await tel.$$eval('.pedido', l => l.length) === 1 && /Miniaturas/.test(await tel.textContent('.pedido')), 'busca por nome do cliente continua funcionando');
  await tel.fill('.busca input', '9999');
  ok(/Nenhum pedido encontrado/.test(await tel.textContent('#lista')), 'número que não existe: "Nenhum pedido encontrado"');
  await tel.fill('.busca input', '1002'); await tel.waitForTimeout(200);
  await tel.screenshot({ path: OUT + 'ct4-busca.png' });
  await tel.fill('.busca input', '');
  await tel.locator('.resumo button:has-text("Prontos")').click();
  await opcao(tel, tel.locator('.pedido').first(), 'Link do cliente'); await esperar(tel, () => document.querySelector('#dlgLink').open);
  await tel.screenshot({ path: OUT + 'ct4-link.png' });
  await tel.click('#dlgLink [data-fechar]');

  // ---------- Cores e foto de referência ----------
  await tel.reload(); await tel.waitForSelector('.resumo');
  await tel.click('#btnNovo');
  await tel.fill('#pTitulo', 'Corações multicolor'); await tel.fill('#pCliente', 'Marina Lopes'); await tel.fill('#pPrazo', '12');
  await tel.setInputFiles('#pFoto', path.join(__dirname, 'foto-teste.jpg'));
  await esperar(tel, () => document.querySelector('#pFotoPrevia img'));
  ok(await tel.isVisible('#pFotoTirar'), 'foto escolhida aparece no formulário');
  await tel.click('#pCoresBox summary'); await esperar(tel, () => document.querySelectorAll('#pCores .cor-linha').length > 0);
  const linhas = await tel.$$('#pCores .cor-linha');
  ok(linhas.length === 2, 'abrir "Separar por cor" já traz duas linhas');
  const corLinha = async (i, nome, qtd) => { const l = (await tel.$$('#pCores .cor-linha'))[i]; await (await l.$('.c-nome')).fill(nome); await (await l.$('.c-qtd')).fill(String(qtd)); };
  await corLinha(0, 'Rosa', 4); await corLinha(1, 'Vermelho', 3);
  await tel.click('#pCorMais'); await corLinha(2, 'Azul', 6);
  await tel.click('#pCorMais'); await corLinha(3, 'Branco', 2);
  ok(await tel.inputValue('#pQtd') === '15' && await tel.$eval('#pQtd', i => i.readOnly), 'a quantidade total vira a soma das cores (15) e fica travada');
  ok(await tel.$eval('#pCores .cor-linha .bolinha', b => getComputedStyle(b).backgroundColor) === 'rgb(242, 155, 191)', 'bolinha da cor "Rosa" fica rosa');
  await tel.click('#btnSalvarPedido'); await esperar(tel, () => document.querySelector('#dlgLink').open);
  await tel.click('#dlgLink [data-fechar]');
  const card = tel.locator('.pedido', { hasText: 'Corações multicolor' });
  ok(await card.locator('.foto-pedido img').count() === 1 && /^data:image\/(webp|jpeg)/.test(await card.locator('.foto-pedido img').getAttribute('src')), 'cartão do pedido mostra a foto como "foto de perfil"');
  ok(await card.locator('.cor-item').count() === 4 && /0 de 15/.test(await card.textContent()), 'cartão lista as 4 cores e o total 0 de 15');
  ok(await card.locator('.acoes button', { hasText: /^\+1$/ }).count() === 0, 'com cores, o +1 geral some (cada cor tem o seu)');
  await card.locator('.cor-item', { hasText: 'Rosa' }).locator('button:has-text("✓ Todos")').click();
  await esperar(tel, () => /4 de 15/.test([...document.querySelectorAll('.pedido')].find(x => /Corações multicolor/.test(x.textContent)).textContent));
  ok(await card.locator('.cor-item.feita', { hasText: 'Rosa' }).count() === 1, 'concluí os 4 rosas: Rosa fica riscada com ✓ e o pedido vai para 4 de 15');
  await card.locator('.cor-item', { hasText: 'Azul' }).locator('button:has-text("+1")').click();
  await esperar(tel, () => /5 de 15/.test([...document.querySelectorAll('.pedido')].find(x => /Corações multicolor/.test(x.textContent)).textContent));
  ok(/1 de 6/.test(await card.locator('.cor-item', { hasText: 'Azul' }).textContent()), '+1 no azul: Azul 1 de 6, pedido 5 de 15');
  // O cliente: só o total, sem cores e sem foto.
  await opcao(tel, tel.locator('.pedido', { hasText: 'Corações multicolor' }), 'Link do cliente');
  await esperar(tel, () => document.querySelector('#dlgLink').open);
  const linkCorac = await tel.inputValue('#lUrl'); await tel.click('#dlgLink [data-fechar]');
  const codCorac = cod(linkCorac);
  const pub = await api('/rest/v1/rpc/ct_pedido_publico', { p_codigo: codCorac });
  ok(pub.feitos === 5 && pub.quantidade === 15 && pub.cores == null && !('foto_mini' in pub) && !JSON.stringify(pub).includes('Rosa'), 'o servidor manda para o cliente só o total (5 de 15), sem cores nem foto');
  const [, cc] = await nova(true);
  await cc.goto(linkCorac); await cc.waitForSelector('.imp');
  const tc = await cc.textContent('#app');
  ok(/Prontos\s*5/.test(tc) && /Total do pedido\s*15/.test(tc) && !/Rosa|Azul|Vermelho/.test(tc) && !(await cc.$('img[src^="data:image/webp"], img[src^="data:image/jpeg"]')), 'página do cliente: 5 de 15, sem cores e sem foto');
  // Foto em tela cheia
  await card.locator('.foto-pedido').click();
  await esperar(tel, () => document.querySelector('#dlgFoto').open);
  await esperar(tel, () => { const i = document.querySelector('#fImg'); return i.complete && i.naturalWidth > 500 && !i.classList.contains('borrada'); });
  const tam = await tel.evaluate(() => { const i = document.querySelector('#fImg'), r = i.getBoundingClientRect(); return { w: i.naturalWidth, h: i.naturalHeight, tela: r.width, alt: r.height }; });
  ok(tam.w >= 1000 && tam.h >= 1200 && tam.tela >= 380, `tocar na foto abre em tela cheia com a foto grande (${tam.w}×${tam.h})`);
  await tel.screenshot({ path: OUT + 'ct6-foto-tela-cheia.png' });
  await tel.click('#dlgFoto [data-fechar]');
  ok(!(await tel.evaluate(() => document.querySelector('#dlgFoto').open)), 'botão X fecha a tela cheia');
  // +1 chapa pergunta a cor
  await opcao(tel, card, 'Editar');
  await tel.click('#pChapas summary'); await tel.fill('#pPorChapa', '3'); await tel.fill('#pHChapa', '2');
  await tel.click('#btnSalvarPedido'); await esperar(tel, () => !document.querySelector('#dlgPedido').open);
  ok(/5 de 15/.test(await card.textContent()) && await card.locator('.cor-item.feita', { hasText: 'Rosa' }).count() === 1, 'editar o pedido mantém o que já estava pronto em cada cor');
  await card.locator('button:has-text("+1 chapa (3)")').click();
  await esperar(tel, () => document.querySelector('#dlgCorChapa').open);
  ok(!/Rosa/.test(await tel.textContent('#ccLista')) && /Vermelho/.test(await tel.textContent('#ccLista')), '"+1 chapa" pergunta a cor (só as que faltam)');
  await tel.locator('#ccLista button', { hasText: 'Vermelho' }).click();
  await esperar(tel, () => /8 de 15/.test([...document.querySelectorAll('.pedido')].find(x => /Corações multicolor/.test(x.textContent)).textContent));
  ok(await card.locator('.cor-item.feita', { hasText: 'Vermelho' }).count() === 1, 'chapa vermelha (3): Vermelho completo, pedido 8 de 15');
  await tel.screenshot({ path: OUT + 'ct6-cartao-cores.png', fullPage: true });
  // Atualizar com cores
  await opcao(tel, card, 'Atualizar'); await esperar(tel, () => document.querySelector('#dlgProgresso').open);
  ok(await tel.$$eval('#gCores .g-cor', l => l.length) === 4 && await tel.$eval('#gFeitos', i => i.readOnly), '"Atualizar" mostra um contador por cor');
  await tel.locator('#gCores .g-cor', { hasText: 'Branco' }).locator('button:has-text("✓ Todos")').click();
  ok(await tel.inputValue('#gFeitos') === '10', 'o total do diálogo acompanha a soma das cores');
  await tel.screenshot({ path: OUT + 'ct6-atualizar-cores.png' });
  await tel.click('#btnSalvarProg'); await esperar(tel, () => !document.querySelector('#dlgProgresso').open);
  ok(/10 de 15/.test(await card.textContent()), 'salvar: 10 de 15');
  // ✓ Pronto conclui todas as cores; Desfazer volta como estava
  await card.locator('button:has-text("✓ Pronto")').click();
  await esperar(tel, () => /Corações multicolor: marcado como pronto/.test(document.querySelector('#aviso').textContent));
  await tel.waitForTimeout(400);
  const av = await tel.evaluate(() => { const r = document.querySelector('#aviso').getBoundingClientRect(); const lh = parseFloat(getComputedStyle(document.querySelector('#aviso span')).lineHeight) || 18; return { top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), b: !!document.querySelector('#aviso button') }; });
  await tel.screenshot({ path: OUT + 'ct18-aviso-topo.png' });
  ok(av.top >= 0 && av.top <= 40 && av.h <= 72 && av.w <= 390 && av.b, 'celular: o aviso aparece no topo da tela (não cobre o cartão), em até 2 linhas e com o "Desfazer" (topo ' + av.top + ', altura ' + av.h + ')');
  await tel.click('#aviso button');
  await esperar(tel, () => /10 de 15/.test(([...document.querySelectorAll('.pedido')].find(x => /Corações multicolor/.test(x.textContent)) || {}).textContent || ''));
  ok(await card.locator('.cor-item.feita').count() === 3 && /1 de 6/.test(await card.locator('.cor-item', { hasText: 'Azul' }).textContent()), '"✓ Pronto" e depois "Desfazer": cada cor volta como estava');
  await card.locator('.cor-item', { hasText: 'Azul' }).locator('button:has-text("✓ Todos")').click();
  await esperar(tel, () => /Corações multicolor: todas as cores prontas/.test(document.querySelector('#aviso').textContent));
  ok(true, 'concluir a última cor deixa o pedido "Pronto" sozinho');
  await tel.fill('.busca input', 'vermelho');
  ok(await tel.$$eval('.pedido', l => l.length) === 1 && /Corações multicolor/.test(await tel.textContent('.pedido')), 'busca pelo nome da cor acha o pedido');
  await tel.fill('.busca input', '');
  // Remover a foto
  await tel.fill('.busca input', 'Corações multicolor');
  await opcao(tel, tel.locator('.pedido', { hasText: 'Corações multicolor' }), 'Editar');
  await tel.click('#pFotoTirar'); await tel.click('#btnSalvarPedido'); await esperar(tel, () => !document.querySelector('#dlgPedido').open);
  ok(await tel.locator('.pedido', { hasText: 'Corações multicolor' }).locator('.foto-pedido').count() === 0, 'remover a foto pelo "Editar"');
  await tel.fill('.busca input', '');
  ok(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'painel com cores e foto: sem rolagem lateral no celular');
  // Separar por tamanho: 3 árvores da mesma cor, cada uma de um tamanho
  await tel.fill('.busca input', '');
  await tel.click('#btnNovo'); await tel.fill('#pTitulo', 'Árvores de Natal'); await tel.fill('#pPrazo', '8');
  await tel.click('#pCoresBox summary'); await esperar(tel, () => document.querySelectorAll('#pCores .cor-linha').length > 0);
  ok(/Separar por cor, tamanho ou nome/.test(await tel.textContent('#pCoresBox summary')) && !(await tel.isVisible('#pCores .c-tam')) && !(await tel.isVisible('#pCores .c-txt')) && !(await tel.isVisible('#pCores .c-feitos')),
    'pedido novo: as linhas mostram só cor e quantidade (tamanho, nome e prontos ficam escondidos)');
  await tel.click('#pCampos button[data-campo="tam"]');
  ok(await tel.isVisible('#pCores .c-tam'), '"+ Tamanho" liga o campo de tamanho nas linhas');
  await tel.check('#pMesma'); await tel.fill('#pCorTodas', 'Verde');
  ok(!(await tel.isVisible('#pCores .c-nome')), '"Mesma cor para todas": a cor vai uma vez só, em cima');
  const tamLinha = async (i, tam, qtd) => { const l = (await tel.$$('#pCores .cor-linha'))[i]; await (await l.$('.c-tam')).fill(tam); await (await l.$('.c-qtd')).fill(String(qtd)); };
  await tamLinha(0, 'P', 1); await tamLinha(1, 'M', 1);
  await tel.click('#pCorMais'); await tamLinha(2, 'G', 1);
  ok(await tel.inputValue('#pQtd') === '3', 'a quantidade vira a soma das linhas (3 árvores)');
  ok(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'formulário com tamanho: sem rolagem lateral no celular');
  await tel.screenshot({ path: OUT + 'ct13-tamanhos-form.png' });
  await tel.click('#btnSalvarPedido'); await esperar(tel, () => document.querySelector('#dlgLink').open); await tel.click('#dlgLink [data-fechar]');
  const arv = tel.locator('.pedido', { hasText: 'Árvores de Natal' });
  const nomesArv = await arv.locator('.chip-nome').allTextContents();
  ok(await arv.locator('.grupo-nomes').count() === 1 && /Verde\s*0 de 3/.test(await arv.locator('.gn-cab').textContent()) && JSON.stringify(nomesArv) === '["P","M","G"]',
    'cartão: uma linha só com a cor (Verde 0 de 3) e os tamanhos como etiquetas: ' + nomesArv.join(', '));
  await arv.screenshot({ path: OUT + 'ct13-tamanhos-cartao.png' });
  await arv.locator('.chip-nome', { hasText: /^M$/ }).click();
  await esperar(tel, () => /1 de 3/.test([...document.querySelectorAll('.pedido')].find(x => /Árvores de Natal/.test(x.textContent)).textContent));
  ok(/✓ M/.test(await arv.locator('.chip-nome.feito').textContent()), 'tocar no tamanho M marca aquela árvore como pronta: 1 de 3');
  await opcao(tel, arv, 'Editar');
  ok(JSON.stringify(await tel.$$eval('#pCores .c-tam', l => l.map(i => i.value))) === '["P","M","G"]' && await tel.isChecked('#pMesma') && await tel.inputValue('#pCorTodas') === 'Verde' && await tel.isVisible('#pCores .c-feitos'),
    'ao editar: tamanhos, "mesma cor" (Verde) e o campo de prontos voltam certinhos');
  await tel.click('#dlgPedido [data-fechar]');
  // Corações com o nome de cada pessoa: liga "Nome/escrita" e cola a lista
  await tel.click('#btnNovo'); await tel.fill('#pTitulo', 'Chaveiros Coração'); await tel.fill('#pPrazo', '6'); await tel.fill('#pValor', '150');
  await tel.click('#pCoresBox summary'); await esperar(tel, () => document.querySelectorAll('#pCores .cor-linha').length > 0);
  await tel.click('#pCampos button[data-campo="nome"]');
  await tel.click('#pColarNomes'); await tel.fill('#pColarCor', 'Rosa c/ branco'); await tel.fill('#pColarTexto', 'Nalva\nLetícia\nNete\nLetícia\nHilza'); await tel.click('#pColarOk');
  await tel.click('#pColarNomes'); await tel.fill('#pColarCor', 'Branco c/ dourado'); await tel.fill('#pColarTexto', 'Ivone\nThais\nJanaina\nEmily\nMarisa'); await tel.click('#pColarOk');
  ok(await tel.$$eval('#pCores .cor-linha', l => l.length) === 10 && await tel.inputValue('#pQtd') === '10', 'colar 2 listas de 5 nomes: 10 linhas de 1 peça, total 10');
  const fundo = await tel.$eval('#pCores .cor-linha .bolinha', b => getComputedStyle(b).backgroundImage);
  ok(/linear-gradient/.test(fundo) && /242, 155, 191/.test(fundo) && /255, 255, 255/.test(fundo), '"Rosa c/ branco": bolinha metade rosa, metade branca');
  await tel.screenshot({ path: OUT + 'ct16-nomes-form.png' });
  await tel.click('#btnSalvarPedido'); await esperar(tel, () => document.querySelector('#dlgLink').open); await tel.click('#dlgLink [data-fechar]');
  const chav = tel.locator('.pedido', { hasText: 'Chaveiros Coração' });
  ok(await chav.locator('.grupo-nomes').count() === 2 && await chav.locator('.chip-nome').count() === 10 && /Rosa c\/ branco\s*0 de 5/.test(await chav.locator('.grupo-nomes').first().textContent()),
    'cartão: agrupado por cor, com os nomes em etiquetas (Rosa c/ branco 0 de 5)');
  await chav.locator('.chip-nome', { hasText: 'Nalva' }).click();
  await esperar(tel, () => /1 de 10/.test([...document.querySelectorAll('.pedido')].find(x => /Chaveiros Coração/.test(x.textContent)).textContent));
  ok(/✓ Nalva/.test(await chav.locator('.chip-nome.feito').textContent()), 'tocar no nome marca aquele chaveiro como pronto (1 de 10)');
  await chav.screenshot({ path: OUT + 'ct16-nomes-cartao.png' });
  // Subpedido de canetas e a conta do cliente: agrupada por cor, sem os nomes
  await opcao(tel, chav, 'Adicionar subpedido'); await esperar(tel, () => document.querySelector('#dlgPedido').open);
  await tel.fill('#pTitulo', 'Canetas'); await tel.fill('#pQtd', '5'); await tel.fill('#pPrazo', '3'); await tel.fill('#pValor', '75');
  await tel.click('#pCoresBox summary'); await esperar(tel, () => document.querySelectorAll('#pCores .cor-linha').length > 0);
  await tel.fill('#pCores .cor-linha:nth-child(1) .c-nome', 'Rosa'); await tel.fill('#pCores .cor-linha:nth-child(1) .c-qtd', '5');
  await tel.click('#btnSalvarPedido'); await esperar(tel, () => !document.querySelector('#dlgPedido').open);
  await opcao(tel, chav, 'Link do cliente'); await esperar(tel, () => document.querySelector('#dlgLink').open);
  const linkChav = await tel.inputValue('#lUrl'); await tel.click('#dlgLink [data-fechar]');
  const [, cch] = await nova(true); await cch.goto(linkChav); await cch.waitForSelector('.grupo-pg');
  const conta = (await cch.textContent('.grupo-pg')).replace(/\s+/g, ' ');
  ok(/5 × Rosa c\/ branco ?R\$ 15,00 cada ?R\$ 75,00/.test(conta) && /5 × Branco c\/ dourado/.test(conta) && /Total: 10 × Chaveiros Coração ?R\$ 150,00/.test(conta)
    && /5 × Canetas · Rosa ?R\$ 15,00 cada ?R\$ 75,00/.test(conta) && /Total do pedido ?R\$ 225,00/.test(conta), 'cliente: 5 rosa c/ branco, 5 branco c/ dourado, total 10; 5 canetas rosa; total R$ 225: ' + conta);
  ok(!/Nalva|Letícia|Ivone/.test(await cch.textContent('#app')) && !(await cch.$('.bolinha')), 'cliente não vê os nomes nem as bolinhas de cor');
  await cch.screenshot({ path: OUT + 'ct16-cliente.png', fullPage: true });
  await tel.fill('.busca input', 'Verde · M'); await tel.waitForTimeout(200);
  ok(/Árvores de Natal/.test(await tel.textContent('#lista')), 'busca pelo tamanho acha o pedido');
  await tel.fill('.busca input', '');

  // ---------- Página inicial ----------
  const [, ini] = await nova(false);
  await ini.goto(BASE + '/'); await ini.waitForSelector('#painelDemo .btn');
  ok(/nexo/.test(await ini.textContent('.marca-topo')) && !/StudioCT|Montra/i.test(await ini.textContent('body')) && /Nexo/.test(await ini.title()), 'página inicial com a marca Nexo, sem StudioCT nem Montra');
  ok(await ini.evaluate(() => document.fonts.check('700 20px Manrope')), 'fonte da marca (Manrope) carregada');
  const assinar = await ini.$$eval('.js-assinar', l => l.map(a => a.href));
  ok(assinar.length === 3 && assinar.every(h => /^https:\/\/pay\.cakto\.com\.br\//.test(h)), 'os 3 botões "Assinar" da página levam direto ao checkout da Cakto');
  ok(/acompanha o pedido/.test(await ini.textContent('h1')) && (await ini.getAttribute('.barra-topo .btn', 'href')) === 'entrar/' && /Área de membros/.test(await ini.textContent('.barra-topo .btn')), 'página inicial explica a ferramenta e tem o botão "Área de membros"');
  await ini.click('#painelDemo [data-acao="sinal"]');
  await esperar(ini, () => /Em produção/.test(document.querySelector('#painelDemo .selo').textContent) && document.querySelector('#telaDemo .imp.andando'));
  await ini.click('#painelDemo [data-acao="chapa"]');
  await esperar(ini, () => /25%/.test(document.querySelector('#telaDemo .pct').textContent));
  await ini.click('#painelDemo [data-acao="pronto"]');
  await esperar(ini, () => document.querySelector('#telaDemo.concluido') && /Aguardando pagamento/.test(document.querySelector('#telaDemo').textContent));
  ok(/R\$\s*110,00/.test(await ini.textContent('#telaDemo .valor-grande')), 'demonstração funciona: botões do painel mudam a tela do cliente até "Aguardando pagamento" (R$ 110,00)');
  await ini.click('#coresDemo button[aria-label="Azul"]');
  ok(await ini.$eval('#fone', f => f.style.getPropertyValue('--cor')) === '#2F6FB0', 'demonstração: trocar a cor da marca');
  await ini.screenshot({ path: OUT + 'ct5-inicio.png' });
  const codigoAntigo = (await ped.evaluate(() => CT.pedir('/rest/v1/ct_pedidos?select=codigo,numero&numero=eq.1001', { comLogin: true }))).find(x => x.numero === 1001).codigo;
  await ini.goto(BASE + '/p/' + codigoAntigo); await ini.waitForSelector('.imp');
  ok(/Decorações de Natal/.test(await ini.textContent('#app')) && /logo\.webp/.test(await ini.getAttribute('.topo img', 'src')), 'link antigo (/p/código) continua abrindo o pedido, com a logo do estúdio');
  await ini.goto(BASE + '/?p=' + codigoAntigo); await ini.waitForSelector('.imp');
  ok(/\/p\//.test(ini.url()) && /Decorações de Natal/.test(await ini.textContent('#app')), 'link antigo (/?p=código) continua abrindo o pedido');
  await ini.goto(BASE + '/qualquer-coisa'); await ini.waitForSelector('.vazio');
  ok(/Página não encontrada/.test(await ini.textContent('.vazio')) && await ini.isVisible('.inicio-link'), 'endereço que não existe: aviso com link para a página inicial');

  // ---------- Criar conta sozinho e primeira configuração ----------
  const [, ze] = await nova(true);
  await ze.goto(BASE + '/administrador/#criar'); await ze.waitForSelector('#lgSenha2');
  ok((await ze.getAttribute('#abaCriar', 'aria-selected')) === 'true', 'vindo de "Criar minha conta", a tela abre na aba Criar conta');
  ok(/mesmo e-mail que você colocou na compra/.test(await ze.textContent('.login')), 'aba "Criar conta" pede o mesmo e-mail da compra');
  await ze.fill('#lgEmail', 'ze@maker.com'); await ze.fill('#lgSenha', 'senhaDoZe123'); await ze.fill('#lgSenha2', 'senhaDoZe123'); await ze.click('button[type=submit]');
  await esperar(ze, () => /Não encontramos uma compra com ze@maker\.com/.test(document.querySelector('#lgMsg').textContent));
  ok(await ze.isVisible('#lgMsg a'), 'e-mail sem compra: não cria a conta e mostra o link para assinar');
  // Dono libera o Zé para testar por 14 dias
  await ped.reload(); await ped.waitForSelector('.resumo'); await menu(ped, '#mPlataforma'); await ped.waitForSelector('#liberar');
  await ped.fill('#lbEmail', 'ze@maker.com'); await ped.selectOption('#lbTipo', 'teste'); await ped.fill('#lbDias', '14'); await ped.fill('#lbNota', 'amigo que vai testar');
  await ped.click('#lbLiberar'); await esperar(ped, () => /ze@maker\.com liberado/.test(document.querySelector('#aviso').textContent));
  await ped.waitForSelector('#lbLista');
  ok(/ze@maker\.com/.test(await ped.textContent('#lbLista')) && /aguardando cadastro/.test(await ped.textContent('#lbLista')), 'dono libera um e-mail para testar (aparece como "aguardando cadastro")');
  await ze.click('button[type=submit]');
  await esperar(ze, () => /link de confirmação para ze@maker\.com/.test(document.querySelector('#lgMsg').textContent));
  ok(true, 'criar conta: avisa que mandou o e-mail de confirmação');
  await api('/__usuario', { email: 'ze@maker.com', password: 'senhaDoZe123' }); // simula o clique no link de confirmação
  await ze.fill('#lgEmail', 'ze@maker.com'); await ze.fill('#lgSenha', 'senhaDoZe123'); await ze.click('button[type=submit]');
  await ze.waitForSelector('#obNome');
  ok(/Bem-vindo/.test(await ze.textContent('.login h1')), 'primeiro acesso: pede o nome do estúdio (sem ninguém precisar cadastrar o e-mail)');
  ok(await ze.isVisible('#obCores button[aria-label="Violeta"].on') && await ze.isVisible('label[for="obLogo"]'), 'primeira tela pede também a logo e a cor (violeta já escolhida)');
  await ze.fill('#obNome', 'Maker do Zé'); await ze.fill('#obWhats', '(31) 98888-1111');
  ok((await ze.textContent('#obPrevia')) === 'M', 'sem logo, a prévia mostra a primeira letra do nome');
  await ze.setInputFiles('#obLogo', path.join(__dirname, '..', 'assets', 'icone-512.png'));
  await esperar(ze, () => document.querySelector('#obPrevia img'));
  await ze.click('#obCores button[aria-label="Verde"]');
  ok(await ze.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor').trim()) === '#1F8A70', 'escolher a cor já pinta a tela');
  await ze.screenshot({ path: OUT + 'ct9-primeira-tela.png', fullPage: true });
  await ze.click('button[type=submit]');
  await ze.waitForSelector('.resumo');
  ok((await ze.textContent('.topo b')) === 'Maker do Zé' && /Nenhum pedido ainda/.test(await ze.textContent('#lista')), 'estúdio criado pela própria pessoa, vazio e separado dos outros');
  ok(/^data:image\/(webp|png)/.test(await ze.getAttribute('.topo img', 'src')) && await ze.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor').trim()) === '#1F8A70', 'o painel já nasce com a logo e a cor escolhidas na primeira tela');
  await menu(ze, '#mConfig');
  ok(await ze.isVisible('#cCores button[aria-label="Verde"].on') && await ze.isVisible('#cLogoPrevia img'), 'em Configurações aparecem a logo e a cor salvas (dá para trocar ali)');
  await ze.click('#dlgConfig [data-fechar]');

  // ---------- Pagamento: sinal, restante e Pix ----------
  await menu(ze, '#mConfig');
  await ze.fill('#cPix', '12.345.678/0001-90'); await ze.fill('#cPixNome', 'Maker do Zé LTDA'); await ze.fill('#cSinal', '40');
  await ze.click('#btnSalvarConfig'); await esperar(ze, () => !document.querySelector('#dlgConfig').open);
  await ze.click('#btnNovo');
  ok(await ze.inputValue('#pSinal') === '40', 'pedido novo já vem com o sinal de 40% das configurações');
  await ze.fill('#pTitulo', 'Troféus'); await ze.fill('#pQtd', '10'); await ze.fill('#pCliente', 'Carla Dias'); await ze.fill('#pPrazo', '6');
  await ze.fill('#pValor', '150,00'); await ze.fill('#pFrete', '20');
  ok(/Sinal de\s*R\$\s*60,00/.test(await ze.textContent('#pPgResumo')) && /Quando ficar pronto:\s*R\$\s*110,00/.test(await ze.textContent('#pPgResumo')), 'formulário faz a conta: sinal R$ 60,00 e R$ 110,00 quando ficar pronto');
  await ze.click('#btnSalvarPedido'); await esperar(ze, () => document.querySelector('#dlgLink').open);
  const linkZe = await ze.inputValue('#lUrl'); await ze.click('#dlgLink [data-fechar]');
  ok(/Aguardando sinal/.test(await ze.textContent('.pedido .selo')) && /Começa quando o sinal chegar/.test(await ze.textContent('.pedido')), 'pedido com sinal espera na fila: "Aguardando sinal"');
  const [, cz] = await nova(true);
  await cz.goto(linkZe); await cz.waitForSelector('.imp');
  let tz = await cz.textContent('#app');
  ok(/Sinal para iniciar a produção/.test(tz) && /R\$\s*60,00/.test(await cz.textContent('.valor-grande')) && /12\.345\.678\/0001-90/.test(tz) && /Maker do Zé LTDA/.test(tz), 'cliente vê o sinal de R$ 60,00, a chave Pix e o favorecido');
  ok(/A produção começa assim que o sinal for confirmado/.test(tz) && !/Término previsto/.test(tz), 'antes do sinal, não mostra data de término');
  ok(/Falta só o sinal para começarmos!/.test(await cz.textContent('.etapa-desc')), 'na fila esperando o sinal: frase curta embaixo das etapas');
  await cz.click('.pix .btn'); await esperar(cz, () => /copiada|selecionada/.test(document.querySelector('.pix .btn').textContent));
  ok(true, 'botão "Copiar chave Pix" responde');
  await cz.screenshot({ path: OUT + 'ct5-cliente-sinal.png', fullPage: true });
  await ze.click('.pedido button:has-text("Sinal recebido")'); await esperar(ze, () => /Em produção/.test(document.querySelector('.pedido .selo').textContent));
  await cz.reload(); await cz.waitForSelector('.imp');
  tz = await cz.textContent('#app');
  ok(/Suas peças estão sendo produzidas agora/.test(await cz.textContent('.etapa-desc')), 'em produção: frase curta embaixo das etapas');
  ok(/Término previsto/.test(tz) && /pago · R\$\s*60,00/.test(tz) && /A pagar quando ficar pronto/.test(tz) && !/12\.345\.678/.test(tz), 'sinal recebido: produção começa e o cliente vê o resumo (sem a chave Pix por enquanto)');
  await ze.click('.pedido button:has-text("✓ Pronto")'); await esperar(ze, () => /Aguardando pagamento/.test(document.querySelector('.resumo').parentNode.textContent) || true);
  await ze.locator('.resumo button:has-text("Prontos")').click(); await ze.waitForSelector('.pedido');
  ok(/Aguardando pagamento/.test(await ze.textContent('.pedido .selo')) && /a receber\s*R\$\s*110,00/.test(await ze.textContent('.pedido .pg')), 'pronto e não pago: painel mostra "Aguardando pagamento", a receber R$ 110,00');
  await cz.reload(); await cz.waitForSelector('.imp.pronta');
  tz = await cz.textContent('#app');
  ok(await cz.$eval('#app', a => a.classList.contains('concluido')) && /Seu pedido está pronto!/.test(tz) && /Falta só o pagamento para liberarmos a entrega/.test(tz), 'cliente vê a tela verde de concluído');
  ok(/Aguardando pagamento/.test(tz) && /R\$\s*110,00/.test(await cz.textContent('.valor-grande')) && /já pago/.test(tz) && /12\.345\.678\/0001-90/.test(tz), 'e o valor que falta (R$ 110,00) com a chave Pix');
  const verde = await cz.$eval('.pct b', n => getComputedStyle(n).color);
  ok(/rgb\(30, 122, 68\)/.test(verde), '100% em verde (não mais dourado)');
  await cz.screenshot({ path: OUT + 'ct5-cliente-pagar.png', fullPage: true });
  await ze.click('.pedido button:has-text("Pagamento recebido")'); await esperar(ze, () => /pago ✓/.test(document.querySelector('.pedido .pg').textContent));
  await cz.reload(); await cz.waitForSelector('.imp.pronta');
  ok(/Pagamento confirmado/.test(await cz.textContent('#app')) && !/Aguardando pagamento/.test(await cz.textContent('#app')), 'pagamento recebido: cliente vê "Pagamento confirmado"');
  // Sem sinal: entra direto em produção e cobra tudo no final. Sem valor: nada de pagamento.
  await ze.locator('.resumo button:has-text("Em andamento")').click();
  await ze.click('#btnNovo'); await ze.fill('#pTitulo', 'Suportes'); await ze.fill('#pQtd', '4'); await ze.fill('#pPrazo', '2'); await ze.fill('#pValor', '89,90'); await ze.fill('#pSinal', '0');
  await ze.click('#btnSalvarPedido'); await esperar(ze, () => document.querySelector('#dlgLink').open);
  const linkZe2 = await ze.inputValue('#lUrl'); await ze.click('#dlgLink [data-fechar]');
  ok(/Em produção/.test(await ze.textContent('.pedido .selo')), 'sem sinal: o pedido entra direto em produção');
  await ze.click('.pedido button:has-text("✓ Pronto")'); await ze.waitForTimeout(500);
  await cz.goto(linkZe2); await cz.waitForSelector('.imp.pronta');
  ok(/R\$\s*89,90/.test(await cz.textContent('.valor-grande')) && !/Sinal/.test(await cz.textContent('#app')), 'sem sinal: cliente paga tudo (R$ 89,90) quando fica pronto');
  await cz.goto(pp.link); await cz.waitForSelector('.imp');
  ok(!/Pagamento|Pix/.test(await cz.textContent('#app')), 'pedido sem valor: cliente não vê nada sobre pagamento');
  await api('/__tempo', { sql: "update ct_pedidos set etapa = 'fila', feitos = 0 where titulo = 'Decorações de Natal'" });
  await cz.reload(); await cz.waitForSelector('.imp');
  ok(/garantido na fila e logo entra em produção/.test(await cz.textContent('.etapa-desc')), 'na fila (sem sinal): "Seu pedido já está garantido na fila..."');
  await api('/__tempo', { sql: "update ct_pedidos set etapa = 'pronto', feitos = quantidade where titulo = 'Decorações de Natal'" });
  await cz.reload(); await cz.waitForSelector('.imp.pronta');
  ok(!(await cz.$('.etapa-desc')), 'pronto: sem a frase (já existe o aviso verde)');
  ok(await cz.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cliente com pagamento: sem rolagem lateral no celular');

  // ---------- Topo do painel e Análise ----------
  await ze.reload(); await ze.waitForSelector('.resumo');
  const botoesTopo = await ze.$$eval('.resumo button', l => l.map(b => b.textContent.replace(/\d+/g, '').trim()));
  ok(JSON.stringify(botoesTopo) === '["Em andamento","Prontos","Pagos","Análise"]', 'topo do painel: Em andamento, Prontos, Pagos e Análise (sem Atrasados): ' + botoesTopo.join(', '));
  const kpi = async id => (await ze.textContent(`.kpi[data-kpi="${id}"]`)).replace(/\s+/g, ' ');
  await ze.click('#btnAnalise'); await esperar(ze, () => document.querySelector('#dlgAnalise').open);
  ok(/R\$ 170,00/.test(await kpi('recebido')) && /R\$ 89,90/.test(await kpi('a-receber')) && /1 pedido em aberto/.test(await kpi('a-receber'))
    && /R\$ 259,90/.test(await kpi('faturado')) && /2 pedidos/.test(await kpi('faturado')) && /R\$ 170,00/.test(await kpi('pagos')) && /1 pedido/.test(await kpi('pagos')),
    'Análise (30 dias): recebido R$ 170 (sinal + restante), a receber R$ 89,90, faturado R$ 259,90 em 2 pedidos, 1 pedido pago');
  ok(await ze.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Análise: sem rolagem lateral no celular');
  ok(/Quem está devendo \(1\)/.test(await ze.textContent('#anDevendo')) && /Suportes|nº 1002/.test(await ze.textContent('#anDevendo')) && /R\$\s*89,90 · pronto, falta pagar/.test(await ze.textContent('#anDevendo')),
    'Quem está devendo: o pedido pronto e não pago (R$ 89,90)');
  const cobrar = decodeURIComponent((await ze.getAttribute('#anDevendo .dev-item a', 'href')).split('?text=')[1]);
  ok(/^https:\/\/wa\.me\/\?text=/.test(await ze.getAttribute('#anDevendo .dev-item a', 'href')) && /Falta só o pagamento de R\$\s*89,90/.test(cobrar)
    && /Chave Pix: 12\.345\.678\/0001-90 \(Maker do Zé LTDA\)/.test(cobrar) && /\/makerdoze\/1002-[a-z2-9]{5}$/.test(cobrar), '"Cobrar" abre o WhatsApp com o valor, a chave Pix e o link do pedido');
  ok(await ze.$$eval('#anGrafico .barras-g button', l => l.length) === 30 && /por dia/.test(await ze.textContent('#anGrafico')) && /Maior dia: .* · R\$\s*170,00/.test(await ze.textContent('#anSel')),
    'gráfico: 30 barras (uma por dia) e o maior dia em destaque');
  await ze.locator('#anGrafico .barras-g button').last().click();
  ok(/R\$\s*170,00/.test(await ze.textContent('#anSel')), 'tocar numa barra mostra o valor daquele dia');
  await ze.screenshot({ path: OUT + 'ct10-analise.png' });
  await ze.click('#dlgAnalise [data-fechar]');
  // Entregue sem pagamento: fica em "Prontos", aguardando pagamento, com o botão de receber
  await ze.locator('.resumo button:has-text("Prontos")').click();
  const sup = ze.locator('.pedido', { hasText: 'Suportes' });
  ok(await sup.locator('button.mais-acoes').isVisible() && await sup.locator('button:has-text("Pagamento recebido")').isVisible()
    && await sup.locator('button:has-text("Editar"), button:has-text("Link do cliente")').count() === 0, 'cartão enxuto: só a ação principal grande e o "⋯" (Link e Editar ficam no "⋯")');
  await sup.locator('button.mais-acoes').click(); await esperar(ze, () => document.querySelector('#dlgAcoes').open);
  ok(/Link do cliente/.test(await ze.textContent('#acoesLista')) && /Editar pedido/.test(await ze.textContent('#acoesLista')) && /Marcar como/.test(await ze.textContent('#acoesLista')), '"⋯" mostra Link do cliente, Editar e Marcar como entregue');
  await ze.screenshot({ path: OUT + 'ct11-acoes.png' });
  await ze.click('#dlgAcoes [data-fechar]');
  await opcao(ze, sup, 'Marcar como');
  await esperar(ze, () => [...document.querySelectorAll('.pedido')].some(x => /Suportes/.test(x.textContent) && /Aguardando pagamento/.test(x.textContent)));
  ok(await sup.locator('button:has-text("Pagamento recebido")').isVisible(), 'entregue sem pagamento: continua em "Prontos", "Aguardando pagamento", com o botão de receber');
  ok(/^0/.test(await ze.textContent('.resumo button:has-text("Pagos")')), 'e não entra em "Pagos"');
  await sup.locator('button:has-text("Pagamento recebido")').click();
  await esperar(ze, () => /^1/.test(document.querySelector('.resumo button:nth-child(3)').textContent));
  await ze.locator('.resumo button:has-text("Pagos")').click();
  ok(/Suportes/.test(await ze.textContent('#lista')) && /pago ✓/.test(await ze.textContent('#lista')), 'pago e entregue: vai para "Pagos"');
  await ze.click('#btnAnalise'); await esperar(ze, () => document.querySelector('#dlgAnalise').open);
  ok(/Ninguém devendo agora/.test(await ze.textContent('#anDevendo')), 'depois de pago, ninguém devendo');
  await ze.click('#dlgAnalise [data-fechar]');
  // Pagamentos antigos (10 dias atrás) só contam no período certo
  await api('/__tempo', { sql: "alter table ct_pedidos disable trigger user; update ct_pedidos set criado_em = now() - interval '10 days', sinal_pago_em = now() - interval '10 days', quitado_em = now() - interval '10 days' where titulo = 'Troféus'; alter table ct_pedidos enable trigger user" });
  await ze.reload(); await ze.waitForSelector('.resumo');
  await ze.click('#btnAnalise'); await esperar(ze, () => document.querySelector('#dlgAnalise').open);
  await ze.click('#anPeriodos button:has-text("7 dias")');
  ok(/R\$ 89,90/.test(await kpi('recebido')) && /nada em aberto/.test(await kpi('a-receber')) && /R\$ 89,90/.test(await kpi('faturado')) && /1 pedido nos últimos 7/.test(await kpi('faturado')),
    '7 dias: só o que entrou na semana (R$ 89,90); nada em aberto');
  ok(/▼ 47% que nos 7 dias antes/.test(await kpi('recebido')) && /▼ 47% que nos 7 dias antes/.test(await kpi('faturado')), 'comparação: ▼ 47% que nos 7 dias antes (R$ 89,90 contra R$ 170,00)');
  ok(await ze.$$eval('#anGrafico .barras-g button', l => l.length) === 7, 'gráfico de 7 dias: 7 barras');
  await ze.screenshot({ path: OUT + 'ct11-analise-7.png', fullPage: true });
  await ze.click('#anPeriodos button:has-text("90 dias")');
  ok(await ze.$$eval('#anGrafico .barras-g button', l => l.length) === 13 && /por semana/.test(await ze.textContent('#anGrafico')), 'gráfico de 90 dias: 13 barras, uma por semana');
  await ze.click('#anPeriodos button:has-text("30 dias")');
  ok(/nos 30 dias antes: R\$\s*0,00/.test(await kpi('recebido')), 'sem nada no período anterior: mostra "nos 30 dias antes: R$ 0,00"');
  ok(/R\$ 259,90/.test(await kpi('recebido')) && /R\$ 259,90/.test(await kpi('pagos')) && /2 pedidos/.test(await kpi('pagos')) && /R\$ 259,90/.test((await ze.textContent('#anTotal')).replace(/\s+/g, ' ')),
    '30 dias: entra também o pagamento de 10 dias atrás (R$ 259,90); total desde o começo certo');
  await ze.click('#dlgAnalise [data-fechar]');
  // ---------- App no celular ----------
  ok(await ze.isVisible('.dica-app'), 'celular: dica para usar como app');
  const man = await ze.evaluate(async () => { const r = await fetch(document.querySelector('link[rel=manifest]').href); return JSON.parse(await r.text()); });
  ok(man.display === 'standalone' && man.scope === './admin.html' && man.icons.length === 3 && man.icons.some(i => i.purpose === 'maskable'), 'manifesto do app: tela cheia, só o painel, ícones (inclusive o recortável do Android)');
  ok(await ze.evaluate(async () => { for (let i = 0; i < 40; i++) { const r = await navigator.serviceWorker.getRegistration('./admin.html'); if (r && (r.active || r.installing || r.waiting)) return true; await new Promise(x => setTimeout(x, 150)); } return false; }), 'serviço do app registrado (só no painel)');
  await ze.click('.dica-app .btn'); await esperar(ze, () => document.querySelector('#dlgInstalar').open);
  ok(/Adicionar à Tela de Início/.test(await ze.textContent('#dlgInstalar')) || /Instalar app/.test(await ze.textContent('#dlgInstalar')), '"Instalar" explica o passo a passo quando o navegador não oferece o botão');
  await ze.click('#dlgInstalar [data-fechar]');
  await ze.click('.dica-app .icone-btn'); ok(!(await ze.$('.dica-app')), 'fechar a dica');
  await ze.reload(); await ze.waitForSelector('.resumo');
  ok(!(await ze.$('.dica-app')), 'a dica não volta depois de fechada');
  await ze.click('button[aria-label="Menu"]'); ok(await ze.isVisible('#mInstalar'), 'o menu continua com "Instalar o app no celular"'); await ze.click('#dlgMenu [data-fechar]');
  // ---------- Data de lançamento e subpedidos ----------
  await ze.locator('.resumo button:has-text("Prontos")').click();
  const tro = ze.locator('.pedido', { hasText: 'Troféus' });
  ok(/Lançado em \d\d\/\d\d às \d\d:\d\d · há/.test(await tro.locator('.lancado').textContent()), 'cartão mostra quando o pedido foi lançado: ' + await tro.locator('.lancado').textContent());
  await opcao(ze, tro, 'Adicionar subpedido'); await esperar(ze, () => document.querySelector('#dlgPedido').open);
  ok(/Subpedido do nº 1001/.test(await ze.textContent('#tPedido')) && await ze.inputValue('#pCliente') === 'Carla Dias', 'subpedido já vem com o cliente do pedido principal');
  await ze.fill('#pTitulo', 'Medalhas'); await ze.fill('#pQtd', '20'); await ze.fill('#pPrazo', '4'); await ze.fill('#pValor', '50'); await ze.fill('#pSinal', '0');
  await ze.click('#btnSalvarPedido'); await esperar(ze, () => /Subpedido nº 1003 adicionado ao pedido nº 1001/.test(document.querySelector('#aviso').textContent));
  ok(true, 'subpedido criado (nº 1003, ligado ao 1001)');
  ok(!/Troféus/.test(await ze.textContent('#lista')), 'com um subpedido em produção, o grupo sai de "Prontos"');
  await ze.locator('.resumo button:has-text("Em andamento")').click();
  ok(await tro.locator('.subs-lista .pedido.subpedido', { hasText: 'Medalhas' }).count() === 1, 'o subpedido fica guardado dentro do pedido principal (em "Em andamento", já aberto)');
  ok((await ze.$$eval('#lista > .pedido', l => l.map(x => x.querySelector('h3').textContent))).join() === 'Troféus', 'na lista, só o pedido principal (o subpedido não aparece solto)');
  ok(await tro.locator('> .acoes button:has-text("Marcar como")').count() === 0 && /entrega fica liberada quando os subpedidos/.test(await tro.textContent()), 'principal pronto com subpedido em produção: a entrega espera o grupo todo');
  ok(/1 subpedido/.test(await tro.locator('.toggle-subs').textContent()) && /0 de 1 pronto/.test(await tro.locator('.toggle-subs').textContent()), 'a seta mostra "1 subpedido · 0 de 1 pronto"');
  const tg = (await tro.locator('.total-grupo').textContent()).replace(/\s+/g, ' ');
  ok(/Total com subpedidos ?R\$ 220,00/.test(tg) && /recebido R\$ 170,00/.test(tg) && /a receber R\$ 50,00/.test(tg), 'pedido principal mostra o total do grupo: R$ 220 (recebido R$ 170, a receber R$ 50): ' + tg);
  await tro.locator('.toggle-subs').click(); ok(await tro.locator('.subs-lista').count() === 0 && (await tro.locator('.toggle-subs').getAttribute('aria-expanded')) === 'false', 'tocar na seta fecha os subpedidos');
  await tro.locator('.toggle-subs').click(); ok(await tro.locator('.subs-lista').count() === 1, 'e abre de novo');
  await ze.fill('.busca input', 'Carla');
  await ze.screenshot({ path: OUT + 'ct12-subpedido.png', fullPage: true });
  const med = ze.locator('.pedido.subpedido');
  await opcao(ze, med, 'Link do cliente'); await esperar(ze, () => document.querySelector('#dlgLink').open);
  ok(await ze.inputValue('#lUrl') === linkZe, 'o "Link do cliente" do subpedido é o mesmo do pedido principal');
  await ze.click('#dlgLink [data-fechar]');
  await cz.goto(linkZe); await cz.waitForSelector('.subpedidos');
  let ts = (await cz.textContent('.subpedidos')).replace(/\s+/g, ' ');
  ok(/Também no seu pedido/.test(ts) && /Medalhas/.test(ts) && /Pedido nº 1003/.test(ts) && /0 de 20 prontos/.test(ts) && !/R\$/.test(ts), 'cliente vê o subpedido pelo mesmo link, com o andamento (sem valor separado)');
  let gp = (await cz.textContent('.grupo-pg')).replace(/\s+/g, ' ');
  ok(/Você paga tudo de uma vez, quando o pedido completo ficar pronto/.test(gp) && /Total do pedido ?R\$ 220,00/.test(gp) && !(await cz.$('.pix')), 'com algo em produção: só a conta e o total (R$ 220), sem chave Pix: ' + gp);
  ok(/10 × Troféus ?R\$ 15,00 cada ?R\$ 150,00/.test(gp) && /Frete ?R\$ 20,00/.test(gp) && /20 × Medalhas ?R\$ 2,50 cada ?R\$ 50,00/.test(gp), 'a conta mostra quantidade × preço de cada um');
  const urlAntes = cz.url();
  await cz.click('.mais-itens'); await cz.waitForTimeout(700);
  ok(cz.url() === urlAntes && await cz.evaluate(() => { const r = document.querySelector('#subpedidos').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), '"+ 1 item neste pedido" desce até o item (não volta para o começo do site)');
  await cz.click('.sub-item');
  await esperar(cz, () => document.querySelector('.voltar-grupo') && /Medalhas/.test(document.querySelector('h1.titulo').textContent));
  const ti = await cz.textContent('#app');
  ok(await cz.isVisible('.imp') && /Pedido nº 1003/.test(ti) && /faz parte do seu pedido nº 1001/.test(ti) && /Na fila|Em produção/.test(ti) && !(await cz.$('.grupo-pg')) && !(await cz.$('.subpedidos')),
    'tocar no item abre a página dele: impressora, porcentagem e etapas (sem pagamento, que é um só)');
  await cz.screenshot({ path: OUT + 'ct17-item.png', fullPage: true });
  await cz.click('.voltar-grupo'); await esperar(cz, () => document.querySelector('.subpedidos') && !document.querySelector('.voltar-grupo'));
  ok(/Troféus/.test(await cz.textContent('h1.titulo')), '"Voltar para o pedido completo" volta para a página do pedido');
  await med.locator('button:has-text("✓ Pronto")').click();
  await esperar(ze, () => /Aguardando pagamento/.test(document.querySelector('.pedido.subpedido').textContent));
  await ze.fill('.busca input', ''); await ze.locator('.resumo button:has-text("Prontos")').click();
  ok(await ze.locator('#lista > .pedido', { hasText: 'Troféus' }).count() === 1 && await ze.locator('.pedido.subpedido', { hasText: 'Medalhas' }).count() === 1, 'todos prontos: o grupo vai junto para "Prontos", com o subpedido dentro');
  ok(await ze.locator('#lista > .pedido', { hasText: 'Troféus' }).locator('> .acoes button:has-text("Marcar tudo como")').count() === 1, 'com tudo pronto, o principal volta a mostrar "Marcar como entregue"');
  await ze.fill('.busca input', 'Carla');
  await cz.reload(); await cz.waitForSelector('.subpedidos');
  ts = (await cz.textContent('.subpedidos')).replace(/\s+/g, ' ');
  gp = (await cz.textContent('.grupo-pg')).replace(/\s+/g, ' ');
  ok(/Pedido completo pronto/.test(gp) && /R\$ 50,00 ?Valor total para pagar agora, de uma vez só/.test(gp) && /Já pago ?R\$ 170,00/.test(gp) && /Falta pagar ?R\$ 50,00/.test(gp)
    && await cz.$$eval('.pix', l => l.length) === 1 && await cz.isVisible('.grupo-pg .pix') && !/R\$/.test(await cz.textContent('.subpedidos')), 'pedido completo pronto: um valor só (falta R$ 50 de R$ 220) e a chave Pix: ' + gp);
  ok(await cz.evaluate(() => { const ordem = [...document.querySelectorAll('#app > *')].map(x => x.classList.contains('subpedidos') ? 'subs' : x.classList.contains('grupo-pg') ? 'pg' : x.querySelector('.etapas') ? 'etapas' : '').filter(Boolean); return ordem.join() === 'pg,etapas,subs'; }), 'ordem: pagamento em cima (é a hora de pagar), depois as etapas e os itens');
  ok(/\+ 1 item neste pedido/.test(await cz.textContent('.mais-itens')), 'cartão principal avisa "+ 1 item neste pedido"');
  ok(await ze.locator('.pedido.subpedido button:has-text("Pagamento recebido")').count() === 0, 'no painel, o subpedido não tem botão de pagamento separado');
  await ze.locator('.total-grupo button:has-text("Recebi tudo")').click();
  await esperar(ze, () => /tudo pago/.test(document.querySelector('.total-grupo').textContent));
  await cz.reload(); await cz.waitForSelector('.grupo-pg');
  ok(/Tudo pago · R\$\s*220,00/.test(await cz.textContent('.grupo-pg')) && !(await cz.$('.pix')), '"Recebi tudo" no painel: o cliente vê "Tudo pago · R$ 220,00"');
  await cz.screenshot({ path: OUT + 'ct15-tudo-pago.png', fullPage: true });
  ok(await cz.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'página com subpedido: sem rolagem lateral no celular');
  await cz.screenshot({ path: OUT + 'ct12-cliente-subpedido.png', fullPage: true });
  await opcao(ze, med, 'Separar do pedido'); await esperar(ze, () => document.querySelector('#dlgConfirma').open); await ze.click('#confSim');
  await esperar(ze, () => !document.querySelector('.pedido.subpedido'));
  await cz.reload(); await cz.waitForSelector('.imp');
  ok(!(await cz.$('.subpedidos')), 'separado: o subpedido vira pedido independente e sai da página do principal');
  await ze.fill('.busca input', '');

  // ---------- Assinatura (Cakto) ----------
  ok(/Teste grátis: faltam 14 dias/.test(await ze.textContent('.faixa-plano')), 'estúdio em teste vê a faixa "Teste grátis: faltam 14 dias" (antes de configurar a Cakto, sem link de pagamento)');
  await ze.evaluate(() => localStorage.removeItem('nexo.dicaApp')); await ze.reload(); await ze.waitForSelector('#lista');
  const topo = await ze.evaluate(() => ({ lista: Math.round(document.querySelector('#lista').getBoundingClientRect().top + scrollY), dica: !!document.querySelector('.dica-app'), faixa: Math.round(document.querySelector('.faixa-plano').getBoundingClientRect().height), dicaH: Math.round(document.querySelector('.dica-app').getBoundingClientRect().height) }));
  console.log('MEDIDA topo (antes: 492)', JSON.stringify(topo));
  ok(topo.dica && topo.lista <= 430 && topo.faixa <= 56 && topo.dicaH <= 52, 'celular 390×844, em teste com a dica: faixa e dica em uma linha e o primeiro pedido começa em até 430 px do topo (medido: ' + topo.lista + ')');
  ok(await ze.getAttribute('.busca input', 'placeholder') === 'Buscar pedido ou cliente', 'a busca diz "Buscar pedido ou cliente"');
  // Dono configura a cobrança
  await ped.reload(); await ped.waitForSelector('.resumo');
  await menu(ped, '#mPlataforma'); await ped.waitForSelector('#cobranca');
  ok(/rdpraovrcfiiryklybiy\.supabase\.co\/functions\/v1\/cakto-webhook/.test(await ped.$eval('#cobranca', c => [...c.querySelectorAll('input')].map(i => i.value).join(' '))), 'painel do dono mostra a URL do webhook para colar na Cakto');
  await ped.click('#cbGerar');
  ok(/^ct3d_[0-9a-f]{48}$/.test(await ped.inputValue('#cbSegredo')), '"Gerar código" cria uma chave secreta forte para colar na Cakto');
  await ped.fill('#cbLink', 'pay.cakto.com.br/PLANO123?utm=x'); await ped.fill('#cbTeste', '0');
  await ped.click('#cbSalvar'); await esperar(ped, () => /Cobrança salva/.test(document.querySelector('#aviso').textContent));
  await ped.waitForSelector('#cbLink');
  ok(await ped.inputValue('#cbLink') === 'https://pay.cakto.com.br/PLANO123' && /Salvo ✓/.test(await ped.getAttribute('#cbSegredo', 'placeholder')) && await ped.inputValue('#cbSegredo') === '', 'cobrança salva: link arrumado (https, sem ?utm) e o segredo não volta para a tela');
  await ze.reload(); await ze.waitForSelector('.faixa-plano a');
  ok(/^https:\/\/pay\.cakto\.com\.br\/PLANO123\?callback=/.test(await ze.getAttribute('.faixa-plano a', 'href')), 'com a Cakto configurada, a faixa do teste ganha o botão Assinar com o link certo');
  // Quem compra na Cakto e depois cria a conta com o mesmo e-mail: o painel já nasce pago.
  const [, pg] = await nova(true);
  await pg.goto(BASE + '/administrador/#criar'); await pg.waitForSelector('#lgSenha2');
  await pg.fill('#lgEmail', 'pagante@x.com'); await pg.fill('#lgSenha', 'senhaPagante1'); await pg.fill('#lgSenha2', 'senhaPagante1'); await pg.click('button[type=submit]');
  await esperar(pg, () => /Não encontramos uma compra/.test(document.querySelector('#lgMsg').textContent) && /PLANO123/.test((document.querySelector('#lgMsg a') || {}).href || ''));
  ok(/^https:\/\/pay\.cakto\.com\.br\/PLANO123\?email=pagante%40x\.com/.test(await pg.getAttribute('#lgMsg a', 'href')), 'sem compra: o link de assinar já vai com o e-mail preenchido no checkout');
  await pg.screenshot({ path: OUT + 'ct8-sem-compra.png' });
  await api('/__tempo', { sql: "select ct_srv_cakto_receber('purchase_approved', $1::jsonb)", params: [JSON.stringify({ product: { id: PRODUTO_NEXO }, id: 'pedido-cakto-1', status: 'paid', customer: { email: 'Pagante@X.com' }, subscription: { id: 'sub-777', next_payment_date: new Date(Date.now() + 30 * 864e5).toISOString(), recurrence_period: 30 } })] });
  await pg.click('button[type=submit]');
  await esperar(pg, () => /link de confirmação para pagante@x\.com/.test(document.querySelector('#lgMsg').textContent));
  ok(true, 'depois da compra na Cakto, o mesmo e-mail consegue criar a conta');
  await api('/__usuario', { email: 'pagante@x.com', password: 'senhaPagante1' }); // simula o clique no link de confirmação
  await pg.fill('#lgEmail', 'pagante@x.com'); await pg.fill('#lgSenha', 'senhaPagante1'); await pg.click('button[type=submit]');
  await pg.waitForSelector('#obNome'); await pg.fill('#obNome', 'Pagante 3D'); await pg.click('button[type=submit]');
  await pg.waitForSelector('.resumo', { timeout: 30000 });
  ok(/Pagante 3D/.test(await pg.textContent('.topo b')) && !(await pg.$('.faixa-plano')), 'o painel nasce com a assinatura ativa, sem faixa de aviso');
  await pg.click('button[aria-label="Menu"]'); await pg.click('#mAssinatura');
  ok(/Assinatura ativa/.test(await pg.textContent('#aCorpo')) && /renovação é automática/.test(await pg.textContent('#aCorpo')), '"Minha assinatura" mostra a assinatura ativa');
  await pg.click('#dlgAssinatura [data-fechar]');
  // Atraso: faixa vermelha; reembolso: bloqueia de novo
  await api('/__tempo', { sql: "select ct_srv_cakto_receber('subscription_late', $1::jsonb)", params: [JSON.stringify({ product: { id: PRODUTO_NEXO }, id: 'pedido-cakto-2', subscription: { id: 'sub-777' } })] });
  await pg.reload(); await pg.waitForSelector('.faixa-plano.ruim');
  ok(/Pagamento atrasado/.test(await pg.textContent('.faixa-plano')), 'assinatura atrasada: faixa vermelha, mas o painel continua funcionando');
  await api('/__tempo', { sql: "select ct_srv_cakto_receber('refund', $1::jsonb)", params: [JSON.stringify({ product: { id: PRODUTO_NEXO }, id: 'pedido-cakto-1', subscription: { id: 'sub-777' } })] });
  await pg.reload(); await esperar(pg, () => /Pagamento devolvido/.test((document.querySelector('.login h1') || {}).textContent || ''));
  ok(true, 'reembolso: o painel volta a ficar bloqueado');
  const token = (await pg.getAttribute('.plano-caixa a', 'href')).split('callback=')[1];
  ok(/^[0-9a-f]{24}$/.test(token || ''), 'tela de bloqueio: "Pagar" leva à Cakto com o código do estúdio');
  await pg.screenshot({ path: OUT + 'ct7-assinar.png' });
  // Voltando da Cakto com ?pago=: espera a confirmação e libera
  await pg.goto(BASE + '/administrador/?pago=' + token);
  await esperar(pg, () => /Confirmando o pagamento/.test((document.querySelector('.login h1') || {}).textContent || ''));
  await api('/__tempo', { sql: "select ct_srv_cakto_receber('purchase_approved', $1::jsonb)", params: [JSON.stringify({ product: { id: PRODUTO_NEXO }, id: 'pedido-cakto-3', status: 'paid', callback: token, subscription: { id: 'sub-777', next_payment_date: new Date(Date.now() + 30 * 864e5).toISOString() } })] });
  await pg.waitForSelector('.resumo', { timeout: 30000 });
  ok(!/pago=/.test(pg.url()), 'voltando da Cakto: "Confirmando o pagamento" e o painel libera sozinho quando a Cakto confirma');
  // Painel do dono: situação de cada estúdio e ações manuais
  await ped.reload(); await ped.waitForSelector('.resumo'); await menu(ped, '#mPlataforma'); await ped.waitForSelector('.estudio-cartao');
  const cartaoPg = ped.locator('.estudio-cartao', { hasText: 'Pagante 3D' });
  ok(/Assinatura ativa/.test(await cartaoPg.textContent()) && /Cakto/.test(await cartaoPg.textContent()), 'dono vê "Assinatura ativa · Cakto" no estúdio que pagou');
  ok(/Isento/.test(await ped.locator('.estudio-cartao', { hasText: 'StudioCT 3D' }).textContent()), 'o estúdio do dono aparece como isento');
  ok(/purchase_approved/.test(await ped.textContent('#cobranca .eventos-cakto')) && /acesso liberado/.test(await ped.textContent('#cobranca .eventos-cakto')), 'dono vê os últimos avisos da Cakto');
  ok(/pagante@x\.com/.test(await ped.textContent('#lbLista')) && /comprou na Cakto/.test(await ped.textContent('#lbLista')) && /criou a conta/.test(await ped.textContent('#lbLista')), 'quem comprou aparece em "Liberar acesso" como "comprou na Cakto · criou a conta"');
  await ped.screenshot({ path: OUT + 'ct7-dono-cobranca.png', fullPage: true });
  await ped.locator('.estudio-cartao', { hasText: 'Maker do Zé' }).locator('button:has-text("+30 dias")').click();
  await esperar(ped, () => /\+30 dias de acesso/.test(document.querySelector('#aviso').textContent));
  ok(true, 'dono dá +30 dias na mão (ex.: recebeu por Pix direto)');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'telas de assinatura: sem rolagem lateral no celular');

  // Conta criada sem compra (ex.: antes da regra nova): "Falta a assinatura"
  const [, x] = await nova(true);
  await entrar(x, 'estranho@gmail.com', 'senhaQualquer1'); await esperar(x, () => /Falta a assinatura/.test((document.querySelector('.login h1') || {}).textContent || ''));
  ok(await x.isVisible('.plano-caixa a') && !(await x.$('#obNome')), 'conta sem compra: "Falta a assinatura", com o botão de assinar e sem criar painel');
  await x.screenshot({ path: OUT + 'ct8-falta-assinatura.png' });

  // Computador
  const [, desk] = await nova(false);
  await entrar(desk, 'psimoes2704@gmail.com', 'senhaDoPedro1'); await desk.waitForSelector('.resumo');
  await menu(desk, '#mPlataforma'); await desk.waitForSelector('.estudio-cartao');
  await desk.screenshot({ path: OUT + 'ct3-dono-pc.png' });
  ok(await ped.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'painel do dono: sem rolagem lateral no celular');
  // ---------- Segurança: textos maliciosos entram só como texto (nada executa) ----------
  {
    const P1 = '<img src=x onerror=alert(1)>', P2 = '"><script>alert(1)</script>';
    const alertas = []; const vigiar = p => p.on('dialog', d => { alertas.push(d.message()); d.dismiss(); });
    vigiar(tel); await tel.reload(); await tel.waitForSelector('.resumo');
    await tel.click('#btnNovo'); await tel.fill('#pTitulo', P1); await tel.fill('#pCliente', P2); await tel.fill('#pMsg', P1 + P2); await tel.fill('#pPrazo', '6'); await tel.fill('#pValor', '100');
    await tel.click('#pCoresBox summary'); await esperar(tel, () => document.querySelectorAll('#pCores .cor-linha').length > 0);
    await tel.click('#pCampos button[data-campo="nome"]');
    await tel.click('#pColarNomes'); await tel.fill('#pColarCor', P2); await tel.fill('#pColarTexto', P1 + '\n' + P2); await tel.click('#pColarOk');
    await tel.click('#btnSalvarPedido'); await esperar(tel, () => document.querySelector('#dlgLink').open);
    const linkXss = await tel.inputValue('#lUrl'); await tel.click('#dlgLink [data-fechar]');
    await tel.waitForTimeout(500);
    const tp = await tel.evaluate(() => ({ imgs: document.querySelectorAll('img[src="x"]').length, scripts: document.querySelectorAll('#app script, .pedido script, dialog script').length, texto: document.querySelector('#lista').textContent }));
    ok(tp.imgs === 0 && tp.scripts === 0 && tp.texto.includes(P1) && tp.texto.includes(P2), 'segurança (painel): título, cliente e nomes com <img onerror> e <script> aparecem como texto e nada é criado');
    const [, cx] = await nova(true); vigiar(cx); await cx.goto(linkXss); await cx.waitForSelector('.acomp'); await cx.waitForTimeout(800);
    const cp = await cx.evaluate(() => ({ imgs: document.querySelectorAll('img[src="x"]').length, scripts: document.querySelectorAll('.acomp script').length, texto: document.body.textContent }));
    ok(cp.imgs === 0 && cp.scripts === 0 && cp.texto.includes(P1), 'segurança (página do cliente): o título malicioso aparece como texto e nada é criado');
    ok(alertas.length === 0, 'segurança: nenhum alert() executou no painel nem na página do cliente (' + alertas.join(',') + ')');
    ok(await cx.evaluate(() => [...document.querySelectorAll('a[target="_blank"]')].every(a => /noopener/.test(a.rel) && /noreferrer/.test(a.rel))), 'links que abrem em outra aba têm noopener noreferrer');
    ok(await cx.evaluate(() => !!document.querySelector('meta[http-equiv="Content-Security-Policy"]') && !!document.querySelector('meta[name=referrer]')), 'a página do cliente tem a política de segurança (CSP) e o referrer');
    const fonte = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    ok(['index.html', 'admin.html', '404.html'].every(f => /Content-Security-Policy" content="default-src 'none'; script-src 'self'[^"]*connect-src 'self' https:\/\/rdpraovrcfiiryklybiy\.supabase\.co;[^"]*object-src 'none'"/.test(fonte(f)) && /name="referrer" content="strict-origin-when-cross-origin"/.test(fonte(f))), 'os arquivos de verdade têm CSP (scripts só do site, conexão só com o Supabase) e referrer nas 3 páginas');
    const [, sn] = await nova(true); await sn.goto(BASE + '/administrador/'); await sn.waitForSelector('#lgEmail'); await sn.click('button:has-text("Criar conta")');
    await sn.fill('#lgEmail', 'novo@x.com'); await sn.fill('#lgSenha', 'abcdefghi'); await sn.fill('#lgSenha2', 'abcdefghi'); await sn.click('button[type=submit]');
    ok(/pelo menos 10 caracteres/.test(await sn.textContent('#lgMsg')) && await sn.getAttribute('#lgSenha', 'minlength') === '10', 'criar conta: senha com 9 caracteres é recusada ("pelo menos 10 caracteres")');
    // painel não funciona dentro de iframe de outro site
    const [, fr] = await nova(true); await fr.setContent('<iframe id="f" src="' + BASE + '/administrador/" width="390" height="800"></iframe>'); await fr.waitForTimeout(2500);
    const filho = fr.frames().find(f => f !== fr.mainFrame());
    ok(filho && await filho.evaluate(() => getComputedStyle(document.documentElement).display === 'none'), 'painel dentro de iframe de outro site fica escondido (clickjacking)');
    // "Sair" limpa o login do aparelho
    await tel.evaluate(() => sessionStorage.setItem('teste', '1'));
    await tel.click('button[aria-label="Menu"]'); await tel.click('#btnSair'); await tel.waitForSelector('#lgEmail');
    ok(await tel.evaluate(() => !localStorage.getItem('studioct.sessao.v1') && sessionStorage.length === 0), 'ao Sair, o login some do aparelho (localStorage e sessionStorage)');
    ok(await tel.evaluate(() => CT.imgSegura('javascript:alert(1)') === '' && CT.imgSegura('data:image/png;base64,AAAA') !== '' && CT.imgSegura('data:text/html,<script>') === ''), 'logo/foto: javascript: e data:text/html são recusados');
  }
  await require('./webhook')(ok);   // webhook da Cakto: assinatura, produto, aviso guardado antes de processar
  await require('./seguranca')(ok);   // permissões e isolamento entre estúdios no banco
  ok(errs.length === 0, 'sem erros de JavaScript ' + errs.join(' | '));
  await b.close();
})();
