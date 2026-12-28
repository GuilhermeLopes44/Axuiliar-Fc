import { beforeAll, describe, expect, it } from 'vitest'
import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { TABLE_NAMES, guessTable } from '../domain/schema'
import { emptyDb, shape, type Database } from '../domain/model'
import { checkDb, errorsOf } from '../domain/integrity'
import { planImport, type RawTables } from '../domain/importPlan'
import { dependentsOf, newCareer, openSeason, seasonId, suggestId } from '../domain/career'
import { packForClaude } from '../data/platform'
import { kindOf, parseDelimited, readCsv, readFile, readJson, readSqlite, readXlsx, readZip } from '../data/readers'
import { toBackup, toCsv, toCsvZip, toJson, toSql, toSqlite, toXlsx } from '../data/exporters'
import { docsOf } from '../data/cloud'
import { archiveDb, careerOf } from './fixtures'

const db = archiveDb()
const career = careerOf(db)
const canon = (d: Database) => JSON.stringify(Object.fromEntries(TABLE_NAMES.map((t) => [t, d[t].map((r) => shape(t, r))])))
const load = (raw: RawTables, into: Database = emptyDb()) => planImport(into, raw, 'mesclar')

let SQL: SqlJsStatic
beforeAll(async () => { SQL = await initSqlJs() })

describe('ida e volta: exportar e importar devolve o mesmo banco', () => {
  const same = (raw: RawTables) => {
    const plan = load(raw)
    expect(plan.problems.filter((p) => p.level === 'erro')).toEqual([])
    expect(plan.novosErros).toEqual([])
    expect(canon(plan.result)).toBe(canon(db))
  }

  it('JSON (pacote)', () => {
    const read = readJson(toJson(career))
    expect(read.carreira?.nome).toBe(career.nome)
    same(read.tables)
  })

  it('CSV por tabela, dentro de um .zip', () => {
    const zip = toCsvZip(career)
    expect(kindOf('carreira.zip', zip)).toBe('zip')
    same(readZip(zip).tables)
  })

  it('Excel, uma aba por tabela', async () => {
    const bytes = new Uint8Array(await (await toXlsx(db)).arrayBuffer())
    expect(kindOf('carreira.xlsx', bytes)).toBe('xlsx')
    same((await readXlsx(bytes)).tables)
  })

  it('SQLite', () => {
    const bytes = toSqlite(SQL, db)
    expect(kindOf('carreira.sqlite', bytes)).toBe('sqlite')
    same(readSqlite(SQL, bytes).tables)
  })

  it('o script SQL cria todas as tabelas com chaves e carrega todas as linhas', () => {
    const sqlite = new SQL.Database()
    sqlite.run(toSql(db))
    const count = (t: string) => Number(sqlite.exec(`SELECT COUNT(*) FROM "${t}"`)[0].values[0][0])
    for (const t of TABLE_NAMES) expect(count(t), t).toBe(db[t].length)
    expect(sqlite.exec('PRAGMA foreign_key_check')).toEqual([])
    expect(sqlite.exec('SELECT COUNT(*) FROM partidas WHERE gols_pro IS NULL')[0].values[0][0]).toBe(3)
    sqlite.close()
  })

  it('backup completo guarda carreiras, registro e origem', () => {
    const read = readJson(toBackup([career, { ...career, id: 'c2', origem: 'teste' }]))
    expect(read.backup?.length).toBe(2)
    expect((read.backup as { origem: string }[]).map((c) => c.origem)).toEqual(['save', 'teste'])
  })

  it('SQLite baixado no Claude vai em um .zip e volta idêntico', async () => {
    const packed = packForClaude('carreira.sqlite', toSqlite(SQL, db))
    expect(packed.filename).toBe('carreira.sqlite.zip')
    const r = await readFile(packed.filename, packed.data as Uint8Array, { sql: async () => SQL })
    expect(r.kind).toBe('sqlite')
    same(r.tables)
    expect(packForClaude('carreira.sql', 'SELECT 1').filename).toBe('carreira.sql.zip')
    expect(packForClaude('carreira.json', '{}')).toEqual({ filename: 'carreira.json', data: '{}' })
  })

  it('readFile escolhe o leitor pelo conteúdo, não só pela extensão', async () => {
    const r = await readFile('sem-extensao', toSqlite(SQL, db), { sql: async () => SQL })
    expect(r.kind).toBe('sqlite')
    expect(r.tables.partidas?.length).toBe(90)
    expect((await readFile('x.bin', new TextEncoder().encode(toJson(career)))).kind).toBe('json')
  })
})

describe('prevenção de duplicatas', () => {
  it('importar o mesmo arquivo duas vezes não muda nada', () => {
    const plan = load(readJson(toJson(career)).tables, db)
    expect(plan.mudancas).toBe(0)
    expect(plan.tables.every((t) => t.novos === 0 && t.atualizados === 0 && t.identicos === t.total)).toBe(true)
    expect(canon(plan.result)).toBe(canon(db))
  })

  it('separa novos, alterados e idênticos', () => {
    const csv = 'jogador_id,nome,posicao_principal\nbruno_fernandes,Bruno Fernandes,MEI\nendrick,Endrick Felipe,ATA\nnovo_jogador,Novo Jogador,ZAG\n'
    const stat = load(readCsv(csv, 'jogadores.csv').tables, db).tables[0]
    expect([stat.novos, stat.atualizados, stat.identicos]).toEqual([1, 1, 1])
  })

  it('arquivo com poucas colunas atualiza só essas colunas', () => {
    const before = db.elenco.find((e) => e.elenco_id === '2027-28_endrick')!
    const plan = load(readCsv('elenco_id,overall_base\n2027-28_endrick,92\n', 'elenco.csv').tables, db)
    const after = plan.result.elenco.find((e) => e.elenco_id === '2027-28_endrick')!
    expect(plan.problems).toEqual([])
    expect(after.overall_base).toBe(92)
    expect([after.jogos, after.gols, after.fonte_id, after.potencial]).toEqual([before.jogos, before.gols, before.fonte_id, before.potencial])
  })

  it('modo "só novos" não toca em quem já existe', () => {
    const csv = 'jogador_id,nome\nendrick,OUTRO NOME\nnovo_jogador,Novo Jogador\n'
    const plan = planImport(db, readCsv(csv, 'jogadores.csv').tables, 'so_novos')
    expect([plan.tables[0].novos, plan.tables[0].ignorados]).toEqual([1, 1])
    expect(plan.result.jogadores.find((j) => j.jogador_id === 'endrick')?.nome).toBe('Endrick')
  })

  it('recusa chave repetida dentro do próprio arquivo', () => {
    const plan = load(readCsv('jogador_id,nome\na,A\na,A de novo\n', 'jogadores.csv').tables)
    expect(plan.tables[0].invalidos).toBe(1)
    expect(plan.problems[0].message).toMatch(/mais de uma vez/)
    expect(plan.result.jogadores.length).toBe(1)
  })

  it('avisa quando um ID novo parece o mesmo registro (mesma temporada e jogador)', () => {
    const csv = 'elenco_id,temporada_id,jogador_id,jogos\noutro_id,2027-28,endrick,10\n'
    const plan = load(readCsv(csv, 'elenco.csv').tables, db)
    expect(plan.problems.some((p) => p.level === 'aviso' && /parece o mesmo registro/.test(p.message))).toBe(true)
  })

  it('"substituir" troca a tabela inteira, mas é bloqueado se deixar referências quebradas', () => {
    const plan = planImport(db, readCsv('jogador_id,nome\nsozinho,Jogador Sozinho\n', 'jogadores.csv').tables, 'substituir')
    expect(plan.tables[0].removidos).toBe(39)
    expect(plan.novosErros.length).toBeGreaterThan(0)
    expect(plan.novosErros.every((i) => i.code === 'referencia')).toBe(true)
  })
})

describe('linhas inválidas ficam de fora, com o motivo', () => {
  it('referência inexistente, número inválido e opção fora da lista', () => {
    const csv = [
      'partida_id;temporada_id;competicao_id;adversario;mando;gols_pro;gols_contra;resultado',
      'p1;2027-28;PL;Time A;Casa;2;1;V',
      'p2;2099-00;PL;Time B;Casa;1;0;V',
      'p3;2027-28;PL;Time C;Casa;dois;0;V',
      'p4;2027-28;PL;Time D;Marte;1;1;E',
      'p5;2027-28;PL;;Fora;0;0;E',
    ].join('\n')
    const plan = load(readCsv(csv, 'partidas.csv').tables, db)
    expect([plan.tables[0].novos, plan.tables[0].invalidos]).toEqual([1, 4])
    expect(plan.problems.map((p) => p.linha)).toEqual([2, 3, 4, 5])
    expect(plan.result.partidas.length).toBe(91)
  })

  it('célula vazia entra como não informado, zero entra como zero', () => {
    const plan = load(readCsv('elenco_id,temporada_id,jogador_id,jogos,gols\nx,2027-28,endrick,,0\n', 'elenco.csv').tables, db)
    const row = plan.result.elenco.find((e) => e.elenco_id === 'x')!
    expect([row.jogos, row.gols, row.assistencias]).toEqual([null, 0, null])
  })

  it('nenhuma linha inválida entra e o banco continua íntegro', () => {
    const plan = load(readCsv('elenco_id,temporada_id,jogador_id\nx,2027-28,fantasma\n', 'elenco.csv').tables, db)
    expect(plan.result.elenco.length).toBe(db.elenco.length)
    expect(errorsOf(checkDb(plan.result))).toEqual([])
  })
})

describe('formatos de entrada', () => {
  it('CSV com ponto e vírgula, aspas, quebra de linha dentro da célula e BOM', () => {
    const grid = parseDelimited('\uFEFFnome;observacao\r\n"Silva; João";"linha 1\nlinha 2"\r\n"diz ""oi""";x\r\n')
    expect(grid).toEqual([['nome', 'observacao'], ['Silva; João', 'linha 1\nlinha 2'], ['diz "oi"', 'x']])
  })

  it('reconhece a tabela pelos cabeçalhos quando o nome do arquivo não ajuda', () => {
    expect(guessTable(['partida_id', 'adversario', 'gols_pro', 'gols_contra', 'resultado'])).toBe('partidas')
    expect(readCsv('transferencia_id,jogador_id,tipo,taxa_eur\nTR900,endrick,Compra,1000\n', 'dados.csv').tables.transferencias?.length).toBe(1)
  })

  it('aceita cabeçalhos por extenso e dinheiro no formato brasileiro', () => {
    const csv = 'ID;Jogador;Tipo;Temporada do acordo;Taxa (€)\nTR900;endrick;Compra;2027-28;"€ 60.625.001"\n'
    const plan = load(readCsv(csv, 'transferencias.csv').tables, db)
    expect(plan.problems).toEqual([])
    expect(plan.result.transferencias.find((t) => t.transferencia_id === 'TR900')?.taxa_eur).toBe(60_625_001)
  })

  it('cabeçalhos do acervo original: técnico pelo nome e lado "United"/"Adversário"', () => {
    const raw: RawTables = {
      temporadas: readCsv('temporada_id,nome,treinador\n2028-29,Nova era,Mauro Lopes\n2029-30,Outra,Treinador Novo\n', 'temporadas.csv').tables.temporadas,
      eventos: readCsv('evento_id,partida_id,lado,tipo\nEV9001,2027-28_PL_26,United,Gol\nEV9002,2027-28_PL_26,Adversário,Gol\n', 'eventos.csv').tables.eventos,
    }
    const plan = load(raw, db)
    expect(plan.problems.filter((p) => p.level === 'erro')).toEqual([])
    expect(plan.result.temporadas.find((t) => t.temporada_id === '2028-29')?.treinador_id).toBe('mauro_lopes')
    expect(plan.result.treinadores.map((t) => t.treinador_id)).toContain('treinador_novo')
    expect(plan.result.eventos.filter((e) => String(e.evento_id).startsWith('EV90')).map((e) => e.lado)).toEqual(['clube', 'adversario'])
  })

  it('coluna desconhecida é ignorada e avisada, sem derrubar a importação', () => {
    const read = readCsv('jogador_id,nome,signo\nx,Fulano,leão\n', 'jogadores.csv')
    expect(read.notes.join(' ')).toMatch(/signo/)
    expect(load(read.tables).result.jogadores.length).toBe(1)
  })

  it('JSON inválido e arquivo sem tabela conhecida dão erro claro', () => {
    expect(() => readJson('{nada')).toThrow(/JSON válido/)
    expect(readCsv('a,b\n1,2\n', 'coisas.csv').notes[0]).toMatch(/não reconheci/)
  })

  it('exportação em CSV escreve vazio para o que não foi informado', () => {
    const line = toCsv('partidas', db.partidas.filter((p) => p.partida_id === '2027-28_PL_37')).split('\r\n')[1]
    expect(line).toContain('Everton,Casa,,,,')
  })
})

describe('ciclo da carreira', () => {
  it('carreira nova nasce com clube, treinador, temporada ativa e sem nenhum dado inventado', () => {
    const c = newCareer({ nome: 'Projeto', jogo: 'EA SPORTS FC 27', origem: 'save', clube: 'Grêmio Atlético', cor: '#123456', treinador: 'Fulano de Tal', temporada: '2028/29' }, 'id1')
    expect(c.db.temporadas).toMatchObject([{ temporada_id: '2028-29', clube_id: 'gremio_atletico', treinador_id: 'fulano_de_tal', status: 'ativa' }])
    expect(c.db.elenco.length + c.db.partidas.length + c.db.campanhas.length).toBe(0)
    expect(errorsOf(checkDb(c.db))).toEqual([])
  })

  it('nova temporada encerra a anterior e leva o elenco sem os números de jogo', () => {
    const next = openSeason(db, { temporada: '2028/29', clube_id: 'manchester_united', treinador_id: 'mauro_lopes', copiarElencoDe: '2027-28', encerrarAnteriores: true })
    const squad = next.elenco.filter((e) => e.temporada_id === '2028-29')
    expect(squad.length).toBeGreaterThan(20)
    expect(squad.every((e) => e.jogos == null && e.gols == null && e.assistencias == null)).toBe(true)
    expect(squad.find((e) => e.jogador_id === 'endrick')?.overall_base).toBe(db.elenco.find((e) => e.elenco_id === '2027-28_endrick')?.overall_base)
    expect(next.temporadas.filter((t) => t.status === 'ativa').map((t) => t.temporada_id)).toEqual(['2028-29'])
    expect(errorsOf(checkDb(next))).toEqual([])
    expect(() => openSeason(db, { temporada: '2027-28', clube_id: 'manchester_united', treinador_id: 'mauro_lopes', encerrarAnteriores: false })).toThrow(/já existe/)
  })

  it('a mesma carreira pode trocar de clube e de treinador', () => {
    let next = planImport(db, { clubes: [{ clube_id: 'outro_clube', nome: 'Outro Clube' }], treinadores: [{ treinador_id: 'outro', nome: 'Outro' }] }, 'mesclar').result
    next = openSeason(next, { temporada: '2028/29', clube_id: 'outro_clube', treinador_id: 'outro', encerrarAnteriores: true })
    expect(new Set(next.temporadas.map((t) => t.clube_id)).size).toBe(2)
    expect(errorsOf(checkDb(next))).toEqual([])
  })

  it('não deixa excluir o que outros registros usam e sugere IDs no padrão do acervo', () => {
    expect(dependentsOf(db, 'jogadores', 'endrick').map((d) => d.table)).toEqual(expect.arrayContaining(['elenco', 'transferencias', 'eventos']))
    expect(dependentsOf(db, 'premios', 'PR001')).toEqual([])
    expect(suggestId(db, 'eventos', {})).toBe('EV0163')
    expect(suggestId(db, 'transferencias', {})).toBe('TR023')
    expect(suggestId(db, 'jogadores', { nome: 'Vinícius Júnior' })).toBe('vinicius_junior_2')
    expect(suggestId(db, 'elenco', { temporada_id: '2027-28', jogador_id: 'novo' })).toBe('2027-28_novo')
    expect(seasonId('2028/2029')).toBe('2028-29')
  })

  it('sincronização grava um documento por tabela e não duplica o banco no documento da carreira', () => {
    const docs = docsOf([career])
    expect(docs.has('carreiras/c1/tabelas/partidas')).toBe(true)
    expect(JSON.parse(docs.get('carreiras/c1')!).db).toBeUndefined()
    expect([...docs.keys()].filter((k) => k.includes('/tabelas/')).length).toBe(TABLE_NAMES.filter((t) => db[t].length).length)
  })
})
