/* Tela que o cliente vê. Usada na página do pedido (404.html) e na demonstração da página inicial.
   CT.telaPedido(alvo, pedido, { agora, demo, semTopo }) desenha tudo dentro de "alvo". */
(() => {
  'use strict';
  const { el, nf } = CT;

  // Na demonstração, os botões não abrem o WhatsApp de ninguém.
  function botao(o, classe, texto, href) {
    return o.demo ? el('span', { class: classe, role: 'button', 'aria-disabled': 'true', text: texto })
      : el('a', { class: classe, href, target: '_blank', rel: 'noopener noreferrer', text: texto });
  }

  function caixaPix(pg, o) {
    if (!pg.pixChave) return el('p', { class: 'aviso-pg', text: 'Combine o pagamento com a gente pelo WhatsApp.' });
    const copiar = el('button', { class: 'btn btn-verde', type: 'button', text: 'Copiar chave Pix' });
    copiar.addEventListener('click', async () => {
      let ok = true;
      if (!o.demo) {
        try { await navigator.clipboard.writeText(pg.pixChave); }
        catch (_) {
          // Sem permissão para copiar: seleciona a chave para a pessoa copiar na mão.
          ok = false;
          const sel = getSelection(), faixa = document.createRange();
          faixa.selectNodeContents(copiar.parentNode.querySelector('code')); sel.removeAllRanges(); sel.addRange(faixa);
        }
      }
      copiar.textContent = ok ? 'Chave copiada ✓' : 'Chave selecionada: copie';
      setTimeout(() => { copiar.textContent = 'Copiar chave Pix'; }, 2600);
    });
    return el('div', { class: 'pix' },
      el('small', { text: 'Chave Pix' }), el('code', { text: pg.pixChave }),
      pg.pixNome ? el('span', { class: 'favorecido', text: `Favorecido: ${pg.pixNome}` }) : null, copiar);
  }

  const linha = (rotulo, valor, classe) => el('li', { class: classe || '' }, el('span', { text: rotulo }), el('b', { text: valor }));

  // O que mostrar de pagamento em cada momento do pedido.
  function cartaoPagamento(p, etapa, envio, o) {
    const pg = CT.pagamento(p.pagamento);
    if (!pg || etapa === 'cancelado') return null;
    const R = CT.dinheiro;
    const comprovante = (oQue) => p.whatsapp || o.demo
      ? botao(o, 'btn', 'Enviar comprovante pelo WhatsApp', CT.linkWhats(p.whatsapp, `Oi! Segue o comprovante do ${oQue} do pedido nº ${p.numero} (${p.titulo}).`)) : null;
    const contas = [linha('Valor do pedido', R(pg.valor)), pg.frete > 0 ? linha('Frete', R(pg.frete)) : null];

    if (pg.quitado) {
      return el('section', { class: 'cartao bloco' }, el('h2', { text: 'Pagamento' }),
        el('div', { class: 'quitado' }, el('i', { text: '✓' }), `Pagamento confirmado · ${R(pg.geral)}`));
    }
    // Pronto: falta pagar para liberar a entrega, a postagem ou a retirada.
    if (etapa === 'pronto') {
      return el('section', { class: 'cartao bloco pagar' }, el('h2', { text: 'Aguardando pagamento' }),
        el('div', { class: 'valor-grande', text: R(pg.aReceber) }),
        el('p', { class: 'valor-sub', text: `Pague para liberarmos ${envio.liberar} do seu pedido.` }),
        el('ul', { class: 'conta' }, contas,
          pg.sinalPago ? linha(`Sinal de ${nf.format(pg.pct)}% (já pago)`, '− ' + R(pg.sinal), 'pago') : null,
          linha('Total a pagar', R(pg.aReceber), 'total')),
        caixaPix(pg, o),
        el('p', { class: 'aviso-pg', text: `Depois de pagar, envie o comprovante. O pedido é liberado assim que o pagamento for confirmado.` }),
        comprovante('pagamento'));
    }
    if (etapa === 'entregue') return null;
    // Antes de começar: o sinal.
    if (pg.temSinal && !pg.sinalPago) {
      return el('section', { class: 'cartao bloco pagar' }, el('h2', { text: 'Sinal para iniciar a produção' }),
        el('div', { class: 'valor-grande', text: R(pg.sinal) }),
        el('p', { class: 'valor-sub', text: `${nf.format(pg.pct)}% do valor do pedido. A produção começa assim que o sinal for confirmado.` }),
        el('ul', { class: 'conta' }, contas,
          linha(`Sinal de ${nf.format(pg.pct)}% (agora)`, R(pg.sinal)),
          linha('Restante, quando ficar pronto', R(pg.depoisDoSinal), 'total')),
        caixaPix(pg, o), comprovante('sinal'));
    }
    // Em produção: só o resumo do que será pago quando ficar pronto.
    return el('section', { class: 'cartao bloco' }, el('h2', { text: 'Pagamento' }),
      el('ul', { class: 'conta', style: 'margin-top:0' }, contas,
        pg.sinalPago ? linha(`Sinal de ${nf.format(pg.pct)}%`, '✓ pago · ' + R(pg.sinal), 'pago') : null,
        linha('A pagar quando ficar pronto', R(pg.aReceber), 'total')));
  }

  // Situação de pagamento de um item (o pedido principal ou um subpedido).
  function situacaoPg(item) {
    const pg = CT.pagamento(item.pagamento);
    if (!pg || item.etapa === 'cancelado') return null;
    const etapa = ['pausado', 'acabamento'].includes(item.etapa) ? 'producao' : item.etapa;
    if (pg.quitado) return { pg, pago: pg.geral, agora: 0, depois: 0, texto: 'pago ✓', classe: 'ok' };
    const pagoSinal = pg.sinalPago ? pg.sinal : 0;
    if (etapa === 'pronto' || etapa === 'entregue') return { pg, pago: pagoSinal, agora: pg.aReceber, depois: 0, texto: `a pagar agora: ${CT.dinheiro(pg.aReceber)}`, classe: 'cobrar' };
    if (pg.temSinal && !pg.sinalPago && etapa === 'fila') return { pg, pago: 0, agora: pg.sinal, depois: pg.depoisDoSinal, texto: `sinal agora: ${CT.dinheiro(pg.sinal)}`, classe: 'cobrar' };
    return { pg, pago: pagoSinal, agora: 0, depois: pg.aReceber, texto: `a pagar quando ficar pronto: ${CT.dinheiro(pg.aReceber)}`, classe: '' };
  }

  // Subpedidos: o mesmo cliente pediu outras coisas. Cada um com o seu andamento.
  function cartaoSubpedidos(p) {
    const subs = (p.subpedidos || []).filter(s => s.etapa !== 'cancelado');
    if (!subs.length) return null;
    const itens = subs.map(s => {
      const etapa = ['pausado', 'acabamento'].includes(s.etapa) ? 'producao' : s.etapa;
      const pronto = etapa === 'pronto' || etapa === 'entregue';
      const pct = pronto ? 100 : Math.floor(s.feitos / s.quantidade * 100);
      const sit = situacaoPg(s);
      const esperaSinal = Boolean(sit && /sinal/.test(sit.texto));
      return el('div', { class: 'sub-item' },
        el('div', { class: 'linha-tag' }, s.tipo ? el('span', { class: 'tipo', text: s.tipo }) : el('span'), el('span', { class: 'numero', text: `Pedido nº ${s.numero}` })),
        el('h3', { text: s.titulo }),
        el('div', { class: 'barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(s.quantidade), 'aria-valuenow': String(pronto ? s.quantidade : s.feitos), 'aria-label': `${pct}% pronto` }, el('span', { style: `width:${pct}%` })),
        el('p', { class: 'sub-info' }, el('b', { text: `${nf.format(pronto ? s.quantidade : s.feitos)} de ${nf.format(s.quantidade)}` }), ` prontos · ${CT.nomeEtapa(etapa, s.envio)}`,
          !pronto && !esperaSinal && etapa !== 'cancelado' ? ` · previsão ${CT.quando(s.termino)}` : ''),
        sit ? el('p', { class: 'sub-pg ' + sit.classe, text: sit.texto }) : null);
    });
    return el('section', { class: 'cartao bloco subpedidos', id: 'subpedidos' },
      el('h2', { text: subs.length === 1 ? 'Também no seu pedido' : `Também no seu pedido (${subs.length})` }), ...itens);
  }

  // Pagamento de tudo (pedido principal + subpedidos) num quadro só, com a chave Pix uma vez.
  function cartaoPagamentoGrupo(p, o) {
    const itens = [p, ...(p.subpedidos || [])].map(x => ({ x, sit: situacaoPg(x) })).filter(i => i.sit);
    if (!itens.length) return null;
    const R = CT.dinheiro, soma = k => itens.reduce((t, i) => t + i.sit[k], 0);
    const total = itens.reduce((t, i) => t + i.sit.pg.geral, 0), pago = soma('pago'), agora = soma('agora'), depois = soma('depois');
    const comPix = itens.find(i => i.sit.pg.pixChave);
    const comprovante = agora > 0 && (p.whatsapp || o.demo)
      ? botao(o, 'btn', 'Enviar comprovante pelo WhatsApp', CT.linkWhats(p.whatsapp, `Oi! Segue o comprovante do pagamento do pedido nº ${p.numero} (${p.titulo}).`)) : null;
    return el('section', { class: 'cartao bloco grupo-pg' + (agora > 0 ? ' pagar' : '') },
      el('h2', { text: agora > 0 ? 'Pagamento' : 'Pagamento do pedido completo' }),
      agora > 0 ? [el('div', { class: 'valor-grande', text: R(agora) }), el('p', { class: 'valor-sub', text: 'A pagar agora.' })] : null,
      el('ul', { class: 'conta' },
        itens.map(i => el('li', { class: i.sit.classe === 'ok' ? 'pago' : '' }, el('span', { text: `${i.x.titulo} (nº ${i.x.numero})` }), el('b', { text: `${R(i.sit.pg.geral)} · ${i.sit.classe === 'ok' ? 'pago ✓' : i.sit.agora > 0 ? 'agora' : 'quando ficar pronto'}` }))),
        el('li', { class: 'total' }, el('span', { text: 'Total do pedido completo' }), el('b', { text: R(total) })),
        pago > 0 ? el('li', { class: 'pago' }, el('span', { text: 'Já pago' }), el('b', { text: R(pago) })) : null,
        agora > 0 ? el('li', {}, el('span', { text: 'A pagar agora' }), el('b', { text: R(agora) })) : null,
        depois > 0 ? el('li', {}, el('span', { text: 'A pagar quando ficar pronto' }), el('b', { text: R(depois) })) : null),
      pago >= total ? el('div', { class: 'quitado' }, el('i', { text: '✓' }), `Tudo pago · ${R(total)}`) : null,
      agora > 0 && comPix ? caixaPix(comPix.sit.pg, o) : agora > 0 ? el('p', { class: 'aviso-pg', text: 'Combine o pagamento com a gente pelo WhatsApp.' }) : null,
      comprovante);
  }

  function telaPedido(alvo, p, o = {}) {
    const estudio = p.estudio || { nome: '' };
    const agora = o.agora || Date.now();
    const tipos = CT.envios(estudio), envio = tipos[p.envio] || tipos.entrega;
    const etapa = ['pausado', 'acabamento'].includes(p.etapa) ? 'producao' : p.etapa;
    const pronto = etapa === 'pronto' || etapa === 'entregue';
    const pct = pronto ? 100 : Math.floor(p.feitos / p.quantidade * 100);
    const faltam = p.quantidade - p.feitos;
    const pg = CT.pagamento(p.pagamento);
    const esperaSinal = Boolean(pg && pg.temSinal && !pg.sinalPago && !pg.quitado && etapa === 'fila');
    const devePagar = Boolean(pg && !pg.quitado && etapa === 'pronto');

    const topo = o.semTopo ? null : el('header', { class: 'topo' },
      estudio.nome ? CT.logoEstudio(estudio, 104) : null,
      estudio.nome && !/^assets\//.test(estudio.logo || '') ? el('strong', { text: estudio.nome }) : null,
      el('small', { text: 'Acompanhamento do pedido' }));

    // Impressora: a peça cresce da porcentagem que estava na tela até a nova.
    const de = alvo._pctNaTela == null ? 0 : alvo._pctNaTela;
    alvo._pctNaTela = pct;
    const estadoImp = etapa === 'cancelado' ? 'parado' : pronto ? 'pronto' : etapa === 'producao' ? 'imprimindo' : 'fila';
    const rotuloPct = pronto ? 'concluído' : etapa === 'fila' ? 'na fila' : etapa === 'cancelado' ? 'cancelado' : 'produzido';

    // Etapas: Na fila → Em produção → Pronto → Entregue/Postado/Retirado
    const iAtual = CT.ETAPAS.indexOf(etapa);
    const etapas = el('ol', { class: 'etapas', 'aria-label': 'Etapas do pedido' },
      CT.ETAPAS.map((e, i) => {
        const feita = i < iAtual || (i === iAtual && pronto);
        return el('li', { class: feita ? 'feita' : i === iAtual ? 'atual' : '', 'aria-current': i === iAtual ? 'step' : null },
          el('span', { class: 'bola', text: feita ? '✓' : '' }), CT.nomeEtapa(e, p.envio));
      }));

    let faixa = null;
    if (etapa === 'cancelado') faixa = el('div', { class: 'faixa perigo', text: 'Este pedido foi cancelado. Fale com a gente se tiver dúvidas.' });
    else if (etapa === 'pronto') faixa = el('div', { class: 'faixa feito' }, el('i', { class: 'visto', text: '✓' }),
      el('div', {}, el('b', { text: envio.prontoTitulo }), el('span', { text: devePagar ? `Falta só o pagamento para liberarmos ${envio.liberar}.` : envio.prontoSub })));
    else if (etapa === 'entregue') faixa = el('div', { class: 'faixa feito' }, el('i', { class: 'visto', text: '✓' }), el('div', {}, el('b', { text: envio.fimMsg })));

    // Produção e envio
    let producao = null;
    if (!pronto && etapa !== 'cancelado') {
      const resta = CT.data(p.termino).getTime() - agora, atraso = resta < 0;
      producao = el('section', { class: 'cartao bloco' },
        esperaSinal
          ? [el('h2', { text: 'Produção' }), el('div', { class: 'contagem', text: 'A produção começa assim que o sinal for confirmado.' })]
          : [el('h2', { text: 'Término previsto da produção' }),
            el('div', { class: 'data-grande', text: CT.quando(p.termino) }),
            el('div', { class: 'contagem' + (atraso ? ' atraso' : ''), text: atraso ? 'A produção está levando um pouco mais que o previsto. Já já atualizamos por aqui.' : `Faltam ${CT.duracao(resta)}` }),
            p.ritmo_horas ? el('p', { class: 'detalhe' }, 'No ritmo atual, ', el('b', { text: `${nf.format(faltam)} restante${faltam === 1 ? '' : 's'} em cerca de ${CT.duracao(Number(p.ritmo_horas) * 3600000)}` }), '.') : null],
        el('hr', { class: 'divisor' }),
        el('h2', { text: p.envio === 'retirada' ? 'Retirada' : 'Entrega' }),
        el('p', { class: 'detalhe', style: 'margin:0' }, el('b', { text: envio.nome + ': ' }), envio.prazo));
    }

    const temSubs = (p.subpedidos || []).some(x => x.etapa !== 'cancelado');
    const pagamento = temSubs ? cartaoPagamentoGrupo(p, o) : cartaoPagamento(p, etapa, envio, o);
    const recado = p.mensagem && p.mensagem.trim()
      ? el('section', { class: 'cartao bloco recado' }, el('h2', { text: estudio.nome ? `Recado de ${estudio.nome}` : 'Recado' }), el('p', { text: p.mensagem }))
      : null;
    const whats = p.whatsapp || o.demo
      ? botao(o, 'btn btn-cor btn-whats', 'Falar com a gente no WhatsApp', CT.linkWhats(p.whatsapp, p.numero ? `Oi, tudo bem? Meu pedido é o nº ${p.numero} (${p.titulo}).` : `Oi, tudo bem? Meu pedido é "${p.titulo}".`))
      : null;
    // O que pede ação do cliente (pagar) vem antes das etapas; o resumo do pagamento vem depois da produção.
    const pedeAcao = devePagar || (pagamento && pagamento.classList.contains('pagar'));
    const subpedidos = cartaoSubpedidos(p);
    const nSubs = (p.subpedidos || []).filter(x => x.etapa !== 'cancelado').length;

    alvo.classList.add('acomp');
    alvo.classList.toggle('concluido', pronto);
    alvo.replaceChildren(...[
      topo,
      el('section', { class: 'cartao' },
        el('div', { class: 'linha-tag' }, p.tipo ? el('span', { class: 'tipo', text: p.tipo }) : el('span'),
          p.numero ? el('span', { class: 'numero', text: `Pedido nº ${p.numero}` }) : null),
        el('h1', { class: 'titulo', text: p.titulo }),
        p.cliente ? el('p', { class: 'ola', text: `Olá, ${p.cliente}! Veja como está o seu pedido.` }) : null,
        nSubs ? el('a', { class: 'mais-itens', href: '#subpedidos', text: `+ ${nSubs === 1 ? '1 item' : nSubs + ' itens'} neste pedido ↓` }) : null,
        el('div', { class: 'progresso' }, CT.impressora(pct, estadoImp, de),
          el('div', { class: 'lado' },
            el('div', { class: 'pct' }, el('b', { text: `${pct}%` }), el('span', { text: rotuloPct })),
            el('div', { class: 'numeros' },
              el('div', { class: 'num' }, el('span', { text: 'Prontos' }), el('b', { text: nf.format(p.feitos) })),
              el('div', { class: 'num' }, el('span', { text: 'Faltam' }), el('b', { text: nf.format(faltam) })),
              el('div', { class: 'num' }, el('span', { text: 'Total do pedido' }), el('b', { text: nf.format(p.quantidade) })))))),
      faixa,
      pedeAcao ? pagamento : null,
      etapa === 'cancelado' ? null : el('section', { class: 'cartao' }, etapas,
        // Frase curta sobre a etapa atual (Na fila e Em produção; as outras já têm o aviso verde).
        etapa === 'fila' ? el('p', { class: 'etapa-desc', text: esperaSinal
          ? 'Seu pedido já está reservado. Falta só o sinal para começarmos!'
          : 'Seu pedido já está garantido na fila e logo entra em produção!' }) : null,
        etapa === 'producao' ? el('p', { class: 'etapa-desc', text: 'Suas peças estão sendo produzidas agora. Cada avanço aparece aqui.' }) : null),
      producao,
      subpedidos,
      pedeAcao ? null : pagamento,
      recado, whats,
      o.demo ? null : el('p', { class: 'rodape', text: `Atualizado ${CT.relativo(p.atualizado_em, agora)} · esta página se atualiza sozinha` })
    ].filter(Boolean));
  }

  CT.telaPedido = telaPedido;
})();
