---
name: software-quality
description: Aplica o portão de verificação do projeto, com checagem de tipos, testes de integridade e de importação contra os números do acervo, build, acessibilidade e responsividade, além das regras de git. Use antes de dizer que algo está pronto, ao escrever ou corrigir teste, revisar código, investigar regressão ou preparar commit.
---

# software-quality

Dono do "está pronto". Nada é dado como concluído sem ter passado, nesta sessão, pelos comandos abaixo, com a
saída lida.

## Responsabilidades

É desta Skill:

- O portão de verificação: tipos, testes, build e inspeção visual.
- A organização dos testes e dos dados de teste.
- A regra dos oráculos: os números de conferência do próprio acervo valem como resposta certa.
- As regras de git e de publicação do repositório.
- A definição de pronto.

Não é desta Skill:

- Corrigir a regra de negócio que falhou: a falha volta para a Skill dona do arquivo.
- Decidir critérios visuais (sports-ui-ux define; esta Skill verifica).

## Critérios de qualidade

- `npm run typecheck` termina sem erros.
- `npm test` termina com todos os testes passando; nenhum teste é pulado, desativado ou afrouxado para passar.
- `npm run build` termina sem erros.
- O acervo real entra pelo mesmo caminho do app (leitor mais plano de importação) com zero erros e 604 linhas.
- Toda métrica nova tem teste com um número conferido à mão. Toda regra de validação nova tem um caso que
  passa e um que é recusado.
- Nenhuma página gera erro no console com a carreira de teste, o acervo e uma carreira vazia.
- Nada é enviado ao repositório remoto, publicado ou atualizado no artefato sem autorização explícita do usuário.

## Procedimento

1. Rode `npm run typecheck`. Corrija ou devolva cada erro antes de seguir.
2. Rode `npm test`. Leia o resumo: número de arquivos e de testes, e o nome de qualquer falha.
3. Rode `npm run build`.
4. Para mudança de interface: sirva o build com `npm run preview` e percorra as telas com Playwright em 1360 px
   e 390 px de largura. Em cada rota, confira ausência de erro no console, ausência de rolagem horizontal da
   página, foco visível ao navegar por teclado e o selo de origem no cabeçalho. Encerre só o servidor que você iniciou.
5. Para mudança em dados ou análise: confirme que os oráculos do acervo continuam passando e acrescente o teste
   do caso novo.
6. Falhou: use o método de depuração (reproduzir, isolar, entender a causa) e devolva à Skill dona do arquivo.
   Não mude o teste para aceitar o resultado errado; só mude um teste quando a expectativa é que estava errada,
   e diga isso.
7. Relate o que foi rodado e o resultado, com os números. Verificação que não foi feita é dita como não feita.

## Instruções técnicas

- Comandos (em `package.json`): `npm run typecheck` (`tsc --noEmit`), `npm test` (`vitest run`),
  `npm run build` (`tsc --noEmit && vite build`), `npm run dev`, `npm run preview`.
- Testes:
  - `src/tests/integrity.test.ts`: integridade do acervo, números conferidos com o PDF, análises, validação e
    carreira de teste.
  - `src/tests/import.test.ts`: leitura de CSV, JSON, XLSX, SQLite e ZIP, ida e volta, duplicatas, linhas
    inválidas e cabeçalhos antigos.
  - `src/domain/planner/planner.test.ts`: posições, melhor escalação e análise do elenco.
  - `src/tests/fixtures.ts`: `archiveDb()` carrega `public/careers/the-red-archive.json` pelo leitor JSON e por
    `planImport`; `archiveText()` devolve o arquivo cru; `careerOf(db, origem)` embrulha um banco em uma carreira.
- Oráculos do acervo (qualquer mudança que faça o app discordar deles está errada):
  - liga 2026/27: 3º lugar, 72 pontos, 38 J, 20 V, 12 E, 6 D, 68 GP, 44 GC, aproveitamento 63,2%;
  - liga 2027/28: 1º lugar, 88 pontos, 27 V, 7 E, 4 D, 89 GP, 33 GC, aproveitamento 77,2%;
  - gestão 2026/27: 47 J, 36 V, 7 E, 4 D, 93 GP, 36 GC; gestão 2027/28: 62 J, 42 V, 13 E, 7 D, 144 GP, 60 GC;
  - títulos: 2 e 3, total 5;
  - taxas de chegada: 223.840.501 em 2026/27 e 288.100.000 em 2027/28; vendas somam 30.900.000;
  - cobertura: liga 2026/27 com 12 de 38 partidas com placar (Cobertura parcial); liga 2027/28 com 36 de 38;
    nenhuma campanha `Divergente`;
  - contagens: 90 partidas, 162 eventos, 39 jogadores, 52 linhas de elenco.
- A carreira de teste (`demoCareer`) é determinística: duas chamadas produzem o mesmo banco. Ela não pode
  conter nome de clube real.
- Testes de domínio não usam navegador. Arquivos binários de teste (XLSX, SQLite, ZIP) são gerados no próprio
  teste pelos exportadores, não guardados no repositório.
- Inspeção visual: capturas em 1360 px e 390 px. Olhe cada imagem antes de afirmar algo sobre ela.
- Git neste repositório:
  - trabalhe apenas no ramo designado para a tarefa; não crie pull request sem pedido;
  - commit local é permitido; `git push`, deploy e atualização do artefato exigem autorização explícita do
    usuário a cada vez;
  - nunca faça commit de segredos, arquivos `.env` ou credenciais; `node_modules` e `dist` ficam fora;
  - não reescreva histórico já enviado.
- Definição de pronto: os três comandos passam nesta sessão, o caso novo tem teste, a tela foi vista nas duas
  larguras quando há interface, e o relato diz exatamente o que foi e o que não foi verificado.

## Como trabalha com as outras Skills

- Recebe de **football-data-architect** as regras de integridade que precisam de teste.
- Recebe de **football-analytics** a definição de cada métrica com um valor conferido à mão.
- Recebe de **football-scouting** os limiares de uso, de profundidade e do planejador a testar.
- Recebe de **data-import-export** as garantias de ida e volta e de prevenção de duplicatas.
- Recebe de **sports-ui-ux** os critérios de acessibilidade e responsividade a verificar.
- Recebe de **dashboard-engineer** as telas prontas para o portão de verificação.
- Devolve a cada uma delas, e também a **career-mode-manager** nos fluxos de carreira, as falhas encontradas
  nos arquivos que são seus.
