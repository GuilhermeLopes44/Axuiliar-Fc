# Auxiliar FC

Auxiliar técnico para o modo carreira do EA SPORTS FC. Você cadastra o elenco de cada temporada e o app mostra:

- **Painel**: melhor XI no campo, saúde de cada posição, onde reforçar primeiro e alertas (contratos, moral, má fase, promessas paradas).
- **Elenco**: tabela completa, edição jogador a jogador e importação de planilha (cola direto do Excel/Sheets ou abre CSV).
- **Posições**: titular, reserva e opções de cada posição, com o motivo de cada ponto perdido.
- **Mercado**: prioridades de contratação com o perfil a buscar, quem renovar, vender, emprestar ou dar minutos, alvos observados e negócios da temporada.
- **Evolução**: comparação entre temporadas (quem subiu, caiu, chegou e saiu) e a carreira em números.
- **Temporada**: resultados, verbas, objetivos e virada de temporada levando o elenco.
- **Guia do FC 27**: o que mudou no modo carreira e como o app considera cada mecânica.

Serve para qualquer clube e para várias carreiras ao mesmo tempo. Os dados ficam no navegador; cada carreira pode ser exportada e reaberta como arquivo `.json`.

## Rodar

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes do motor de análise
npm run build    # gera a pasta dist/ (site estático, hospeda em qualquer lugar)
```

## Importar o elenco

Em **Elenco → Importar planilha**, cole as células com a linha de títulos. Só `Nome` e `GER` são obrigatórios.
Os títulos são reconhecidos em português ou inglês; `public/modelo-elenco.csv` traz todas as colunas aceitas.

- Posições: siglas do jogo separadas por espaço, vírgula ou barra (`MEI MC`, `ST/LW`). A primeira é a principal.
- Dinheiro: `45M`, `45,5 mi`, `120K`, `1.200.000`.
- Potencial em faixa: `82-90`.
- Situação: `Elenco`, `Base`, `Emprestado` (para nós) ou `Emprestado fora`.

Jogadores com o mesmo nome em temporadas diferentes são tratados como a mesma pessoa, o que alimenta a tela Evolução.

## Auxiliar com IA

Aberto dentro do Claude, o app usa o próprio Claude pela conta de quem está usando, sem chave de API nem servidor:

- **Leitura do elenco**: diagnóstico, pontos fracos, onde reforçar, quem sai, promessas e próximos passos, escritos a partir dos dados da temporada e da evolução da carreira. Fica guardada junto com a temporada.
- **Perguntas**: conversa livre sobre o elenco ("quem eu vendo?", "monte um plano para a janela").
- **Importação por imagem**: prints da tela de elenco do jogo viram uma tabela para conferir e importar; texto bagunçado também.

Fora do Claude (por exemplo em `npm run dev`) esses recursos ficam escondidos e o resto do app funciona igual. O código está em `src/ai.ts` e `src/pages/Assistant.tsx`.

## Carreiras guardadas no repositório

Coloque o `.json` exportado em `public/careers/` e liste-o em `public/careers/index.json`:

```json
[{ "file": "man-united.json", "name": "Manchester United", "club": "Manchester United", "updatedAt": "2026-12-28" }]
```

Ele aparece na tela inicial em "Carreiras do repositório".

## Estrutura

- `src/domain/`: regras, sem interface. `lineup.ts` (melhor XI), `analysis.ts` (saúde das posições, prioridades, alertas), `compare.ts` (entre temporadas), `importer.ts` (planilhas).
- `src/pages/` e `src/components/`: telas em React.
- `src/store.ts`: estado e gravação no navegador.
