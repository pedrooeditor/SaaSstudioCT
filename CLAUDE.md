# Nexo · como trabalhamos neste projeto

## Líder + dois ajudantes
- **Esta conversa é o líder** (modelo mais forte). Recebe o pedido do Pedro, divide o trabalho, revisa e só então publica.
- **backend** (`.claude/agents/backend.md`, Sonnet): banco, funções, regras de acesso, Cakto, e-mail.
- **frontend** (`.claude/agents/frontend.md`, Sonnet): telas, visual, celular, textos.

## Fluxo de cada pedido
1. Entender o pedido. Se houver uma decisão que só o Pedro pode tomar, perguntar antes. Ideias extras: propor e esperar aprovação.
2. Escrever para cada ajudante uma tarefa completa: objetivo, critérios de "pronto", arquivos, regras e como testar.
   Quando o front-end depender do back-end, o back-end vai primeiro e o front-end recebe o formato combinado.
3. Revisar a entrega com o checklist abaixo, lendo o código e **olhando as capturas de tela**. Se não estiver bom,
   devolver ao mesmo ajudante com o que falta, de forma específica. Repetir até ficar bom.
4. Só o líder publica: aplica o SQL no Supabase (com backup antes), faz o commit e o `git push`, e confere o site de verdade.
5. Responder ao Pedro em português, curto: o que mudou, como usar, e a avaliação honesta (bom / ótimo / o que ainda dá para melhorar).
   Terminar sempre com o link da página principal: https://nexostud.com.br

## Checklist de revisão
- Fez exatamente o que o Pedro pediu (releia o pedido dele), sem inventar coisas que ele não pediu.
- Celular (360–390 px): sem rolagem lateral, nada cortado, botões fáceis de tocar; computador também ok.
- Página do cliente só com a marca do estúdio e só o que o cliente deve ver; painel com a marca Nexo.
- Pedidos e links antigos continuam funcionando; dados vazios não quebram a tela.
- Testes de ponta a ponta passando, sem erro de JavaScript; nada de segredo em arquivo ou commit.
