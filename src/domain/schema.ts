// O modelo relacional da plataforma: uma definição por tabela, usada por tudo o que mexe com dados
// (validação, importação, exportação, editor de registros, SQL). Os nomes de tabelas e colunas são
// os mesmos do acervo original do usuário (snake_case em português) e não devem ser renomeados.

export type ColType = 'id' | 'text' | 'int' | 'num' | 'money' | 'date' | 'enum' | 'bool01'

export interface Column {
  name: string
  label: string
  type: ColType
  required?: boolean
  /** Valores aceitos quando type é 'enum'. */
  options?: readonly string[]
  /** Tabela para a qual esta coluna aponta (chave estrangeira). */
  ref?: TableName
  /** Sugestões para campos de texto livre. */
  suggest?: readonly string[]
  help?: string
}

export type TableGroup = 'Carreira' | 'Competições' | 'Elenco' | 'Partidas' | 'Mercado' | 'Acervo'

export interface Table {
  name: TableName
  label: string
  singular: string
  group: TableGroup
  pk: string
  columns: Column[]
  /** Colunas que, juntas, identificam o mesmo fato: duas linhas iguais nelas são provável duplicata. */
  natural?: string[]
  /** Coluna mais legível para listar a linha. */
  title: string
}

export const TABLE_NAMES = [
  'clubes', 'treinadores', 'fontes', 'temporadas', 'objetivos', 'competicoes', 'jogadores', 'campanhas', 'elenco',
  'estatisticas_competicao', 'partidas', 'escalacoes', 'eventos', 'notas', 'metricas_partida', 'confrontos', 'classificacao',
  'boletins', 'rankings', 'transferencias', 'lesoes', 'premios',
] as const
export type TableName = (typeof TABLE_NAMES)[number]

export const STATUS = ['ativa', 'encerrada'] as const
export const TIPO_COMPETICAO = ['Liga', 'Copa', 'Continental', 'Supercopa', 'Pré-temporada', 'Outro'] as const
export const AMBITO = ['Nacional', 'Internacional'] as const
export const MANDO = ['Casa', 'Fora', 'Neutro'] as const
export const RESULTADO = ['V', 'E', 'D'] as const
export const QUALIDADE = ['Registrado', 'Inferido', 'Sem placar'] as const
export const LADO = ['clube', 'adversario'] as const
export const TIPO_TRANSFERENCIA = ['Compra', 'Livre', 'Empréstimo (chegada)', 'Venda', 'Saída', 'Empréstimo'] as const
export const ESTADO_OBJETIVO = ['pendente', 'cumprido', 'não cumprido'] as const
export const NATUREZA_PREMIO = ['Oficial', 'Ranking do jogo', 'Relatado', 'Editorial'] as const
export const TIPO_EVENTO = ['Gol', 'Assistência', 'Pênalti sofrido', 'Cartão amarelo', 'Cartão vermelho', 'Substituição'] as const
export const CONDICAO_ESCALACAO = ['Titular', 'Entrou no jogo', 'Banco'] as const
export const POSICOES = ['GL', 'LD', 'ZAG', 'LE', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'ATA'] as const

const c = (name: string, label: string, type: ColType, extra: Partial<Column> = {}): Column => ({ name, label, type, ...extra })
const pk = (name: string, label = 'ID') => c(name, label, 'id', { required: true })
const fk = (name: string, label: string, ref: TableName, required = false) => c(name, label, 'id', { ref, required })
const fonte = fk('fonte_id', 'Fonte', 'fontes')
const obs = c('observacao', 'Observação', 'text')
const record = [c('jogos', 'Jogos', 'int'), c('vitorias', 'Vitórias', 'int'), c('empates', 'Empates', 'int'), c('derrotas', 'Derrotas', 'int'), c('gols_pro', 'Gols pró', 'int'), c('gols_contra', 'Gols contra', 'int')]

const TABLE_LIST: Table[] = [
  { name: 'clubes', label: 'Clubes', singular: 'clube', group: 'Carreira', pk: 'clube_id', title: 'nome', natural: ['nome'],
    columns: [pk('clube_id'), c('nome', 'Nome', 'text', { required: true }), c('pais', 'País', 'text'), c('cor', 'Cor (hex)', 'text', { help: 'Ex.: #DA291C. Dá o tom da interface.' }), obs] },
  { name: 'treinadores', label: 'Treinadores', singular: 'treinador', group: 'Carreira', pk: 'treinador_id', title: 'nome', natural: ['nome'],
    columns: [pk('treinador_id'), c('nome', 'Nome', 'text', { required: true }), c('nome_no_jogo', 'Nome no jogo', 'text'), obs] },
  { name: 'fontes', label: 'Fontes', singular: 'fonte', group: 'Acervo', pk: 'fonte_id', title: 'descricao',
    columns: [pk('fonte_id'), c('descricao', 'Descrição', 'text', { required: true }), c('localizador', 'Localizador', 'text'), c('tipo', 'Tipo', 'text', { suggest: ['Captura do jogo', 'Relatório anterior', 'Registro anterior', 'Derivado', 'Dados de teste'] })] },
  { name: 'temporadas', label: 'Temporadas', singular: 'temporada', group: 'Carreira', pk: 'temporada_id', title: 'nome',
    columns: [pk('temporada_id', 'ID (AAAA-AA)'), c('nome', 'Nome', 'text'), fk('clube_id', 'Clube', 'clubes'), fk('treinador_id', 'Treinador', 'treinadores'),
      c('status', 'Situação', 'enum', { options: STATUS }), c('recorte_gestao', 'Recorte da gestão', 'text', { help: 'Que parte da temporada os números de gestão cobrem.' }),
      c('j_gestao', 'Jogos (gestão)', 'int'), c('v_gestao', 'Vitórias (gestão)', 'int'), c('e_gestao', 'Empates (gestão)', 'int'), c('d_gestao', 'Derrotas (gestão)', 'int'),
      c('gp_gestao', 'Gols pró (gestão)', 'int'), c('gc_gestao', 'Gols contra (gestão)', 'int'), fonte, obs] },
  { name: 'objetivos', label: 'Objetivos', singular: 'objetivo', group: 'Carreira', pk: 'objetivo_id', title: 'descricao',
    columns: [pk('objetivo_id'), fk('temporada_id', 'Temporada', 'temporadas', true), c('descricao', 'Objetivo', 'text', { required: true }), c('estado', 'Estado', 'enum', { options: ESTADO_OBJETIVO }), fonte, obs] },
  { name: 'competicoes', label: 'Competições', singular: 'competição', group: 'Competições', pk: 'competicao_id', title: 'nome', natural: ['nome'],
    columns: [pk('competicao_id'), c('nome', 'Nome', 'text', { required: true }), c('tipo', 'Tipo', 'enum', { options: TIPO_COMPETICAO }), c('ambito', 'Âmbito', 'enum', { options: AMBITO })] },
  { name: 'jogadores', label: 'Jogadores', singular: 'jogador', group: 'Elenco', pk: 'jogador_id', title: 'nome', natural: ['nome'],
    columns: [pk('jogador_id'), c('nome', 'Nome', 'text', { required: true }), c('posicao_principal', 'Posição principal', 'text', { suggest: POSICOES }),
      c('posicoes_secundarias', 'Outras posições', 'text', { help: 'Siglas separadas por espaço. Ex.: PE MEI' }), c('nacionalidade', 'Nacionalidade', 'text'), obs] },
  { name: 'campanhas', label: 'Campanhas', singular: 'campanha', group: 'Competições', pk: 'campanha_id', title: 'campanha_id', natural: ['temporada_id', 'competicao_id', 'recorte'],
    columns: [pk('campanha_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes', true), c('recorte', 'Recorte', 'text'),
      ...record, c('pontos', 'Pontos', 'int'), c('posicao', 'Posição', 'int'), c('resultado', 'Resultado', 'text', { suggest: ['Campeão', 'Vice', 'Semifinal', 'Quartas', 'Oitavas', 'Eliminado'] }),
      c('titulo', 'Título', 'bool01', { help: '1 quando a campanha terminou com o troféu.' }), fonte, obs] },
  { name: 'elenco', label: 'Elenco por temporada', singular: 'registro de elenco', group: 'Elenco', pk: 'elenco_id', title: 'elenco_id', natural: ['temporada_id', 'jogador_id'],
    columns: [pk('elenco_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('jogador_id', 'Jogador', 'jogadores', true),
      c('jogos', 'Jogos', 'int'), c('gols', 'Gols', 'int'), c('assistencias', 'Assistências', 'int'), c('sem_sofrer_gols', 'Jogos sem sofrer gols', 'int'), c('camisa', 'Camisa', 'int'),
      c('overall_base', 'Overall base', 'int'), c('overall_exibido', 'Overall exibido', 'int'), c('potencial', 'Potencial', 'int'), c('idade', 'Idade', 'int'),
      c('valor_eur', 'Valor de mercado', 'money'), c('salario_eur', 'Salário semanal', 'money'), c('contrato_fim', 'Fim do contrato (ano)', 'int'),
      c('recorte', 'Recorte', 'text'), c('situacao', 'Situação', 'text'), fonte, obs] },
  { name: 'estatisticas_competicao', label: 'Estatísticas por competição', singular: 'estatística', group: 'Elenco', pk: 'estat_id', title: 'estat_id', natural: ['temporada_id', 'competicao_id', 'jogador_id'],
    columns: [pk('estat_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes', true), fk('jogador_id', 'Jogador', 'jogadores', true),
      c('jogos', 'Jogos', 'int'), c('gols', 'Gols', 'int'), c('assistencias', 'Assistências', 'int'), c('sem_sofrer_gols', 'Jogos sem sofrer gols', 'int'),
      c('amarelos', 'Amarelos', 'int'), c('vermelhos', 'Vermelhos', 'int'), c('nota_media', 'Nota média', 'num'), c('recorte', 'Recorte', 'text'), fonte, obs] },
  { name: 'partidas', label: 'Partidas', singular: 'partida', group: 'Partidas', pk: 'partida_id', title: 'partida_id',
    columns: [pk('partida_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes', true), c('rodada_fase', 'Rodada ou fase', 'text'),
      c('data_save', 'Data no save', 'date'), c('adversario', 'Adversário', 'text', { required: true }), c('mando', 'Mando', 'enum', { options: MANDO }),
      c('gols_pro', 'Gols pró', 'int'), c('gols_contra', 'Gols contra', 'int'), c('resultado', 'Resultado', 'enum', { options: RESULTADO, help: 'No tempo de jogo: decisão por pênaltis conta como empate.' }),
      c('penaltis_pro', 'Pênaltis pró', 'int'), c('penaltis_contra', 'Pênaltis contra', 'int'), c('qualidade_placar', 'Qualidade do placar', 'enum', { options: QUALIDADE }), fonte, obs] },
  { name: 'escalacoes', label: 'Escalações', singular: 'escalação', group: 'Partidas', pk: 'escalacao_id', title: 'escalacao_id', natural: ['partida_id', 'jogador_id'],
    columns: [pk('escalacao_id'), fk('partida_id', 'Partida', 'partidas', true), fk('jogador_id', 'Jogador', 'jogadores', true), c('condicao', 'Condição', 'enum', { options: CONDICAO_ESCALACAO }),
      c('posicao', 'Posição no jogo', 'text', { suggest: POSICOES }), c('minutos', 'Minutos em campo', 'int'), fonte, obs] },
  { name: 'eventos', label: 'Eventos de partida', singular: 'evento', group: 'Partidas', pk: 'evento_id', title: 'evento_id',
    columns: [pk('evento_id'), fk('partida_id', 'Partida', 'partidas', true), fk('jogador_id', 'Jogador', 'jogadores'), c('atleta_nome', 'Atleta', 'text'),
      c('lado', 'Lado', 'enum', { options: LADO, required: true }), c('tipo', 'Tipo', 'text', { required: true, suggest: TIPO_EVENTO }), c('minuto', 'Minuto', 'int'),
      c('quantidade', 'Quantidade', 'int', { help: 'Use mais de 1 quando o registro agrupa lances sem minuto.' }), fonte, obs] },
  { name: 'notas', label: 'Notas por partida', singular: 'nota', group: 'Partidas', pk: 'nota_id', title: 'nota_id', natural: ['partida_id', 'jogador_id'],
    columns: [pk('nota_id'), fk('partida_id', 'Partida', 'partidas', true), fk('jogador_id', 'Jogador', 'jogadores', true), c('nota', 'Nota', 'num', { required: true }),
      c('gols', 'Gols', 'int'), c('assistencias', 'Assistências', 'int'), fonte, obs] },
  { name: 'metricas_partida', label: 'Métricas de partida', singular: 'métrica', group: 'Partidas', pk: 'metrica_id', title: 'metrica', natural: ['partida_id', 'lado', 'metrica'],
    columns: [pk('metrica_id'), fk('partida_id', 'Partida', 'partidas', true), c('lado', 'Lado', 'enum', { options: LADO, required: true }), c('metrica', 'Métrica', 'text', { required: true }),
      c('valor', 'Valor', 'num'), c('unidade', 'Unidade', 'text', { suggest: ['n', '%'] }), fonte] },
  { name: 'confrontos', label: 'Confrontos eliminatórios', singular: 'confronto', group: 'Competições', pk: 'confronto_id', title: 'confronto_id',
    columns: [pk('confronto_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes', true), c('fase', 'Fase', 'text'),
      c('adversario', 'Adversário', 'text', { required: true }), c('agregado_pro', 'Agregado pró', 'int'), c('agregado_contra', 'Agregado contra', 'int'), c('resultado', 'Resultado', 'text', { suggest: ['Classificado', 'Eliminado'] }), fonte, obs] },
  { name: 'classificacao', label: 'Classificação', singular: 'linha de classificação', group: 'Competições', pk: 'classificacao_id', title: 'clube', natural: ['temporada_id', 'competicao_id', 'clube'],
    columns: [pk('classificacao_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes', true), c('posicao', 'Posição', 'int', { required: true }),
      c('clube', 'Clube', 'text', { required: true }), ...record, c('pontos', 'Pontos', 'int'), fonte] },
  { name: 'boletins', label: 'Boletins da liga', singular: 'boletim', group: 'Competições', pk: 'boletim_id', title: 'boletim_id',
    columns: [pk('boletim_id'), fk('temporada_id', 'Temporada', 'temporadas', true), c('rodada', 'Rodada', 'int'), c('posicao', 'Posição', 'int'), c('pontos', 'Pontos', 'int'),
      ...record.slice(1), fonte, obs] },
  { name: 'rankings', label: 'Rankings da competição', singular: 'linha de ranking', group: 'Competições', pk: 'ranking_id', title: 'atleta',
    columns: [pk('ranking_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes', true), c('metrica', 'Métrica', 'text', { required: true }),
      c('ordem_tela', 'Ordem na tela', 'int'), c('atleta', 'Atleta', 'text', { required: true }), c('clube', 'Clube', 'text'), c('valor', 'Valor', 'num'), c('jogos', 'Jogos', 'int'), fonte, obs] },
  { name: 'transferencias', label: 'Transferências', singular: 'transferência', group: 'Mercado', pk: 'transferencia_id', title: 'transferencia_id',
    columns: [pk('transferencia_id'), fk('temporada_acordo', 'Temporada do acordo', 'temporadas', true), fk('temporada_chegada', 'Temporada da chegada', 'temporadas'), fk('jogador_id', 'Jogador', 'jogadores', true),
      c('tipo', 'Tipo', 'enum', { options: TIPO_TRANSFERENCIA, required: true }), c('origem', 'Origem', 'text'), c('destino', 'Destino', 'text'),
      c('taxa_eur', 'Taxa', 'money', { help: 'Vazio = taxa não conhecida. Zero = sem custo.' }), c('contrapartida', 'Contrapartida', 'text'), c('data_save', 'Data no save', 'date'), fonte, obs] },
  { name: 'lesoes', label: 'Lesões', singular: 'lesão', group: 'Elenco', pk: 'lesao_id', title: 'lesao_id',
    columns: [pk('lesao_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('jogador_id', 'Jogador', 'jogadores', true), fk('competicao_id', 'Competição', 'competicoes'),
      c('adversario', 'Adversário', 'text'), c('tipo_lesao', 'Tipo de lesão', 'text'), c('dias_previstos', 'Dias previstos', 'int'), c('minuto', 'Minuto', 'int'), fonte, obs] },
  { name: 'premios', label: 'Prêmios', singular: 'prêmio', group: 'Acervo', pk: 'premio_id', title: 'premio',
    columns: [pk('premio_id'), fk('temporada_id', 'Temporada', 'temporadas', true), fk('competicao_id', 'Competição', 'competicoes'), fk('jogador_id', 'Jogador', 'jogadores'),
      c('premio', 'Prêmio', 'text', { required: true }), c('valor', 'Valor', 'num'), c('natureza', 'Natureza', 'enum', { options: NATUREZA_PREMIO, help: 'Editorial = escolha do autor do acervo, não troféu do jogo.' }), fonte, obs] },
]

export const TABLES = Object.fromEntries(TABLE_LIST.map((t) => [t.name, t])) as Record<TableName, Table>
export const tableOf = (name: TableName): Table => TABLES[name]
export const columnOf = (table: TableName, column: string): Column | undefined => TABLES[table].columns.find((x) => x.name === column)
export const isTableName = (s: string): s is TableName => (TABLE_NAMES as readonly string[]).includes(s)

/** "Gols pró", " GOLS_PRO " e "gols pro" viram a mesma chave. */
export const headerKey = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

// Cabeçalhos de versões anteriores do acervo que ainda devem entrar pela importação.
const LEGACY_HEADERS: Partial<Record<TableName, Record<string, string>>> = {
  temporadas: { treinador: 'treinador_id', clube: 'clube_id' },
  elenco: { ger: 'overall_base', overall: 'overall_base', pot: 'potencial', valor: 'valor_eur', salario: 'salario_eur', contrato: 'contrato_fim' },
  jogadores: { posicao: 'posicao_principal', posicoes: 'posicao_principal' },
  transferencias: { taxa: 'taxa_eur', valor: 'taxa_eur' },
}

/** Descobre a coluna do esquema a partir de um cabeçalho de arquivo (nome técnico, rótulo ou sinônimo). */
export function matchColumn(table: TableName, header: string): string | undefined {
  const key = headerKey(header)
  if (!key) return undefined
  const t = TABLES[table]
  return t.columns.find((x) => x.name === key)?.name ?? t.columns.find((x) => headerKey(x.label) === key)?.name ?? LEGACY_HEADERS[table]?.[key]
}

/** Qual tabela um conjunto de cabeçalhos descreve? Vence a que tem a chave primária e mais colunas reconhecidas. */
export function guessTable(headers: string[]): TableName | undefined {
  let best: { name: TableName; score: number } | undefined
  for (const t of TABLE_LIST) {
    const cols = new Set(headers.map((h) => matchColumn(t.name, h)).filter(Boolean))
    if (!cols.has(t.pk)) continue
    const score = cols.size / Math.max(headers.length, 1) + cols.size / t.columns.length
    if (!best || score > best.score) best = { name: t.name, score }
  }
  return best?.name
}
