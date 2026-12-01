/* Demonstração: um pedido de mentira. Os botões do "painel" mudam o pedido e a tela do "cliente" é a mesma da página real. */
(() => {
  'use strict';
  const { el, nf } = CT;
  const painel = document.getElementById('painelDemo'), tela = document.getElementById('telaDemo'), fone = document.getElementById('fone');
  const R = CT.dinheiro, HORA = 3600000;
  const POR_CHAPA = 10, H_CHAPA = 2;
  const inicial = () => ({ feitos: 0, etapa: 'fila', sinal_pago: false, quitado: false });
  let d = inicial(), automatico = true, relogio = null, cor = '#6650D9';
  const QTD = 40, VALOR = 150, FRETE = 20, SINAL = 40;

  function pedido() {
    const faltamChapas = Math.ceil((QTD - d.feitos) / POR_CHAPA);
    return {
      numero: 1027, titulo: 'Chaveiros da formatura', tipo: 'Brinde', cliente: 'Pedro', quantidade: QTD, feitos: d.feitos, etapa: d.etapa, envio: 'correios',
      termino: new Date(Date.now() + Math.max(1, faltamChapas) * H_CHAPA * HORA).toISOString(), mensagem: '', atualizado_em: new Date().toISOString(), whatsapp: '', ritmo_horas: null,
      pagamento: { valor: VALOR, frete: FRETE, sinal_pct: SINAL, sinal_pago: d.sinal_pago, quitado: d.quitado, pix_chave: '12.345.678/0001-90', pix_nome: 'Seu Estúdio 3D' },
      estudio: { nome: 'Seu Estúdio 3D', logo: '', cor, prazo_entrega: 'de 2 a 5 dias corridos', prazo_correios: '2 a 3 dias úteis' }
    };
  }

  const acoes = {
    sinal() { d.sinal_pago = true; d.etapa = 'producao'; },
    mais1() { somar(1); },
    chapa() { somar(POR_CHAPA); },
    pronto() { d.feitos = QTD; d.etapa = 'pronto'; },
    pago() { d.quitado = true; },
    entregue() { d.etapa = 'entregue'; },
    denovo() { d = inicial(); }
  };
  function somar(n) { d.feitos = Math.min(QTD, d.feitos + n); if (d.feitos >= QTD) d.etapa = 'pronto'; }

  function botao(id, texto, classe) {
    return el('button', { class: 'btn ' + (classe || ''), type: 'button', 'data-acao': id, text: texto, onclick: () => { automatico = false; clearTimeout(relogio); aplicar(id, true); } });
  }
  function desenharPainel() {
    const g = CT.pagamento(pedido().pagamento), pct = Math.floor(d.feitos / QTD * 100);
    const esperaSinal = d.etapa === 'fila', devePagar = d.etapa === 'pronto' && !d.quitado;
    const selo = esperaSinal ? ['pausado', 'Aguardando sinal'] : devePagar ? ['pausado', 'Aguardando pagamento'] : d.etapa === 'producao' ? ['producao', 'Em produção'] : d.etapa === 'pronto' ? ['pronto', 'Pronto'] : ['entregue', 'Postado'];
    const chapa = Math.min(QTD / POR_CHAPA, Math.floor(d.feitos / POR_CHAPA) + 1);
    painel.replaceChildren(...[
      el('div', { class: 'cabeca-p' },
        el('div', {}, el('h3', { text: 'Chaveiros da formatura' }), el('div', { class: 'sub' }, el('b', { text: 'nº 1027' }), ' · Pedro · Brinde · Correios')),
        el('span', { class: 'selo selo-' + selo[0] }, el('i'), selo[1])),
      el('div', { class: 'barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(QTD), 'aria-valuenow': String(d.feitos), 'aria-label': `${pct}% pronto` }, el('span', { style: `width:${pct}%` })),
      el('div', { class: 'meta' },
        el('span', {}, el('b', { text: `${d.feitos} de ${QTD}` }), ` prontos · ${pct}%`),
        d.etapa === 'producao' ? el('span', { text: `Chapa ${chapa} de ${QTD / POR_CHAPA} · ${POR_CHAPA} por chapa` }) : esperaSinal ? el('span', { text: 'Começa quando o sinal chegar' }) : null),
      el('div', { class: 'pg' }, el('b', { text: R(g.geral) }), ' com frete · ',
        g.quitado ? el('span', { style: 'color:var(--verde-escuro);font-weight:700', text: 'pago ✓' })
          : [g.sinalPago ? `sinal de ${R(g.sinal)} recebido ✓` : `aguardando sinal de ${R(g.sinal)}`, ' · a receber ', el('b', { text: R(g.aReceber) })]),
      el('div', { class: 'acoes' },
        esperaSinal ? botao('sinal', `✓ Sinal recebido (${R(g.sinal)})`, 'btn-verde grande') : null,
        d.etapa === 'producao' ? [botao('mais1', '+1'), botao('chapa', `+1 chapa (${POR_CHAPA})`), botao('pronto', '✓ Pronto', 'btn-cor grande')] : null,
        devePagar ? botao('pago', `✓ Pagamento recebido (${R(g.aReceber)})`, 'btn-verde grande') : null,
        d.etapa === 'pronto' && d.quitado ? botao('entregue', '✓ Marcar como postado', 'btn-cor grande') : null,
        d.etapa === 'entregue' ? botao('denovo', '↺ Recomeçar a demonstração', 'grande') : null)
    ].filter(Boolean));
  }
  function desenharTela() {
    CT.telaPedido(tela, pedido(), { demo: true });
  }
  function aplicar(id, doUsuario) {
    const etapaAntes = d.etapa, pagoAntes = d.quitado;
    acoes[id]();
    desenharPainel(); desenharTela();
    // Mudou de fase (pronto, pago...): a tela do celular volta ao começo para mostrar a novidade.
    if (d.etapa !== etapaAntes || d.quitado !== pagoAntes) tela.parentNode.scrollTo({ top: 0, behavior: 'smooth' });
    // No celular, o "aparelho" fica abaixo do painel: depois do toque, traz ele para a vista.
    if (doUsuario && matchMedia('(max-width: 880px)').matches) {
      const r = fone.getBoundingClientRect();
      if (r.top > innerHeight * .55) fone.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // Sozinha, a demonstração toca os botões na ordem até o pedido ficar pago. Qualquer toque seu assume o controle.
  const roteiro = [['sinal', 1700], ['chapa', 2100], ['chapa', 1900], ['chapa', 1900], ['chapa', 1900], ['pago', 3400]];
  function tocar(i) {
    if (!automatico || i >= roteiro.length) return;
    const [id, espera] = roteiro[i];
    relogio = setTimeout(() => {
      if (!automatico) return;
      const b = painel.querySelector(`[data-acao="${id}"]`);
      if (b) { b.classList.add('toque'); setTimeout(() => { if (automatico) { aplicar(id, false); tocar(i + 1); } }, 380); }
    }, espera);
  }

  // Cor da marca: muda só dentro do celular da demonstração.
  const CORES = [['#6650D9', 'Violeta'], ['#B8862B', 'Dourado'], ['#2F6FB0', 'Azul'], ['#1F8A70', 'Verde'], ['#D9622B', 'Laranja'], ['#B42357', 'Vinho'], ['#3F4652', 'Grafite']];
  const caixaCores = document.getElementById('coresDemo');
  // O dourado é a paleta original do sistema: aqui ela é escrita por extenso, porque a página inicial tem cores próprias.
  const DOURADO = { '--cor': '#B8862B', '--ouro': '#D9A93F', '--ouro-claro': '#F1D488', '--fundo': '#F6ECDC', '--cartao': '#FFFAF2', '--linha': '#E9D8BC',
    '--trilho': '#EFE2CC', '--texto-btn': '#3B1D0E', '--borda-btn': '#A97B22', '--texto': '#3B1D0E', '--suave': '#86654F' };
  function corNoFone(c) {
    Object.keys(DOURADO).forEach(k => fone.style.removeProperty(k));
    if (c.toUpperCase() === CT.COR_PADRAO) Object.entries(DOURADO).forEach(([k, v]) => fone.style.setProperty(k, v));
    else CT.aplicarCor(c, fone);
  }
  function desenharCores() {
    caixaCores.replaceChildren('Teste com a cor da sua marca:', ...CORES.map(([c, n]) =>
      el('button', { type: 'button', style: `background:${c}`, 'aria-label': n, title: n, 'aria-pressed': String(c === cor), onclick: () => { cor = c; corNoFone(c); desenharCores(); desenharTela(); } })));
  }

  corNoFone(cor); desenharCores(); desenharPainel(); desenharTela();
  // Pausa as animações do celular quando ele sai da tela.
  if ('IntersectionObserver' in window) new IntersectionObserver(v => { fone.classList.toggle('fora', !v[0].isIntersecting); }).observe(fone);
  // Link do plano: vem da configuração da cobrança (o endereço escrito no HTML vale se isto falhar).
  if (CT.configurado) CT.pedir('/rest/v1/rpc/ct_checkout_publico', { metodo: 'POST', corpo: {} })
    .then(u => { if (typeof u === 'string' && /^https:\/\//.test(u)) document.querySelectorAll('.js-assinar').forEach(a => { a.href = u; }); }).catch(() => {});
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (semMovimento) { automatico = false; acoes.sinal(); acoes.chapa(); acoes.chapa(); desenharPainel(); desenharTela(); }
  else if ('IntersectionObserver' in window) {
    // Só começa quando a demonstração aparece na tela.
    const olho = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { olho.disconnect(); tocar(0); } }, { threshold: .35 });
    olho.observe(painel); olho.observe(fone);
  } else tocar(0);
})();
