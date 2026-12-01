(() => {
  'use strict';
  const { el, nf } = CT;
  const $ = s => document.querySelector(s);
  const app = $('#app');
  const MARCA_KEY = 'studioct.ultimoEstudio';
  let pedidos = [];
  let conta = null; // { email, dono_plataforma, estudio }
  let tela = 'pedidos';
  const estudio = () => (conta && conta.estudio) || { nome: '' };
  const vista = { filtro: 'andamento', busca: '' };
  let editando = null, progAlvo = null, modoLogin = location.hash === '#criar' ? 'criar' : 'entrar', tokenRecuperacao = '';

  /* ---------- utilidades ---------- */
  function abrir(d) { if (typeof d.showModal === 'function') { try { if (!d.open) d.showModal(); return; } catch (_) {} } d.setAttribute('open', ''); }
  function fechar(d) { if (typeof d.close === 'function' && d.open) d.close(); else d.removeAttribute('open'); }
  document.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => fechar(b.closest('dialog'))));
  let avisoT;
  function aviso(msg, ruim = false, acao) {
    const a = $('#aviso');
    a.replaceChildren(...[el('span', { text: msg }), acao ? el('button', { type: 'button', text: acao.rotulo, onclick: () => { a.classList.remove('on'); acao.fn(); } }) : null].filter(Boolean));
    a.classList.toggle('ruim', ruim); a.classList.add('on');
    clearTimeout(avisoT); avisoT = setTimeout(() => a.classList.remove('on'), acao ? 7000 : 3200);
  }
  function confirmar(texto, botao = 'Confirmar') {
    const d = $('#dlgConfirma');
    $('#confTexto').textContent = texto; $('#confSim').textContent = botao;
    return new Promise(res => {
      const fim = v => { fechar(d); res(v); };
      $('#confSim').onclick = () => fim(true); $('#confNao').onclick = () => fim(false);
      d.oncancel = () => res(false);
      abrir(d);
    });
  }
  const numero = v => { const s = String(v || '').trim().replace(/\s/g, ''); if (!s) return null; const n = Number(s.replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : NaN; };
  const inteiro = v => { const n = numero(v); return n == null ? null : Number.isInteger(n) ? n : NaN; };
  const digitos = v => String(v || '').replace(/\D/g, '');
  const ls = { get: k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  const terminoDe = p => new Date(CT.data(p.inicio).getTime() + Number(p.prazo_horas) * 3600000);
  const linkCliente = q => {
    const p = raiz(q), a = estudio().apelido;
    return new URL(a && p.chave ? `./${a}/${p.numero}-${p.chave}` : './p/' + encodeURIComponent(p.codigo), location.href).href;
  };
  // ---------- Cores ----------
  const temCores = p => Array.isArray(p.cores) && p.cores.length > 0;
  const copiaCores = p => (p.cores || []).map(c => Object.assign({ nome: c.nome || '', qtd: c.qtd, feitos: c.feitos }, c.tamanho ? { tamanho: c.tamanho } : {}, c.texto ? { texto: c.texto } : {}));
  // Como cada linha aparece: "Verde · Grande", só "Verde" ou só "Grande".
  const rotuloCor = c => [c.nome, c.tamanho, c.texto].filter(x => x && String(x).trim()).join(' · ');
  const NOMES_COR = [['rosa', '#F29BBF'], ['pink', '#F29BBF'], ['vermelh', '#D64545'], ['vinho', '#8E2440'], ['bordo', '#8E2440'], ['azul claro', '#8CC4F2'], ['azul bebe', '#8CC4F2'], ['celeste', '#8CC4F2'],
    ['azul marinho', '#1F3A6B'], ['marinho', '#1F3A6B'], ['azul', '#3B7DD8'], ['verde claro', '#9AD98B'], ['verde', '#3BA55C'], ['amarel', '#F2C94C'], ['laranja', '#F2994A'], ['roxo', '#8E5BD8'], ['lilas', '#C39BD3'],
    ['violeta', '#8E5BD8'], ['preto', '#222222'], ['branco', '#FFFFFF'], ['cinza', '#9AA0A6'], ['grafite', '#4A4F57'], ['marrom', '#8B5A2B'], ['bege', '#E8D5B0'], ['creme', '#F3E6C8'], ['dourad', '#D4AF37'],
    ['ouro', '#D4AF37'], ['prata', '#C0C0C0'], ['prateado', '#C0C0C0'], ['bronze', '#B07A44'], ['cobre', '#B87333'], ['turquesa', '#2FB8AC'], ['ciano', '#2FB8AC'], ['magenta', '#D23C9A']];
  function corDoNome(nome) {
    const n = String(nome || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (!n.trim()) return 'var(--linha)';   // linha só com tamanho: bolinha neutra
    if (/transparent|translucid|cristal|natural/.test(n)) return 'repeating-linear-gradient(45deg,#fff 0 3px,#dde3ea 3px 6px)';
    const achou = NOMES_COR.find(([k]) => n.includes(k));
    return achou ? achou[1] : 'conic-gradient(#F29BBF, #F2C94C, #3BA55C, #3B7DD8, #8E5BD8, #F29BBF)';
  }
  // "Rosa c/ branco" ou "rosa com branco": bolinha metade de cada cor.
  function fundoBolinha(nome) {
    const partes = String(nome || '').split(/\s+(?:c\/|com|e)\s*|\s*\/\s*|\s*\+\s*/i).filter(Boolean);
    if (partes.length === 2) {
      const [a, b] = partes.map(corDoNome);
      if (/^#/.test(a) && /^#/.test(b)) return `linear-gradient(135deg, ${a} 0 50%, ${b} 50% 100%)`;
    }
    return corDoNome(nome);
  }
  const bolinha = nome => el('span', { class: 'bolinha', style: `background:${fundoBolinha(nome)}`, 'aria-hidden': 'true' });

  // ---------- Foto de referência ----------
  // A foto é reduzida no próprio celular: uma versão grande (para a tela cheia) e uma miniatura quadrada (para o cartão).
  function lerImagem(arquivo) {
    return new Promise((ok, falha) => {
      if (!/^image\//.test(arquivo.type || 'image/')) return falha(new Error('Escolha um arquivo de imagem.'));
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir essa imagem. Tente uma foto em JPG ou PNG.')); };
      img.src = url;
    });
  }
  function paraDados(c, qualidade) {
    let d = c.toDataURL('image/webp', qualidade);
    if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', qualidade);
    return d;
  }
  function fotoReduzida(img, lado, qualidade) {
    const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, lado / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    return paraDados(c, qualidade);
  }
  function fotoMiniatura(img, lado = 200) {
    const w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h);
    const c = document.createElement('canvas'); c.width = c.height = lado;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, lado, lado);
    ctx.drawImage(img, (w - m) / 2, (h - m) / 2, m, m, 0, 0, lado, lado);
    return paraDados(c, .8);
  }
  async function prepararFoto(arquivo) {
    const img = await lerImagem(arquivo);
    let foto = '';
    for (const [lado, q] of [[1600, .82], [1300, .78], [1000, .72], [800, .66]]) { foto = fotoReduzida(img, lado, q); if (foto.length <= 880000) break; }
    if (foto.length > 880000) throw new Error('Essa foto ficou grande demais. Tente outra.');
    return { foto, mini: fotoMiniatura(img) };
  }
  const fotosGrandes = new Map();
  async function verFoto(p) {
    const d = $('#dlgFoto'), img = $('#fImg');
    $('#fTitulo').textContent = `nº ${p.numero} · ${p.titulo}`;
    img.alt = `Foto de referência do pedido ${p.titulo}`;
    img.src = p.foto_mini; img.classList.add('borrada');
    abrir(d);
    if (fotosGrandes.has(p.id)) { img.src = fotosGrandes.get(p.id); img.classList.remove('borrada'); return; }
    $('#fCarregando').hidden = false;
    try {
      const grande = await CT.pedir('/rest/v1/rpc/ct_foto', { metodo: 'POST', comLogin: true, corpo: { p_pedido: p.id } });
      if (grande) { fotosGrandes.set(p.id, grande); if (d.open) img.src = grande; }
    } catch (e) { aviso('Não consegui carregar a foto em tamanho grande.', true); }
    finally { $('#fCarregando').hidden = true; img.classList.remove('borrada'); }
  }
  $('#fPalco').addEventListener('click', e => { if (e.target === $('#fPalco')) fechar($('#dlgFoto')); });

  const fimEtapa = e => ['pronto', 'entregue', 'cancelado'].includes(e);
  const pgDe = p => CT.pagamento({ valor: p.valor, frete: p.frete, sinal_pct: p.sinal_pct, sinal_pago: p.sinal_pago, quitado: p.quitado });
  // Pedido na fila esperando o sinal: a produção ainda não começou, então não conta como atrasado.
  const esperaSinal = p => { const g = pgDe(p); return Boolean(g && g.temSinal && !g.sinalPago && !g.quitado && p.etapa === 'fila'); };
  const atrasado = p => !fimEtapa(p.etapa) && !esperaSinal(p) && terminoDe(p).getTime() < Date.now();
  const paraLocal = d => { const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return x.toISOString().slice(0, 16); };
  const envioDe = p => { const t = CT.envios(estudio()); return t[p.envio] || t.entrega; };
  const porChapa = p => p.por_chapa || (p.chapas ? Math.ceil(p.quantidade / p.chapas) : null);
  function erroAmigavel(e) {
    if (e.status === 0) return 'Sem conexão com o servidor. Verifique a internet.';
    if (e.status === 401) return 'Sua sessão venceu. Entre de novo.';
    if (/row-level security|permission|Sem permiss/i.test(e.message)) return 'Esta conta não tem acesso a isso.';
    if (/já está/.test(e.message)) return e.message + '.';
    if (/ct_feitos_validos/.test(e.message)) return 'A quantidade pronta não pode passar do total do pedido.';
    // Nada de erro técnico do servidor na tela (tabela, coluna, SQL, função, rastro).
    const m = String(e && e.message || '');
    if (!m || m.length > 160 || /relation|column|constraint|violates|syntax|PGRST|pg_|schema|\bSQL\b|\bpublic\.|\bjwt\b|duplicate key|null value|\bat \S+:\d+|\bct_\w+|function |permission denied|stack|undefined|\[object|<\w+>|\{|\}/i.test(m)) return 'Algo deu errado. Tente de novo.';
    return m;
  }
  const COR_NEXO = '#6650D9';
  function svgIcone(t) { return el('img', { src: 'assets/nexo.svg', alt: 'Nexo', width: String(t), height: String(t) }); }
  // Logotipo da Nexo (símbolo + nome) nas telas de entrar e de assinatura.
  function logoNexo() { return el('span', { class: 'nexo-logo' }, el('img', { src: 'assets/nexo.svg', alt: '', width: '52', height: '52' }), 'nexo'); }
  // Link do plano na Cakto (o mesmo dos botões da página inicial).
  let linkCheckout = '';
  async function pegarCheckout() {
    if (linkCheckout) return linkCheckout;
    try { linkCheckout = (await CT.pedir('/rest/v1/rpc/ct_checkout_publico', { metodo: 'POST', corpo: {} })) || ''; } catch (_) {}
    return linkCheckout;
  }
  function linkAssinar(texto, email) {
    const a = el('a', { class: 'btn btn-cor', target: '_blank', rel: 'noopener noreferrer', text: texto, href: new URL('./#plano', location.href).href });
    pegarCheckout().then(u => { if (typeof u === 'string' && /^https:\/\//.test(u)) a.href = u + (email ? `?email=${encodeURIComponent(email)}&confirmEmail=${encodeURIComponent(email)}` : ''); });
    return a;
  }
  function svg(id) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#' + id); s.append(u); return s;
  }

  /* ---------- login ---------- */
  function telaLogin(msg, tipo) {
    $('#btnNovo').hidden = true;
    const nova = modoLogin === 'nova', criar = modoLogin === 'criar';
    const email = el('input', { id: 'lgEmail', type: 'email', autocomplete: 'username', placeholder: 'voce@gmail.com', value: (CT.sessao && CT.sessao.email) || '' });
    const senha = el('input', { id: 'lgSenha', type: 'password', autocomplete: criar || nova ? 'new-password' : 'current-password', minlength: criar || nova ? '10' : null });
    const senha2 = el('input', { id: 'lgSenha2', type: 'password', autocomplete: 'new-password' });
    const m = el('p', { class: 'msg ' + (tipo || ''), id: 'lgMsg', text: msg || '' });
    const botao = el('button', { class: 'btn btn-cor', type: 'submit', text: nova ? 'Salvar nova senha' : criar ? 'Criar conta' : 'Entrar' });
    const form = el('form', { novalidate: true },
      nova ? null : el('div', { class: 'campo' }, el('label', { for: 'lgEmail', text: 'E-mail' }), email),
      el('div', { class: 'campo' }, el('label', { for: 'lgSenha', text: nova ? 'Nova senha' : 'Senha' }), senha),
      criar || nova ? el('div', { class: 'campo' }, el('label', { for: 'lgSenha2', text: 'Repita a senha' }), senha2) : null,
      botao, m,
      nova || criar ? null : el('div', { class: 'linha-links' },
        el('button', { class: 'link-txt', type: 'button', text: 'Esqueci a senha', onclick: esqueci })));
    const abas = nova ? null : el('div', { class: 'abas-login', role: 'tablist', 'aria-label': 'Entrar ou criar conta' },
      el('button', { type: 'button', role: 'tab', id: 'abaEntrar', 'aria-selected': String(!criar), text: 'Entrar', onclick: () => { if (criar) { modoLogin = 'entrar'; telaLogin(); } } }),
      el('button', { type: 'button', role: 'tab', id: 'abaCriar', 'aria-selected': String(criar), text: 'Criar conta', onclick: () => { if (!criar) { modoLogin = 'criar'; telaLogin(); } } }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const em = email.value.trim().toLowerCase(), s = senha.value;
      const falar = (t, k = 'ruim') => { m.textContent = t; m.className = 'msg ' + k; };
      if (!nova && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return falar('Digite um e-mail válido.');
      if ((criar || nova) && s.length < 10) return falar('A senha precisa ter pelo menos 10 caracteres.');
      if ((criar || nova) && s !== senha2.value) return falar('As duas senhas não estão iguais.');
      botao.disabled = true;
      try {
        if (nova) {
          const r = await fetch(CT.URL_BASE + '/auth/v1/user', { method: 'PUT', headers: { apikey: window.STUDIOCT_CONFIG.supabaseKey, authorization: 'Bearer ' + tokenRecuperacao, 'content-type': 'application/json' }, body: JSON.stringify({ password: s }) }).catch(() => null);
          if (!r || !r.ok) throw Object.assign(new Error('Não consegui trocar a senha. Peça outro link.'), { status: r ? r.status : 0 });
          modoLogin = 'entrar'; tokenRecuperacao = '';
          return telaLogin('Senha trocada! Entre com a senha nova.', 'ok');
        }
        if (criar) {
          falar('Conferindo a compra…', '');
          const pode = await CT.pedir('/rest/v1/rpc/ct_pode_cadastrar', { metodo: 'POST', corpo: { p_email: em } });
          if (pode !== true) {
            m.replaceChildren(`Não encontramos uma compra com ${em}. Use o mesmo e-mail que você colocou na Cakto (a confirmação do pagamento pode levar alguns minutos). `,
              (() => { const a = linkAssinar('Ainda não assinei: assinar agora', em); a.className = 'link-txt'; return a; })());
            m.className = 'msg ruim';
            return;
          }
          const d = await CT.pedir('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { metodo: 'POST', corpo: { email: em, password: s } });
          if (d && d.access_token) { CT.guardarSessao(d); return iniciar(); }
          modoLogin = 'entrar';
          return telaLogin(`Quase lá! Enviamos um link de confirmação para ${em}. Abra o e-mail e toque no link (veja também o spam: ele chega em nome de "Supabase Auth"). Se você já tinha conta com este e-mail, é só entrar.`, 'ok');
        }
        falar('Entrando…', '');
        await CT.entrar(em, s);
        await iniciar();
      } catch (err) {
        const t = String(err.message || '');
        falar(/not confirmed/i.test(t) ? 'Confirme o e-mail primeiro: toque no link que enviamos (veja o spam).'
          : /invalid login|invalid credentials/i.test(t) ? 'E-mail ou senha errados.'
          : /already registered|already been registered/i.test(t) ? 'Este e-mail já tem conta. Use a aba "Entrar" (ou "Esqueci a senha").'
          : err.status === 429 || /rate limit/i.test(t) ? (criar ? 'Muitos cadastros nesta última hora. Tente de novo daqui a alguns minutos.' : 'Muitas tentativas seguidas. Espere alguns minutos.')
          : erroAmigavel(err));
      } finally { botao.disabled = false; }
    });
    async function esqueci() {
      const em = email.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { m.textContent = 'Digite seu e-mail e toque de novo em "Esqueci a senha".'; m.className = 'msg ruim'; return; }
      try {
        await CT.pedir('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { metodo: 'POST', corpo: { email: em } });
        m.textContent = `Se ${em} tiver conta, chegará um link para criar uma senha nova.`; m.className = 'msg ok';
      } catch (err) { m.textContent = erroAmigavel(err); m.className = 'msg ruim'; }
    }
    let marca = null;
    try { marca = JSON.parse(localStorage.getItem(MARCA_KEY) || 'null'); } catch (_) {}
    CT.aplicarCor((marca && marca.cor) || COR_NEXO);
    app.replaceChildren(el('section', { class: 'cartao login' },
      el('div', { class: 'marca' }, marca ? CT.logoEstudio(marca, 110) : logoNexo()),
      el('h1', { text: nova ? 'Nova senha' : marca && !criar ? marca.nome : 'Área de membros' }),
      el('p', { text: nova ? 'Crie uma senha nova para a conta.' : criar ? 'Já assinou? Use o mesmo e-mail que você colocou na compra e crie uma senha.' : 'Entre com a conta do seu estúdio.' }),
      abas, form,
      nova ? null : el('p', { class: 'ainda-nao', style: 'margin:16px 0 0;font-size:14.5px;color:var(--suave)' }, 'Ainda não assinou? ', (() => { const a = linkAssinar('Assine a Nexo'); a.className = 'link-txt'; return a; })()),
      nova ? null : el('a', { class: 'voltar', href: './', text: '← Voltar para a página inicial' })));
    (nova ? senha : email).focus();
  }
  function retornoEmail() {
    if (!location.hash || location.hash.length < 5) return false;
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.get('access_token') && !h.get('error')) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (h.get('error')) { telaLogin('Esse link venceu ou já foi usado. Peça outro.', 'ruim'); return true; }
    if (h.get('type') === 'recovery') { tokenRecuperacao = h.get('access_token'); modoLogin = 'nova'; telaLogin(); return true; }
    CT.guardarSessao({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: Number(h.get('expires_in')) || 3600, expires_at: Number(h.get('expires_at')) || 0 });
    return false;
  }

  /* ---------- dados ---------- */
  async function carregar() {
    const lista = await CT.pedir('/rest/v1/ct_pedidos?select=*&order=criado_em.desc', { comLogin: true });
    pedidos = Array.isArray(lista) ? lista : [];
  }
  async function salvarPedido(id, campos) {
    const r = await CT.pedir(id ? `/rest/v1/ct_pedidos?id=eq.${id}` : '/rest/v1/ct_pedidos', { metodo: id ? 'PATCH' : 'POST', corpo: campos, cabecalhos: { prefer: 'return=representation' }, comLogin: true });
    const novo = Array.isArray(r) ? r[0] : r;
    if (!novo) throw new Error('O servidor não confirmou a gravação.');
    const i = pedidos.findIndex(p => p.id === novo.id);
    if (i >= 0) pedidos[i] = novo; else pedidos.unshift(novo);
    return novo;
  }

  /* ---------- Subpedidos e data de lançamento ---------- */
  const paiDe = p => (p && p.pai_id && pedidos.find(x => x.id === p.pai_id)) || null;
  const filhosDe = p => p.pai_id ? [] : pedidos.filter(x => x.pai_id === p.id).sort((a, b) => a.numero - b.numero);
  const raiz = p => paiDe(p) || p;   // o cliente acompanha tudo pelo link do pedido principal
  function dataLancamento(v) {
    const d = CT.data(v), hoje = new Date(), dd = n => String(n).padStart(2, '0');
    const dia = `${dd(d.getDate())}/${dd(d.getMonth() + 1)}` + (d.getFullYear() !== hoje.getFullYear() ? `/${d.getFullYear()}` : '');
    return `${dia} às ${dd(d.getHours())}:${dd(d.getMinutes())} · ${CT.relativo(v)}`;
  }

  /* ---------- Análise: mini painel com os números do estúdio (7, 30 e 90 dias) ---------- */
  let periodoAnalise = 30;
  const qtdPedidos = k => k === 1 ? '1 pedido' : `${nf.format(k)} pedidos`;
  // Cada pagamento com a sua data: o sinal (quando foi marcado) e o restante (quando o pedido foi marcado como pago).
  function pagamentosDe(p) {
    const g = pgDe(p); if (!g || p.etapa === 'cancelado') return [];
    const lista = [];
    if (g.sinalPago) lista.push({ quando: p.sinal_pago_em || p.inicio || p.criado_em, valor: g.sinal });
    if (g.quitado) lista.push({ quando: p.quitado_em || p.atualizado_em, valor: g.geral - (g.sinalPago ? g.sinal : 0) });
    return lista;
  }
  // Dias atrás (0 = hoje), pelo calendário do aparelho. O período de 7 dias é hoje e os 6 dias anteriores.
  const hojeCedo = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const diasAtras = t => { const d = CT.data(t); d.setHours(0, 0, 0, 0); return Math.max(0, Math.round((hojeCedo() - d.getTime()) / 864e5)); };
  // Números de um período: os últimos `dias` dias, ou o período anterior a ele (antes = true), para comparar.
  function numerosAnalise(dias, antes = false) {
    const de = antes ? dias : 0, dentro = t => { if (!t) return false; const x = diasAtras(t); return x >= de && x < de + dias; };
    const n = { recebido: 0, recebidoTotal: 0, aReceber: 0, nAReceber: 0, faturado: 0, nPedidos: 0, pagos: 0, nPagos: 0 };
    for (const p of pedidos) {
      if (p.etapa === 'cancelado') continue;
      const g = pgDe(p);
      if (dentro(p.criado_em)) { n.nPedidos++; if (g) n.faturado += g.geral; }
      if (!g) continue;
      for (const x of pagamentosDe(p)) { n.recebidoTotal += x.valor; if (dentro(x.quando)) n.recebido += x.valor; }
      if (g.quitado) { if (dentro(p.quitado_em || p.atualizado_em)) { n.nPagos++; n.pagos += g.geral; } }
      else { n.nAReceber++; n.aReceber += g.aReceber; }
    }
    return n;
  }
  // Comparação com o período anterior: "▲ 18% que nos 30 dias antes".
  function comparacao(atual, anterior, dias) {
    const R = CT.dinheiro, a = Math.round(atual * 100), b = Math.round(anterior * 100);
    if (!a && !b) return null;
    if (!b) return el('small', { class: 'comp', text: `nos ${dias} dias antes: ${R(0)}` });
    const pct = Math.round((a - b) / b * 100);
    if (pct === 0) return el('small', { class: 'comp', text: `= igual aos ${dias} dias antes` });
    return el('small', { class: 'comp ' + (pct > 0 ? 'sobe' : 'desce'), text: `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% que nos ${dias} dias antes` });
  }
  // Quanto entrou em cada dia (7 e 30 dias) ou semana (90 dias), do mais antigo para hoje.
  function serieRecebido(dias) {
    const porSemana = dias > 30, nb = porSemana ? Math.ceil(dias / 7) : dias;
    const dia = k => { const d = new Date(hojeCedo()); d.setDate(d.getDate() - k); return d; };
    const curta = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const barras = Array.from({ length: nb }, (_, i) => {
      const novo = porSemana ? (nb - 1 - i) * 7 : nb - 1 - i, velho = porSemana ? Math.min(dias - 1, novo + 6) : novo;
      return { valor: 0, rotulo: novo === velho ? curta(dia(novo)) : `${curta(dia(velho))} a ${curta(dia(novo))}`, inicio: curta(dia(velho)) };
    });
    for (const p of pedidos) for (const x of pagamentosDe(p)) {
      const k = diasAtras(x.quando); if (k >= dias) continue;
      barras[porSemana ? nb - 1 - Math.floor(k / 7) : nb - 1 - k].valor += x.valor;
    }
    return { porSemana, barras };
  }
  function desenharGrafico() {
    const { porSemana, barras } = serieRecebido(periodoAnalise), R = CT.dinheiro;
    const max = Math.max(0, ...barras.map(b => b.valor)), maior = barras.reduce((m, b) => b.valor > m.valor ? b : m, barras[0]);
    const legenda = el('span', { id: 'anSel', text: max ? `Maior ${porSemana ? 'semana' : 'dia'}: ${maior.rotulo} · ${R(maior.valor)}` : 'Nada recebido no período' });
    const caixa = el('div', { class: 'barras-g', role: 'list', 'aria-label': `Quanto entrou por ${porSemana ? 'semana' : 'dia'}` });
    const escolher = (bt, b) => { caixa.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); bt.classList.add('sel'); caixa.classList.add('com-sel'); legenda.textContent = `${b.rotulo}: ${R(b.valor)}`; };
    caixa.append(...barras.map(b => {
      const bt = el('button', { type: 'button', role: 'listitem', class: b.valor ? '' : 'zero', 'aria-label': `${b.rotulo}: ${R(b.valor)}`, title: `${b.rotulo}: ${R(b.valor)}`,
        style: `--h:${max ? Math.max(3, b.valor / max * 100) : 0}%` }, el('i'));
      bt.addEventListener('click', () => escolher(bt, b)); bt.addEventListener('mouseenter', () => escolher(bt, b));
      return bt;
    }));
    $('#anGrafico').replaceChildren(el('div', { class: 'graf-topo' }, el('b', { text: `Quanto entrou por ${porSemana ? 'semana' : 'dia'}` }), legenda), caixa,
      el('div', { class: 'eixo-g' }, el('span', { text: barras[0].inicio }), el('span', { text: 'hoje' })));
  }
  // Quem está devendo: pedidos prontos ou entregues sem o pagamento, e os que esperam o sinal para começar.
  function devedores() {
    const ordem = { entregue: 0, pronto: 1 };
    return principais().map(p => {
      if (filhosDe(p).length) {
        const itens = grupo(p).filter(x => x.etapa !== 'cancelado'), gs = itens.map(pgDe).filter(Boolean);
        const falta = itens.reduce((t, x) => { const g = pgDe(x); return t + (g && !g.quitado ? g.aReceber : 0); }, 0);
        const sinal = itens.reduce((t, x) => t + (esperaSinal(x) ? pgDe(x).sinal : 0), 0);
        if (!gs.length || falta <= 0) return null;
        if (itens.every(x => fimEtapa(x.etapa))) return { p, valor: falta, motivo: 'pedido completo pronto, falta pagar', grupo: true };
        if (sinal > 0) return { p, valor: sinal, motivo: 'falta o sinal para começar', grupo: true };
        return null;
      }
      const g = pgDe(p); if (!g || g.quitado || p.etapa === 'cancelado') return null;
      if (p.etapa === 'pronto' || p.etapa === 'entregue') return { p, valor: g.aReceber, motivo: p.etapa === 'entregue' ? `${envioDe(p).final.toLowerCase()}, falta pagar` : 'pronto, falta pagar' };
      if (esperaSinal(p)) return { p, valor: g.sinal, motivo: 'falta o sinal para começar' };
      return null;
    }).filter(Boolean).sort((a, b) => ((ordem[a.p.etapa] ?? 2) - (ordem[b.p.etapa] ?? 2)) || (CT.data(a.p.atualizado_em) - CT.data(b.p.atualizado_em)));
  }
  function mensagemCobranca(d) {
    const p = d.p, e = estudio(), primeiro = (p.cliente || '').trim().split(/\s+/)[0], valor = CT.dinheiro(d.valor);
    const nomes = d.grupo ? grupo(p).map(x => x.titulo).join(' + ') : p.titulo;
    const linhas = [`Olá${primeiro ? ', ' + primeiro : ''}! Aqui é da ${e.nome}.`, '',
      d.grupo && !/sinal/.test(d.motivo) ? `Seu pedido nº ${p.numero} (${nomes}) está completo e pronto! O valor total é ${valor}.`
        : d.grupo ? `Para começarmos a produção do seu pedido nº ${p.numero} (${nomes}), falta o sinal de ${valor}.`
        : p.etapa === 'pronto' ? `Seu pedido nº ${p.numero} (${p.titulo}) está pronto! Falta só o pagamento de ${valor}.`
        : p.etapa === 'entregue' ? `Passando para lembrar do pagamento do seu pedido nº ${p.numero} (${p.titulo}): ${valor}.`
          : `Para começarmos a produção do seu pedido nº ${p.numero} (${p.titulo}), falta o sinal de ${valor}.`];
    if (e.pix_chave) linhas.push('', `Chave Pix: ${e.pix_chave}${e.pix_nome ? ` (${e.pix_nome})` : ''}`);
    linhas.push('', `Você acompanha o pedido por aqui:\n${linkCliente(p)}`);
    return linhas.join('\n');
  }
  function desenharDevendo() {
    const lista = devedores(), R = CT.dinheiro, total = lista.reduce((t, d) => t + d.valor, 0);
    $('#anDevendo').replaceChildren(
      el('h3', {}, `Quem está devendo (${lista.length})`, lista.length ? el('span', { text: R(total) }) : null),
      ...(lista.length ? lista.map(d => el('div', { class: 'dev-item' },
        el('div', {}, el('b', { text: `nº ${d.p.numero} · ${(d.p.cliente || '').trim() || d.p.titulo}` }), el('small', { text: `${R(d.valor)} · ${d.motivo}` })),
        el('a', { class: 'btn btn-verde', target: '_blank', rel: 'noopener noreferrer', href: CT.linkWhats(d.p.telefone || '', mensagemCobranca(d)),
          'aria-label': `Cobrar ${(d.p.cliente || '').trim() || 'o cliente'} no WhatsApp`, text: 'Cobrar' })))
        : [el('p', { class: 'dev-vazio', text: 'Ninguém devendo agora. 🎉' })]));
  }
  function desenharAnalise() {
    const d = periodoAnalise, n = numerosAnalise(d), v = numerosAnalise(d, true), R = CT.dinheiro, nos = `nos últimos ${d} dias`;
    $('#anPeriodos').replaceChildren(...[7, 30, 90].map(x => el('button', { type: 'button', 'aria-pressed': String(x === d), text: `${x} dias`,
      onclick: () => { periodoAnalise = x; desenharAnalise(); } })));
    const kpi = (id, rotulo, valor, sub, comp) => el('div', { class: 'kpi ' + id, 'data-kpi': id }, el('span', { text: rotulo }), el('b', { text: valor }), el('small', { text: sub }), comp || null);
    $('#anKpis').replaceChildren(
      kpi('recebido', 'Recebido', R(n.recebido), nos, comparacao(n.recebido, v.recebido, d)),
      kpi('a-receber', 'A receber', R(n.aReceber), n.nAReceber ? `${qtdPedidos(n.nAReceber)} em aberto, hoje` : 'nada em aberto'),
      kpi('faturado', 'Faturado', R(n.faturado), `${qtdPedidos(n.nPedidos)} ${nos}`, comparacao(n.faturado, v.faturado, d)),
      kpi('pagos', 'Pedidos pagos', R(n.pagos), `${qtdPedidos(n.nPagos)} ${nos}`, comparacao(n.pagos, v.pagos, d)));
    $('#anTotal').textContent = `Desde o começo, você já recebeu ${R(n.recebidoTotal)}.`;
    desenharGrafico(); desenharDevendo();
  }
  function abrirAnalise() { desenharAnalise(); abrir($('#dlgAnalise')); }

  /* ---------- lista ---------- */
  // Entregue mas sem o pagamento marcado: continua em "Prontos" (aguardando pagamento) até você marcar que recebeu.
  const faltaReceber = p => { const g = p.etapa === 'entregue' && pgDe(p); return Boolean(g && !g.quitado); };
  // O pedido principal e os subpedidos andam juntos: o grupo fica em "Em andamento" enquanto qualquer item estiver
  // em produção; vai para "Prontos" quando todos estiverem prontos; e para "Pagos" quando todos estiverem entregues e pagos.
  const grupo = p => [p, ...filhosDe(p)];
  function abaDoGrupo(p) {
    const g = grupo(p);
    if (g.some(x => !fimEtapa(x.etapa))) return 'andamento';
    if (g.every(x => x.etapa === 'cancelado' || (x.etapa === 'entregue' && !faltaReceber(x)))) return 'pagos';
    return 'prontos';
  }
  const principais = () => pedidos.filter(p => !paiDe(p));
  const FILTROS = [
    { id: 'andamento', nome: 'Em andamento', teste: p => abaDoGrupo(p) === 'andamento' },
    { id: 'prontos', nome: 'Prontos', teste: p => abaDoGrupo(p) === 'prontos' },
    { id: 'pagos', nome: 'Pagos', teste: p => abaDoGrupo(p) === 'pagos' }
  ];
  const subsAbertos = new Set();   // pedidos principais com os subpedidos abertos
  function desenhar() {
    if (tela === 'plataforma') return desenharPlataforma();
    $('#btnNovo').hidden = false;
    const resumo = el('div', { class: 'resumo', role: 'group', 'aria-label': 'Filtrar pedidos' },
      FILTROS.map(x => el('button', { type: 'button', class: x.id === vista.filtro ? 'on' : '', 'aria-pressed': String(x.id === vista.filtro), onclick: () => { vista.filtro = x.id; desenhar(); } },
        el('b', { text: String(principais().filter(x.teste).length) }), el('span', { text: x.nome }))),
      el('button', { type: 'button', class: 'analise', id: 'btnAnalise', onclick: abrirAnalise }, el('b', {}, svg('i-grafico')), el('span', { text: 'Análise' })));
    const busca = el('label', { class: 'busca' }, el('span', { class: 'sr', text: 'Buscar' }), svg('i-busca'),
      el('input', { type: 'search', placeholder: 'Buscar pedido ou cliente', value: vista.busca, oninput: e => { vista.busca = e.target.value; desenharLista(); } }));
    app.replaceChildren(
      cabecalho(CT.logoEstudio(estudio(), 48), estudio().nome, 'Painel de pedidos'),
      faixaPlano() || '', dicaApp() || '', resumo, busca, el('div', { class: 'lista', id: 'lista' }),
      el('p', { class: 'mais-sugestao' }, el('button', { class: 'link-txt', type: 'button', text: '💬 Sentiu falta de algo? Dar sugestão', onclick: abrirSugestao })));
    desenharLista();
  }
  function cabecalho(marca, titulo, sub) {
    return el('header', { class: 'topo' }, marca,
      el('div', { class: 'nome' }, el('b', { text: titulo }), el('small', { text: sub })),
      el('button', { class: 'icone-btn', type: 'button', 'aria-label': 'Menu', title: 'Menu', onclick: abrirMenu }, svg('i-menu')));
  }
  function desenharLista() {
    const f = FILTROS.find(x => x.id === vista.filtro) || FILTROS[0];
    const q = vista.busca.trim().toLowerCase();
    // Com busca, procura em todos os pedidos (não só na aba aberta): o número do pedido leva direto a ele.
    const num = q.replace(/^(n[ºo°.]*|#|pedido)\s*/g, '').replace(/^(n[ºo°.]*|#)\s*/, '');
    const soNumero = /^\d+$/.test(num), fone = q.replace(/\D/g, '');
    let visiveis = principais().filter(f.teste);
    if (q) {
      // Com busca, o grupo aparece se o principal ou algum subpedido combinar (e o subpedido encontrado já vem aberto).
      const combina = p => soNumero ? String(p.numero) === num : false;
      const parecido = p => (soNumero && String(p.numero).includes(num))
        || [p.titulo, p.cliente, p.tipo, ...(p.cores || []).map(c => rotuloCor(c))].join(' ').toLowerCase().includes(q) || (fone.length >= 8 && String(p.telefone || '').includes(fone));
      const teste = principais().some(p => grupo(p).some(combina)) ? combina : parecido;
      visiveis = principais().filter(p => grupo(p).some(teste));
      visiveis.forEach(p => { if (filhosDe(p).some(teste)) subsAbertos.add(p.id); });
    }
    const lista = $('#lista');
    if (!lista) return;
    if (!visiveis.length) {
      lista.replaceChildren(el('div', { class: 'cartao vazio' },
        el('b', { text: q ? 'Nenhum pedido encontrado' : pedidos.length ? 'Nenhum pedido aqui' : 'Nenhum pedido ainda' }),
        q ? 'Confira o número do pedido ou o nome do cliente.' : pedidos.length ? 'Troque o filtro.' : 'Toque em "Novo pedido" para cadastrar o primeiro.'));
      return;
    }
    lista.replaceChildren(...visiveis.map(p => cartao(p)));
  }
  function linhaChapa(p) {
    const pc = porChapa(p);
    if (!p.chapas || !pc || !p.horas_chapa || fimEtapa(p.etapa)) return null;
    const atual = Math.min(p.chapas, Math.floor(p.feitos / pc) + 1);
    const fim = new Date(CT.data(p.inicio).getTime() + atual * Number(p.horas_chapa) * 3600000);
    return el('div', { class: 'chapa' }, el('b', { text: `Chapa ${atual} de ${p.chapas}` }), ` · ${pc} por chapa · esta chapa termina por volta de ${CT.diaHora(fim)}`);
  }
  function cartao(p) {
    const pct = Math.floor(p.feitos / p.quantidade * 100);
    const term = terminoDe(p), resta = term.getTime() - Date.now();
    const atraso = atrasado(p);
    const envio = envioDe(p);
    const pc = porChapa(p);
    const emAndamento = !fimEtapa(p.etapa);
    const pg = pgDe(p), R = CT.dinheiro;
    const semSinal = esperaSinal(p), devePagar = Boolean(pg && !pg.quitado && (p.etapa === 'pronto' || p.etapa === 'entregue'));
    const selo = semSinal ? ['pausado', 'Aguardando sinal'] : devePagar ? ['pausado', 'Aguardando pagamento'] : [p.etapa, CT.nomeEtapa(p.etapa, p.envio)];
    const principal = acaoPrincipal(p);
    const linhaPg = !pg ? null : el('div', { class: 'pg' }, el('b', { text: R(pg.geral) }), pg.frete > 0 ? ' com frete' : '',
      pg.quitado ? [' · ', el('span', { class: 'ok', text: 'pago ✓' })]
        : [pg.temSinal ? [' · ', pg.sinalPago ? el('span', { class: 'ok', text: `sinal de ${R(pg.sinal)} recebido ✓` }) : `aguardando sinal de ${R(pg.sinal)}`] : null,
          ' · a receber ', el('b', { text: R(pg.aReceber) })]);
    return el('article', { class: 'cartao pedido' + (paiDe(p) ? ' subpedido' : ''), 'data-id': p.id },
      el('div', { class: 'pedido-topo' + (p.foto_mini ? ' com-foto' : '') },
        p.foto_mini ? el('button', { class: 'foto-pedido', type: 'button', 'aria-label': `Ver a foto do pedido ${p.titulo} em tela cheia`, title: 'Ver em tela cheia', onclick: () => verFoto(p) }, el('img', { src: p.foto_mini, alt: '' })) : null,
        el('div', {},
          el('h3', { text: p.titulo }), el('div', { class: 'sub' }, el('b', { class: 'num', text: `nº ${p.numero}` }), ' · ' + [p.cliente, p.tipo, envio.nome].filter(Boolean).join(' · ')),
          el('small', { class: 'lancado', text: `Lançado em ${dataLancamento(p.criado_em)}` })),
        el('span', { class: 'selo selo-' + selo[0] }, el('i'), selo[1])),
      el('div', { class: 'barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(p.quantidade), 'aria-valuenow': String(p.feitos), 'aria-label': `${pct}% pronto` }, el('span', { style: `width:${pct}%` })),
      el('div', { class: 'meta' },
        el('span', {}, el('b', { text: `${nf.format(p.feitos)} de ${nf.format(p.quantidade)}` }), ` prontos · ${pct}%`),
        emAndamento ? el('span', { class: atraso ? 'atraso' : '', text: semSinal ? 'Começa quando o sinal chegar' : atraso ? `Produção atrasada ${CT.duracao(-resta)}` : `Termina em ${CT.duracao(resta)} · ${CT.diaHora(term)}` }) : null),
      linhaChapa(p), blocoCores(p, emAndamento), linhaPg,
      el('div', { class: 'acoes' },
        emAndamento && !temCores(p) ? el('button', { class: 'btn', type: 'button', text: '+1', 'aria-label': 'Mais um pronto', onclick: () => somar(p, 1) }) : null,
        emAndamento && pc ? el('button', { class: 'btn', type: 'button', text: `+1 chapa (${pc})`, 'aria-label': `Mais uma chapa: ${pc} prontos`, onclick: () => temCores(p) ? escolherCorChapa(p, pc) : somar(p, pc) }) : null,
        emAndamento && !pc && !temCores(p) ? el('button', { class: 'btn', type: 'button', text: '+10', 'aria-label': 'Mais dez prontos', onclick: () => somar(p, 10) }) : null,
        el('div', { class: 'linha-principal' },
          principal ? el('button', { class: `btn ${principal[1]} grande`, type: 'button', text: principal[0], onclick: principal[2] }) : null,
          el('button', { class: 'btn mais-acoes', type: 'button', text: '⋯', title: 'Mais opções', 'aria-label': `Mais opções do pedido nº ${p.numero}`, onclick: () => abrirAcoes(p) }))),
      blocoSubs(p));
  }
  // Total do grupo (principal + subpedidos): quanto dá tudo, quanto já entrou e quanto falta.
  function totalGrupo(p) {
    const itens = grupo(p).filter(x => x.etapa !== 'cancelado').map(x => [x, pgDe(x)]).filter(([, g]) => g);
    if (!itens.length) return null;
    const R = CT.dinheiro;
    let total = 0, recebido = 0, falta = 0;
    for (const [x, g] of itens) {
      total += g.geral;
      recebido += pagamentosDe(x).reduce((t, y) => t + y.valor, 0);
      if (!g.quitado) falta += g.aReceber;
    }
    return el('div', { class: 'total-grupo' },
      el('div', {}, el('span', { text: 'Total com subpedidos' }), el('b', { text: R(total) })),
      el('small', {}, recebido > 0 ? [el('span', { class: 'ok', text: `recebido ${R(recebido)}` }), ' · '] : null,
        falta > 0 ? ['a receber ', el('b', { text: R(falta) })] : el('span', { class: 'ok', text: 'tudo pago ✓' })),
      falta > 0 ? el('button', { class: 'btn btn-verde', type: 'button', text: `✓ Recebi tudo (${R(falta)})`, onclick: () => receberTudo(p) }) : null);
  }
  const emGrupo = p => Boolean(paiDe(p) || filhosDe(p).length);
  // "Recebi tudo": marca como pago o principal e os subpedidos que faltam, de uma vez.
  async function receberTudo(p) {
    const faltam = grupo(p).filter(x => x.etapa !== 'cancelado' && pgDe(x) && !pgDe(x).quitado);
    try {
      for (const x of faltam) await salvarPedido(x.id, { quitado: true });
      desenhar();
      aviso(`Pedido nº ${p.numero}: pagamento de tudo recebido. O cliente já vê "Tudo pago".`, false, { rotulo: 'Desfazer',
        fn: async () => { try { for (const x of faltam) await salvarPedido(x.id, { quitado: false }); } catch (e) { aviso(erroAmigavel(e), true); } desenhar(); } });
    } catch (e) { desenhar(); aviso(erroAmigavel(e), true); }
  }
  // Pedido principal pronto, mas com subpedido ainda em produção: a entrega espera o grupo todo.
  const esperaSubs = p => filhosDe(p).some(f => !fimEtapa(f.etapa));
  // Subpedidos guardados dentro do pedido principal: a seta abre e fecha.
  function blocoSubs(p) {
    const filhos = filhosDe(p);
    if (!filhos.length) return null;
    const aberto = subsAbertos.has(p.id), prontos = filhos.filter(f => fimEtapa(f.etapa)).length;
    const botao = el('button', { class: 'toggle-subs', type: 'button', 'aria-expanded': String(aberto),
      onclick: () => { if (subsAbertos.has(p.id)) subsAbertos.delete(p.id); else subsAbertos.add(p.id); desenharLista(); } },
      el('span', { class: 'seta', 'aria-hidden': 'true', text: aberto ? '▾' : '▸' }),
      el('b', { text: filhos.length === 1 ? '1 subpedido' : `${filhos.length} subpedidos` }),
      el('span', { class: 'conta-subs', text: `${prontos} de ${filhos.length} pronto${filhos.length === 1 ? '' : 's'}` }));
    const aviso_ = p.etapa === 'pronto' && esperaSubs(p) ? el('small', { class: 'espera-subs', text: 'Este item está pronto. A entrega fica liberada quando os subpedidos ficarem prontos.' }) : null;
    return el('div', { class: 'subs' }, totalGrupo(p), aviso_, botao, aberto ? el('div', { class: 'subs-lista' }, filhos.map(f => cartao(f))) : null);
  }
  // Ação principal do cartão, conforme a fase do pedido: [texto, classe, ação].
  function acaoPrincipal(p) {
    const pg = pgDe(p), R = CT.dinheiro, emAndamento = !fimEtapa(p.etapa);
    if (pg && pg.temSinal && !pg.sinalPago && !pg.quitado && emAndamento) return [`✓ Sinal recebido (${R(pg.sinal)})`, 'btn-verde', () => receberSinal(p)];
    if (emAndamento) return ['✓ Pronto', 'btn-cor', () => marcarPronto(p)];
    // Pedido com subpedidos: o pagamento é um só ("Recebi tudo", no total do grupo) e a entrega sai pelo principal, com tudo junto.
    if (emGrupo(p)) return !paiDe(p) && p.etapa === 'pronto' && !esperaSubs(p) ? [`✓ Marcar tudo como ${envioDe(p).final.toLowerCase()}`, 'btn-cor', () => marcarEntregue(p)] : null;
    if (pg && !pg.quitado && (p.etapa === 'pronto' || p.etapa === 'entregue')) return [`✓ Pagamento recebido (${R(pg.aReceber)})`, 'btn-verde', () => receberPagamento(p)];
    if (p.etapa === 'pronto' && !esperaSubs(p)) return [`✓ Marcar como ${envioDe(p).final.toLowerCase()}`, 'btn-cor', () => marcarEntregue(p)];
    return null;
  }
  async function separarSubpedido(p) {
    const pai = paiDe(p);
    if (!(await confirmar(`Separar "${p.titulo}" do pedido nº ${pai.numero}? Ele vira um pedido independente, com o próprio link.`, 'Separar'))) return;
    try {
      await salvarPedido(p.id, { pai_id: null }); desenhar();
      aviso(`Pedido nº ${p.numero} separado. Ele tem agora o próprio link.`, false, { rotulo: 'Ver link', fn: () => abrirLink(pedidos.find(x => x.id === p.id)) });
    } catch (e) { aviso(erroAmigavel(e), true); }
  }
  // "⋯": as outras ações, numa lista com botões grandes (no celular, sobe do pé da tela).
  function abrirAcoes(p) {
    const principal = acaoPrincipal(p), emAndamento = !fimEtapa(p.etapa), d = $('#dlgAcoes');
    const item = (texto, fn) => el('button', { class: 'btn', type: 'button', text: texto, onclick: () => { fechar(d); fn(); } });
    $('#tAcoes').textContent = `Pedido nº ${p.numero} · ${p.titulo}`;
    $('#acoesLista').replaceChildren(...[
      emAndamento ? item('📈 Atualizar progresso', () => abrirProgresso(p)) : null,
      item('🔗 Link do cliente', () => abrirLink(raiz(p))),
      item('✏️ Editar pedido', () => abrirPedido(p)),
      !p.pai_id ? item('➕ Adicionar subpedido (mesmo cliente)', () => abrirPedido(null, p)) : null,
      paiDe(p) ? item(`↩ Separar do pedido nº ${paiDe(p).numero}`, () => separarSubpedido(p)) : null,
      emAndamento && principal && principal[0] !== '✓ Pronto' ? item('✓ Marcar como pronto', () => marcarPronto(p)) : null,
      emGrupo(p) && pgDe(p) && !pgDe(p).quitado && fimEtapa(p.etapa) && p.etapa !== 'cancelado' ? item(`✓ Pagamento recebido só deste item (${CT.dinheiro(pgDe(p).aReceber)})`, () => receberPagamento(p)) : null,
      p.etapa === 'pronto' && !esperaSubs(p) && principal && !/Marcar como/.test(principal[0]) ? item(`✓ Marcar como ${envioDe(p).final.toLowerCase()}`, () => marcarEntregue(p)) : null
    ].filter(Boolean));
    abrir(d);
  }

  // Lista de cores no cartão: cada cor tem o seu +1 e o "✓ Todos" (concluí todas as peças desta cor).
  function blocoCores(p, emAndamento) {
    if (!temCores(p)) return null;
    // Linhas com detalhe além da cor (tamanho, nome/escrita): uma linha por cor e cada detalhe vira uma etiqueta.
    // Ex.: "bege c/ dourado — 9 cm · 11 cm · 13 cm" ou "Rosa c/ branco — Nalva · Letícia · ...".
    const detalhe = c => [c.tamanho, c.texto].filter(x => x && String(x).trim()).join(' · ');
    if (p.cores.every(c => detalhe(c))) {
      const grupos = new Map();
      p.cores.forEach((c, i) => { const k = c.nome || ''; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push([c, i]); });
      return el('div', { class: 'cores-pedido', role: 'list', 'aria-label': 'Peças do pedido' }, [...grupos].map(([k, itens]) => {
        const q = itens.reduce((t, [c]) => t + c.qtd, 0), f = itens.reduce((t, [c]) => t + c.feitos, 0);
        return el('div', { class: 'grupo-nomes', role: 'listitem' },
          el('div', { class: 'gn-cab' }, k ? bolinha(itens[0][0].nome) : null, el('b', { text: k || (itens.every(([c]) => c.texto) ? 'Nomes' : 'Peças') }),
            el('span', { class: 'qt' }, el('b', { text: nf.format(f) }), ` de ${nf.format(q)}`)),
          el('div', { class: 'chips-nomes' }, itens.map(([c, i]) => {
            const feito = c.feitos >= c.qtd;
            // 1 peça: toque marca/desmarca. Várias: cada toque soma 1 (cheia, o toque zera; o aviso tem "Desfazer").
            const prox = c.qtd === 1 ? (feito ? 0 : 1) : (feito ? 0 : c.feitos + 1);
            return el('button', { type: 'button', class: 'chip-nome' + (feito ? ' feito' : c.feitos > 0 ? ' parcial' : ''), 'aria-pressed': String(feito), disabled: !emAndamento,
              'aria-label': `${detalhe(c)}: ${c.feitos} de ${c.qtd} pronto${c.qtd === 1 ? '' : 's'}`,
              title: emAndamento ? (feito ? 'Tocar para desfazer' : c.qtd > 1 ? 'Tocar para somar 1 pronto' : 'Tocar quando ficar pronto') : '', onclick: () => mudarCor(p, i, prox) },
              (feito ? '✓ ' : '') + detalhe(c) + (c.qtd > 1 ? ` ${c.feitos}/${c.qtd}` : ''));
          })),
          el('div', { class: 'mini-barra', 'aria-hidden': 'true' }, el('span', { style: `width:${Math.floor(f / q * 100)}%` })));
      }));
    }
    return el('div', { class: 'cores-pedido', role: 'list', 'aria-label': 'Cores do pedido' }, p.cores.map((c, i) => {
      const feita = c.feitos >= c.qtd;
      return el('div', { class: 'cor-item' + (feita ? ' feita' : ''), role: 'listitem' },
        bolinha(c.nome), el('span', { class: 'nome', text: rotuloCor(c) }),
        el('span', { class: 'qt' }, el('b', { text: nf.format(c.feitos) }), ` de ${nf.format(c.qtd)}`),
        feita ? el('span', { class: 'feito', text: '✓' }) : emAndamento ? el('div', { class: 'botoes' },
          el('button', { class: 'btn', type: 'button', text: '+1', 'aria-label': `Mais um ${rotuloCor(c)} pronto`, onclick: () => mudarCor(p, i, c.feitos + 1) }),
          el('button', { class: 'btn', type: 'button', text: '✓ Todos', 'aria-label': `Concluí todos os ${rotuloCor(c)}`, onclick: () => mudarCor(p, i, c.qtd) })) : el('span'),
        el('div', { class: 'mini-barra', 'aria-hidden': 'true' }, el('span', { style: `width:${Math.floor(c.feitos / c.qtd * 100)}%` })));
    }));
  }
  async function salvarCores(p, cores, texto, desfazer) {
    const total = cores.reduce((t, c) => t + c.feitos, 0), qtd = cores.reduce((t, c) => t + c.qtd, 0);
    const campos = { cores };
    if (p.etapa === 'fila' && total > 0) campos.etapa = 'producao';
    if (p.etapa === 'pronto' && total < qtd) campos.etapa = 'producao';
    try {
      const novo = await salvarPedido(p.id, campos);
      desenhar();
      aviso(novo.etapa === 'pronto' && p.etapa !== 'pronto' ? `${novo.titulo}: todas as cores prontas! O cliente já vê "Pronto".` : texto(novo),
        false, desfazer ? { rotulo: 'Desfazer', fn: () => salvarPedido(p.id, { cores: desfazer, etapa: p.etapa }).then(desenhar, e => aviso(erroAmigavel(e), true)) } : undefined);
    } catch (e) { aviso(erroAmigavel(e), true); }
  }
  function mudarCor(p, i, feitos) {
    const antes = copiaCores(p), cores = copiaCores(p), c = cores[i];
    c.feitos = Math.max(0, Math.min(c.qtd, feitos));
    if (c.feitos === antes[i].feitos) return;
    salvarCores(p, cores, novo => `${rotuloCor(c)}: ${nf.format(c.feitos)} de ${nf.format(c.qtd)}. Pedido: ${nf.format(novo.feitos)} de ${nf.format(novo.quantidade)}.`, antes);
  }
  function escolherCorChapa(p, pc) {
    const faltando = p.cores.map((c, i) => [c, i]).filter(([c]) => c.feitos < c.qtd);
    if (!faltando.length) return aviso('Todas as cores já estão prontas.');
    $('#tCorChapa').textContent = `Qual cor saiu nesta chapa? (+${pc})`;
    $('#ccLista').replaceChildren(...faltando.map(([c, i]) => el('button', { class: 'btn', type: 'button', onclick: () => { fechar($('#dlgCorChapa')); mudarCor(p, i, c.feitos + pc); } },
      bolinha(c.nome), rotuloCor(c), el('small', { text: `faltam ${nf.format(c.qtd - c.feitos)}` }))));
    abrir($('#dlgCorChapa'));
  }
  async function somar(p, n) {
    const feitos = Math.min(p.quantidade, p.feitos + n);
    if (feitos === p.feitos) return aviso('Este pedido já está com todas as peças prontas.');
    try {
      const novo = await salvarPedido(p.id, p.etapa === 'fila' ? { feitos, etapa: 'producao' } : { feitos });
      desenhar();
      aviso(novo.etapa === 'pronto' ? `${novo.titulo}: tudo pronto! O cliente já vê "Pronto".` : `${novo.titulo}: ${nf.format(novo.feitos)} de ${nf.format(novo.quantidade)} prontos.`);
    } catch (e) { aviso(erroAmigavel(e), true); }
  }
  async function marcarPronto(p) {
    const antes = temCores(p) ? { cores: copiaCores(p), etapa: p.etapa } : { feitos: p.feitos, etapa: p.etapa };
    const agora = temCores(p) ? { cores: copiaCores(p).map(c => Object.assign(c, { feitos: c.qtd })), etapa: 'pronto' } : { feitos: p.quantidade, etapa: 'pronto' };
    try {
      await salvarPedido(p.id, agora);
      desenhar();
      aviso(`${p.titulo}: marcado como pronto.`, false, { rotulo: 'Desfazer', fn: () => salvarPedido(p.id, antes).then(desenhar, e => aviso(erroAmigavel(e), true)) });
    } catch (e) { aviso(erroAmigavel(e), true); }
  }
  // Sinal recebido: se o pedido estava na fila esperando o sinal, a produção começa agora (e o prazo conta a partir de agora).
  async function receberSinal(p) {
    const antes = { sinal_pago: false, etapa: p.etapa, inicio: p.inicio };
    const campos = p.etapa === 'fila' ? { sinal_pago: true, etapa: 'producao', inicio: new Date().toISOString() } : { sinal_pago: true };
    try {
      await salvarPedido(p.id, campos);
      desenhar();
      aviso(`${p.titulo}: sinal recebido.` + (p.etapa === 'fila' ? ' Produção iniciada.' : ''), false, { rotulo: 'Desfazer', fn: () => salvarPedido(p.id, antes).then(desenhar, e => aviso(erroAmigavel(e), true)) });
    } catch (e) { aviso(erroAmigavel(e), true); }
  }
  async function receberPagamento(p) {
    try {
      await salvarPedido(p.id, { quitado: true });
      desenhar();
      aviso(`${p.titulo}: pagamento recebido. O cliente já vê "Pagamento confirmado".`, false, { rotulo: 'Desfazer', fn: () => salvarPedido(p.id, { quitado: false }).then(desenhar, e => aviso(erroAmigavel(e), true)) });
    } catch (e) { aviso(erroAmigavel(e), true); }
  }
  async function marcarEntregue(p) {
    const juntos = [p, ...filhosDe(p).filter(f => f.etapa === 'pronto')];
    try {
      for (const x of juntos) await salvarPedido(x.id, { etapa: 'entregue' });
      desenhar();
      aviso(`${p.titulo}${juntos.length > 1 ? ' e subpedidos' : ''}: marcado como ${envioDe(p).final.toLowerCase()}.`, false, { rotulo: 'Desfazer',
        fn: async () => { try { for (const x of juntos) await salvarPedido(x.id, { etapa: 'pronto' }); } catch (e) { aviso(erroAmigavel(e), true); } desenhar(); } });
    } catch (e) { desenhar(); aviso(erroAmigavel(e), true); }
  }

  /* ---------- criar / editar ---------- */
  function calcularChapas(origem) {
    const qtd = inteiro($('#pQtd').value), pc = inteiro($('#pPorChapa').value), h = numero($('#pHChapa').value);
    const nCampo = $('#pNChapas');
    if (origem !== 'n' && qtd > 0 && pc > 0 && (!nCampo.value || nCampo.dataset.auto === '1')) { nCampo.value = Math.ceil(qtd / pc); nCampo.dataset.auto = '1'; }
    const n = inteiro(nCampo.value);
    const conta = $('#pConta');
    if (n > 0 && h > 0) {
      const total = Math.round(n * h * 100) / 100;
      conta.replaceChildren(`${n} chapa${n > 1 ? 's' : ''} × ${nf.format(h)} h = `, el('b', { text: `${nf.format(total)} horas` }), ' (já colocado em "Tempo para ficar pronto")');
      $('#pPrazo').value = String(total); $('#pUnidade').value = 'horas';
      atualizarPrevisao();
    } else conta.textContent = 'Preencha objetos por chapa, quantas chapas e horas por chapa para calcular o tempo total.';
  }
  $('#pPorChapa').addEventListener('input', () => calcularChapas('pc'));
  $('#pHChapa').addEventListener('input', () => calcularChapas('h'));
  $('#pNChapas').addEventListener('input', () => { $('#pNChapas').dataset.auto = ''; calcularChapas('n'); });
  $('#pQtd').addEventListener('input', () => { if ($('#pPorChapa').value) calcularChapas('qtd'); });
  function atualizarPrevisao() {
    const q = numero($('#pPrazo').value), u = $('#pUnidade').value;
    const ini = $('#pInicio').value ? new Date($('#pInicio').value) : new Date();
    const box = $('#pPrevisao');
    if (!q || !(q > 0)) { box.textContent = 'Informe o tempo para ver quando a produção termina.'; return; }
    const fim = new Date(ini.getTime() + q * (u === 'dias' ? 24 : 1) * 3600000);
    box.textContent = `Término previsto da produção: ${CT.quando(fim)}`;
  }
  ['#pPrazo', '#pUnidade', '#pInicio'].forEach(s => $(s).addEventListener('input', atualizarPrevisao));
  // Confere o WhatsApp do cliente enquanto digita: o botão de enviar só funciona com um número que tenha WhatsApp.
  function dicaFone() {
    const bruto = digitos($('#pTel').value), n = CT.celular(bruto), d = $('#pTelDica');
    let t = 'Para mandar o link para ele.', alerta = false;
    if (bruto && n.length < 10) t = 'Coloque o DDD e o número.';
    else if (n.length === 11 && n[2] === '9') t = `Celular: ${CT.formatarFone(n)}`;
    else if (n.length === 10) { t = `${CT.formatarFone(n)} parece telefone fixo (celular tem 9 números depois do DDD). O envio só funciona se este número tiver WhatsApp.`; alerta = true; }
    else if (n.length === 11) { t = `Confira: celular começa com 9 depois do DDD. Ficou ${CT.formatarFone(n)}.`; alerta = true; }
    else if (bruto) t = `Número: ${n}`;
    d.textContent = t; d.className = alerta ? 'dica-alerta' : '';
  }
  $('#pTel').addEventListener('input', dicaFone);
  // ---------- Formulário: cores ----------
  // Campos das linhas deste pedido: você liga só o que precisa (Cor, Tamanho, Nome). A quantidade está sempre lá.
  const CAMPOS_SEP = [['cor', 'Cor'], ['tam', 'Tamanho'], ['nome', 'Nome/escrita']];
  let camposSep = new Set(['cor']);
  function aplicarCampos() {
    const box = $('#pCoresBox'), mesma = camposSep.has('cor') && $('#pMesma').checked;
    box.classList.toggle('sem-cor', !camposSep.has('cor')); box.classList.toggle('sem-tam', !camposSep.has('tam'));
    box.classList.toggle('sem-nome', !camposSep.has('nome')); box.classList.toggle('mesma', mesma);
    $('#pMesmaBox').hidden = !camposSep.has('cor'); $('#pCorTodas').hidden = !mesma;
    $('#pColarNomes').hidden = !camposSep.has('nome');
    if (!camposSep.has('nome')) $('#pColarBox').hidden = true;
    $('#pColarCor').hidden = !camposSep.has('cor') || mesma;
    $('#pCampos').replaceChildren(el('small', { text: 'Campos:' }), ...CAMPOS_SEP.map(([id, nome]) => {
      const on = camposSep.has(id);
      return el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-campo': id,
        title: on ? `Tirar o campo ${nome}` : `Mostrar o campo ${nome}`, text: on ? nome : `+ ${nome}`,
        onclick: () => {
          if (on && camposSep.size === 1) return aviso('Deixe pelo menos um campo (cor, tamanho ou nome).', true);
          if (on) camposSep.delete(id); else camposSep.add(id);
          aplicarCampos();
        } });
    }));
    for (const l of $('#pCores').children) atualizarBolinha(l);
  }
  function atualizarBolinha(l) {
    const mesma = camposSep.has('cor') && $('#pMesma').checked;
    l.querySelector('.bolinha').style.background = fundoBolinha(mesma ? $('#pCorTodas').value : l.querySelector('.c-nome').value);
  }
  function prepararCampos(p) {
    const cores = p && temCores(p) ? p.cores : [];
    camposSep = new Set();
    if (cores.some(c => c.nome)) camposSep.add('cor');
    if (cores.some(c => c.tamanho)) camposSep.add('tam');
    if (cores.some(c => c.texto)) camposSep.add('nome');
    if (!camposSep.size) camposSep.add('cor');
    const nomes = [...new Set(cores.map(c => c.nome || ''))];
    const mesma = cores.length > 1 && nomes.length === 1 && nomes[0] !== '' && (camposSep.has('tam') || camposSep.has('nome'));
    $('#pMesma').checked = mesma; $('#pCorTodas').value = mesma ? nomes[0] : '';
    $('#pColarBox').hidden = true; $('#pColarTexto').value = ''; $('#pColarCor').value = '';
    $('#pCoresBox').classList.toggle('novo', !p);
    aplicarCampos();
  }
  function linhaCor(c = {}) {
    const nome = el('input', { class: 'c-nome', list: 'sugCores', maxlength: '40', placeholder: 'Cor (ex.: Rosa c/ branco)', value: c.nome || '', 'aria-label': 'Cor' });
    const tam = el('input', { class: 'c-tam', list: 'sugTamanhos', maxlength: '30', placeholder: 'Tamanho', value: c.tamanho || '', 'aria-label': 'Tamanho' });
    const txt = el('input', { class: 'c-txt', maxlength: '60', placeholder: 'Nome/escrita', value: c.texto || '', 'aria-label': 'Nome ou escrita da peça' });
    const qtd = el('input', { class: 'c-qtd', type: 'number', inputmode: 'numeric', min: '1', step: '1', placeholder: 'Qtd', value: c.qtd || '', 'aria-label': 'Quantidade desta linha' });
    const feitos = el('input', { class: 'c-feitos', type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'Prontos', value: c.feitos || '', 'aria-label': 'Prontos desta linha' });
    const linha = el('div', { class: 'cor-linha' }, bolinha(c.nome), nome, tam, txt, qtd, feitos,
      el('button', { class: 'icone-btn', type: 'button', 'aria-label': 'Tirar esta linha', title: 'Tirar esta linha', onclick: () => { linha.remove(); somarCoresForm(); } }, svg('i-x')));
    nome.addEventListener('input', () => atualizarBolinha(linha));
    [qtd, feitos].forEach(x => x.addEventListener('input', somarCoresForm));
    if (typeof camposSep !== 'undefined' && $('#pMesma')) setTimeout(() => atualizarBolinha(linha));
    return linha;
  }
  // Lê as linhas do formulário (só os campos ligados). Linha vazia é ignorada; linha pela metade dá erro.
  function lerCores() {
    const cores = [], mesma = camposSep.has('cor') && $('#pMesma').checked, corTodas = $('#pCorTodas').value.trim();
    if (mesma && !corTodas && $('#pCores').children.length) return { erro: 'Escreva a cor de todas (ou desmarque "Mesma cor para todas").', campo: $('#pCorTodas') };
    for (const l of $('#pCores').children) {
      const nome = camposSep.has('cor') ? (mesma ? corTodas : l.querySelector('.c-nome').value.trim()) : '';
      const tamanho = camposSep.has('tam') ? l.querySelector('.c-tam').value.trim() : '';
      const texto = camposSep.has('nome') ? l.querySelector('.c-txt').value.trim() : '';
      const qtd = inteiro(l.querySelector('.c-qtd').value), feitos = inteiro(l.querySelector('.c-feitos').value) || 0;
      const proprio = [mesma ? '' : nome, tamanho, texto].some(Boolean);
      if (!proprio && !qtd) continue;
      const rot = rotuloCor({ nome, tamanho, texto });
      const primeiro = l.querySelector(camposSep.has('cor') && !mesma ? '.c-nome' : camposSep.has('tam') ? '.c-tam' : '.c-txt');
      if (!rot) return { erro: 'Preencha cada linha (ou tire a linha).', campo: primeiro };
      if (!(qtd >= 1)) return { erro: `Coloque a quantidade de "${rot}".`, campo: l.querySelector('.c-qtd') };
      if (!Number.isInteger(feitos) || feitos < 0 || feitos > qtd) return { erro: `Os prontos de "${rot}" precisam ficar entre 0 e ${qtd}.`, campo: l.querySelector('.c-feitos') };
      cores.push(Object.assign({ nome, qtd, feitos }, tamanho ? { tamanho } : {}, texto ? { texto } : {}));
    }
    return { cores };
  }
  // Com cores, a quantidade total e os prontos são a soma das cores (os campos ficam travados).
  function somarCoresForm() {
    let q = 0, f = 0, n = 0;
    for (const l of $('#pCores').children) { const a = inteiro(l.querySelector('.c-qtd').value), b = inteiro(l.querySelector('.c-feitos').value); if (a > 0) { q += a; n++; } if (b > 0) f += b; }
    const usa = n > 0;
    $('#pQtd').readOnly = usa; $('#pFeitos').readOnly = usa; $('#pQtdDica').hidden = !usa;
    if (usa) { $('#pQtd').value = q; $('#pFeitos').value = Math.min(f, q); }
    if ($('#pPorChapa').value) calcularChapas('qtd');
  }
  $('#pCorMais').addEventListener('click', () => {
    const l = linhaCor(); $('#pCores').append(l);
    l.querySelector(camposSep.has('cor') && !$('#pMesma').checked ? '.c-nome' : camposSep.has('tam') ? '.c-tam' : camposSep.has('nome') ? '.c-txt' : '.c-qtd').focus();
  });
  $('#pMesma').addEventListener('change', () => { if ($('#pMesma').checked && !$('#pCorTodas').value) { const c = [...$('#pCores').children].map(l => l.querySelector('.c-nome').value.trim()).find(Boolean); if (c) $('#pCorTodas').value = c; } aplicarCampos(); if ($('#pMesma').checked) $('#pCorTodas').focus(); });
  $('#pCorTodas').addEventListener('input', () => { for (const l of $('#pCores').children) atualizarBolinha(l); });
  $('#pColarNomes').addEventListener('click', () => { $('#pColarBox').hidden = !$('#pColarBox').hidden; aplicarCampos(); if (!$('#pColarBox').hidden) ($('#pColarCor').hidden ? $('#pColarTexto') : $('#pColarCor')).focus(); });
  // Lista de nomes colada: cada nome vira uma linha de 1 peça, com a cor escolhida.
  $('#pColarOk').addEventListener('click', () => {
    const nomes = $('#pColarTexto').value.split(/\n|;/).map(x => x.replace(/^\s*[-•*\d.)]+\s*/, '').trim()).filter(Boolean);
    if (!nomes.length) return $('#pColarTexto').focus();
    const cor = $('#pColarCor').hidden ? '' : $('#pColarCor').value.trim();
    // Tira as linhas ainda vazias antes de acrescentar.
    [...$('#pCores').children].forEach(l => { if (!['.c-nome', '.c-tam', '.c-txt', '.c-qtd'].some(q => l.querySelector(q).value.trim())) l.remove(); });
    nomes.forEach(n => $('#pCores').append(linhaCor({ nome: cor, texto: n.slice(0, 60), qtd: 1 })));
    $('#pColarTexto').value = ''; $('#pColarBox').hidden = true; somarCoresForm(); aplicarCampos();
    aviso(`${nomes.length === 1 ? '1 nome adicionado' : nomes.length + ' nomes adicionados'}${cor ? ` em ${cor}` : ''}.`);
  });
  $('#pCoresBox').addEventListener('toggle', () => { if ($('#pCoresBox').open && !$('#pCores').children.length) { $('#pCores').append(linhaCor(), linhaCor()); } });

  // ---------- Formulário: foto ----------
  let fotoForm = { mudou: false, foto: null, mini: '' };
  function desenharFotoForm() {
    const box = $('#pFotoPrevia');
    box.replaceChildren(fotoForm.mini ? el('img', { src: fotoForm.mini, alt: 'Foto de referência' }) : 'Sem foto');
    $('#pFotoTirar').hidden = !fotoForm.mini;
    $('#pFotoEscolher').textContent = fotoForm.mini ? 'Trocar foto' : 'Escolher foto';
  }
  $('#pFoto').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    $('#pFotoPrevia').textContent = 'Preparando…';
    try { const r = await prepararFoto(f); fotoForm = { mudou: true, foto: r.foto, mini: r.mini }; $('#pErro').textContent = ''; }
    catch (err) { $('#pErro').textContent = err.message; }
    desenharFotoForm();
  });
  $('#pFotoTirar').addEventListener('click', () => { fotoForm = { mudou: true, foto: '', mini: '' }; $('#pFoto').value = ''; desenharFotoForm(); });

  let subDe = null;   // pedido principal do subpedido que está sendo criado
  function abrirPedido(p, pai) {
    editando = p || null; subDe = (!p && pai) || null;
    $('#tPedido').textContent = p ? (paiDe(p) ? `Editar subpedido do nº ${paiDe(p).numero}` : 'Editar pedido') : subDe ? `Subpedido do nº ${subDe.numero} (${subDe.cliente || subDe.titulo})` : 'Novo pedido';
    $('#pTitulo').value = p ? p.titulo : '';
    $('#pTipo').value = p ? p.tipo : '';
    $('#pQtd').value = p ? p.quantidade : '';
    $('#pCliente').value = p ? p.cliente : '';
    $('#pTel').value = p ? CT.formatarFone(p.telefone) : '';
    const tipos = CT.envios(estudio());
    [...$('#pEnvio').options].forEach(o => { o.textContent = tipos[o.value].curto; });
    $('#pEnvio').value = p ? (p.envio || 'entrega') : 'entrega';
    const h = p ? Number(p.prazo_horas) : 0;
    const emDias = p && h % 24 === 0 && h >= 48;
    $('#pUnidade').value = emDias ? 'dias' : 'horas';
    $('#pPrazo').value = p ? String(Math.round((emDias ? h / 24 : h) * 100) / 100) : '';
    $('#pPorChapa').value = p && p.por_chapa ? p.por_chapa : '';
    $('#pNChapas').value = p && p.chapas ? p.chapas : ''; $('#pNChapas').dataset.auto = '';
    $('#pHChapa').value = p && p.horas_chapa ? String(p.horas_chapa) : '';
    $('#pChapas').open = Boolean(p && p.chapas);
    $('#pCores').replaceChildren(...(p && temCores(p) ? p.cores.map(c => linhaCor(c)) : []));
    $('#pCoresBox').open = Boolean(p && temCores(p));
    prepararCampos(p);
    somarCoresForm();
    fotoForm = { mudou: false, foto: null, mini: p ? p.foto_mini || '' : '' };
    desenharFotoForm(); $('#pFoto').value = '';
    $('#pConta').textContent = 'Preencha objetos por chapa, quantas chapas e horas por chapa para calcular o tempo total.';
    $('#pInicio').value = paraLocal(p ? CT.data(p.inicio) : new Date());
    $('#pFeitos').value = p ? p.feitos : 0;
    $('#pSituacaoBox').hidden = !p;
    $('#pSituacao').value = p ? (['pausado', 'acabamento'].includes(p.etapa) ? 'producao' : p.etapa) : 'producao';
    $('#pMsg').value = p ? p.mensagem : '';
    const emReais = v => v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    $('#pValor').value = p ? emReais(p.valor) : ''; $('#pFrete').value = p && p.frete ? emReais(p.frete) : '';
    $('#pSinal').value = p ? (p.sinal_pct || '') : (estudio().sinal_pct || '');
    $('#pSinalPago').checked = Boolean(p && p.sinal_pago); $('#pQuitado').checked = Boolean(p && p.quitado);
    resumoPagamento();
    $('#btnExcluir').hidden = !p;
    if (subDe) {   // mesmo cliente, telefone, atendimento e envio do pedido principal
      $('#pCliente').value = subDe.cliente || ''; $('#pTel').value = CT.formatarFone(subDe.telefone);
      $('#pEnvio').value = subDe.envio || 'entrega';
    }
    $('#pErro').textContent = '';
    document.querySelectorAll('#dlgPedido .invalido').forEach(n => n.classList.remove('invalido'));
    atualizarPrevisao(); dicaFone();
    abrir($('#dlgPedido'));
    $('#pTitulo').focus();
  }
  // Mostra a conta do pagamento enquanto preenche: quanto é o sinal e quanto fica para quando o pedido estiver pronto.
  function lerPagamento() {
    const valor = CT.lerDinheiro($('#pValor').value), frete = CT.lerDinheiro($('#pFrete').value);
    const st = $('#pSinal').value.trim(), sinal = st === '' ? 0 : Number(st.replace(',', '.'));
    return { valor, frete, sinal };
  }
  function resumoPagamento() {
    const { valor, frete, sinal } = lerPagamento(), box = $('#pPgResumo'), R = CT.dinheiro;
    const valido = valor != null && !Number.isNaN(valor) && !Number.isNaN(frete) && Number.isInteger(sinal) && sinal >= 0 && sinal <= 100;
    $('#pSinalPagoBox').hidden = !(valido && sinal > 0);
    $('#pQuitadoBox').hidden = !(valido && editando);
    if (valor == null) { box.textContent = 'Sem valor, o cliente não vê nada sobre pagamento.'; return; }
    if (!valido) { box.textContent = 'Confira os números do pagamento.'; return; }
    const g = CT.pagamento({ valor, frete, sinal_pct: sinal });
    box.replaceChildren(...[
      g.temSinal ? ['Sinal de ', el('b', { text: R(g.sinal) }), ' para começar · '] : null,
      'Quando ficar pronto: ', el('b', { text: R(g.temSinal ? g.depoisDoSinal : g.geral) }), g.frete > 0 ? ' (com o frete)' : '',
      estudio().pix_chave ? null : el('div', { style: 'color:var(--alerta);font-weight:650;margin-top:4px', text: 'Falta cadastrar sua chave Pix em Menu › Configurações para o cliente ver como pagar.' })
    ].flat().filter(Boolean));
  }
  ['#pValor', '#pFrete', '#pSinal'].forEach(c => $(c).addEventListener('input', resumoPagamento));
  $('#btnNovo').addEventListener('click', () => abrirPedido(null));
  $('#btnSalvarPedido').addEventListener('click', async () => {
    const erro = (campo, t) => { $('#pErro').textContent = t; if (campo) { $(campo).classList.add('invalido'); $(campo).focus(); } };
    document.querySelectorAll('#dlgPedido .invalido').forEach(n => n.classList.remove('invalido'));
    const titulo = $('#pTitulo').value.trim();
    const lidas = lerCores();
    if (lidas.erro) { $('#pCoresBox').open = true; erro(null, lidas.erro); lidas.campo.classList.add('invalido'); lidas.campo.focus(); return; }
    const cores = lidas.cores.length ? lidas.cores : null;
    if (cores) { $('#pQtd').value = cores.reduce((t, c) => t + c.qtd, 0); $('#pFeitos').value = cores.reduce((t, c) => t + c.feitos, 0); }
    const qtd = inteiro($('#pQtd').value), feitos = inteiro($('#pFeitos').value) || 0;
    const prazo = numero($('#pPrazo').value);
    const tel = CT.celular($('#pTel').value);
    const pc = inteiro($('#pPorChapa').value), nch = inteiro($('#pNChapas').value), hch = numero($('#pHChapa').value);
    if (!titulo) return erro('#pTitulo', 'Dê um título ao pedido.');
    if (!(qtd >= 1)) return erro('#pQtd', 'A quantidade precisa ser um número inteiro maior que zero.');
    if (!prazo || !(prazo > 0)) return erro('#pPrazo', 'Informe quanto tempo o pedido leva para ficar pronto (ou calcule pelas chapas).');
    if (!Number.isInteger(feitos) || feitos < 0 || feitos > qtd) return erro('#pFeitos', `"Já prontos" precisa ficar entre 0 e ${qtd}.`);
    if (tel && tel.length < 10) return erro('#pTel', 'WhatsApp do cliente incompleto: coloque DDD e número.');
    const pgF = lerPagamento();
    if (Number.isNaN(pgF.valor)) return erro('#pValor', 'Valor do pedido inválido. Use o formato 150,00.');
    if (Number.isNaN(pgF.frete)) return erro('#pFrete', 'Frete inválido. Use o formato 20,00.');
    if (!Number.isInteger(pgF.sinal) || pgF.sinal < 0 || pgF.sinal > 100) return erro('#pSinal', 'O sinal é uma porcentagem inteira entre 0 e 100.');
    if (pgF.valor == null && pgF.frete) return erro('#pValor', 'Para cobrar o frete, informe também o valor do pedido.');
    const temValor = pgF.valor != null;
    const sinalPago = temValor && pgF.sinal > 0 && $('#pSinalPago').checked;
    if (Number.isNaN(pc) || Number.isNaN(nch) || Number.isNaN(hch)) return erro(null, 'Os números das chapas precisam ser válidos.');
    const horas = prazo * ($('#pUnidade').value === 'dias' ? 24 : 1);
    if (horas > 24 * 366) return erro('#pPrazo', 'O prazo máximo é de 1 ano.');
    // Pedido novo com sinal ainda não recebido espera na fila; sem sinal (ou com o sinal já pago) entra direto em produção.
    let etapa = editando ? $('#pSituacao').value : (temValor && pgF.sinal > 0 && !sinalPago ? 'fila' : 'producao');
    if (feitos >= qtd && ['fila', 'producao'].includes(etapa)) etapa = 'pronto';
    const campos = {
      titulo, tipo: $('#pTipo').value.trim(), cliente: $('#pCliente').value.trim(), telefone: tel, whatsapp_atendimento: '',
      envio: $('#pEnvio').value, quantidade: qtd, feitos, etapa,
      inicio: new Date($('#pInicio').value || Date.now()).toISOString(), prazo_horas: Math.round(horas * 100) / 100,
      chapas: nch || null, por_chapa: pc || null, horas_chapa: hch || null,
      mensagem: $('#pMsg').value.trim(), cores,
      valor: pgF.valor, frete: temValor ? pgF.frete : null, sinal_pct: temValor ? pgF.sinal : null,
      sinal_pago: sinalPago, quitado: temValor && Boolean(editando) && $('#pQuitado').checked
    };
    if (!editando && subDe) { campos.pai_id = subDe.id; subsAbertos.add(subDe.id); }   // abre a lista para mostrar o novo subpedido
    // Marcou o sinal como recebido num pedido que esperava na fila: a produção começa agora.
    if (editando && !editando.sinal_pago && sinalPago && campos.etapa === 'fila') { campos.etapa = 'producao'; campos.inicio = new Date().toISOString(); }
    const btn = $('#btnSalvarPedido'); btn.disabled = true;
    try {
      let novo = await salvarPedido(editando && editando.id, campos);
      // A foto vai depois do pedido (precisa do pedido salvo). Se falhar, o pedido continua salvo.
      let falhouFoto = false;
      if (fotoForm.mudou) {
        try {
          await CT.pedir('/rest/v1/rpc/ct_salvar_foto', { metodo: 'POST', comLogin: true, corpo: { p_pedido: novo.id, p_foto: fotoForm.foto || '', p_mini: fotoForm.mini || null } });
          novo = Object.assign(novo, { foto_mini: fotoForm.mini || null });
          if (fotoForm.foto) fotosGrandes.set(novo.id, fotoForm.foto); else fotosGrandes.delete(novo.id);
        } catch (e) { falhouFoto = true; }
      }
      fechar($('#dlgPedido'));
      desenhar();
      if (!editando && subDe) { const pai = subDe; aviso(`Subpedido nº ${novo.numero} adicionado ao pedido nº ${pai.numero}. O cliente já vê pelo mesmo link.`, false, { rotulo: 'Ver link', fn: () => abrirLink(pai) }); }
      else if (!editando) abrirLink(novo, true);
      else aviso('Pedido atualizado. O cliente já vê pelo mesmo link.');
      if (falhouFoto) setTimeout(() => aviso('O pedido foi salvo, mas a foto não. Tente de novo em "Editar".', true), editando ? 0 : 400);
    } catch (e) { erro(null, erroAmigavel(e)); }
    finally { btn.disabled = false; }
  });
  $('#btnExcluir').addEventListener('click', async () => {
    if (!editando) return;
    const nFilhos = filhosDe(editando).length;
    if (!(await confirmar(`Excluir o pedido "${editando.titulo}"? O link do cliente para de funcionar. Isso não pode ser desfeito.` + (nFilhos ? ` ${nFilhos === 1 ? 'O subpedido vira um pedido independente' : `Os ${nFilhos} subpedidos viram pedidos independentes`}, com link próprio.` : ''), 'Excluir'))) return;
    try {
      await CT.pedir(`/rest/v1/ct_pedidos?id=eq.${editando.id}`, { metodo: 'DELETE', comLogin: true });
      pedidos = pedidos.filter(p => p.id !== editando.id);
      pedidos.forEach(p => { if (p.pai_id === editando.id) p.pai_id = null; });   // os subpedidos viram pedidos independentes
      fechar($('#dlgPedido')); desenhar(); aviso('Pedido excluído.');
    } catch (e) { $('#pErro').textContent = erroAmigavel(e); }
  });

  /* ---------- progresso ---------- */
  function lerCoresProgresso() {
    return copiaCores(progAlvo).map((c, i) => { const v = Math.floor(Number(($(`#gCor${i}`) || {}).value)); return Object.assign(c, { feitos: Number.isFinite(v) ? Math.max(0, Math.min(c.qtd, v)) : c.feitos }); });
  }
  function infoProgresso() {
    const p = progAlvo;
    if (temCores(p)) $('#gFeitos').value = lerCoresProgresso().reduce((t, c) => t + c.feitos, 0);
    const f = Math.max(0, Math.min(p.quantidade, Math.floor(Number($('#gFeitos').value) || 0)));
    $('#gInfo').textContent = `de ${nf.format(p.quantidade)} · ${Math.floor(f / p.quantidade * 100)}% · faltam ${nf.format(p.quantidade - f)}` + (f >= p.quantidade ? ' · vai ficar "Pronto"' : '');
  }
  function abrirProgresso(p) {
    progAlvo = p;
    $('#gFeitos').value = p.feitos; $('#gFeitos').max = p.quantidade;
    $('#gMsg').value = p.mensagem || '';
    $('#gErro').textContent = '';
    const pc = porChapa(p);
    const comCores = temCores(p);
    $('#gFeitos').readOnly = comCores; $('#gMais').hidden = comCores; $('#gMenos').hidden = comCores;
    $('#gTitulo').textContent = comCores ? `${p.titulo}: quantos de cada cor já estão prontos?` : `${p.titulo}: quantos já estão prontos?`;
    $('#gCores').replaceChildren(...(!comCores ? [] : p.cores.map((c, i) => {
      const campo = el('input', { id: `gCor${i}`, type: 'number', inputmode: 'numeric', min: '0', max: String(c.qtd), step: '1', value: String(c.feitos), 'aria-label': `Prontos de ${rotuloCor(c)}` });
      const por = n => { campo.value = Math.max(0, Math.min(c.qtd, (Math.floor(Number(campo.value)) || 0) + n)); infoProgresso(); };
      campo.addEventListener('input', infoProgresso);
      return el('div', { class: 'g-cor' }, bolinha(c.nome), el('div', { class: 'rot' }, rotuloCor(c), el('small', { text: `de ${nf.format(c.qtd)}` })),
        el('div', { class: 'passo' },
          el('button', { class: 'icone-btn', type: 'button', text: '−', 'aria-label': `Menos um ${rotuloCor(c)}`, onclick: () => por(-1) }), campo,
          el('button', { class: 'icone-btn', type: 'button', text: '+', 'aria-label': `Mais um ${rotuloCor(c)}`, onclick: () => por(1) }),
          el('button', { class: 'btn', type: 'button', text: '✓ Todos', onclick: () => { campo.value = c.qtd; infoProgresso(); } })));
    })));
    $('#gAtalhos').replaceChildren(...(comCores ? [] : [
      ...(pc ? [el('button', { class: 'btn', type: 'button', text: `+1 chapa (${pc})`, onclick: () => ajustar(pc) })] : []),
      ...[5, 10].filter(n => n < p.quantidade && n !== pc).map(n => el('button', { class: 'btn', type: 'button', text: `+${n}`, onclick: () => ajustar(n) })),
      el('button', { class: 'btn', type: 'button', text: 'Tudo pronto', onclick: () => { $('#gFeitos').value = p.quantidade; infoProgresso(); } })]));
    infoProgresso();
    abrir($('#dlgProgresso'));
  }
  function ajustar(n) { const v = Math.max(0, Math.min(progAlvo.quantidade, (Math.floor(Number($('#gFeitos').value) || 0)) + n)); $('#gFeitos').value = v; infoProgresso(); }
  $('#gMais').addEventListener('click', () => ajustar(1));
  $('#gMenos').addEventListener('click', () => ajustar(-1));
  $('#gFeitos').addEventListener('input', infoProgresso);
  $('#btnSalvarProg').addEventListener('click', async () => {
    const p = progAlvo, f = Math.floor(Number($('#gFeitos').value));
    if (!Number.isInteger(f) || f < 0 || f > p.quantidade) { $('#gErro').textContent = `Use um número entre 0 e ${p.quantidade}.`; return; }
    const campos = temCores(p) ? { cores: lerCoresProgresso(), mensagem: $('#gMsg').value.trim() } : { feitos: f, mensagem: $('#gMsg').value.trim() };
    if (p.etapa === 'fila' && f > 0) campos.etapa = 'producao';
    if (p.etapa === 'pronto' && f < p.quantidade) campos.etapa = 'producao';
    const btn = $('#btnSalvarProg'); btn.disabled = true;
    try {
      const novo = await salvarPedido(p.id, campos);
      fechar($('#dlgProgresso')); desenhar();
      aviso(novo.etapa === 'pronto' ? 'Tudo pronto! O cliente já vê "Pronto".' : 'Progresso salvo. O cliente já vê pelo mesmo link.');
    } catch (e) { $('#gErro').textContent = erroAmigavel(e); }
    finally { btn.disabled = false; }
  });

  /* ---------- link do cliente ---------- */
  function mensagemCliente(p, url) {
    const primeiro = (p.cliente || '').trim().split(/\s+/)[0];
    return `Olá${primeiro ? ', ' + primeiro : ''}! Aqui é da ${estudio().nome}.\n\nAqui está o seu pedido nº ${p.numero} (${p.titulo}). Você pode acompanhar o andamento por este link:\n${url}`;
  }
  function abrirLink(p, recemCriado) {
    const url = linkCliente(p), texto = mensagemCliente(p, url);
    const primeiro = (p.cliente || '').trim().split(/\s+/)[0], fone = CT.celular(p.telefone);
    $('#tLink').textContent = recemCriado ? `Pedido nº ${p.numero} criado!` : `Pedido nº ${p.numero}`;
    $('#lTexto').textContent = (recemCriado ? 'Mande o link para o cliente uma vez só: o' : 'O') + ' mesmo link mostra sempre a situação atual do pedido. Só quem tem o link consegue ver.';
    $('#lUrl').value = url; $('#lMsg').value = texto;
    $('#btnAbrir').href = url;
    $('#btnWhats').href = fone ? CT.linkWhats(fone, texto) : `https://wa.me/?text=${encodeURIComponent(texto)}`;
    $('#btnWhats').textContent = fone ? `Enviar para ${primeiro || 'o cliente'} no WhatsApp` : 'Enviar pelo WhatsApp';
    $('#lPara').textContent = fone
      ? `Abre a conversa com ${CT.formatarFone(fone)}. Se o WhatsApp disser que o número não existe, corrija o telefone em "Editar".`
      : 'Este pedido está sem o WhatsApp do cliente: você escolhe o contato dentro do WhatsApp.';
    abrir($('#dlgLink'));
  }
  async function copiar(campo, ok) {
    const v = $(campo).value;
    try { await navigator.clipboard.writeText(v); aviso(ok); }
    catch (_) { $(campo).select(); try { document.execCommand('copy'); aviso(ok); } catch (__) { aviso('Selecione o texto e copie.', true); } }
  }
  $('#btnCopiarMsg').addEventListener('click', () => copiar('#lMsg', 'Mensagem copiada. Cole no WhatsApp do cliente.'));
  $('#btnCopiar').addEventListener('click', () => copiar('#lUrl', 'Link copiado.'));

  /* ---------- assinatura ---------- */
  const plano = () => (conta && conta.assinatura) || null;
  const dataCurta = v => CT.data(v).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const diasAte = v => Math.ceil((CT.data(v).getTime() - Date.now()) / 86400000);
  function textoPlano(a) {
    if (!a) return { titulo: '', linha: '' };
    if (a.isento) return { titulo: 'Acesso liberado', linha: 'Este estúdio não paga mensalidade.' };
    const ate = a.acesso_ate ? dataCurta(a.acesso_ate) : '';
    const fim = a.acesso_ate && !a.tem_acesso;
    switch (a.status) {
      case 'teste': return fim ? { titulo: 'O teste grátis terminou', linha: `Terminou em ${ate}. Assine para continuar usando.` }
        : { titulo: 'Teste grátis', linha: `Até ${ate} (${diasAte(a.acesso_ate)} dia(s)).` };
      case 'ativa': return fim ? { titulo: 'Assinatura vencida', linha: `Venceu em ${ate}.` } : { titulo: 'Assinatura ativa', linha: `Acesso garantido até ${ate}. A renovação é automática.` };
      case 'atrasada': return fim ? { titulo: 'Pagamento atrasado', linha: `O acesso terminou em ${ate}.` } : { titulo: 'Pagamento atrasado', linha: `Regularize até ${ate} para não perder o acesso.` };
      case 'cancelada': return fim ? { titulo: 'Assinatura cancelada', linha: `O acesso terminou em ${ate}.` } : { titulo: 'Assinatura cancelada', linha: `Você ainda tem acesso até ${ate}.` };
      case 'reembolsada': return { titulo: 'Pagamento devolvido', linha: 'O pagamento foi reembolsado ou contestado.' };
      default: return { titulo: 'Sem assinatura', linha: 'Assine para começar a usar o painel.' };
    }
  }
  function botaoPagar(a, texto, classe = 'btn btn-cor') {
    if (!a || !a.checkout) return el('p', { class: 'msg', style: 'margin:0', text: 'O pagamento ainda está sendo configurado. Fale com a gente pelo WhatsApp.' });
    return el('a', { class: classe, href: a.checkout, target: '_blank', rel: 'noopener noreferrer', text: texto });
  }
  // Faixa no topo do painel quando falta pouco para o acesso acabar.
  // Na faixa (uma linha só) o botão só aparece quando há link de pagamento; sem link, a faixa fica só com o aviso.
  const botaoFaixa = (a, t) => a && a.checkout ? botaoPagar(a, t) : null;
  function faixaPlano() {
    const a = plano();
    if (!a || a.isento || !a.tem_acesso || !a.acesso_ate) return null;
    const d = diasAte(a.acesso_ate);
    if (a.status === 'teste') return el('div', { class: 'faixa-plano info' }, el('span', { text: `Teste grátis: ${d <= 1 ? 'termina hoje' : `faltam ${d} dias`}.` }), botaoFaixa(a, 'Assinar'));
    if (a.status === 'atrasada') return el('div', { class: 'faixa-plano ruim' }, el('span', { text: `Pagamento atrasado. Regularize até ${dataCurta(a.acesso_ate)}.` }), botaoFaixa(a, 'Pagar agora'));
    if (a.status === 'cancelada' && d <= 7) return el('div', { class: 'faixa-plano' }, el('span', { text: `Assinatura cancelada: acesso até ${dataCurta(a.acesso_ate)}.` }), botaoFaixa(a, 'Assinar de novo'));
    return null;
  }
  // Painel bloqueado: só a tela para assinar (os pedidos ficam guardados e os links dos clientes continuam abrindo).
  function telaAssinar() {
    $('#btnNovo').hidden = true;
    const a = plano(), t = textoPlano(a), e = estudio();
    app.replaceChildren(el('section', { class: 'cartao login' },
      el('div', { class: 'marca' }, CT.logoEstudio(e, 96)),
      el('h1', { text: t.titulo }), el('p', { text: t.linha }),
      el('div', { class: 'plano-caixa' },
        botaoPagar(a, a && a.status !== 'nenhuma' ? 'Pagar e liberar o painel' : 'Assinar agora'),
        el('button', { class: 'btn', type: 'button', text: 'Já paguei: verificar', onclick: () => esperarPagamento(true) }),
        el('p', { style: 'margin:0;color:var(--suave);font-size:14px', text: 'Seus pedidos ficam guardados e os links dos seus clientes continuam funcionando.' })),
      el('button', { class: 'link-txt', type: 'button', style: 'margin-top:12px', text: 'Sair desta conta', onclick: async () => { await CT.sair(); conta = null; modoLogin = 'entrar'; telaLogin(); } })));
  }
  // Volta da Cakto (?pago=...) ou toque em "Já paguei": confere de tempos em tempos até o acesso liberar.
  async function esperarPagamento(manual) {
    $('#btnNovo').hidden = true;
    const msg = el('p', { text: manual ? 'Conferindo o pagamento…' : 'Recebemos você de volta! Assim que a Cakto confirmar o pagamento, o painel libera sozinho.' });
    app.replaceChildren(el('section', { class: 'cartao login' }, el('div', { class: 'marca' }, logoNexo()), el('h1', { text: 'Confirmando o pagamento' }), msg));
    const limite = Date.now() + (manual ? 20000 : 120000);
    while (Date.now() < limite) {
      try { conta = await CT.pedir('/rest/v1/rpc/ct_minha_conta', { metodo: 'POST', corpo: {}, comLogin: true }); } catch (_) {}
      if (plano() && plano().tem_acesso) { aviso('Pagamento confirmado. Bem-vindo!'); return iniciar(); }
      await new Promise(r => setTimeout(r, 4000));
    }
    msg.textContent = 'Ainda não chegou a confirmação. Pix e cartão costumam confirmar em poucos minutos; boleto pode levar até 2 dias úteis.';
    msg.after(el('button', { class: 'btn btn-cor', type: 'button', text: 'Verificar de novo', onclick: () => esperarPagamento(true) }));
  }
  function abrirAssinatura() {
    const a = plano(), t = textoPlano(a);
    $('#aCorpo').replaceChildren(
      el('div', { class: 'plano-status' }, el('b', { text: t.titulo }), el('span', { text: t.linha })),
      a && !a.isento && (a.status !== 'ativa' || !a.tem_acesso) ? botaoPagar(a, a.status === 'teste' || a.status === 'nenhuma' ? 'Assinar agora' : 'Pagar agora') : null,
      a && !a.isento ? el('p', { style: 'margin:0;color:var(--suave);font-size:14px', text: 'A cobrança é feita pela Cakto, que manda os recibos por e-mail. Para cancelar ou trocar o cartão, fale com a gente pelo WhatsApp.' }) : null);
    abrir($('#dlgAssinatura'));
  }
  $('#mAssinatura').addEventListener('click', () => { fechar($('#dlgMenu')); abrirAssinatura(); });

  /* ---------- menu ---------- */
  /* ---------- App no celular ---------- */
  let pedidoInstalar = null;
  const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedidoInstalar = e; });
  addEventListener('appinstalled', () => { ls.set('nexo.dicaApp', '1'); const d = $('.dica-app'); if (d) d.remove(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw-painel.js', { scope: './admin.html' }).catch(() => {});
  async function instalarApp() {
    if (pedidoInstalar) {
      const pedido = pedidoInstalar; pedidoInstalar = null;
      try { pedido.prompt(); const r = await pedido.userChoice; if (r && r.outcome === 'accepted') aviso('Pronto! A Nexo está na tela do seu celular.'); return; } catch (_) {}
    }
    // No iPhone mostra só o passo a passo do iPhone; no Android, só o do Android; no computador, os dois.
    const ios = ehIphone(), android = /Android/.test(navigator.userAgent);
    $('#instIphone').hidden = android; $('#instAndroid').hidden = ios;
    abrir($('#dlgInstalar'));
  }
  $('#mInstalar').addEventListener('click', () => { fechar($('#dlgMenu')); instalarApp(); });
  // Dica no celular, até a pessoa instalar ou fechar.
  function dicaApp() {
    if (instalado() || ls.get('nexo.dicaApp') || !matchMedia('(pointer: coarse)').matches) return null;
    const d = el('div', { class: 'dica-app', role: 'note' }, el('span', { text: '📲 Use a Nexo como app.' }),
      el('button', { class: 'btn btn-cor', type: 'button', text: 'Instalar', onclick: instalarApp }),
      el('button', { class: 'icone-btn', type: 'button', 'aria-label': 'Fechar a dica', onclick: () => { ls.set('nexo.dicaApp', '1'); d.remove(); } }, svg('i-x')));
    return d;
  }
  function abrirMenu() {
    $('#mConta').textContent = CT.sessao ? `Conectado como ${CT.sessao.email}` : '';
    const temEstudio = Boolean(conta && conta.estudio && conta.estudio.ativo);
    $('#mConfig').hidden = !temEstudio || tela !== 'pedidos';
    $('#mSugestao').hidden = !temEstudio;
    $('#mAssinatura').hidden = !(temEstudio && plano() && !plano().isento);
    $('#mPlataforma').hidden = !(conta && conta.dono_plataforma) || tela === 'plataforma';
    $('#mPedidos').hidden = !temEstudio || tela === 'pedidos';
    $('#mInstalar').hidden = instalado();
    abrir($('#dlgMenu'));
  }
  $('#mConfig').addEventListener('click', () => { fechar($('#dlgMenu')); abrirConfig(); });
  $('#mSugestao').addEventListener('click', () => { fechar($('#dlgMenu')); abrirSugestao(); });
  $('#mPlataforma').addEventListener('click', () => { fechar($('#dlgMenu')); irPlataforma(); });
  $('#mPedidos').addEventListener('click', () => { fechar($('#dlgMenu')); tela = 'pedidos'; CT.aplicarCor(estudio().cor); carregar().then(desenhar, e => aviso(erroAmigavel(e), true)); });
  $('#btnSair').addEventListener('click', async () => { await CT.sair(); fechar($('#dlgMenu')); conta = null; tela = 'pedidos'; modoLogin = 'entrar'; telaLogin('Você saiu.', 'ok'); });

  /* ---------- configurações do estúdio ---------- */
  const CORES = [['#B8862B', 'Dourado'], ['#2F6FB0', 'Azul'], ['#1F8A70', 'Verde'], ['#D9622B', 'Laranja'], ['#B42357', 'Vinho'], ['#6650D9', 'Violeta'], ['#3F4652', 'Grafite']];
  let cfg = null;
  function desenharCores() {
    $('#cCores').replaceChildren(
      ...CORES.map(([c, n]) => el('button', { type: 'button', class: c === cfg.cor ? 'on' : '', style: `background:${c}`, 'aria-label': n, title: n, onclick: () => escolherCor(c) })),
      el('input', { type: 'color', 'aria-label': 'Outra cor', title: 'Outra cor', value: cfg.cor.toLowerCase(), oninput: e => escolherCor(e.target.value.toUpperCase()) }));
  }
  function escolherCor(c) { cfg.cor = c; CT.aplicarCor(c); desenharCores(); }
  function desenharPreviaLogo() { $('#cLogoPrevia').replaceChildren(CT.logoEstudio({ nome: $('#cNome').value || estudio().nome, logo: cfg.logo }, 72)); $('#cLogoTirar').hidden = !cfg.logo; }
  function abrirConfig() {
    const e = estudio();
    cfg = { cor: (e.cor || CT.COR_PADRAO).toUpperCase(), logo: e.logo || '' };
    $('#cNome').value = e.nome || ''; $('#cWhats').value = e.whatsapp || '';
    $('#cApelido').value = e.apelido || ''; mostrarApelido();
    $('#cEntrega').value = e.prazo_entrega || ''; $('#cCorreios').value = e.prazo_correios || '';
    $('#cPix').value = e.pix_chave || ''; $('#cPixNome').value = e.pix_nome || ''; $('#cSinal').value = e.sinal_pct ? e.sinal_pct : '';
    $('#cErro').textContent = ''; $('#cLogo').value = '';
    desenharCores(); desenharPreviaLogo();
    abrir($('#dlgConfig'));
  }
  $('#dlgConfig').addEventListener('close', () => CT.aplicarCor(estudio().cor));
  // Endereço dos links: só letras minúsculas sem acento, números e hífen.
  const limparApelido = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-/, '').slice(0, 30);
  function mostrarApelido() {
    $('#cDominio').textContent = location.host + '/';
    $('#cApelidoEx').textContent = `${location.host}/${$('#cApelido').value.replace(/-$/, '') || 'seuestudio'}/1027-k7p2x`;
  }
  $('#cApelido').addEventListener('input', e => { const v = limparApelido(e.target.value); if (v !== e.target.value) e.target.value = v; mostrarApelido(); });
  $('#cNome').addEventListener('input', desenharPreviaLogo);
  $('#cLogoTirar').addEventListener('click', () => { cfg.logo = ''; desenharPreviaLogo(); });
  // A logo é reduzida no próprio celular antes de salvar (até 320 px), para a página do cliente abrir rápido.
  function reduzirImagem(arquivo, lado = 320) {
    return new Promise((ok, falha) => {
      if (!/^image\//.test(arquivo.type)) return falha(new Error('Escolha um arquivo de imagem (PNG ou JPG).'));
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, lado / Math.max(img.naturalWidth || lado, img.naturalHeight || lado));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round((img.naturalWidth || lado) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || lado) * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let d = c.toDataURL('image/webp', .9);
        if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png');
        if (d.length > 280000) d = c.toDataURL('image/jpeg', .85);
        d.length > 290000 ? falha(new Error('Essa imagem ficou grande demais. Tente outra.')) : ok(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir essa imagem. Tente PNG ou JPG.')); };
      img.src = url;
    });
  }
  $('#cLogo').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { cfg.logo = await reduzirImagem(f); $('#cErro').textContent = ''; desenharPreviaLogo(); }
    catch (err) { $('#cErro').textContent = err.message; }
  });
  $('#btnSalvarConfig').addEventListener('click', async () => {
    const nome = $('#cNome').value.trim(), w = CT.celular($('#cWhats').value);
    const ent = $('#cEntrega').value.trim() || 'de 2 a 5 dias corridos', cor_ = $('#cCorreios').value.trim() || '2 a 3 dias úteis';
    if (!nome) { $('#cErro').textContent = 'Dê um nome ao estúdio.'; return $('#cNome').focus(); }
    if (w && w.length < 10) { $('#cErro').textContent = 'WhatsApp incompleto: coloque DDD e número.'; return $('#cWhats').focus(); }
    const apelido = limparApelido($('#cApelido').value).replace(/-+$/, '');
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(apelido)) { $('#cErro').textContent = 'O endereço dos links precisa ter de 3 a 30 letras, números ou hífen.'; return $('#cApelido').focus(); }
    const sinalCfg = $('#cSinal').value.trim() === '' ? 0 : Number($('#cSinal').value);
    if (!Number.isInteger(sinalCfg) || sinalCfg < 0 || sinalCfg > 100) { $('#cErro').textContent = 'O sinal é uma porcentagem inteira entre 0 e 100.'; return $('#cSinal').focus(); }
    const btn = $('#btnSalvarConfig'); btn.disabled = true;
    try {
      if (apelido !== estudio().apelido) {
        try { conta.estudio = await CT.pedir('/rest/v1/rpc/ct_salvar_apelido', { metodo: 'POST', comLogin: true, corpo: { p_apelido: apelido } }); }
        catch (err) {
          $('#cErro').textContent = /em uso/i.test(err.message) ? `O endereço "${apelido}" já é de outro estúdio. Escolha outro.` : erroAmigavel(err);
          return $('#cApelido').focus();
        }
      }
      const e = await CT.pedir('/rest/v1/rpc/ct_salvar_estudio', { metodo: 'POST', comLogin: true, corpo: {
        p_nome: nome, p_whatsapp: w, p_cor: cfg.cor, p_logo: cfg.logo === (estudio().logo || '') ? null : cfg.logo, p_prazo_entrega: ent, p_prazo_correios: cor_,
        p_pix_chave: $('#cPix').value.trim(), p_pix_nome: $('#cPixNome').value.trim(), p_sinal_pct: sinalCfg } });
      conta.estudio = e; lembrarMarca();
      fechar($('#dlgConfig')); desenhar(); aviso('Configurações salvas. Os clientes já veem as novidades.');
    } catch (err) { $('#cErro').textContent = erroAmigavel(err); }
    finally { btn.disabled = false; }
  });
  function lembrarMarca() {
    const e = estudio();
    try { localStorage.setItem(MARCA_KEY, JSON.stringify({ nome: e.nome, logo: e.logo, cor: e.cor })); } catch (_) {}
    CT.aplicarCor(e.cor); CT.iconeAba(e);
    document.title = `Painel de pedidos | ${e.nome}`;
  }

  /* ---------- sugestão ---------- */
  function abrirSugestao() { $('#sTexto').value = ''; $('#sErro').textContent = ''; abrir($('#dlgSugestao')); $('#sTexto').focus(); }
  $('#btnEnviarSug').addEventListener('click', async () => {
    const t = $('#sTexto').value.trim();
    if (!t) { $('#sErro').textContent = 'Escreva sua sugestão.'; return; }
    const btn = $('#btnEnviarSug'); btn.disabled = true;
    try { await CT.pedir('/rest/v1/rpc/ct_enviar_sugestao', { metodo: 'POST', comLogin: true, corpo: { p_texto: t } }); fechar($('#dlgSugestao')); aviso('Sugestão enviada. Obrigado!'); }
    catch (err) { $('#sErro').textContent = erroAmigavel(err); }
    finally { btn.disabled = false; }
  });

  /* ---------- painel do dono da plataforma ---------- */
  let estudios = [], sugestoes = [];
  async function irPlataforma() {
    tela = 'plataforma'; $('#btnNovo').hidden = true; CT.aplicarCor(COR_NEXO);
    app.replaceChildren(el('p', { style: 'text-align:center;padding:60px 0;color:var(--suave)', text: 'Carregando estúdios…' }));
    try { await carregarPlataforma(); desenharPlataforma(); }
    catch (e) { app.replaceChildren(el('div', { class: 'cartao vazio' }, el('b', { text: 'Não consegui carregar os estúdios' }), erroAmigavel(e))); }
  }
  let cobranca = null, liberados = [];
  async function carregarPlataforma() {
    const rpc = n => CT.pedir('/rest/v1/rpc/' + n, { metodo: 'POST', comLogin: true, corpo: {} });
    [estudios, sugestoes, cobranca, liberados] = await Promise.all([rpc('ct_plat_estudios'), rpc('ct_plat_sugestoes'), rpc('ct_plat_cobranca'), rpc('ct_plat_liberados')]);
    liberados = liberados || [];
    estudios = estudios || []; sugestoes = sugestoes || [];
  }
  const URL_WEBHOOK = 'https://rdpraovrcfiiryklybiy.supabase.co/functions/v1/cakto-webhook';
  const urlRetorno = () => new URL('./entrar/?pago={{callback}}', location.href).href;
  function linhaCopiar(rotulo, valor) {
    const campo = el('input', { readonly: true, value: valor, 'aria-label': rotulo });
    return el('div', { class: 'campo' }, el('span', { class: 'rotulo', text: rotulo }),
      el('div', { class: 'copiar-linha' }, campo, el('button', { class: 'btn', type: 'button', text: 'Copiar', onclick: async () => {
        try { await navigator.clipboard.writeText(valor); aviso('Copiado.'); } catch (_) { campo.select(); aviso('Selecione e copie.', true); }
      } })));
  }
  // Configuração da cobrança: link do checkout, código secreto do webhook e dias de teste grátis.
  // Quem pode criar conta sem pagar: teste por alguns dias ou grátis. Quem compra na Cakto entra aqui sozinho.
  function blocoLiberar() {
    const email = el('input', { id: 'lbEmail', type: 'email', placeholder: 'e-mail da pessoa', autocomplete: 'off' });
    const tipo = el('select', { id: 'lbTipo' }, el('option', { value: 'teste', text: 'Teste por alguns dias' }), el('option', { value: 'gratis', text: 'Grátis (não paga)' }));
    const dias = el('input', { id: 'lbDias', type: 'number', inputmode: 'numeric', min: '1', max: '400', step: '1', value: '30' });
    const nota = el('input', { id: 'lbNota', maxlength: '120', placeholder: 'Ex.: amigo que vai testar' });
    const caixaDias = el('div', { class: 'campo' }, el('label', { for: 'lbDias', text: 'Dias de teste' }), dias);
    tipo.addEventListener('change', () => { caixaDias.hidden = tipo.value !== 'teste'; });
    const erro = el('p', { class: 'erro', id: 'lbErro' });
    const botao = el('button', { class: 'btn btn-cor', type: 'button', id: 'lbLiberar', text: 'Liberar', onclick: async () => {
      const em = email.value.trim().toLowerCase(), d = Number(dias.value);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { erro.textContent = 'Digite um e-mail válido.'; return; }
      if (tipo.value === 'teste' && (!Number.isInteger(d) || d < 1 || d > 400)) { erro.textContent = 'Dias de teste: de 1 a 400.'; return; }
      erro.textContent = ''; botao.disabled = true;
      const ok = await acaoPlataforma('ct_plat_liberar', { p_email: em, p_tipo: tipo.value, p_dias: tipo.value === 'teste' ? d : null, p_nota: nota.value.trim() }, `${em} liberado. Agora a pessoa cria a conta na área de membros com este e-mail.`);
      if (!ok) botao.disabled = false;
    } });
    const rotulo = l => l.tipo === 'compra' ? 'comprou na Cakto' : l.tipo === 'gratis' ? 'grátis' : `teste de ${l.dias} dias`;
    return el('section', { class: 'cartao cobranca', id: 'liberar' },
      el('p', { style: 'margin:0;color:var(--suave);font-size:14.5px', text: 'Só cria conta quem comprou na Cakto (com o mesmo e-mail) ou quem você liberar aqui. Para alguém entrar no seu próprio estúdio, use "Adicionar" no cartão do estúdio.' }),
      el('div', { class: 'campo' }, el('label', { for: 'lbEmail', text: 'E-mail' }), email),
      el('div', { class: 'grade' }, el('div', { class: 'campo' }, el('label', { for: 'lbTipo', text: 'Tipo' }), tipo), caixaDias),
      el('div', { class: 'campo' }, el('label', { for: 'lbNota', text: 'Anotação (só você vê)' }), nota),
      erro, botao,
      liberados.length ? el('ul', { class: 'eventos-cakto', id: 'lbLista' }, liberados.map(l => el('li', {},
        el('b', { text: l.email }), ` · ${rotulo(l)}`, l.nota ? ` · ${l.nota}` : '', el('br'),
        el('small', { text: l.usado_em ? `criou a conta ${CT.relativo(l.usado_em)}${l.estudio ? ' · ' + l.estudio : ''}` : `aguardando cadastro · liberado ${CT.relativo(l.criado_em)}` }),
        l.usado_em ? null : el('button', { class: 'link-txt', type: 'button', style: 'margin-left:8px;font-size:13px', text: 'tirar', onclick: async () => {
          if (await confirmar(`Tirar a liberação de ${l.email}?`, 'Tirar')) acaoPlataforma('ct_plat_desliberar', { p_email: l.email }, 'Liberação removida.');
        } }))))
        : el('p', { style: 'margin:0;color:var(--suave);font-size:14px', text: 'Nenhum e-mail liberado ainda.' }));
  }
  function blocoCobranca() {
    const c = cobranca || {};
    const link = el('input', { id: 'cbLink', type: 'url', inputmode: 'url', placeholder: 'https://pay.cakto.com.br/...', value: c.cakto_checkout || '' });
    const segredo = el('input', { id: 'cbSegredo', type: 'password', autocomplete: 'off', placeholder: c.tem_segredo ? 'Salvo ✓ (cole outro só para trocar)' : 'Cole aqui o "secret" do webhook da Cakto' });
    const teste = el('input', { id: 'cbTeste', type: 'number', inputmode: 'numeric', min: '0', max: '90', step: '1', value: String(c.dias_teste == null ? 0 : c.dias_teste) });
    const tol = el('input', { id: 'cbTol', type: 'number', inputmode: 'numeric', min: '0', max: '30', step: '1', value: String(c.dias_tolerancia == null ? 3 : c.dias_tolerancia) });
    const erro = el('p', { class: 'erro', id: 'cbErro' });
    const salvar = el('button', { class: 'btn btn-cor', type: 'button', id: 'cbSalvar', text: 'Salvar cobrança', onclick: async () => {
      let url = link.value.trim();
      if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
      url = url.replace(/^http:/i, 'https:').replace(/[?#].*$/, '');
      if (url && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[A-Za-z0-9._~\/-]*)?$/i.test(url)) { erro.textContent = 'Link do checkout inválido. Copie o link da oferta na Cakto.'; return; }
      const dt = Number(teste.value), dl = Number(tol.value);
      if (!Number.isInteger(dt) || dt < 0 || dt > 90) { erro.textContent = 'Teste grátis: de 0 a 90 dias.'; return; }
      if (!Number.isInteger(dl) || dl < 0 || dl > 30) { erro.textContent = 'Tolerância: de 0 a 30 dias.'; return; }
      erro.textContent = ''; salvar.disabled = true;
      const ok = await acaoPlataforma('ct_plat_salvar_cobranca', { p_dias_teste: dt, p_dias_tolerancia: dl, p_checkout: url, p_segredo: segredo.value.trim() }, 'Cobrança salva.');
      if (!ok) salvar.disabled = false;
    } });
    const eventos = (c.eventos || []);
    return el('section', { class: 'cartao cobranca', id: 'cobranca' },
      el('p', { style: 'margin:0;color:var(--suave);font-size:14.5px', text: 'Os estúdios assinam pela Cakto. Quando o pagamento é aprovado, renovado, atrasa ou é reembolsado, a Cakto avisa aqui e o acesso muda sozinho.' }),
      el('div', { class: 'campo' }, el('label', { for: 'cbLink', text: '1. Link do checkout do plano (na Cakto)' }), link),
      linhaCopiar('2. Na Cakto, em Produto › Configurações › Checkout › "Redirecionar após o pagamento", cole:', urlRetorno()),
      linhaCopiar('3. Na Cakto, crie um webhook com esta URL (eventos de compra e de assinatura):', URL_WEBHOOK),
      el('div', { class: 'campo' }, el('label', { for: 'cbSegredo', text: '4. Chave secreta do webhook (a mesma que você colocar na Cakto)' }),
        el('div', { class: 'copiar-linha' }, segredo, el('button', { class: 'btn', type: 'button', id: 'cbGerar', text: 'Gerar código', onclick: async () => {
          // Código aleatório forte; aparece só agora, para copiar e colar na Cakto em "Chave Secreta".
          const b = new Uint8Array(24); crypto.getRandomValues(b);
          const cod = 'ct3d_' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
          segredo.type = 'text'; segredo.value = cod;
          try { await navigator.clipboard.writeText(cod); aviso('Código gerado e copiado. Cole na Cakto e depois clique em "Salvar cobrança".'); }
          catch (_) { segredo.select(); aviso('Código gerado. Copie, cole na Cakto e depois clique em "Salvar cobrança".'); }
        } })),
        el('small', { text: 'Depois de salvar, fica guardado no servidor e não aparece mais na tela.' })),
      el('div', { class: 'grade' },
        el('div', { class: 'campo' }, el('label', { for: 'cbTeste', text: 'Dias de teste grátis' }), teste, el('small', { text: '0 = precisa assinar antes de usar.' })),
        el('div', { class: 'campo' }, el('label', { for: 'cbTol', text: 'Dias de tolerância' }), tol, el('small', { text: 'Depois do vencimento, antes de bloquear.' }))),
      erro, salvar,
      el('h3', { style: 'margin:6px 0 0;font:700 16px var(--serifa)', text: 'Últimos avisos da Cakto' }),
      eventos.length ? el('ul', { class: 'eventos-cakto' }, eventos.map(ev => el('li', {},
        el('b', { text: ev.evento }), ` · ${ev.estudio || ev.email || 'sem estúdio'}`, el('br'), el('small', { text: `${ev.resultado || ''} · ${CT.relativo(ev.recebido_em)}` }))))
        : el('p', { style: 'margin:0;color:var(--suave);font-size:14px', text: 'Nenhum aviso recebido ainda.' }));
  }
  async function acaoPlataforma(rpc, corpo, ok) {
    try { await CT.pedir('/rest/v1/rpc/' + rpc, { metodo: 'POST', comLogin: true, corpo }); await carregarPlataforma(); desenharPlataforma(); if (ok) aviso(ok); return true; }
    catch (e) { aviso(erroAmigavel(e), true); return false; }
  }
  function desenharPlataforma() {
    $('#btnNovo').hidden = true;
    const ativos = estudios.filter(e => e.ativo);
    const mes = estudios.reduce((t, e) => t + Number(e.pedidos_30d || 0), 0);
    app.replaceChildren(
      cabecalho(svgIcone(48), 'Estúdios', 'Painel do dono · Nexo'),
      el('div', { class: 'resumo' },
        el('button', { type: 'button', tabindex: '-1' }, el('b', { text: String(ativos.length) }), el('span', { text: 'Estúdios ativos' })),
        el('button', { type: 'button', tabindex: '-1' }, el('b', { text: nf.format(mes) }), el('span', { text: 'Pedidos em 30 dias' })),
        el('button', { type: 'button', tabindex: '-1' }, el('b', { text: String(sugestoes.length) }), el('span', { text: 'Sugestões' })),
        el('button', { type: 'button', onclick: abrirNovoEstudio }, el('b', { text: '+' }), el('span', { text: 'Novo estúdio' }))),
      el('div', { class: 'lista' }, estudios.map(cartaoEstudio)),
      el('h2', { class: 'secao-titulo', text: 'Liberar acesso' }), blocoLiberar(),
      el('h2', { class: 'secao-titulo', text: 'Cobrança (Cakto)' }), blocoCobranca(),
      el('h2', { class: 'secao-titulo', text: 'Sugestões recebidas' }),
      el('div', { class: 'lista' }, sugestoes.length ? sugestoes.map(x => el('article', { class: 'cartao sugestao' },
        el('p', { text: x.texto }), el('small', { text: [x.estudio || 'Sem estúdio', x.email, CT.relativo(x.criado_em)].filter(Boolean).join(' · ') })))
        : el('div', { class: 'cartao vazio', text: 'Nenhuma sugestão ainda.' })));
  }
  function cartaoEstudio(e) {
    const input = el('input', { type: 'email', placeholder: 'e-mail de mais uma pessoa', 'aria-label': `Adicionar pessoa ao ${e.nome}` });
    const adicionar = async () => {
      const em = input.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return aviso('Digite um e-mail válido.', true);
      if (await acaoPlataforma('ct_plat_add_pessoa', { p_estudio: e.id, p_email: em }, 'Pessoa adicionada.')) abrirConvite(e.nome, em);
    };
    return el('article', { class: 'cartao estudio-cartao' },
      el('div', { class: 'pedido-topo' },
        el('div', {}, el('h3', { style: 'margin:0;font:700 18px var(--serifa)', text: e.nome }),
          el('div', { class: 'sub', style: 'color:var(--suave);font-size:13.5px', text: `Desde ${CT.data(e.criado_em).toLocaleDateString('pt-BR')}` + (e.tem_logo ? '' : ' · ainda sem logo') })),
        el('span', { class: 'selo ' + (e.ativo ? 'selo-pronto' : 'selo-cancelado') }, el('i'), e.ativo ? 'Ativo' : 'Pausado')),
      el('div', { class: 'numeros' },
        el('span', {}, el('b', { text: nf.format(e.pedidos) }), ' pedidos'),
        el('span', {}, el('b', { text: nf.format(e.pedidos_30d) }), ' nos últimos 30 dias'),
        el('span', {}, el('b', { text: nf.format(e.em_andamento) }), ' em andamento'),
        el('span', { text: e.ultimo_pedido ? `Último pedido ${CT.relativo(e.ultimo_pedido)}` : 'Nenhum pedido ainda' }),
        e.ultima_atualizacao ? el('span', { text: `Última atualização ${CT.relativo(e.ultima_atualizacao)}` }) : null),
      el('div', { class: 'plano' }, e.isento ? el('b', { text: 'Isento (não paga)' })
        : [el('b', { text: textoPlano({ status: e.assinatura_status, acesso_ate: e.acesso_ate, tem_acesso: e.tem_acesso }).titulo }),
          e.acesso_ate ? ` · acesso ${e.tem_acesso ? 'até' : 'terminou em'} ${dataCurta(e.acesso_ate)}` : ' · sem acesso', e.na_cakto ? ' · Cakto' : '']),
      el('div', { class: 'pessoas' }, (e.pessoas || []).map(em => el('span', { class: 'pessoa' }, el('span', { text: em }),
        el('button', { type: 'button', 'aria-label': `Convite para ${em}`, title: 'Convite', text: '✉️', onclick: () => abrirConvite(e.nome, em) }),
        el('button', { type: 'button', 'aria-label': `Tirar ${em}`, title: 'Tirar acesso', onclick: async () => {
          if (await confirmar(`Tirar o acesso de ${em} ao ${e.nome}?`, 'Tirar acesso')) acaoPlataforma('ct_plat_del_pessoa', { p_email: em }, 'Acesso removido.');
        } }, svg('i-x'))))),
      el('div', { class: 'add-pessoa' }, input, el('button', { class: 'btn', type: 'button', text: 'Adicionar', onclick: adicionar })),
      el('div', { class: 'acoes' },
        el('button', { class: 'btn', type: 'button', text: e.ativo ? 'Pausar acesso' : 'Reativar acesso', onclick: async () => {
          if (e.ativo && !(await confirmar(`Pausar o ${e.nome}? O painel deles fica bloqueado (nada é apagado) e os links dos clientes continuam abrindo.`, 'Pausar'))) return;
          acaoPlataforma('ct_plat_editar_estudio', { p_id: e.id, p_nome: null, p_ativo: !e.ativo }, e.ativo ? 'Estúdio pausado.' : 'Estúdio reativado.');
        } }),
        e.isento ? null : el('button', { class: 'btn', type: 'button', text: '+30 dias', title: 'Recebeu por fora (ex.: Pix direto)? Dá 30 dias de acesso.', onclick: () =>
          acaoPlataforma('ct_plat_dar_acesso', { p_id: e.id, p_dias: 30 }, `${e.nome}: +30 dias de acesso.`) }),
        el('button', { class: 'btn', type: 'button', text: e.isento ? 'Tirar isenção' : 'Isentar', onclick: async () => {
          if (!e.isento && !(await confirmar(`Isentar o ${e.nome}? Ele usa sem pagar até você tirar a isenção.`, 'Isentar'))) return;
          acaoPlataforma('ct_plat_isentar', { p_id: e.id, p_isento: !e.isento }, e.isento ? 'Isenção removida.' : 'Estúdio isento.');
        } })));
  }
  function abrirNovoEstudio() { $('#nNome').value = ''; $('#nEmail').value = ''; $('#nErro').textContent = ''; abrir($('#dlgNovoEstudio')); $('#nNome').focus(); }
  $('#btnCriarEstudio').addEventListener('click', async () => {
    const nome = $('#nNome').value.trim(), em = $('#nEmail').value.trim().toLowerCase();
    if (!nome) { $('#nErro').textContent = 'Dê um nome ao estúdio.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { $('#nErro').textContent = 'Digite um e-mail válido.'; return; }
    const btn = $('#btnCriarEstudio'); btn.disabled = true;
    try {
      await CT.pedir('/rest/v1/rpc/ct_plat_criar_estudio', { metodo: 'POST', comLogin: true, corpo: { p_nome: nome, p_email: em } });
      fechar($('#dlgNovoEstudio')); await carregarPlataforma(); desenharPlataforma(); abrirConvite(nome, em);
    } catch (e) { $('#nErro').textContent = erroAmigavel(e); }
    finally { btn.disabled = false; }
  });
  function abrirConvite(nome, email) {
    const url = new URL('./entrar/', location.href).href;
    const t = `Olá! O seu painel de pedidos do ${nome} está pronto.\n\n1. Abra: ${url}\n2. Toque em "Criar conta" e use o e-mail ${email}\n3. Confirme pelo link que chega no seu e-mail e entre.\n\nDepois, no Menu › Configurações, coloque sua logo, sua cor e seu WhatsApp. Qualquer coisa, me chama!`;
    $('#vTexto').value = t;
    $('#btnWhatsConvite').href = `https://wa.me/?text=${encodeURIComponent(t)}`;
    abrir($('#dlgConvite'));
  }
  $('#btnCopiarConvite').addEventListener('click', async () => {
    const v = $('#vTexto').value;
    try { await navigator.clipboard.writeText(v); aviso('Mensagem copiada.'); }
    catch (_) { $('#vTexto').select(); try { document.execCommand('copy'); aviso('Mensagem copiada.'); } catch (__) { aviso('Selecione o texto e copie.', true); } }
  });

  /* ---------- início ---------- */
  function semEstudio(titulo, texto) {
    $('#btnNovo').hidden = true;
    app.replaceChildren(el('section', { class: 'cartao login' },
      el('div', { class: 'marca' }, logoNexo()), el('h1', { text: titulo }), el('p', { text: texto }),
      el('button', { class: 'btn', type: 'button', text: 'Sair desta conta', onclick: async () => { await CT.sair(); conta = null; telaLogin(); } })));
  }
  // Conta nova, ainda sem estúdio: a própria pessoa cria o painel dela.
  function semCompra() {
    $('#btnNovo').hidden = true; CT.aplicarCor(COR_NEXO);
    const email = (conta && conta.email) || (CT.sessao && CT.sessao.email) || '';
    app.replaceChildren(el('section', { class: 'cartao login' },
      el('div', { class: 'marca' }, logoNexo()), el('h1', { text: 'Falta a assinatura' }),
      el('p', { text: `Não encontramos uma compra com ${email}. O painel é liberado para o e-mail usado na compra.` }),
      el('div', { class: 'plano-caixa' },
        linkAssinar('Assinar a Nexo', email),
        el('button', { class: 'btn', type: 'button', text: 'Já paguei: verificar', onclick: () => iniciar() }),
        el('p', { style: 'margin:0;color:var(--suave);font-size:14px', text: 'Comprou com outro e-mail? Saia e crie a conta com o e-mail da compra.' })),
      el('button', { class: 'link-txt', type: 'button', style: 'margin-top:12px', text: 'Sair desta conta', onclick: async () => { await CT.sair(); conta = null; modoLogin = 'entrar'; telaLogin(); } })));
  }
  async function boasVindas() {
    $('#btnNovo').hidden = true; CT.aplicarCor(COR_NEXO);
    if (!(conta && conta.dono_plataforma)) {
      let pode = false;
      try { pode = (await CT.pedir('/rest/v1/rpc/ct_pode_cadastrar', { metodo: 'POST', corpo: { p_email: conta.email } })) === true; } catch (_) {}
      if (!pode) return semCompra();
    }
    // Primeira vez: o perfil do estúdio (nome, logo e cor). Depois dá para trocar em Configurações.
    const ob = { cor: COR_NEXO, logo: '' };
    const nome = el('input', { id: 'obNome', maxlength: '80', placeholder: 'Ex.: Impressões da Ana', autocomplete: 'organization' });
    const whats = el('input', { id: 'obWhats', type: 'tel', inputmode: 'tel', placeholder: '(11) 98888-7777' });
    const previa = el('div', { class: 'previa', id: 'obPrevia' });
    const arquivo = el('input', { id: 'obLogo', type: 'file', accept: 'image/*', class: 'sr' });
    const tirar = el('button', { class: 'btn', type: 'button', id: 'obLogoTirar', text: 'Tirar logo', onclick: () => { ob.logo = ''; arquivo.value = ''; desenharPerfil(); } });
    const caixaCores = el('div', { class: 'cores', id: 'obCores', role: 'group', 'aria-label': 'Cor da marca' });
    const m = el('p', { class: 'msg ruim', id: 'obMsg' });
    const botao = el('button', { class: 'btn btn-cor', type: 'submit', text: 'Criar meu painel' });
    function desenharPerfil() {
      previa.replaceChildren(CT.logoEstudio({ nome: nome.value.trim() || 'Seu estúdio', logo: ob.logo }, 72));
      tirar.hidden = !ob.logo;
      caixaCores.replaceChildren(
        ...CORES.map(([c, n]) => el('button', { type: 'button', class: c === ob.cor ? 'on' : '', style: `background:${c}`, 'aria-label': n, title: n, 'aria-pressed': String(c === ob.cor), onclick: () => escolherCorInicial(c) })),
        el('input', { type: 'color', 'aria-label': 'Outra cor', title: 'Outra cor', value: ob.cor.toLowerCase(), oninput: e => escolherCorInicial(e.target.value.toUpperCase()) }));
    }
    function escolherCorInicial(c) { ob.cor = c; CT.aplicarCor(c); desenharPerfil(); }
    nome.addEventListener('input', () => previa.replaceChildren(CT.logoEstudio({ nome: nome.value.trim() || 'Seu estúdio', logo: ob.logo }, 72)));
    arquivo.addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      try { ob.logo = await reduzirImagem(f); m.textContent = ''; desenharPerfil(); }
      catch (err) { m.textContent = err.message; }
    });
    const form = el('form', { novalidate: true },
      el('div', { class: 'campo' }, el('label', { for: 'obNome', text: 'Nome do seu estúdio' }), nome, el('small', { text: 'Aparece para os seus clientes.' })),
      el('div', { class: 'campo' }, el('span', { class: 'rotulo', text: 'Logo (opcional)' }),
        el('div', { class: 'logo-box' }, previa,
          el('div', { style: 'display:grid;gap:8px' }, el('label', { class: 'btn', for: 'obLogo', style: 'cursor:pointer', text: 'Escolher imagem' }), arquivo, tirar)),
        el('small', { text: 'Sem logo, o cliente vê a primeira letra do nome, na cor da marca.' })),
      el('div', { class: 'campo' }, el('span', { class: 'rotulo', text: 'Cor da marca' }), caixaCores,
        el('small', { text: 'A página do pedido do seu cliente fica nesta cor.' })),
      el('div', { class: 'campo' }, el('label', { for: 'obWhats', text: 'WhatsApp de atendimento (opcional)' }), whats, el('small', { text: 'O número que o cliente chama pelo botão da página do pedido.' })),
      botao, m);
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const n = nome.value.trim(), w = CT.celular(whats.value);
      if (!n) { m.textContent = 'Digite o nome do seu estúdio.'; return nome.focus(); }
      if (w && w.length < 10) { m.textContent = 'WhatsApp incompleto: coloque DDD e número.'; return whats.focus(); }
      botao.disabled = true; m.textContent = '';
      try {
        await CT.pedir('/rest/v1/rpc/ct_criar_meu_estudio', { metodo: 'POST', comLogin: true, corpo: { p_nome: n, p_whatsapp: w, p_cor: ob.cor, p_logo: ob.logo } });
        await iniciar();
        if (plano() && plano().tem_acesso) aviso('Painel criado! Se você cobra pelo Pix, coloque a sua chave em Configurações.', false, { rotulo: 'Configurar', fn: abrirConfig });
      } catch (e) { if (/Sem compra/.test(e.message || '')) return semCompra(); m.textContent = erroAmigavel(e); botao.disabled = false; }
    });
    app.replaceChildren(el('section', { class: 'cartao login' },
      el('div', { class: 'marca' }, logoNexo()), el('h1', { text: 'Bem-vindo!' }),
      el('p', { text: 'Monte o perfil do seu estúdio. Se quiser mudar algo depois, é só ir em Configurações.' }), form,
      el('button', { class: 'link-txt', type: 'button', style: 'margin-top:12px', text: 'Sair desta conta', onclick: async () => { await CT.sair(); conta = null; modoLogin = 'entrar'; telaLogin(); } })));
    desenharPerfil();
    nome.focus();
  }
  async function iniciar() {
    if (!CT.configurado) { app.replaceChildren(el('p', { class: 'cartao', text: 'Falta configurar o servidor em config.js.' })); return; }
    if (retornoEmail()) return;
    if (!CT.sessao) return telaLogin();
    try {
      conta = await CT.pedir('/rest/v1/rpc/ct_minha_conta', { metodo: 'POST', corpo: {}, comLogin: true });
      // Quem chega pelo link de confirmação do e-mail ainda não tem o e-mail guardado na sessão.
      if (conta && conta.email && CT.sessao && !CT.sessao.email) CT.sessao.email = conta.email;
      const e = conta && conta.estudio;
      const voltouDoPagamento = new URLSearchParams(location.search).has('pago');
      if (voltouDoPagamento) history.replaceState(null, '', location.pathname);
      if (e && e.ativo && plano() && !plano().tem_acesso) {
        lembrarMarca();
        if (voltouDoPagamento) return esperarPagamento(false);
        if (conta.dono_plataforma) return irPlataforma();
        return telaAssinar();
      }
      if (e && e.ativo) { lembrarMarca(); tela = 'pedidos'; await carregar(); return desenhar(); }
      if (conta && conta.dono_plataforma) return irPlataforma();
      if (e) return semEstudio('Acesso pausado', `O painel do ${e.nome} está pausado no momento. Seus pedidos estão guardados e os links dos clientes continuam funcionando. Fale com a gente para reativar.`);
      return boasVindas();
    } catch (e) {
      if (e.status === 401 || !CT.sessao) return telaLogin('Sua sessão venceu. Entre de novo.', 'ruim');
      app.replaceChildren(el('div', { class: 'cartao vazio' }, el('b', { text: 'Não consegui carregar os pedidos' }), erroAmigavel(e), el('p', {}, el('button', { class: 'btn', type: 'button', text: 'Tentar de novo', onclick: iniciar }))));
    }
  }
  iniciar();
  // Mantém a lista em dia quando mais de uma pessoa usa a mesma conta.
  setInterval(() => { if (tela === 'pedidos' && document.visibilityState === 'visible' && CT.sessao && !document.querySelector('dialog[open]') && $('#lista')) carregar().then(desenharLista).catch(() => {}); }, 30000);
})();
