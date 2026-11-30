# Testes do Nexo

1. `bash testes/preparar.sh` — sobe um PostgreSQL local com o schema (`supabase/studioct.sql`), um servidor que imita o Supabase
   (login, RPCs e as regras de acesso de verdade) e o site como no GitHub Pages. Recria o banco do zero a cada vez.
2. `node testes/ponta-a-ponta.js` — percorre o sistema no navegador (Playwright): painel, página do cliente, página inicial,
   assinatura (Cakto), análise, subpedidos, cores/tamanhos/nomes... Cada linha "OK" é uma verificação; qualquer "FALHA" precisa ser resolvida.
3. Capturas de tela ficam em `testes/saida/` (não vão para o Git). **Olhe as capturas** antes de dar uma tarefa como pronta.

Ao mudar o comportamento de alguma tela, atualize ou acrescente verificações em `ponta-a-ponta.js`.
O teste precisa rodar **do começo ao fim**: depois de `preparar.sh`, um único `node testes/ponta-a-ponta.js`.
