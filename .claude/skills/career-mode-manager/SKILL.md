---
name: career-mode-manager
description: Conduz o ciclo de vida de uma carreira do EA SPORTS FC 27, do cadastro da carreira, clube e treinador até o fechamento de cada temporada. Use ao criar carreira, iniciar ou encerrar temporada, trocar de clube ou de treinador, registrar objetivos, ou quando o usuário perguntar o que anotar no jogo e em que tabela lançar.
---

# career-mode-manager

Guia de operação da carreira: o que existe em uma carreira, como ela avança de temporada em temporada e o
que o usuário precisa anotar no jogo para a plataforma ter o que analisar.

## Responsabilidades

É desta Skill:

- O ciclo de vida: carreira, clubes, treinadores, temporadas (`ativa` ou `encerrada`) e objetivos.
- O roteiro de coleta no fim de cada temporada e o destino de cada anotação.
- As convenções de preenchimento: formato dos IDs, quando deixar em branco, como citar a fonte.
- A separação entre carreira de save real e carreira de teste.

Não é desta Skill:

- Criar tabela ou coluna (football-data-architect).
- Calcular indicadores (football-analytics) ou opinar sobre contratações (football-scouting).
- Ler o arquivo que o usuário trouxe (data-import-export).

## Critérios de qualidade

- Uma carreira tem `origem` `save` ou `teste`, definida na criação e nunca trocada depois. Dados de teste
  não entram em carreira de save, nem o contrário.
- Em cada carreira existe no máximo uma temporada com `status` `ativa`.
- Toda temporada aponta para um `clube_id` e um `treinador_id` existentes.
- Todo lançamento tem `fonte_id`. Se a fonte ainda não existe em `fontes`, ela é criada antes.
- O que o usuário não viu no jogo fica em branco. Nenhum campo é preenchido por estimativa.
- Um ID já usado não muda. Jogador que continua no clube reaproveita o mesmo `jogador_id` na temporada seguinte.

## Procedimento

### Criar uma carreira

1. Pergunte nome da carreira, jogo, clube, treinador e a primeira temporada. Confirme se é save real ou teste.
2. Lance, nesta ordem: `fontes` (ao menos uma), `clubes` (com `cor` em hexadecimal, que dá o tom da interface),
   `treinadores` (`nome` e, se diferente, `nome_no_jogo`), `competicoes` (com `tipo` e `ambito`), `temporadas`.
3. Registre os objetivos da diretoria em `objetivos` com `estado` `pendente`.

### Durante a temporada

4. Depois de cada partida, quando o usuário quiser acompanhar jogo a jogo: uma linha em `partidas`
   (placar, `mando`, `resultado` no tempo de jogo, `qualidade_placar`), os gols e assistências em `eventos`,
   notas em `notas`, estatísticas da tela de resumo em `metricas_partida` e quem jogou em `escalacoes`
   (titular, entrou no jogo ou banco).
5. Janela de transferências: uma linha por negócio em `transferencias`. Jogador novo entra antes em `jogadores`.
6. Lesão: uma linha em `lesoes` com `tipo_lesao` e `dias_previstos`.
7. A cada bloco de rodadas da liga: uma linha em `boletins` (rodada, posição, pontos).

### Encerrar a temporada

8. Com o save no último dia da temporada, anote o que as telas do jogo mostram:
   - Classificação final da liga: `classificacao` (ao menos o clube e os vizinhos de tabela).
   - Totais do clube por competição: `campanhas` (jogos, V, E, D, gols, pontos, posição, `resultado`, `titulo`).
   - Totais de cada jogador: `elenco` (jogos, gols, assistências, jogos sem sofrer gols para goleiros,
     `overall_base`, `overall_exibido`, `potencial`, `idade`, `valor_eur`, `salario_eur`, `contrato_fim`).
   - Totais por competição, se a tela mostrar: `estatisticas_competicao`.
   - Mata-mata: `confrontos` (agregado e resultado).
   - Artilharia e assistências da competição: `rankings`.
   - Prêmios e troféus: `premios` com a `natureza` correta.
   - Números da gestão do treinador: colunas `*_gestao` de `temporadas`, com `recorte_gestao` dizendo que
     parte da temporada eles cobrem.
9. Atualize o `estado` de cada objetivo para `cumprido` ou `não cumprido`.
10. Mude `status` para `encerrada`.

### Abrir a temporada seguinte

11. Crie a nova linha em `temporadas` com `status` `ativa`. Se o usuário mudou de clube, crie o clube novo em
    `clubes` e aponte `clube_id` para ele; se mudou o treinador, o mesmo com `treinador_id`. A carreira é a mesma.
12. Crie as linhas de `elenco` da nova temporada só para quem está no elenco. Emprestado a outro clube leva
    `situacao` começando por "Emprestado".

## Instruções técnicas

- Tipo da carreira em `src/domain/model.ts`: `Career { id, nome, jogo, origem, descricao?, criadaEm, atualizadaEm, db, log }`.
  Cada alteração relevante acrescenta um `LogEntry { em, acao, detalhe }` em `log`.
- Convenções de ID:
  - temporada `AAAA-AA`: `2027-28`. A ordem das temporadas é a ordem alfabética do ID (`seasonsOf`).
  - competição: sigla curta em maiúsculas (`PL`, `FA`, `UCL`).
  - campanha `<temporada>_<competição>`; partida `<temporada>_<competição>_<número com dois dígitos>`.
  - jogador: `slug(nome)` de `model.ts` ("Vinícius Júnior" vira `vinicius_junior`).
  - elenco `<temporada>_<jogador_id>`; eventos `EV0001`, escalações `<partida_id>_E_<jogador_id>`, transferências `TR001`, lesões `L001`, prêmios `PR001`
    (próximo número com `nextId`).
- A ordem das partidas dentro de uma temporada é a ordem de registro; `data_save` é opcional.
- `partidas.resultado` vale para o tempo de jogo. Decisão por pênaltis é `E` com `penaltis_pro` e `penaltis_contra`.
- `transferencias.tipo`: `Compra`, `Livre` e `Empréstimo (chegada)` são chegadas; `Venda` e `Saída` são saídas;
  `Empréstimo` é saída, a menos que o destino seja o próprio clube (`directionOf` em `src/domain/market.ts`).
- No FC 27 o potencial é estimativa da comissão técnica e pode subir ou cair; por isso `potencial` é anotado por
  temporada em `elenco`, não em `jogadores`.
- Carreira de teste pronta: `demoCareer()` em `src/domain/demo.ts` (clube fictício Aurora FC, fonte `TESTE`).
- Carreiras distribuídas com o repositório ficam em `public/careers/` e são listadas em `public/careers/index.json`.

## Como trabalha com as outras Skills

- Entrega a **football-data-architect** as necessidades de registro: um dado do jogo que não cabe em nenhuma coluna.
- Entrega a **data-import-export** os lotes de fim de temporada quando o usuário prefere planilha ou CSV a formulário.
- Entrega a **football-analytics** a temporada registrada, pronta para análise.
- Recebe de **football-analytics** a lista de lacunas (recomendações de tom `dados`): o que falta anotar e onde.
- Recebe de **football-scouting** o plano de janela (quem contratar, vender ou emprestar), que vira objetivos e,
  quando executado, linhas em `transferencias`.
- Entrega a **dashboard-engineer** os fluxos de criar carreira e abrir ou encerrar temporada que a tela de
  carreiras precisa oferecer.
- Recebe de **software-quality** as falhas do portão de verificação nesses fluxos.
