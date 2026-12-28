# Auxiliar FC

Plataforma para acompanhar, gerenciar e analisar modos carreira do EA SPORTS FC: várias carreiras, cada uma
com seus clubes, treinadores e temporadas. Roda inteira no navegador, sem servidor.

O acervo **The Red Archive** (Manchester United, 2026/27 e 2027/28) acompanha a plataforma como um arquivo de
dados em `public/careers/`. Nenhum clube está fixado no código: o Manchester United é só mais uma carreira.

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 70 testes de integridade, importação e planejador
npm run build      # typecheck + pacote em dist/
```

## Módulos

| Rota | Módulo | O que faz |
|---|---|---|
| `#carreiras` | Central de carreiras | Criar, abrir, editar e excluir carreiras; abrir temporada (com troca de clube ou treinador e cópia do elenco); objetivos e títulos |
| `#painel` | Painel executivo | Indicadores da temporada, V/E/D, aproveitamento, campanha por competição, evolução na liga, comparação com a temporada anterior, destaques |
| `#elenco` | Central do elenco | Elenco com overall e potencial, rankings, evolução entre temporadas, lesões; perfil em `#elenco/<jogador_id>` |
| `#competicoes` | Competições | Campanhas, classificação, confrontos eliminatórios, artilharia e assistências, histórico de títulos |
| `#partidas` | Central de partidas | Lista com filtros; partida em `#partidas/<partida_id>` com lances, escalação, notas e estatísticas |
| `#mercado` | Mercado | Compras, vendas e empréstimos, histórico financeiro, avaliação das contratações, evolução do elenco |
| `#inteligencia` | Inteligência esportiva | Recomendações por regra, comparação de jogadores, eficiência, dependência, planejador do onze, analista de IA |
| `#museu` | Museu e história | Troféus, recordes, jogadores históricos, retrospectivas, linha do tempo |
| `#dados` | Central de dados | Importar, exportar, navegar e editar as tabelas, validação, auditoria, backup e restauração |

## Arquitetura

Três camadas, com dependência em um só sentido: `ui → data → domain`.

```
src/
  domain/      regras puras, sem React e sem navegador
    schema.ts        as 22 tabelas: colunas, tipos, chaves, referências
    model.ts         tipos das linhas, Career, Database
    integrity.ts     conversão de tipos e verificação do banco
    analytics.ts     indicadores, rankings, evolução, perfil de jogador, partidas
    market.ts        negócios, balanço, avaliação de contratações
    insights.ts      eficiência, dependência, profundidade, recomendações
    museum.ts        recordes, jogadores históricos, retrospectivas, linha do tempo
    audit.ts         conciliação campanha × partidas, fontes, preenchimento
    importPlan.ts    plano de importação (novos, alterados, idênticos, recusados)
    career.ts        criar carreira, abrir temporada, sugerir IDs, dependentes
    brief.ts         resumo em texto de uma temporada (contexto da IA)
    demo.ts          carreira fictícia de teste
    planner/         melhor onze e saúde das posições
  data/        persistência e arquivos
    store.ts         estado (zustand + localStorage), pontos de restauração
    readers.ts       leitura de CSV, JSON, XLSX, SQLite e ZIP
    exporters.ts     JSON, CSV em ZIP, XLSX, SQLite, script SQL, backup
    package.ts       abrir pacotes e backups
    cloud.ts         sincronização quando aberto como artefato no Claude
    ai.ts            analista de IA (Claude da própria conta do usuário)
  ui/          React
    App.tsx, hooks.ts, theme.ts
    components/      ui, charts, RecordForm, ImportFlow, Pitch, confirm
    pages/           uma por módulo
  tests/       integridade e importação, com o acervo como oráculo
```

As páginas não calculam estatística: chamam funções do domínio. O domínio não conhece React, `localStorage`
nem arquivos.

## Modelo de dados

Cada carreira tem seu próprio banco relacional de 22 tabelas, com nomes em português e chaves legíveis
(`2027-28_PL_26`, `bruno_fernandes`, `EV0001`).

- **Carreira:** `clubes`, `treinadores`, `temporadas`, `objetivos`
- **Competições:** `competicoes`, `campanhas`, `confrontos`, `classificacao`, `boletins`, `rankings`
- **Elenco:** `jogadores`, `elenco`, `estatisticas_competicao`, `lesoes`
- **Partidas:** `partidas`, `escalacoes`, `eventos`, `notas`, `metricas_partida`
- **Mercado:** `transferencias`
- **Acervo:** `fontes`, `premios`

Regras que valem em todo o código:

1. **Vazio não é zero.** Dado não registrado é `null`, aparece como "sem registro" e fica fora das somas.
   Zero só existe quando foi observado.
2. **Todo fato tem fonte.** `fonte_id` aponta para `fontes`. Placar tem `qualidade_placar`
   (Registrado, Inferido, Sem placar); prêmio tem `natureza` (ranking do jogo, relato, editorial).
3. **Save real e teste não se misturam.** `Career.origem` é `save` ou `teste`, com selo em todas as telas.
4. **IDs não mudam.** Importar reconhece a mesma linha pelo ID; arquivo parcial só altera as colunas que traz.

## Formatos

| Formato | Importa | Exporta |
|---|---|---|
| Pacote JSON (`auxiliar-fc/pacote`, versão 2) | sim | sim |
| Excel (.xlsx, uma aba por tabela) | sim | sim |
| CSV (um por tabela, `;` ou `,`) e ZIP de CSVs | sim | sim |
| SQLite (.sqlite, com chaves estrangeiras) | sim | sim |
| Script SQL | não | sim |
| Backup completo (`auxiliar-fc/backup`, todas as carreiras) | sim | sim |

Dentro do Claude, o SQLite e o script SQL são baixados em um `.zip`, porque ele só salva extensões de uma lista
fixa; o ZIP com o banco pode ser importado direto.

A importação tem dois passos: o arquivo vira um plano (o que entra, o que muda, o que é recusado e por quê) e
só depois é aplicado. Antes de aplicar, substituir, restaurar ou excluir, o estado anterior vira um ponto de
restauração (os 6 mais recentes, no navegador).

## Testes

`npm test` roda 70 testes:

- **Integridade** (`src/tests/integrity.test.ts`): o acervo carrega com as contagens originais (604 linhas),
  sem erro de integridade, com IDs e fontes preservados e vazios mantidos como vazios. Os números do PDF de
  origem servem de oráculo: pontos, aproveitamento, gols por jogo, totais de gestão, títulos e taxas.
- **Importação** (`src/tests/import.test.ts`): ida e volta idêntica em JSON, CSV, XLSX e SQLite; script SQL
  sem violação de chave estrangeira; prevenção de duplicatas; linhas inválidas recusadas com motivo; arquivo
  parcial sem perda de colunas; ciclo de vida da carreira.
- **Planejador** (`src/domain/planner/planner.test.ts`): posições, melhor onze e análise.

## Limites conhecidos

- O acervo não traz idade nem, para a maioria, overall: o planejador do onze fica indisponível para ele até
  esses campos serem preenchidos. A plataforma não estima o que falta.
- O acervo não traz escalações nem datas da maioria das partidas; a ordem dos jogos é a do registro.
- Pontos de restauração e dados ficam no navegador. O backup em arquivo é a cópia de segurança.
- A plataforma não usa escudos nem fotos: o clube aparece como monograma na cor escolhida.

## Skills

`.claude/skills/` guarda oito Skills que orientam o trabalho neste repositório: `football-data-architect`,
`career-mode-manager`, `football-analytics`, `sports-ui-ux`, `dashboard-engineer`, `data-import-export`,
`football-scouting` e `software-quality`.
