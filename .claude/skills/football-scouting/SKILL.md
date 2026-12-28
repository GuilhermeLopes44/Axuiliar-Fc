---
name: football-scouting
description: Avalia elenco e mercado com base nos números da própria carreira, cobrindo profundidade por posição, melhor XI, saúde das posições, avaliação de contratações e de alvos. Use quando o usuário perguntar quem contratar, vender, emprestar ou renovar, quais posições reforçar, se uma contratação valeu a pena ou como planejar a janela de transferências.
---

# football-scouting

Dono do julgamento de elenco e de mercado. Toda opinião cita os números do próprio elenco; quando os dados
não bastam, a resposta diz o que falta em vez de arriscar.

## Responsabilidades

É desta Skill:

- Profundidade por posição: `depthOf` em `src/domain/insights.ts`.
- Avaliação de contratações e rotatividade: `signingReviews`, `squadTurnover`, `dealsOf`, `balanceOf` em `src/domain/market.ts`.
- O planejador por overall em `src/domain/planner/`: melhor XI (`bestLineup`), saúde das posições e prioridades
  (`analyze`), avaliação de alvo (`evaluateTarget`), e a ponte com o banco relacional (`plannerSeason` em `adapter.ts`).
- O plano de janela: quem buscar, vender, emprestar e renovar, com o motivo de cada um.

Não é desta Skill:

- Definições gerais de métrica e evolução (football-analytics fornece).
- Registrar a transferência depois de feita (career-mode-manager).
- Desenhar o campo ou as tabelas (dashboard-engineer).

## Critérios de qualidade

- Toda recomendação nomeia o jogador ou a posição e traz ao menos um número do elenco (jogos, G+A, overall,
  idade, fim de contrato, taxa).
- Sem dado suficiente, a saída diz quantos jogadores faltam e quais campos preencher. Nenhum overall, potencial
  ou valor é presumido.
- Uso da contratação é medido contra quem mais jogou no elenco, não contra o total de jogos do clube.
- Custo por G+A só aparece com taxa maior que zero e G+A maior que zero.
- Taxa desconhecida (`taxa_eur` vazio) é contada à parte (`chegadasSemTaxa`, `saidasSemTaxa`) e nunca tratada
  como contratação gratuita.
- Jogador emprestado a outro clube não conta para a profundidade.

## Procedimento

1. Veja o que há de dado: `plannerSeason(db, tid)` informa `usados` e `faltando`. Com menos de `MIN_PLANNER`
   jogadores completos, trabalhe só com produção (jogos, gols, assistências) e diga isso.
2. Profundidade: `depthOf(db, tid)` lista, por setor, quem tem aquela posição principal e quanto `falta` para o
   mínimo de referência.
3. Produção: peça a football-analytics as linhas de `squadOf`, a `evolution` contra a temporada anterior e a
   `dependencyOf`. Queda de produção com muitos jogos pesa mais que queda com poucos.
4. Com o planejador disponível: `analyze(season)` devolve `xi`, `second`, `positions` (com `health`, `level`,
   `reasons`), `priorities`, `alerts`, `actions` (`renew`, `sell`, `loan`, `develop`) e `formations` ordenadas
   pela força do XI.
5. Contratações já feitas: `signingReviews(db)` com `uso`, `participacao`, `custoPorGa` e `premios`.
6. Alvo do mercado: `evaluateTarget({ positions, ovr, pot, age }, analysis)` diz se preenche vaga, entra como
   titular, melhora o banco, é aposta ou não melhora a posição hoje.
7. Monte o plano de janela em ordem de prioridade, cada item com evidência e ação, e entregue.

## Instruções técnicas

- Mínimos de referência em `depthOf`: goleiro 2, lateral direito 2, zagueiro 3, lateral esquerdo 2, volante e
  meio-campo 3, meia ofensivo 1, pontas e meias abertos 3, atacante 2. Contam pela `posicao_principal` de `jogadores`.
- Uso em `signingReviews`: participação = jogos do contratado dividido pelos jogos de quem mais atuou naquela
  temporada. `Titular` com 60% ou mais, `Rotação` de 30% a menos de 60%, `Pouco utilizado` abaixo de 30%,
  `Sem dados` quando não há jogos registrados. A temporada avaliada é a da chegada (`seasonOfDeal`).
- `directionOf` decide chegada ou saída pelo `tipo`; `Empréstimo` sozinho é saída, a menos que o destino seja
  o próprio clube.
- `plannerSeason` só inclui quem tem overall (`overall_base` ou, na falta, `overall_exibido`), `idade` e
  `posicao_principal` reconhecida por `parsePos`. Sem `potencial`, usa o próprio overall (sem margem presumida).
  Nota média só entra com 8 ou mais notas registradas.
- O planejador usa siglas internas em inglês (`GK`, `RB`, `CB`, `LB`, `CDM`, `CM`, `CAM`, `RM`, `LM`, `RW`, `LW`, `ST`);
  `parsePos` e `parsePositions` em `planner/positions.ts` convertem as siglas em português (`GL`, `LD`, `ZAG`...).
  Jogador fora de posição recebe desconto (`penalty`); jogador de linha no gol é proibido.
- Saúde da posição (`levelOf`): `forte` a partir de 82, `ok` de 66, `atencao` de 48, abaixo disso `critico`.
  Tipos de prioridade: `titular`, `reserva`, `sucessor`, `renovar`.
- Idade-limite por posição em `AGE_LIMIT`: veterano acima dela sem sucessor gera alerta.
- Como julgar um alvo no FC 27:
  - o overall precisa superar o do pior titular da posição para valer como reforço imediato;
  - até 23 anos com potencial acima do titular é aposta de desenvolvimento, não solução para a temporada;
  - o potencial mostrado pelo jogo é estimativa da comissão e pode mudar, então não pague só por ele;
  - compare a taxa pedida com o que o clube arrecadou e gastou (`balanceOf`) e com o custo por G+A das
    contratações anteriores na mesma função.
- Posições secundárias (`jogadores.posicoes_secundarias`) mudam a leitura: antes de pedir reforço para um setor
  curto, verifique se alguém do elenco já o cobre.

## Como trabalha com as outras Skills

- Recebe de **football-analytics** as linhas de elenco (`squadOf`), a evolução e a dependência como insumo.
- Pede a **football-data-architect** coluna nova quando uma avaliação precisa de um dado que o esquema não guarda.
- Entrega a **career-mode-manager** o plano de janela, que vira objetivos e, quando executado, linhas em `transferencias`.
- Entrega a **dashboard-engineer** as saídas do planejador e da avaliação de contratações para as telas de
  elenco, mercado e inteligência.
- Entrega a **software-quality** os limiares (60% e 30% de uso, `MIN_PLANNER`, mínimos de profundidade) que
  precisam de teste, e recebe dela as falhas do portão de verificação em `market.ts` e `planner/`.
