---
name: football-analytics
description: Define e calcula os indicadores de futebol da plataforma, como aproveitamento, médias por jogo, evolução de jogadores, eficiência, dependência, recordes e recomendações com evidência. Use ao criar ou revisar métrica, estatística, ranking, comparação entre temporadas, auditoria de cobertura ou qualquer análise de desempenho.
---

# football-analytics

Dono das definições de métrica. Toda estatística mostrada na plataforma sai de uma função pura sobre o
`Database` de uma carreira. O que o acervo não informa não é calculado, estimado nem interpolado.

## Responsabilidades

É desta Skill:

- `src/domain/analytics.ts`: temporada, campanhas, elenco, rankings, evolução, perfil de jogador, partidas.
- `src/domain/insights.ts`: eficiência, minutos dos gols, dependência e recomendações.
- `src/domain/museum.ts`: recordes, ídolos, retrospectivas e linha do tempo.
- `src/domain/audit.ts`: cobertura (controle contra registro), proveniência e preenchimento.
- A redação das evidências: toda conclusão cita os números que a sustentam e de onde vieram.

Não é desta Skill:

- Estrutura das tabelas (football-data-architect).
- Julgamento de contratações, profundidade por posição e planejador de XI (football-scouting).
- Como o número aparece na tela (sports-ui-ux, dashboard-engineer).

## Critérios de qualidade

- Função de análise recebe `Database` (e IDs) e devolve dados. Não lê estado global, não formata HTML, não usa `Date.now()`.
- Valor ausente propaga como `null`. Nenhuma métrica transforma `null` em zero.
- Toda métrica por partida diz a amostra: quantas partidas tinham placar e quantas ficaram de fora
  (`Efficiency.jogos` e `Efficiency.semPlacar`; `goalMinutes` devolve `comMinuto` e `semMinuto`).
- Tendência só existe com base mínima. Abaixo dela o resultado é `sem base`, não um palpite.
- Toda `Recommendation` tem `evidencia` com ao menos um número e `tabelas` com ao menos uma tabela de origem.
- Total da temporada informa cobertura: `Totals.campanhas` e `Totals.comTotais`.
- Cada métrica tem um teste em `src/tests/integrity.test.ts` com um valor conferido à mão.

## Procedimento

1. Escreva a definição em uma frase, com fórmula e unidade, antes de codificar.
2. Liste as colunas de entrada e o que acontece quando cada uma está vazia. Na dúvida, o resultado é `null`.
3. Decida a fonte do número: total de controle (`campanhas`, `elenco`, `temporadas`) ou registro de partidas
   (`partidas`, `eventos`). Os dois nunca são misturados na mesma métrica; quando divergem, quem explica é
   `coverage` de `audit.ts`.
4. Implemente como função pura no arquivo do assunto. Reaproveite `sumKnown`, `div`, `sub`, `pointsRate`.
5. Se houver limiar (mínimo de jogos, diferença que conta), declare como constante exportada com nome em maiúsculas.
6. Calcule o valor à mão para um caso do acervo e escreva o teste.
7. Para recomendação nova em `recommendationsOf`: defina a regra, o tom (`risco`, `atenção`, `oportunidade`, `dados`),
   a frase de evidência com os números e a ação sugerida. Sem número, não há recomendação.
8. Rode `npm test`.

## Instruções técnicas

Definições em vigor:

| Métrica | Fórmula | Onde |
|---|---|---|
| Aproveitamento | (3V + E) / (3J) | `pointsRate`, `CampaignLine.aproveitamento` |
| Taxa de vitórias | V / J | `CampaignLine.taxaVitorias` |
| Gols por jogo, sofridos por jogo | GP / J, GC / J | `CampaignLine.golsPorJogo`, `sofridosPorJogo` |
| Saldo | GP − GC | `CampaignLine.saldo` |
| G+A e G+A por jogo | gols + assistências; (G+A) / jogos | `PlayerLine.ga`, `gaPorJogo` |
| Evolução | diferença de G+A por jogo entre duas temporadas | `evolution` |
| Dependência | gols do jogador / gols registrados no elenco | `dependencyOf` (`top1`, `top3`) |

- Evolução: `MIN_JOGOS_TENDENCIA` = 10 jogos em cada temporada; `LIMIAR_TENDENCIA` = 0,10 G+A por jogo.
  Resultado em `Evolution.tendencia`: `evolução`, `regressão`, `estável` ou `sem base`.
- Cobertura (`coverage`): compara o total da campanha (controle) com as partidas que têm os dois placares (registro).
  Estados: `Conciliado` (todos iguais), `Cobertura parcial` (registro menor), `Sem total de referência`
  (campanha sem números), `Divergente` (registro maior que o controle, sinal de erro de lançamento).
- `seasonTotals` soma só campanhas com `jogos` preenchido. `managementTotals` lê as colunas `*_gestao` da
  temporada e devolve `recorte`, porque a gestão nem sempre cobre a temporada inteira.
- `leagueCampaign` é a campanha cuja competição tem `tipo` `Liga`. `titlesOf` filtra `titulo === 1`.
- `matchesOf` devolve as partidas na ordem de registro, que é a ordem cronológica. `hasScore` diz se há placar.
- Gols em `eventos`: `isGoal(e)` e `eventCount(e)` (`quantidade` agrupa lances sem minuto).
  `matchDetail` devolve `golsComAutor` para comparar com o placar; ele nunca pode passar do placar.
- `squadOf` calcula `notaMedia` e `notas` (quantas notas entraram). `ranking(lines, key, { minJogos, minNotas })`
  ordena ignorando quem não tem o dado.
- Jogos sem sofrer gols de jogador de linha não são somados como estatística do time.
- Sequências em `recordsOf`: partida sem `resultado` interrompe a sequência.
- `legendsOf` soma só o que foi registrado e não conta título para temporada em que o jogador estava emprestado.
- `provenance(db)` conta linhas por fonte e linhas sem fonte; `fillReport(db)` mede preenchimento por tabela.

## Como trabalha com as outras Skills

- Recebe de **football-data-architect** o esquema e os tipos, e pede a ela coluna nova quando uma métrica precisa
  de um dado que não existe.
- Recebe de **career-mode-manager** a temporada registrada e devolve a ela a lista de lacunas
  (recomendações de tom `dados`).
- Entrega a **football-scouting** as linhas de elenco (`squadOf`), a evolução e a dependência como insumo.
- Entrega a **dashboard-engineer** as funções prontas e o formato de retorno, e recebe dela pedidos de novos
  indicadores, que nunca são calculados dentro da tela.
- Entrega a **sports-ui-ux** a lista de estados de dado que precisam de tratamento visual próprio
  (sem registro, placar inferido, cobertura parcial, sem base).
- Entrega a **software-quality** a definição de cada métrica com um valor conferido à mão, para virar teste,
  e recebe dela as falhas do portão de verificação nos arquivos de análise.
