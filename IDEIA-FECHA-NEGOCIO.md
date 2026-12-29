# Rascunho: modo "Fecha Negócio"

> **Arquivo temporário.** É só uma ideia, ainda não aprovada como design final. Apague este arquivo depois de implementar o modo e antes do merge. Em seguida, faça o vídeo do changelog (última seção).

## A ideia

O modo assassination do CS 1.6 (`as_`) com a cara da Calindra. O VIP é **o cliente**, a caminho de assinar o contrato. Um time o escolta até a sala de assinatura; o outro tenta fazer o negócio cair. Completa o trio clássico com o debug defusion (bomba) e a hora de almoçar (reféns). A diferença para a hora de almoçar é que o escoltado é um jogador e pode morrer.

## Regras propostas

- **VIP:** um jogador da escolta, em rodízio a cada rodada. Bot só vira VIP se não houver pessoa no time.
- **Kit do VIP:** terno e maleta, pistola e martelo, 200 de colete. Não compra, não pega airdrop nem arma do chão.
- **Entrada:** o VIP começa a pé, na base da escolta. Os outros caem de paraquedas, como hoje. Se o VIP também caísse, pousaria em cima da saída.
- **Saída:** a "sala de assinatura", sorteada a cada rodada entre os pontos de entrega do mapa, longe da base da escolta. Os dois times sabem onde fica. Só a escolta vê o VIP através das paredes.
- **Pouso bloqueado perto da saída (decidido):** ninguém pousa de paraquedas numa área em volta da sala de assinatura, nos dois times. Quem quiser defender ou limpar a saída chega a pé. O raio é valor de ajuste.
- **Rodada:** 90 s, uma vida para cada um. Quem morre assiste até a próxima.
- **Partida:** os lados trocam a cada rodada. Vence quem ganhar 4 rodadas primeiro.

| Fim da rodada | Quem vence | Banner |
| --- | --- | --- |
| O VIP chega à saída | Escolta | CONTRATO ASSINADO |
| Todos os rivais caem | Escolta | a definir |
| O VIP morre | Rivais | PERDEMOS O CLIENTE |
| O tempo acaba | Rivais | O CLIENTE DESISTIU |
| O VIP desconecta | Ninguém, rodada anulada | a definir |

Números são valores de ajuste: 90 s, 4 rodadas, 200 de colete.

## A decidir antes de codar

1. O ZupoCoin entra neste modo? A proposta é que sim, menos para o VIP. É preciso ver como a compra se comporta com uma vida por rodada.
2. Quem entra no meio da rodada: usar a janela de 30 s do LMS e da Gincana, ou esperar a próxima?
3. O que fazer com um VIP parado (AFK)?
4. O que acontece se os dois lados cumprirem a condição no mesmo tick (por exemplo, o VIP chega e morre)?

## O que fazer

Leia antes `AGENTS.md`, `docs/game-modes.md`, `docs/protocol.md` e `docs/bots-and-mcp.md`. Feche as decisões acima, escreva o design e só então implemente, com um commit por etapa.

1. **Regras puras** em `shared/src/`, num arquivo novo no molde de `lunch.ts` (`stepLunch`): escolha do VIP, sorteio da saída, fim da rodada. Números em `constants.ts`. Testes em `shared/test/`.
2. **Tabela de modos** em `shared/src/protocol.ts`: `GameMode`, `GAME_MODES`, `MODE_LABEL`, `MODE_RULES`, evento e estado da rodada. Subir `PROTOCOL_VERSION` (62 quando isto foi escrito) e registrar em `docs/protocol.md`.
3. **Servidor** em `server/src/game.ts`. Referências: `startLunchRound` e `updateLunch` (rodada com lados), `updateElimination`, `roundEntry` e `spawnOnEntry` (uma vida por rodada), `spawn` (entrada a pé do VIP). `isEliminationMode` cobre só LMS e Gincana: revise cada uso antes de incluir o modo novo.
4. **Saída:** reaproveitar `MapDef.deliveries`, que Forja, Escritório e os Shoppings já têm. Conferir a distância até a base em todos os mapas e se o caminho a pé existe. Bloquear o pouso em volta dela: o sorteio do ponto de queda evita a área e a queda livre não deixa entrar nela. Como o cliente prevê a queda, a regra fica em `shared/` e vale igual nos dois lados. Mostrar a área a quem está caindo e testar o limite, inclusive nos andares do Shopping.
5. **Cliente:** texto em `mode-brief.ts`, chip de papel (VIP, escolta, rival), marcador da saída (ver `DeliveryTargetView`), banners, terno e maleta. O VIP precisa ser reconhecível em todos os níveis gráficos; nada pesado no `desempenho`.
6. **Espectador:** a câmera e o esmaecido de quem caiu (`fallen.ts`) hoje valem para LMS e Gincana.
7. **Bots** (`server/src/bot.ts`, `tools/`): escoltar, caçar e jogar de VIP.
8. **MCP:** papel, VIP e saída no `get_state`, `hunt` seguindo o objetivo, `docs/play-with-ai.md` e as duas cópias da skill `play-calindra-strike`. O VIP só aparece para quem poderia vê-lo no jogo.
9. **Debug:** cena do modo no explorador (`client/src/debug/scenario-mode.ts`).
10. **Documentação:** `docs/features.md`, `docs/game-modes.md`, `FORK_CHANGES.md`, `.env.example` e `docs/hosting.md`. Atualizar a contagem mapa x modo em `server/test/config.test.ts`.

Pronto quando `node --run test` e `node --run typecheck` passarem, uma partida com bots terminar pelos quatro resultados que dão vitória, e a desconexão do VIP anular a rodada.

## Depois de implementar

1. Apagar este arquivo.
2. Fazer o vídeo do changelog seguindo `tools/video/AGENTS.md` e `tools/video/PREFERENCES.md`, a partir da entrada em `FORK_CHANGES.md`. Cenas sugeridas: o VIP saindo da base com a escolta, uma emboscada, "CONTRATO ASSINADO" e "PERDEMOS O CLIENTE".
