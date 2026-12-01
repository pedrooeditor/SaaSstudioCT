# Manual do back-end e infraestrutura · Nexo

Leia este manual no começo de cada tarefa. Ele resume o projeto. Só abra o código da parte que a tarefa pede.

## O que é
Nexo: ferramenta de acompanhamento de pedidos para estúdios de impressão 3D. O estúdio cadastra pedidos no painel,
manda um link e o cliente acompanha a produção, o prazo e o pagamento (Pix do estúdio). Assinatura mensal pela Cakto (R$ 37,90).
- Site estático no GitHub Pages: https://nexostud.com.br (repo `pedrooeditor/saasstudioct`, branch `main`, publica sozinho a cada push).
- studioct3d.com.br (endereço antigo) é só um redirecionamento, servido pelo repo `pedrooeditor/nexo`.
- Banco: Supabase, projeto `rdpraovrcfiiryklybiy` (também usado pelo app pessoal Montra 3D de estoque de filamentos: não mexa nas tabelas dele).
- Dono da plataforma: Pedro (`psimoes2704@gmail.com`, tabela `ct_admins`). O estúdio dele é o "StudioCT 3D" (apelido `studioct3d`), isento de pagamento.

## Arquivos
- `supabase/studioct.sql`: o banco inteiro, idempotente (roda de novo sem perder dados). Organizado em "Versões" (v1 a v16).
  Mudança nova = seção "Versão N" antes de `-- ADMINISTRADORES:`. Ao redefinir uma função que já existe, mude a **última** definição
  dela no arquivo (é a que vale). `ct_pedido_publico` e `ct_novo_codigo`, por exemplo, aparecem mais de uma vez.
- `supabase/functions/cakto-webhook/index.ts`: recebe avisos da Cakto (só vale a assinatura HMAC `X-Cakto-Signature: v1=` sobre `{timestamp}.{corpo}` com `X-Cakto-Timestamp` até 5 min; o campo `secret` do corpo não vale mais) e, para cada aviso, chama `ct_srv_cakto_guardar` (grava o aviso bruto antes de tudo; só devolve erro se nem isso der) e `ct_srv_cakto_processar` (libera/corta o acesso; se falhar o aviso fica "recebido" e `ct_srv_cakto_reprocessar` tenta de novo no aviso seguinte). Só vale o produto `ct_plataforma.cakto_produto` (outro produto fica como "ignorado: outro produto"). `ct_srv_cakto_receber` é o atalho guardar+processar, usado nos testes. Publicada sem exigir login (verify_jwt false).
- `config.js`: URL do Supabase e a chave pública (anon). Nunca coloque a service_role em arquivo.
- `ferramentas/`: motores (veja abaixo). `testes/`: testes de ponta a ponta.

## Tabelas (todas com RLS)
- `ct_estudios`: id, nome, whatsapp (atendimento, só dígitos), cor (#RRGGBB; nasce `#6650D9`), logo (data URL ou `assets/...`),
  prazo_entrega, prazo_correios, pix_chave, pix_nome, sinal_pct, ativo, isento, acesso_ate, assinatura_status
  (`nenhuma|teste|ativa|atrasada|cancelada`...), assinatura_token (vai no `?callback=` do checkout), cakto_assinatura, apelido (único).
- `ct_membros` (email → estudio_id): quem entra em cada estúdio. `ct_admins`: donos da plataforma.
- `ct_pedidos`: id, codigo (link antigo `/p/codigo`), chave (5 letras do link curto), numero (sequência por estúdio, começa em 1001),
  estudio_id, pai_id (subpedido → pedido principal; um nível só), titulo, tipo, cliente, telefone, quantidade, feitos,
  etapa (`fila|producao|pausado|acabamento|pronto|entregue|cancelado`), inicio, prazo_horas, mensagem (recado para o cliente),
  envio (`entrega|correios|retirada`), whatsapp_atendimento (legado: hoje vale o do estúdio), chapas, por_chapa, horas_chapa,
  valor, frete, sinal_pct, sinal_pago, sinal_pago_em, quitado, quitado_em, cores (jsonb), foto_mini, criado_em, atualizado_em.
  - `cores`: lista de linhas `{nome (cor), tamanho?, texto? (nome/escrita da peça), qtd, feitos}`. Com cores, quantidade e feitos
    do pedido são a soma das linhas (gatilho `ct_somar_cores`, nome `ct_a_cores` para rodar primeiro).
- `ct_eventos`: histórico que o cliente vê (gerado pelo gatilho `ct_registrar`). `ct_pedido_fotos`: foto grande (base64) separada.
- `ct_plataforma` (1 linha): dias_teste, dias_tolerancia, cakto_checkout, cakto_segredo (nunca sai do banco).
- `ct_cakto_eventos`: tudo o que a Cakto mandou. `ct_liberados`: e-mails que podem criar conta (teste/gratis/compra).
- `ct_apelidos`: todos os apelidos que cada estúdio já usou (link antigo continua abrindo depois de trocar).
- `ct_sugestoes`, `ct_config` (legado).

## Gatilhos em ct_pedidos (ordem alfabética importa)
`ct_a_cores` (soma as linhas) → `ct_checar_pai` (subpedido do mesmo estúdio, 1 nível) → `ct_datas_pagamento`
(marca sinal_pago_em/quitado_em) → `ct_mesmo_estudio` (no update: não muda estúdio, número, código, chave) → `ct_novo_codigo`
(no insert: código, chave, número) → `ct_registrar` (atualizado_em e eventos).

## Funções
- Públicas (anon): `ct_pedido_publico(p_codigo, p_logo_tenho)` — aceita `apelido/1027-k7p2x` ou o código antigo; devolve só o que o
  cliente vê (número, título, tipo, primeiro nome, andamento, término, recado, WhatsApp do estúdio, pagamento com Pix, estúdio
  (nome, cor, logo com cache por md5, prazos), `subpedidos` (cada um com andamento, pagamento e `cores` sem os nomes) e `cores` do
  principal só quando tem subpedidos). `ct_pode_cadastrar(email)`, `ct_checkout_publico()`.
- Do estúdio (authenticated): `ct_minha_conta()` (e-mail, dono_plataforma, estudio + assinatura), `ct_meu_estudio()` (id, só com acesso),
  `ct_criar_meu_estudio(nome, whatsapp, cor, logo)` (só e-mail liberado/comprou), `ct_salvar_estudio(...)`, `ct_salvar_apelido(apelido)`,
  `ct_salvar_foto(pedido, foto, mini)`, `ct_foto(pedido)`, `ct_enviar_sugestao(texto)`.
- Do dono (`ct_plat_*`, checam `ct_eh_admin()`): estudios, criar_estudio, editar_estudio, add/del_pessoa, sugestoes, dar_acesso, isentar,
  cobranca, salvar_cobranca, liberar, liberados, desliberar.
- Só serviço (`ct_srv_*`, service_role): cakto_receber, cakto_aplicar, cakto_pendentes, cakto_segredo.
- O laço no fim do arquivo fecha todas as `ct_*` para anon (menos as 3 públicas) e libera para authenticated; `ct_srv_*` só service_role.

## Regras
- `security definer` sempre com `set search_path = public, extensions` (gen_random_bytes fica no schema extensions).
- Coluna nova tem que funcionar com os pedidos que já existem (preencher ou tratar o vazio). Pedidos e links antigos nunca podem quebrar.
- Nada do que é organização do estúdio (telefone, foto, nomes das linhas, notas) sai em `ct_pedido_publico`.
- Nunca coloque segredo em arquivo, commit ou mensagem. As chaves do Supabase e do Resend ficam no ambiente (o proxy injeta).
- Banco de verdade: leitura livre com `ferramentas/sql.py`. Mudança só com OK do CEO, sempre pelo motor `ferramentas/aplicar-banco.sh` (faz backup antes).
- Nunca junte num mesmo comando algo que você não foi autorizado a rodar (ex.: `ativar`): rode só o comando pedido.

## Integrações
- **Cakto**: produto "Montra 3D – Plano mensal" (id `026c6c42-bb99-40ea-827b-fa13a5cfbcfe`, checkout `https://pay.cakto.com.br/mrcmh5t`),
  a renomear para "Nexo – Plano mensal" quando o Pedro aprovar. Compra aprovada libera o e-mail (`ct_liberados` tipo compra) ou estende
  `acesso_ate`; reembolso/chargeback cortam. O checkout leva `?callback=<assinatura_token>` e `?email=&confirmEmail=`.
- **E-mail**: hoje o Supabase manda os e-mails de confirmação pelo servidor padrão (2 por hora, em inglês). Em preparo: Resend com o domínio
  `nexostud.com.br` (id `885247f1-4e0e-41c1-a40e-36128000bdd9`; falta o Pedro colocar as 4 entradas de DNS no Registro.br) + SMTP do Supabase +
  modelos em português em `supabase/emails/*.html` (1ª linha `<!-- assunto: ... -->`; capturas em `supabase/emails/capturas/`).
  Comando: `python3 ferramentas/nexo-email.py estado|verificar|ativar` (não pode se chamar email.py: esconde o módulo `email` do Python).
  `estado` mostra DNS + status no Resend (leitura); `verificar` pede nova verificação; `ativar` (só com OK do CEO e domínio "verified")
  cria chave de envio e grava SMTP + modelos no Supabase Auth, guardando antes os campos antigos em `~/nexo-backups/<data>_auth/`. A chave nunca é impressa.
  Atenção: os modelos valem também para o app Montra 3D (mesmo projeto Supabase): texto só de "conta Nexo".
- **Supabase Auth**: Redirect URLs já incluem nexostud.com.br e studioct3d.com.br. O site_url é do Montra 3D: não troque.

## Motores (use em vez de refazer na mão)
- `bash testes/preparar.sh` + `node testes/ponta-a-ponta.js`: testes completos (rode o preparar antes de cada rodada). No fim roda `testes/seguranca.js` (visitante não lê nada, estúdio A não mexe no B, lista exata de funções abertas a visitantes: função pública nova precisa entrar em `PUBLICAS_ANON` lá).
- `python3 ferramentas/sql.py "select ..."`: consulta o banco de verdade.
- `python3 ferramentas/nexo-auth.py estado|aplicar|desfazer`: endurece o Auth (guarda os valores antigos). `aplicar` só com OK do CEO.
- `python3 ferramentas/backup.py`: backup de todas as tabelas `ct_*` (descobertas sozinhas, inclui `ct_pedido_fotos`) em 2 lugares: JSON em `~/nexo-backups/<data-hora>/` (fora do Git; some com o container) e cópias `nexo_backup.<tabela>_<AAAAMMDD_HHMMSS>` dentro do Supabase (schema fechado para o site, só os 10 mais recentes por tabela). Imprime linhas original x cópia e as permissões. As cópias em nexo_backup contêm segredos (ex.: cakto_segredo): nunca abra o schema para o site.
- `bash ferramentas/aplicar-banco.sh`: backup + aplica `supabase/studioct.sql` no banco de verdade + confere as permissões de anon. Só com OK do CEO.
- `bash ferramentas/publicar.sh "mensagem"`: commit + push + espera o GitHub Pages publicar + confere o site no ar. Só com OK do CEO.
- `node ferramentas/conferir-site.js`: confere o site de verdade (página inicial, área de membros, links de cliente).

## Relatório ao CEO
O que mudou (arquivos, funções, colunas), como testou e o resultado (quantos OK), riscos, e o que o front-end precisa saber
(nomes de campos, formato do JSON, mensagens de erro).

## Pendências de segurança (propostas, ainda não feitas)
- **Limite de tentativas no link do cliente** (gravidade baixa): a chave curta tem 5 símbolos de 31 (~28,6 milhões de combinações; o atacante também precisa do apelido e do número do pedido, e só vê o andamento). Proposta: contador de tentativas falhas por apelido/IP (cabeçalho `x-forwarded-for`) em `ct_pedido_publico`, com bloqueio de 1 minuto; ou chave de 8 símbolos só nos pedidos novos.
- **Cota por estúdio** (decisão do Pedro): hoje um estúdio logado grava pedidos e fotos (até 900 mil caracteres cada) sem limite. Proposta: máximo de pedidos por estúdio e/ou de fotos, com mensagem clara no painel.
- **Captcha** no cadastro/login (precisa de conta externa e mudança no front).
- **Auth**: aplicado em 01/12/2026 (senha mínima 10 e 60 e-mails/hora; valores antigos: 8 e 100) com `ferramentas/nexo-auth.py`. **Pendente:** proteção contra senhas vazadas (HIBP), que o Supabase só libera no plano Pro (recusou com HTTP 402; valor antigo: desligado). Quando houver plano Pro, rode `python3 ferramentas/nexo-auth.py aplicar` de novo. `desfazer` volta aos valores guardados.
- `ct_pode_cadastrar` (visitante) e `ct_email_liberado` deixam descobrir se um e-mail é cliente/membro; o cadastro precisa disso. Se virar problema, limitar a taxa.
