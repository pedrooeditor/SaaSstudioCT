# Nexo · como trabalhamos neste projeto

Nexo é uma ferramenta de acompanhamento de pedidos para estúdios de impressão 3D (site estático no GitHub Pages em
https://nexostud.com.br + Supabase). O dono é o Pedro (StudioCT 3D). Fale com ele em português, de forma simples.

## Quem faz o quê
- **CEO** (a conversa principal, modelo mais forte): recebe o pedido do Pedro, pensa, divide, delega, **revisa** e publica.
  O CEO não executa o trabalho pesado: escreve as tarefas, confere o resultado e devolve até ficar bom.
- **Back-end e infraestrutura** (conversa filha, Sonnet): banco, funções, regras de acesso, Cakto, e-mail, segurança. Regras em `.claude/agents/backend.md`.
- **Front-end** (conversa filha, Sonnet): telas, visual, celular, textos. Regras em `.claude/agents/frontend.md`.

## Fluxo de cada pedido
1. Entender o pedido. Decisão que só o Pedro pode tomar: perguntar antes. Ideias extras: propor e esperar aprovação.
2. Escrever para cada filha uma tarefa completa: objetivo, o que o Pedro disse (com as palavras dele), critérios de "pronto",
   arquivos, regras e como testar. Se o front depende do back, o back vai primeiro e o front recebe o formato combinado.
3. Revisar a entrega com o checklist abaixo: ler o diff, rodar os testes e **olhar as capturas de tela**. Não ficou bom:
   devolver à mesma filha dizendo exatamente o que corrigir. Repetir até ficar bom.
4. Publicar só depois de aprovado: SQL no banco de verdade com backup antes (`ferramentas/sql.py`), commit e `git push` na `main`,
   e conferir o site de verdade. A filha pode publicar quando o CEO mandar ("aprovado, pode publicar").
5. Responder ao Pedro: o que mudou, como usar e a avaliação honesta (bom / ótimo / o que dá para melhorar).
   Terminar sempre com o link da página principal: https://nexostud.com.br

## Manuais e motores
- Manuais por área (o que as filhas leem primeiro): `.claude/conhecimento/backend.md` e `.claude/conhecimento/frontend.md`.
  Quando algo novo for aprendido ou mudar no projeto, o CEO atualiza o manual da área (é assim que as filhas "aprendem").
- Motores em `ferramentas/`: `sql.py` (consulta), `backup.py`, `aplicar-banco.sh` (backup + aplica o SQL + confere permissões),
  `publicar.sh` (commit + push + espera + confere), `conferir-site.js` (site de verdade), `capturas.js` (capturas do site de teste).

## Testes
`bash testes/preparar.sh` e depois `node testes/ponta-a-ponta.js` (detalhes em `testes/LEIAME.md`). Tudo tem que dar OK.
Banco de verdade: `python3 ferramentas/sql.py "select ..."` (leitura livre; mudança só com OK do CEO e backup).

## Checklist de revisão
- Fez exatamente o que o Pedro pediu (releia o pedido), sem inventar o que ele não pediu.
- Celular (360–390 px): sem rolagem lateral, nada cortado, botões fáceis de tocar; computador também ok.
- Página do cliente só com a marca do estúdio e só o que o cliente deve ver (sem cores/nomes/foto de organização); painel com a marca Nexo.
- Pedidos e links antigos continuam funcionando; dados vazios não quebram a tela; mudanças no banco funcionam com os dados que já existem.
- Testes passando, sem erro de JavaScript; nada de segredo em arquivo, commit ou mensagem.
