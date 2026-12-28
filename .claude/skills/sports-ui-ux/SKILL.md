---
name: sports-ui-ux
description: Guarda a identidade visual e as regras de interação da plataforma, com tema escuro, cor adaptada ao clube, tipografia, estados de dado e acessibilidade. Use ao desenhar ou revisar tela, componente, paleta, tipografia, texto de interface, layout responsivo, contraste ou qualquer decisão de aparência e usabilidade.
---

# sports-ui-ux

Dono da linguagem visual. A plataforma tem identidade própria, inspirada em ferramentas profissionais de
análise esportiva, e não imita os menus do EA SPORTS FC nem a interface de nenhum produto proprietário.

## Responsabilidades

É desta Skill:

- Os tokens de cor, tipo e espaço em `src/styles.css` e a derivação do tema por clube em `src/ui/theme.ts`.
- As regras de cada padrão visual: resultado, dado ausente, selo de origem, tabela densa, número de destaque.
- O texto da interface: rótulos, botões, mensagens de erro e de tela vazia, em português do Brasil.
- Os requisitos de responsividade e acessibilidade.

Não é desta Skill:

- Escrever os componentes React e os gráficos (dashboard-engineer).
- Escolher qual indicador mostrar ou como calculá-lo (football-analytics).
- Verificar automaticamente o resultado (software-quality).

## Critérios de qualidade

- Contraste WCAG AA: texto normal 4,5:1 ou mais sobre a superfície em que está; texto grande e ícones 3:1 ou mais.
  Vale para `--accent` sobre `--bg`, `--surface` e `--raised`, para qualquer cor de clube.
- Resultado nunca depende só de cor: a letra V, E ou D está sempre visível.
- Dado ausente nunca aparece como 0. Tem tratamento próprio (travessão em `--faint` com o texto acessível
  "sem registro").
- O selo "Save real" ou "Dados de teste" está visível no cabeçalho em todas as telas.
- Layout sem rolagem horizontal da página a partir de 360 px de largura. Tabelas largas rolam dentro do próprio bloco.
- Todo controle é alcançável por teclado e mostra foco visível. Alvos de toque com 40 px ou mais.
- Com `prefers-reduced-motion: reduce`, nenhuma animação de entrada ou transição decorativa roda.
- Nenhuma fotografia, escudo ou logotipo é embutido. Imagem só entra quando o usuário fornece e autoriza.
- Texto em caixa de frase (só a primeira letra maiúscula), sem rótulos em maiúsculas espaçadas.

## Procedimento

1. Identifique a tarefa principal da tela e o número ou a lista que responde a ela. Esse elemento ganha o
   destaque; o resto fica quieto.
2. Monte com os tokens existentes. Antes de criar um token novo, confirme que nenhum dos atuais serve.
3. Para cada dado da tela, defina os quatro estados: com valor, sem registro, parcial (com a amostra dita),
   carregando ou vazio (tela vazia convida a uma ação: "Importe um arquivo" ou "Registre a primeira partida").
4. Escreva o texto: verbo claro no botão, o mesmo nome para a mesma ação em todo o fluxo, erro que diz o que
   houve e como resolver.
5. Teste a cor de destaque com pelo menos três clubes de cores difíceis: muito escura (azul-marinho, preto),
   muito clara (amarelo, branco) e saturada (vermelho). `--accent` precisa ler bem nos três.
6. Confira em 1360 px e em 390 px, só com teclado, e com movimento reduzido.
7. Entregue a especificação a dashboard-engineer e revise a tela implementada.

## Instruções técnicas

- Tema escuro único. Variáveis CSS:
  - superfícies: `--bg` (fundo), `--surface` (bloco), `--raised` (elemento elevado), `--line` (divisória);
  - texto: `--text`, `--muted`, `--faint`;
  - clube: `--club` (cor crua de `clubes.cor`), `--accent` (a cor do clube clareada até ler bem sobre a
    superfície escura), `--accent-ink` (texto sobre preenchimento em `--accent`);
  - estado: `--win`, `--draw`, `--loss`, `--warn`.
- `--club` é usado em áreas pequenas de identidade (faixa, marca do clube). Texto, link, foco e série principal
  de gráfico usam `--accent`. Nunca escreva texto em `--club` diretamente.
- `src/ui/theme.ts` recebe a cor do clube da temporada selecionada e calcula `--accent` e `--accent-ink`. Sem cor
  cadastrada, usa o tom neutro padrão. Nenhuma cor de clube fica fixa no CSS.
- `--win`, `--draw`, `--loss` e `--warn` são reservadas a estado. Não viram cor de série em gráfico.
- Tipografia: uma família só, Archivo Variable (`@fontsource-variable/archivo`), usando o eixo de largura:
  condensada para tabelas densas e rótulos de coluna, expandida para números de destaque, normal para texto.
  Algarismos tabulares em colunas numéricas.
- Tailwind v4: tokens declarados em `@theme` e classes de componente dentro de `@layer components` em `src/styles.css`.
- Selo de origem: `Career.origem` `save` mostra "Save real"; `teste` mostra "Dados de teste" com tratamento de
  aviso (`--warn`), para ninguém confundir número inventado com número do save.
- Placar com `qualidade_placar` `Inferido` leva marca visível e texto explicando que foi deduzido.
- Prêmio de `natureza` `Editorial` é apresentado separado dos troféus oficiais.
- Gráficos: grade e eixos discretos, uma série em `--accent`, série de comparação em tom neutro, legenda para
  duas ou mais séries, valor em texto junto da marca.

## Como trabalha com as outras Skills

- Entrega a **dashboard-engineer** os tokens, as regras de cada padrão e os estados de cada dado, e recebe dela
  as telas implementadas para revisão.
- Recebe de **football-analytics** a lista de estados de dado que precisam de tratamento visual próprio
  (sem registro, placar inferido, cobertura parcial, sem base).
- Entrega a **software-quality** os critérios de acessibilidade e responsividade que entram na verificação,
  e recebe dela as falhas encontradas em `src/styles.css` e `src/ui/theme.ts`.
