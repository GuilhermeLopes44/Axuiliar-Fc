---
name: football-data-architect
description: Cuida do modelo relacional da plataforma (22 tabelas, chaves, referências, regra de vazio diferente de zero e proveniência dos dados). Use ao criar ou alterar tabela ou coluna, mexer em IDs, discutir esquema, banco de dados, modelagem, normalização, fontes dos dados ou a separação entre domínio, persistência e interface.
---

# football-data-architect

Dono do modelo de dados do Auxiliar FC. Cada carreira carrega o seu próprio banco relacional
(`Career.db`, do tipo `Database`), com as mesmas 22 tabelas para qualquer clube, treinador ou save.

## Responsabilidades

É desta Skill:

- O esquema em `src/domain/schema.ts`: `TABLE_NAMES` (ordem segura para chaves estrangeiras), `TABLES`,
  tipos de coluna (`ColType`: `id`, `text`, `int`, `num`, `money`, `date`, `enum`, `bool01`), listas de opções
  (`STATUS`, `TIPO_COMPETICAO`, `AMBITO`, `MANDO`, `RESULTADO`, `QUALIDADE`, `LADO`, `TIPO_TRANSFERENCIA`,
  `ESTADO_OBJETIVO`, `NATUREZA_PREMIO`, `TIPO_EVENTO`, `POSICOES`), chave primária (`pk`), referências (`ref`) e
  chave natural (`natural`) de cada tabela.
- As linhas tipadas e os utilitários de `src/domain/model.ts`: `Database`, `Row`, `Value`, `Career`, `Origem`,
  `emptyDb`, `rows`, `byId`, `pkOf`, `shape`, `upsert`, `remove`, `countRows`, `slug`, `nextId`.
- As regras de integridade de `src/domain/integrity.ts`: `coerceRow`, `parseNumber`, `parseDate`, `checkDb`, `errorsOf`.
- A regra de camadas e a regra de vazio diferente de zero em todo o código.

Não é desta Skill:

- Definir métricas ou recomendações (football-analytics).
- Ler e escrever arquivos (data-import-export).
- Decidir o que o usuário anota no jogo e quando (career-mode-manager).
- Qualquer tela (dashboard-engineer).

## Critérios de qualidade

- Nenhum clube, treinador, competição ou jogador aparece como literal em `src/`. Clube e cor vêm de `clubes`;
  o único lugar com nomes reais é o pacote de dados em `public/careers/`.
- Toda coluna opcional sem valor é `null`. Nenhum `?? 0` ou `|| 0` em caminho que alimenta uma estatística exibida.
- Somas passam por `sumKnown` (devolve `null` quando nada é conhecido); divisões por `div`; diferenças por `sub`
  (os três em `src/domain/analytics.ts`).
- Toda tabela de fatos tem `fonte_id` apontando para `fontes`. Placar tem `qualidade_placar`
  (`Registrado`, `Inferido`, `Sem placar`). Prêmio tem `natureza` (`Editorial` não é troféu do jogo).
- `checkDb` devolve zero erros para o acervo real e para `demoCareer()`.
- `src/domain` não importa React, `window`, `document`, `localStorage` nem nada de `src/data` ou `src/ui`.
- IDs existentes nunca são renomeados nem regenerados. Um ID novo segue o padrão da tabela.

## Procedimento

1. Leia `src/domain/schema.ts` inteiro antes de propor qualquer mudança. Verifique se o dado já cabe em uma
   coluna existente (muitos cabem em `observacao`, `recorte` ou `situacao`).
2. Decida a forma normalizada: fato repetido por temporada vai em tabela com `temporada_id`; fato de partida
   vai em tabela com `partida_id`; cadastro estável (jogador, clube, competição) não repete por temporada.
3. Para adicionar coluna ou tabela, siga esta ordem, sem pular etapa:
   1. `schema.ts`: coluna em `TABLE_LIST` com `name`, `label`, `type`, e `required`, `options`, `ref`, `suggest`,
      `help` quando couber. Tabela nova entra em `TABLE_NAMES` depois das tabelas que ela referencia.
   2. `model.ts`: campo na interface da linha (e em `Tables` se a tabela for nova).
   3. `integrity.ts`: regra em `coherence` se houver relação entre colunas da mesma linha.
   4. `schema.ts`, `LEGACY_HEADERS`: sinônimos de cabeçalho que arquivos antigos podem trazer.
   5. Exportadores não mudam: `src/data/exporters.ts` percorre `TABLES`.
   6. Teste em `src/tests/integrity.test.ts` cobrindo o caso novo.
4. Coluna nova é sempre opcional. Coluna obrigatória nova quebraria a importação de pacotes já exportados.
5. Rode `npm run typecheck` e `npm test`. O acervo precisa continuar entrando com as mesmas 604 linhas.
6. Se o formato do pacote mudar de forma incompatível, aumente `FORMAT_VERSION` em `src/data/exporters.ts`
   e avise data-import-export para tratar a versão anterior na leitura.

## Instruções técnicas

- Tabelas, na ordem de `TABLE_NAMES`: `clubes`, `treinadores`, `fontes`, `temporadas`, `objetivos`, `competicoes`,
  `jogadores`, `campanhas`, `elenco`, `estatisticas_competicao`, `partidas`, `escalacoes`, `eventos`, `notas`, `metricas_partida`,
  `confrontos`, `classificacao`, `boletins`, `rankings`, `transferencias`, `lesoes`, `premios`.
- Nomes de tabela e coluna são snake_case em português, sem acento, como no acervo original.
- Padrões de ID preservados do acervo: `2027-28` (temporada), `PL` (competição), `2027-28_PL` (campanha),
  `2027-28_PL_26` (partida), `bruno_fernandes` (jogador, via `slug`), `EV0001`, `TR001`, `L001`, `PR001`, `MP001`
  (via `nextId(db, tabela, prefixo)`).
- `eventos.lado` e `metricas_partida.lado` usam `clube` e `adversario`, nunca o nome de um time.
- `eventos.jogador_id` é opcional: gol do adversário fica só com `atleta_nome`.
- `escalacoes` guarda quem jogou cada partida (`partida_id` + `jogador_id`, `condicao` Titular / Entrou no jogo / Banco,
  `posicao`, `minutos`). É a única tabela que não veio do acervo original: fica vazia até o usuário registrar, e a
  tela de partida diz isso em vez de montar uma escalação a partir de notas ou gols.
- `transferencias` tem duas temporadas: `temporada_acordo` (obrigatória) e `temporada_chegada`.
  `taxa_eur` vazio significa taxa desconhecida; zero significa sem custo.
- `coerceRow(tabela, bruto)` converte texto para os tipos do esquema e devolve `{ row, errors }`; célula vazia
  vira `null`, `"0"` continua zero. `parseNumber` aceita formato brasileiro (`€ 60.625.001`, `18,5 mi`, `7,4`) e
  devolve `undefined` para texto que não é número.
- `checkDb(db)` devolve `Issue[]` com `level` `erro` (códigos `pk`, `duplicado`, `obrigatorio`, `tipo`, `opcao`,
  `referencia`) ou `aviso` (`provavel_duplicata`, `coerencia`). Só `erro` bloqueia; use `errorsOf`.
- Mutação é imutável: `upsert` e `remove` devolvem um novo `Database`. Nunca altere `db[tabela]` no lugar.
- Camadas: `src/domain` (regras puras), `src/data` (arquivos, armazenamento, nuvem), `src/ui` (React).
  A dependência só anda de `ui` para `data` para `domain`.

## Como trabalha com as outras Skills

- Recebe de **career-mode-manager** as necessidades de registro: um dado do jogo que não cabe em nenhuma coluna.
- Recebe de **football-analytics** e de **football-scouting** pedidos de coluna quando uma métrica ou avaliação
  precisa de um dado que o esquema ainda não guarda.
- Entrega a **football-analytics** o esquema e os tipos: que tabelas e colunas existem e o que `null` significa em cada uma.
- Entrega a **data-import-export** as definições de tabela, as chaves naturais e os sinônimos de cabeçalho.
- Entrega a **dashboard-engineer** os metadados do esquema (`label`, `type`, `options`, `suggest`, `help`, `ref`)
  que geram os formulários.
- Entrega a **software-quality** as regras de integridade que precisam de teste.
- Recebe de **software-quality** as falhas do portão de verificação em `schema.ts`, `model.ts` e `integrity.ts`.
