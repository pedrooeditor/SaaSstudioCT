# Manual do front-end · Nexo

Leia este manual no começo de cada tarefa. Ele resume o projeto. Só abra o código da parte que a tarefa pede.

## O que é
Nexo: ferramenta de acompanhamento de pedidos para estúdios de impressão 3D. O estúdio cadastra pedidos no painel,
manda um link e o cliente acompanha a produção, o prazo e o pagamento. Quem usa é dono de estúdio pequeno, **quase sempre no celular**,
às vezes aparelho fraco. HTML, CSS e JavaScript puros, sem framework e sem build, no GitHub Pages (https://nexostud.com.br).

## Telas e arquivos
- `index.html`: página inicial de venda (marca Nexo). Tem demonstração interativa: painel de mentira + celular com a tela do cliente.
  Botões "Assinar" levam ao checkout da Cakto. Área de membros em `entrar/` (redireciona para `admin.html`).
- `admin.html`: área de membros + painel do estúdio + painel do dono, tudo num arquivo (estilos no `<style>`, diálogos `<dialog>`, script no fim).
- `404.html` + `assets/pedido.js` + `assets/pedido.css`: página do **cliente final** (`/apelido/1027-k7p2x` ou o antigo `/p/codigo`).
  A demonstração da página inicial usa a mesma `CT.telaPedido`.
- `assets/comum.js` (objeto `CT`): `CT.el(tag, props, ...filhos)` cria elementos (props: class, text, on*, atributos);
  `CT.pedir(caminho, {metodo, corpo, comLogin})` chama o Supabase; `CT.dinheiro`, `CT.nf` (números), `CT.data`, `CT.quando`,
  `CT.relativo`, `CT.duracao`, `CT.pagamento(pg)` (valor, frete, geral, sinal, aReceber, quitado...), `CT.envios(estudio)`,
  `CT.nomeEtapa`, `CT.linkWhats(numero, texto)`, `CT.celular`, `CT.formatarFone`, `CT.aplicarCor(cor, alvo)` (deriva toda a paleta de uma cor),
  `CT.logoEstudio`, `CT.impressora(pct, estado, de)` (a animação da impressora 3D).
- `assets/estilo.css`: base (variáveis `--cor --ouro --fundo --cartao --texto --suave --linha --trilho --verde* --alerta --perigo`).
- `assets/nexo.css`: fontes Manrope e IBM Plex Mono (locais em `assets/fontes`) e tokens da marca. Só página inicial e painel carregam.
- `manifest.webmanifest` + `sw-painel.js`: o painel instala como app (escopo só `admin.html`).
- **Ao mudar `pedido.js` ou `pedido.css`, suba o `?v=` em `404.html` e `index.html`.**

## Marca
- Nexo (página inicial, login, painel do dono, ícones): violeta `#6650D9`, grafite `#17142B`, lavanda `#E8E2FF`, papel `#F7F5FF`,
  linha `#E2DDF1`, apoio `#6D6880`; Manrope (títulos 700) e IBM Plex Mono (rótulos e números). Botões sólidos, sem gradientes grandes.
  Logo: `assets/nexo.svg` (símbolo) + a palavra "nexo" em Manrope (`.nexo-logo`).
- Painel do estúdio: usa a **cor do estúdio** (`CT.aplicarCor(estudio().cor)`), com a fonte da Nexo.
- Página do cliente: **só a marca do estúdio** (nome, logo, cor). Nada da Nexo.

## Painel do estúdio (admin.html) — como está hoje
- Topo: logo e nome do estúdio + menu. Quatro botões: **Em andamento**, **Prontos**, **Pagos** (contam grupos) e **Análise**. Busca por nº, cliente, título, cor.
- O pedido principal e os **subpedidos** andam juntos: o grupo fica em "Em andamento" enquanto algum item estiver em produção,
  vai para "Prontos" quando todos estiverem prontos e para "Pagos" quando todos estiverem entregues e pagos.
- **Cartão do pedido**: título, nº, cliente, "Lançado em…", barra, prazo, linhas (cores/tamanhos/nomes), valor;
  atalhos (+1, +1 chapa/+10), **uma ação principal grande** (Sinal recebido / Pronto / Pagamento recebido / Marcar tudo como entregue)
  e o **⋯** (Atualizar progresso, Link do cliente, Editar, Adicionar subpedido, Separar, Pagamento só deste item).
  Subpedidos ficam **dentro** do principal, com uma seta para abrir/fechar, e o quadro "Total com subpedidos" com "✓ Recebi tudo".
- **Linhas do pedido** (`cores`): campos escolhidos por pedido (Cor, Tamanho, Nome/escrita), "Mesma cor para todas", "Colar lista de nomes",
  bolinha de duas cores ("Rosa c/ branco"). No cartão, linhas com tamanho/nome viram **etiquetas** embaixo da cor; tocar marca como pronta.
- **Análise**: 7/30/90 dias; Recebido, A receber, Faturado, Pedidos pagos (com comparação ao período anterior), gráfico de barras
  (por dia; por semana em 90 dias), "Quem está devendo" com "Cobrar" no WhatsApp (valor total do grupo).
- **Configurações**: nome, endereço dos links (apelido), logo, cor, WhatsApp de atendimento (vale para todos os pedidos), prazos, Pix, sinal.
- Primeiro acesso: nome, logo e cor. Menu: Configurações, Minha assinatura, Dar sugestão, Instalar o app, Estúdios (dono), Sair.

## Página do cliente — como está hoje
Cartão do pedido (impressora 3D com %, prontos/faltam/total) → aviso verde quando pronto → etapas (Na fila → Em produção → Pronto → Entregue)
→ previsão e entrega → recado → botão do WhatsApp. Com subpedidos: "+ N itens neste pedido ↓", lista "Também no seu pedido"
(cada item abre a sua página, com "← Voltar para o pedido completo") e **um pagamento só**: conta agrupada por cor/tamanho
("5 × Rosa c/ branco"), total, e Pix só quando o pedido completo está pronto. O cliente **não** vê nomes das linhas, bolinhas, foto, telefone.
A página se atualiza sozinha a cada 30 s.

## O jeito do Pedro (preferências que ele já pediu)
- Celular primeiro; ocupar pouco espaço; nada cortado; botões grandes; interativo (tocar para marcar).
- Textos curtos em português, falando "você". Nada de valores "quebrados" para o cliente: um valor total.
- O que é organização do estúdio fica só para o estúdio. A Nexo não aparece para o cliente final.
- Ideias além do pedido: o CEO pergunta ao Pedro antes.

## Regras
- 360–390 px sem rolagem lateral; botões de pelo menos 40 px; `aria-label` em botões só com ícone; foco visível.
- Nada de biblioteca pesada. Animação só quando mostra algo real (e pausa fora da tela).
- Não quebre pedidos/links antigos nem dados vazios. Não publique sem o OK do CEO.
- Página nova ou script novo: **sem script inline** (a CSP bloqueia). O único inline é o do `<base>` em `404.html`, liberado por hash no CSP; se mudar, refaça o hash.
- Mudou um arquivo de `assets/`: suba o `?v=` dele em todas as páginas que o carregam.

## Motores (use em vez de refazer na mão)
- `bash testes/preparar.sh` + `node testes/ponta-a-ponta.js`: testes completos (rode o preparar antes de cada rodada). Acrescente verificações para o que mudou.
- `node ferramentas/capturas.js <caminho> [--entrar email senha]`: capturas no celular (390 px) e no computador do site de teste
  (ex.: `node ferramentas/capturas.js /entrar/ --entrar ze@maker.com senhaDoZe123`, depois do teste completo). Saem em `testes/saida/capturas/`.
- `node ferramentas/conferir-site.js`: confere o site de verdade depois de publicado.
- `bash ferramentas/publicar.sh "mensagem"`: commit + push + espera publicar + confere. Só com OK do CEO.

## Relatório ao CEO
O que mudou, os caminhos das capturas (celular e computador), quantos OK nos testes e o que ficou de fora ou com dúvida.
