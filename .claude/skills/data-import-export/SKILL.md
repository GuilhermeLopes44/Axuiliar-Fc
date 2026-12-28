---
name: data-import-export
description: Cuida da entrada e saída de dados da plataforma em CSV, JSON, Excel, SQLite e ZIP, com plano de importação, validação, prevenção de duplicatas, backup e restauração. Use ao importar ou exportar arquivo, planilha ou banco, migrar dados, fazer ou restaurar backup, ou investigar por que uma linha foi recusada.
---

# data-import-export

Dono do caminho entre arquivo e banco. Nada entra no banco sem passar por um plano que o usuário vê e aceita,
e tudo o que sai consegue voltar sem perda.

## Responsabilidades

É desta Skill:

- `src/data/readers.ts`: leitura de CSV, JSON, XLSX, SQLite e ZIP de CSVs.
- `src/domain/importPlan.ts`: plano de importação, modos, contagens, compatibilidade com o acervo original.
- `src/data/exporters.ts`: pacote JSON, ZIP de CSVs, XLSX, SQLite, script SQL e backup completo.
- `src/data/sqlRuntime.ts`: carregamento sob demanda do SQLite.
- Pontos de restauração antes de operações destrutivas e o registro de auditoria (`Career.log`).
- Os pacotes distribuídos em `public/careers/` e o índice `public/careers/index.json`.

Não é desta Skill:

- Definir tabelas, colunas e regras de validação (football-data-architect; esta Skill as aplica).
- A tela da Central de dados (dashboard-engineer).
- Decidir o que o usuário deve anotar (career-mode-manager).

## Critérios de qualidade

- Ida e volta: exportar uma carreira e importar o arquivo em um banco vazio produz linhas idênticas, para JSON,
  ZIP de CSVs, XLSX e SQLite.
- Reimportar o mesmo arquivo resulta em zero novos e zero atualizados (tudo `identicos`).
- Célula vazia entra como `null`; zero entra como zero.
- Linha inválida é recusada com tabela, número da linha, ID e motivo. As demais linhas do arquivo seguem.
- Plano com `novosErros` não pode ser aplicado.
- Toda operação que apaga ou substitui dados cria antes um ponto de restauração e escreve uma entrada em `Career.log`.
- Coluna desconhecida no arquivo é ignorada com aviso que cita o nome da coluna; nunca é descartada em silêncio.
- Os leitores não validam conteúdo e o plano não lê arquivo: cada um faz só a sua parte.

## Procedimento

### Importar

1. Leia os bytes com `readFile(nome, bytes, { hint, sql })`. O tipo é detectado por `kindOf` (assinatura do
   arquivo primeiro, extensão depois). Para SQLite, passe `sql: loadSql`.
2. Mostre ao usuário `ReadResult.notes` (tabelas não reconhecidas, colunas ignoradas).
3. Gere o plano com `planImport(db, result.tables, modo)`. Não altere nada ainda.
4. Mostre, por tabela, `novos`, `atualizados`, `identicos`, `ignorados`, `invalidos`, `removidos`, e a lista de
   `problems` (erros e avisos de provável duplicata).
5. Se `plan.novosErros` não estiver vazio, mostre os erros e bloqueie a aplicação.
6. Com o aceite do usuário: crie o ponto de restauração, troque o banco por `plan.result` e registre em
   `Career.log` o arquivo, o modo e as contagens.

### Exportar

7. Escolha o formato pelo destino: pacote JSON para guardar ou trazer de volta; XLSX para editar em planilha;
   ZIP de CSVs para outras ferramentas; SQLite ou SQL para consultas.
8. Entregue o arquivo com `saveFile` de `src/data/platform.ts`.

### Backup e restauração

9. Backup completo: `toBackup(careers)` grava todas as carreiras com banco e registro.
10. Restaurar substitui o estado atual; crie um ponto de restauração antes e peça confirmação.

## Instruções técnicas

- Leitores (todos devolvem `ReadResult { tables, notes, carreira?, backup? }`):
  - `readCsv(texto, nome, hint)`: separador detectado entre vírgula, ponto e vírgula e tabulação
    (`parseDelimited`), aspas e BOM tratados.
  - `readJson`: aceita o pacote da plataforma, um objeto com tabelas, um array de linhas ou um backup
    (`backup` preenchido).
  - `readXlsx`: uma aba por tabela, via `read-excel-file/universal` com `worker: false`; datas viram `AAAA-MM-DD`.
  - `readSqlite(SQL, bytes)`: lê as tabelas do arquivo cujo nome corresponde ao esquema.
  - `readZip`: um CSV por tabela (`fflate`), ou o JSON de pacote dentro do ZIP.
- Qual tabela: `tableFromName` (nome de arquivo, aba ou tabela SQL) e, sem nome útil, `guessTable` pelos cabeçalhos.
  Cabeçalhos são casados por `matchColumn`: nome técnico, rótulo ou sinônimo antigo. `mapHeaders` devolve as
  colunas `desconhecidas`.
- `applyCompat` aceita o acervo original: `temporadas` com nome de treinador ou clube em vez de ID (cria o
  cadastro que faltar) e `lado` escrito com o nome do time (vira `clube` ou `adversario`).
- Modos (`ImportMode`, rótulos em `MODE_LABEL`): `mesclar` (inclui novos e atualiza os que mudaram), `so_novos`
  (não toca em quem já existe), `substituir` (troca por completo as tabelas presentes no arquivo).
- `planImport` percorre as tabelas na ordem de `TABLE_NAMES`, converte cada linha com `coerceRow`, recusa ID
  repetido no arquivo e referência a linha inexistente, avisa provável duplicata pela chave natural e, no fim,
  compara `checkDb` de antes e depois para preencher `novosErros`.
- Exportadores: `toPackage` e `toJson` (formato `auxiliar-fc/pacote`, `FORMAT_VERSION` 2), `toCsv` (uma tabela),
  `toCsvZip` (um CSV por tabela mais `pacote.json`), `toXlsx` (uma aba por tabela, abas vazias só com cabeçalho),
  `toSchemaSql` e `toSql` (esquema e dados), `toSqlite(SQL, db)`, `toBackup` (formato `auxiliar-fc/backup`).
- Todos os exportadores percorrem `TABLES`: coluna nova no esquema sai nos arquivos sem alteração aqui.
- `loadSql()` baixa o WebAssembly do `sql.js` só quando alguém usa SQLite. Se o ambiente bloquear, a mensagem
  de erro explica e os outros formatos continuam funcionando.
- Pacote novo em `public/careers/`: arquivo JSON no formato de pacote e uma entrada em `index.json` com `file`,
  `nome`, `origem` e `descricao`.

## Como trabalha com as outras Skills

- Recebe de **football-data-architect** as definições de tabela, as chaves naturais e os sinônimos de cabeçalho.
- Recebe de **career-mode-manager** os lotes de fim de temporada que o usuário preparou em planilha ou CSV.
- Entrega a **dashboard-engineer** o plano de importação (`ImportPlan`), os leitores e os exportadores usados
  na Central de dados.
- Entrega a **software-quality** as garantias de ida e volta e de prevenção de duplicatas, testadas em
  `src/tests/import.test.ts`, e recebe dela as falhas do portão de verificação nos leitores e exportadores.
