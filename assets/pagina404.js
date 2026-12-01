(() => {
  'use strict';
  const { el } = CT;
  const app = document.getElementById('app');
  // Link curto: /apelido/1027-k7p2x. Link antigo: /p/CODIGO (ou /?p=CODIGO).
  const antigo = location.pathname.match(/\/p\/([^/]+)\/?$/);
  const novo = !antigo && location.pathname.match(/\/([a-z0-9-]{3,30})\/(\d{1,9})-([a-z0-9]{5})\/?$/i);
  const codigo = novo ? `${novo[1]}/${novo[2]}-${novo[3]}`.toLowerCase()
    : decodeURIComponent((antigo && antigo[1]) || new URLSearchParams(location.search).get('p') || '').trim();
  let ultimo = null, diferencaRelogio = 0;
  let estudio = null, logoGuardada = { md5: null, logo: '' };

  function semPedido(titulo, texto, comInicio) {
    document.title = estudio ? `${titulo} | ${estudio.nome}` : titulo;
    app.classList.remove('concluido');
    app.replaceChildren(
      el('header', { class: 'topo' }, estudio ? CT.logoEstudio(estudio, 104) : null, el('small', { text: 'Acompanhamento do pedido' })),
      el('div', { class: 'cartao vazio' }, el('h1', { text: titulo }), el('p', { text: texto }),
        comInicio ? el('a', { class: 'inicio-link', href: './', text: 'Ir para a página inicial' }) : null));
  }

  function desenhar(p) {
    ultimo = p;
    if (!estudio || JSON.stringify(estudio) !== JSON.stringify(p.estudio)) {
      estudio = p.estudio || { nome: '' };
      CT.aplicarCor(estudio.cor); CT.iconeAba(estudio);
    }
    document.title = `${p.titulo} | ${estudio.nome}`;
    CT.telaPedido(app, p, { agora: Date.now() + diferencaRelogio });
  }

  async function carregar(primeira) {
    if (!CT.configurado) return semPedido('Página em configuração', 'Estamos configurando o acompanhamento.');
    if (!novo && codigo.length < 12) return semPedido(codigo ? 'Link incompleto' : 'Página não encontrada',
      codigo ? 'Confira se você abriu o link inteiro que enviamos.' : 'Este endereço não existe. Se você recebeu um link de pedido, abra o link inteiro.', true);
    try {
      const corpo = { p_codigo: codigo };
      if (logoGuardada.md5) corpo.p_logo_tenho = logoGuardada.md5;
      const p = await CT.pedir('/rest/v1/rpc/ct_pedido_publico', { metodo: 'POST', corpo });
      if (p && p.estudio) {
        // A logo só vem do servidor na primeira vez (ou quando o estúdio troca de logo).
        if (p.estudio.logo == null && p.estudio.logo_md5 === logoGuardada.md5) p.estudio.logo = logoGuardada.logo;
        else logoGuardada = { md5: p.estudio.logo_md5 || null, logo: p.estudio.logo || '' };
      }
      if (!p) return semPedido('Pedido não encontrado', 'Este link não corresponde a nenhum pedido. Peça o link de novo para a gente.');
      diferencaRelogio = CT.data(p.agora).getTime() - Date.now();
      desenhar(p);
    } catch (e) {
      if (primeira || !ultimo) semPedido('Não deu para carregar agora', e.status === 0 ? 'Sem conexão. Verifique a internet e tente de novo.' : 'Tente de novo em instantes.');
    }
  }
  carregar(true);
  // O mesmo link mostra sempre a situação atual: atualiza sozinho a cada 30 s e ao voltar para a página.
  setInterval(() => { if (document.visibilityState === 'visible') carregar(false); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') carregar(false); });
})();
