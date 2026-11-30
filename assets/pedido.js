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

  const linha = (rotulo, valor, classe, sub) => el('li', { class: classe || '' }, el('span', { class: 'rot' }, rotulo, sub ? el('small', { text: sub }) : null), el('b', { text: valor }));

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

  const etapaDe = x => ['pausado', 'acabamento'].includes(x.etapa) ? 'producao' : x.etapa;
  const prontoOuEntregue = x => ['pronto', 'entregue'].includes(etapaDe(x));
  const itensGrupo = p => [p, ...(p.subpedidos || [])].filter(x => x.etapa !== 'cancelado');

  // Subpedidos: o mesmo cliente pediu outras coisas. Aqui só o andamento; o pagamento é um valor só, mais abaixo.
  function cartaoSubpedidos(p, abrirItem) {
    const subs = (p.subpedidos || []).filter(s => s.etapa !== 'cancelado');
    if (!subs.length) return null;
    const itens = subs.map(s => {
      const etapa = etapaDe(s), pronto = prontoOuEntregue(s);
      const pct = pronto ? 100 : Math.floor(s.feitos / s.quantidade * 100);
      return el('button', { class: 'sub-item', type: 'button', 'aria-label': `Ver o andamento de ${s.titulo}`, onclick: () => abrirItem(s.numero) },
        el('div', { class: 'linha-tag' }, s.tipo ? el('span', { class: 'tipo', text: s.tipo }) : el('span'), el('span', { class: 'numero', text: `Pedido nº ${s.numero}` })),
        el('h3', { text: s.titulo }),
        el('div', { class: 'barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(s.quantidade), 'aria-valuenow': String(pronto ? s.quantidade : s.feitos), 'aria-label': `${pct}% pronto` }, el('span', { style: `width:${pct}%` })),
        el('p', { class: 'sub-info' }, el('b', { text: `${nf.format(pronto ? s.quantidade : s.feitos)} de ${nf.format(s.quantidade)}` }), ` prontos · ${CT.nomeEtapa(etapa, s.envio)}`,
          !pronto && etapa === 'producao' ? ` · previsão ${CT.quando(s.termino)}` : ''),
        el('span', { class: 'ver-item', text: 'Ver andamento ›' }));
    });
    return el('section', { class: 'cartao bloco subpedidos', id: 'subpedidos' },
      el('h2', { text: subs.length === 1 ? 'Também no seu pedido' : `Também no seu pedido (${subs.length})` }), ...itens);
  }

  // Linhas de um item na conta: agrupadas por cor/tamanho ("5 × Rosa c/ branco"), sem os nomes (que são só do estúdio).
  function linhasItem(item, pg) {
    const R = CT.dinheiro, unit = pg.valor / item.quantidade, exato = Math.abs(unit * 100 - Math.round(unit * 100)) < 1e-6;
    const grupos = new Map();
    for (const c of (Array.isArray(item.cores) ? item.cores : [])) {
      const k = [c.nome, c.tamanho].filter(x => x && String(x).trim()).join(' · ');
      grupos.set(k, (grupos.get(k) || 0) + (Number(c.qtd) || 0));
    }
    const lista = [...grupos].filter(([k]) => k);
    const preco = q => exato ? R(Math.round(unit * q * 100) / 100) : '';
    const cada = exato ? `${R(unit)} cada` : '';
    const linhas = [];
    if (lista.length > 1 && lista.length <= 8) {
      lista.forEach(([k, q]) => linhas.push(linha(`${nf.format(q)} × ${k}`, preco(q), '', cada)));
      linhas.push(linha(`Total: ${nf.format(item.quantidade)} × ${item.titulo}`, R(pg.valor), 'subtotal'));
    } else {
      const k = lista.length === 1 ? ` · ${lista[0][0]}` : '';
      linhas.push(linha(`${nf.format(item.quantidade)} × ${item.titulo}${k}`, R(pg.valor), '', cada));
    }
    if (pg.frete > 0) linhas.push(linha('Frete', R(pg.frete)));
    return linhas;
  }

  // Pagamento do pedido completo (principal + subpedidos): um valor só.
  // A chave Pix aparece quando o pedido completo está pronto (ou para o sinal, se o estúdio cobra sinal para começar).
  function contaGrupo(p) {
    const itens = itensGrupo(p).map(x => ({ x, pg: CT.pagamento(x.pagamento) })).filter(i => i.pg);
    const total = itens.reduce((t, i) => t + i.pg.geral, 0);
    const pago = itens.reduce((t, i) => t + (i.pg.quitado ? i.pg.geral : i.pg.sinalPago ? i.pg.sinal : 0), 0);
    const sinal = itens.reduce((t, i) => t + (i.pg.temSinal && !i.pg.sinalPago && !i.pg.quitado && etapaDe(i.x) === 'fila' ? i.pg.sinal : 0), 0);
    const falta = Math.round((total - pago) * 100) / 100, tudoPronto = itensGrupo(p).every(prontoOuEntregue);
    return { itens, total, pago, falta, tudoPronto, agora: falta <= 0 ? 0 : tudoPronto ? falta : Math.min(sinal, falta) };
  }
  function cartaoPagamentoGrupo(p, o) {
    const c = contaGrupo(p);
    if (!c.itens.length) return null;
    const R = CT.dinheiro, comPix = c.itens.find(i => i.pg.pixChave);
    const comprovante = c.agora > 0 && (p.whatsapp || o.demo)
      ? botao(o, 'btn', 'Enviar comprovante pelo WhatsApp', CT.linkWhats(p.whatsapp, `Oi! Segue o comprovante do pagamento do pedido nº ${p.numero} (${p.titulo}).`)) : null;
    return el('section', { class: 'cartao bloco grupo-pg' + (c.agora > 0 ? ' pagar' : '') },
      el('h2', { text: c.agora > 0 && c.tudoPronto ? 'Pedido completo pronto: pagamento' : c.agora > 0 ? 'Sinal para começar' : 'Pagamento' }),
      c.agora > 0 ? [el('div', { class: 'valor-grande', text: R(c.agora) }),
        el('p', { class: 'valor-sub', text: c.tudoPronto ? 'Valor total para pagar agora, de uma vez só.' : 'A produção começa assim que o sinal for confirmado. O restante você paga quando tudo ficar pronto.' })]
        : c.falta > 0 ? el('p', { class: 'valor-sub', text: 'Você paga tudo de uma vez, quando o pedido completo ficar pronto.' }) : null,
      el('ul', { class: 'conta' },
        c.itens.map(i => [el('li', { class: 'item-cab' }, el('span', { text: `${i.x.titulo}` }), el('small', { text: `nº ${i.x.numero}` })), ...linhasItem(i.x, i.pg)]),
        el('li', { class: 'total' }, el('span', { text: 'Total do pedido' }), el('b', { text: R(c.total) })),
        c.pago > 0 && c.falta > 0 ? [linha('Já pago', R(c.pago), 'pago'), linha('Falta pagar', R(c.falta))] : null),
      c.falta <= 0 ? el('div', { class: 'quitado' }, el('i', { text: '✓' }), `Tudo pago · ${R(c.total)}`) : null,
      c.agora > 0 ? (comPix ? caixaPix(comPix.pg, o) : el('p', { class: 'aviso-pg', text: 'Combine o pagamento com a gente pelo WhatsApp.' })) : null,
      comprovante);
  }

  function telaPedido(alvo, p, o = {}) {
    if (alvo._itemAberto && !o.dentroDe) {
      const s = (p.subpedidos || []).find(x => x.numero === alvo._itemAberto);
      if (s) {
        const item = Object.assign({}, s, { estudio: p.estudio, cliente: '', whatsapp: p.whatsapp, mensagem: '', atualizado_em: p.atualizado_em,
          ritmo_horas: null, subpedidos: [], pagamento: null });
        telaPedido(alvo, item, Object.assign({}, o, { dentroDe: p }));
        const voltar = el('button', { class: 'voltar-grupo', type: 'button', text: `← Voltar para o pedido completo (nº ${p.numero})`,
          onclick: () => { alvo._itemAberto = null; telaPedido(alvo, p, o); const d = alvo.querySelector('#subpedidos'); if (d) d.scrollIntoView({ block: 'start' }); } });
        const topo = alvo.querySelector('.topo');
        if (topo) topo.after(voltar); else alvo.prepend(voltar);
        return;
      }
      alvo._itemAberto = null;
    }
    const estudio = p.estudio || { nome: '' };
    const agora = o.agora || Date.now();
    const tipos = CT.envios(estudio), envio = tipos[p.envio] || tipos.entrega;
    const etapa = ['pausado', 'acabamento'].includes(p.etapa) ? 'producao' : p.etapa;
    const pronto = etapa === 'pronto' || etapa === 'entregue';
    const pct = pronto ? 100 : Math.floor(p.feitos / p.quantidade * 100);
    const faltam = p.quantidade - p.feitos;
    const pg = CT.pagamento(p.pagamento);
    const esperaSinal = Boolean(pg && pg.temSinal && !pg.sinalPago && !pg.quitado && etapa === 'fila');
    const temSubs = (p.subpedidos || []).some(x => x.etapa !== 'cancelado');
    const grupoPronto = !temSubs || itensGrupo(p).every(prontoOuEntregue);
    const devePagar = temSubs ? Boolean(etapa === 'pronto' && grupoPronto && contaGrupo(p).falta > 0) : Boolean(pg && !pg.quitado && etapa === 'pronto');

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
    else if (o.dentroDe && pronto) faixa = el('div', { class: 'faixa feito' }, el('i', { class: 'visto', text: '✓' }),
      el('div', {}, el('b', { text: etapa === 'entregue' ? envio.fimMsg : 'Este item está pronto!' }),
        etapa === 'entregue' ? null : el('span', { text: `Ele vai junto com o restante do pedido nº ${o.dentroDe.numero}.` })));
    else if (etapa === 'pronto' && !grupoPronto) faixa = el('div', { class: 'faixa feito' }, el('i', { class: 'visto', text: '✓' }),
      el('div', {}, el('b', { text: 'Este item está pronto!' }), el('span', { text: 'Os outros itens do seu pedido ainda estão sendo produzidos.' })));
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

    const pagamento = temSubs ? cartaoPagamentoGrupo(p, o) : cartaoPagamento(p, etapa, envio, o);
    const recado = p.mensagem && p.mensagem.trim()
      ? el('section', { class: 'cartao bloco recado' }, el('h2', { text: estudio.nome ? `Recado de ${estudio.nome}` : 'Recado' }), el('p', { text: p.mensagem }))
      : null;
    const whats = p.whatsapp || o.demo
      ? botao(o, 'btn btn-cor btn-whats', 'Falar com a gente no WhatsApp', CT.linkWhats(p.whatsapp, p.numero ? `Oi, tudo bem? Meu pedido é o nº ${p.numero} (${p.titulo}).` : `Oi, tudo bem? Meu pedido é "${p.titulo}".`))
      : null;
    // O que pede ação do cliente (pagar) vem antes das etapas; o resumo do pagamento vem depois da produção.
    const pedeAcao = devePagar || (pagamento && pagamento.classList.contains('pagar'));
    const subpedidos = cartaoSubpedidos(p, n => { alvo._itemAberto = n; telaPedido(alvo, p, o); scrollTo({ top: 0 }); });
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
        o.dentroDe ? el('p', { class: 'ola', text: `Este item faz parte do seu pedido nº ${o.dentroDe.numero} (${o.dentroDe.titulo}).` }) : null,
        nSubs ? el('button', { class: 'mais-itens', type: 'button', text: `+ ${nSubs === 1 ? '1 item' : nSubs + ' itens'} neste pedido ↓`,
          onclick: () => { const d = alvo.querySelector('#subpedidos'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }) : null,
        el('div', { class: 'progresso' }, CT.impressora(pct, estadoImp, de),
          el('div', { class: 'lado' },
            el('div', { class: 'pct' }, el('b', { text: `${pct}%` }), el('span', { text: rotuloPct })),
            el('div', { class: 'numeros' },
              el('div', { class: 'num' }, el('span', { text: 'Prontos' }), el('b', { text: nf.format(p.feitos) })),
              el('div', { class: 'num' }, el('span', { text: 'Faltam' }), el('b', { text: nf.format(faltam) })),
              el('div', { class: 'num' }, el('span', { text: o.dentroDe ? 'Total deste item' : 'Total do pedido' }), el('b', { text: nf.format(p.quantidade) })))))),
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
