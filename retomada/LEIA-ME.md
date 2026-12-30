# Retomada: modo zumbi

Pasta temporária. Apague antes do merge.

**O estado atual está em `ESTADO.md`. O que segue é o registro do primeiro dia e já ficou para trás.**

**Pedido (palavras do dono):** "modo zumbi, (processo zumbi) task manager force. objetivo de sobreviver e reiniciar o sistema, mapa com sistema de dutos e alarmes falando que o cachorro que come branch está solto. Tsunami de zumbis é o nome do outro time." Companions: Codex Astra e agy Neon. Trabalhar nesta worktree.

## Onde parou (2026-12-29)

Nenhum código do modo foi escrito. A branch saiu da `main` em `ee3a00bf`; `npm ci` já rodou aqui.

- `proposta-codex-astra.md`: desenho completo do Codex (`gpt-6.3-astra`), só leitura. Ainda não conferi as linhas citadas nem as medidas de navegação dele.
- agy Neon (`gemini-4-neon-xhigh`): foi parado sem entregar nada. Falta rodar de novo com `brief.md`.
- Testes antes de mudar qualquer coisa: `shared` e `client` passam; `server` e `tools`, 101 de 102 arquivos passam. Falta medir `tools/test/session.test.ts`.

## O que já sei do código

- A grade de navegação exige 72 unidades livres, então duto para bot precisa de altura de pessoa em pé. `MapBuilder.duct()` não é sólido: os dutos do mapa têm de ser feitos com paredes sólidas.
- Os nomes dos times são sorteados entre os nove reinos (`shared/src/realms.ts`). Este modo precisa de nomes fixos: Task Manager Force e Tsunami de zumbis.
- `balanceTeams`, `pickTeam`, `spawn`, `fillBots` e `updateElimination` em `server/src/game.ts` supõem times iguais.
- O navegador já tem voz sintetizada (`client/src/game/speech.ts`), então o alarme não precisa de áudio gravado.

## Direção, ainda não fechada

Sobreviventes com uma vida por rodada, zumbis renascem, sem infecção. Aguentar um tempo, depois segurar a tecla de usar no terminal para reiniciar. Minha ideia inicial e a do Codex concordam nisso. Os números dele (45 s + 30 s, 180 de vida, 60% de zumbis) são palpites não testados.

## Próximos passos

1. Rodar o agy com `brief.md`, sem `--mode plan` (nesse modo ele só devolve um plano).
2. Comparar as propostas, conferir as citações e fechar o desenho.
3. Implementar em etapas: regras puras, servidor, mapa, bots, cliente, MCP, documentação e `FORK_CHANGES.md`. Um commit por etapa.

## Rodar os testes

`retomada/par-test.sh "$PWD" /tmp/testes 5 server/test/*.test.ts tools/test/*.test.ts` roda cada arquivo em separado e lista as falhas. Os mais lentos são `lift-spawn` (94 s) e `pilot` (88 s), medidos com a máquina carregada. Com 10 processos a memória chegou perto do limite (15 GB); prefira 5.
