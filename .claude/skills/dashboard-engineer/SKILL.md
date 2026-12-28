---
name: dashboard-engineer
description: Constrói as telas, os componentes e os gráficos interativos da plataforma em React, TypeScript e Tailwind, ligando a interface às funções de domínio. Use ao criar ou alterar página, painel, dashboard, componente, gráfico, formulário, navegação, rota ou estado da aplicação.
---

# dashboard-engineer

Dono da camada `src/ui`. As telas mostram o que o domínio calcula; nenhuma estatística nasce dentro de um componente.

## Responsabilidades

É desta Skill:

- As páginas em `src/ui/pages/`: `Careers.tsx`, `Dashboard.tsx`, `Squad.tsx`, `Competitions.tsx`, `Matches.tsx`,
  `Market.tsx`, `Intelligence.tsx`, `Museum.tsx`, `DataCenter.tsx`.
- Os componentes em `src/ui/components/`: `ui.tsx` (primitivos), `charts.tsx` (gráficos em SVG),
  `RecordForm.tsx` (formulário gerado pelo esquema), `ImportFlow.tsx` (importação em duas etapas),
  `Pitch.tsx` (campo com a escalação), `confirm.tsx` (confirmação sem `window.confirm`).
- A moldura e as rotas em `src/ui/App.tsx`.
- O uso do estado em `src/data/store.ts` pelas telas.

Não é desta Skill:

- Fórmulas e regras de negócio (football-analytics, football-scouting).
- Paleta, tipografia e redação (sports-ui-ux define, esta Skill aplica).
- Leitura e escrita de arquivos (data-import-export fornece as funções).

## Critérios de qualidade

- Nenhum arquivo em `src/ui` soma, divide ou filtra para produzir uma estatística. A tela chama uma função de
  `src/domain` e formata o retorno.
- Nenhum nome de clube, competição ou jogador como literal. Tudo vem da carreira e da temporada selecionadas.
- Valor `null` é desenhado como "sem registro", nunca como 0 ou barra vazia.
- Todo gráfico: um eixo y só, legenda quando há duas ou mais séries, tooltip ao passar o mouse e ao focar
  pelo teclado, rótulos diretos nos pontos que importam e uma tabela equivalente acessível.
- Todo formulário de registro é gerado a partir de `TABLES`; não existe formulário escrito à mão por tabela.
- Funciona com a carreira de teste, com o acervo real e com uma carreira vazia, sem erro no console.
- `npm run typecheck` sem erros; nenhum `any` novo.

## Procedimento

1. Confirme com football-analytics (ou football-scouting) qual função entrega o dado. Se não existir, peça a
   função; não calcule na tela.
2. Pegue com sports-ui-ux os tokens e os estados do dado (com valor, sem registro, parcial, vazio).
3. Leia carreira e temporada ativas do store. Derive os dados com `useMemo` sobre `career.db` e o ID da temporada.
4. Monte a tela com os primitivos de `ui.tsx`. Componente novo só quando o padrão se repete em duas telas.
5. Gráfico: escolha a forma pelo trabalho do dado (evolução no tempo, comparação, parte do todo). Use os
   componentes de `charts.tsx`; se faltar um tipo, acrescente lá.
6. Trate a tela vazia com um convite à ação e um caminho até ela.
7. Registre a rota em `App.tsx` se a tela for nova.
8. Verifique em 1360 px e 390 px, por teclado, com as três carreiras do critério de qualidade.
9. Entregue a software-quality para o portão de verificação.

## Instruções técnicas

- Pilha: React 19, TypeScript, Vite, Tailwind v4 (`@tailwindcss/vite`), zustand com `persist`. Sem biblioteca de gráficos.
- Rotas por hash, resolvidas em `App.tsx`: `#carreiras`, `#painel`, `#elenco`, `#elenco/<jogador_id>`, `#competicoes`,
  `#partidas`, `#partidas/<partida_id>`, `#mercado`, `#inteligencia`, `#museu`, `#dados`.
- Funções de domínio por tela:
  - Painel: `seasonTotals`, `managementTotals`, `campaignsOf`, `leagueProgress`, `formOf`, `titlesOf`, `ranking`.
  - Elenco: `squadOf`, `ranking`, `evolution`, `playerProfile`.
  - Competições: `campaignsOf`, `standingsOf`, `tiesOf`, `leaderboardsOf`.
  - Partidas: `matchesOf`, `matchDetail`.
  - Mercado: `dealsOf`, `balanceOf`, `balances`, `signingReviews`, `squadTurnover`.
  - Inteligência: `efficiencyOf`, `goalMinutes`, `dependencyOf`, `depthOf`, `recommendationsOf`, `plannerSeason`.
  - Museu: `recordsOf`, `legendsOf`, `retrospectiveOf`, `timelineOf`.
  - Central de dados: `checkDb`, `coverage`, `provenance`, `fillReport`, `planImport`.
- Formulários: `RecordForm` percorre `TABLES[tabela].columns`. `enum` vira seleção com `options`; coluna com
  `ref` vira seleção com as linhas da tabela referenciada; `suggest` vira lista de sugestões; `help` vira texto
  de apoio. Antes de gravar, passe por `coerceRow` e mostre `errors` ao lado de cada campo. Campo deixado em
  branco grava `null`.
- Gráficos em SVG com `viewBox` e largura fluida. Área de acerto maior que a marca. Série principal em
  `var(--accent)`. Rótulos em cor de texto, nunca na cor da série.
- Planejador de XI: `plannerSeason(db, tid)` só devolve `season` com `MIN_PLANNER` jogadores com overall, idade
  e posição. Sem isso, mostre quantos faltam (`usados`, `faltando`) em vez de um campo vazio.
- O app também roda como artefato do Claude, em sandbox: `window.confirm` e `alert` não funcionam (use
  `confirm.tsx`); download passa por `saveFile` de `src/data/platform.ts`; recursos são referenciados por
  caminho relativo (`base: './'` em `vite.config.ts`); não há `fetch` para domínios externos.
- Texto vindo dos dados é sempre renderizado como texto, nunca com `dangerouslySetInnerHTML`.

## Como trabalha com as outras Skills

- Recebe de **sports-ui-ux** os tokens, as regras de cada padrão e os estados de cada dado, e entrega a ela as
  telas implementadas para revisão.
- Recebe de **football-analytics** as funções prontas e o formato de retorno, e entrega a ela pedidos de novos
  indicadores.
- Recebe de **football-scouting** as saídas do planejador e da avaliação de contratações para as telas de
  elenco, mercado e inteligência.
- Recebe de **football-data-architect** os metadados do esquema que geram os formulários.
- Recebe de **career-mode-manager** os fluxos de criar carreira e abrir ou encerrar temporada.
- Recebe de **data-import-export** o plano de importação (`ImportPlan`), os leitores e os exportadores usados
  na Central de dados.
- Entrega a **software-quality** as telas prontas para o portão de verificação e recebe dela as falhas em `src/ui`.
