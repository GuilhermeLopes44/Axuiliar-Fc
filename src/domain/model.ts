import { TABLE_NAMES, TABLES, type TableName } from './schema'

// Regra do acervo: célula vazia (null) = não informado ou não se aplica. Zero é um valor observado.
// Nenhum cálculo pode trocar null por zero.
export type Value = string | number | null
export type Row = Record<string, Value>
export type Database = Record<TableName, Row[]>

type N = number | null
type S = string | null

export interface Clube { clube_id: string; nome: string; pais: S; cor: S; observacao: S }
export interface Treinador { treinador_id: string; nome: string; nome_no_jogo: S; observacao: S }
export interface Fonte { fonte_id: string; descricao: string; localizador: S; tipo: S }
export interface Temporada { temporada_id: string; nome: S; clube_id: S; treinador_id: S; status: S; recorte_gestao: S; j_gestao: N; v_gestao: N; e_gestao: N; d_gestao: N; gp_gestao: N; gc_gestao: N; fonte_id: S; observacao: S }
export interface Objetivo { objetivo_id: string; temporada_id: string; descricao: string; estado: S; fonte_id: S; observacao: S }
export interface Competicao { competicao_id: string; nome: string; tipo: S; ambito: S }
export interface Jogador { jogador_id: string; nome: string; posicao_principal: S; posicoes_secundarias: S; nacionalidade: S; observacao: S }
export interface Campanha { campanha_id: string; temporada_id: string; competicao_id: string; recorte: S; jogos: N; vitorias: N; empates: N; derrotas: N; gols_pro: N; gols_contra: N; pontos: N; posicao: N; resultado: S; titulo: N; fonte_id: S; observacao: S }
export interface Elenco { elenco_id: string; temporada_id: string; jogador_id: string; jogos: N; gols: N; assistencias: N; sem_sofrer_gols: N; camisa: N; overall_base: N; overall_exibido: N; potencial: N; idade: N; valor_eur: N; salario_eur: N; contrato_fim: N; recorte: S; situacao: S; fonte_id: S; observacao: S }
export interface EstatCompeticao { estat_id: string; temporada_id: string; competicao_id: string; jogador_id: string; jogos: N; gols: N; assistencias: N; sem_sofrer_gols: N; amarelos: N; vermelhos: N; nota_media: N; recorte: S; fonte_id: S; observacao: S }
export interface Partida { partida_id: string; temporada_id: string; competicao_id: string; rodada_fase: S; data_save: S; adversario: string; mando: S; gols_pro: N; gols_contra: N; resultado: S; penaltis_pro: N; penaltis_contra: N; qualidade_placar: S; fonte_id: S; observacao: S }
export interface Escalacao { escalacao_id: string; partida_id: string; jogador_id: string; condicao: S; posicao: S; minutos: N; fonte_id: S; observacao: S }
export interface Evento { evento_id: string; partida_id: string; jogador_id: S; atleta_nome: S; lado: string; tipo: string; minuto: N; quantidade: N; fonte_id: S; observacao: S }
export interface Nota { nota_id: string; partida_id: string; jogador_id: string; nota: number; gols: N; assistencias: N; fonte_id: S; observacao: S }
export interface Metrica { metrica_id: string; partida_id: string; lado: string; metrica: string; valor: N; unidade: S; fonte_id: S }
export interface Confronto { confronto_id: string; temporada_id: string; competicao_id: string; fase: S; adversario: string; agregado_pro: N; agregado_contra: N; resultado: S; fonte_id: S; observacao: S }
export interface Classificacao { classificacao_id: string; temporada_id: string; competicao_id: string; posicao: number; clube: string; jogos: N; vitorias: N; empates: N; derrotas: N; gols_pro: N; gols_contra: N; pontos: N; fonte_id: S }
export interface Boletim { boletim_id: string; temporada_id: string; rodada: N; posicao: N; pontos: N; vitorias: N; empates: N; derrotas: N; gols_pro: N; gols_contra: N; fonte_id: S; observacao: S }
export interface Ranking { ranking_id: string; temporada_id: string; competicao_id: string; metrica: string; ordem_tela: N; atleta: string; clube: S; valor: N; jogos: N; fonte_id: S; observacao: S }
export interface Transferencia { transferencia_id: string; temporada_acordo: string; temporada_chegada: S; jogador_id: string; tipo: string; origem: S; destino: S; taxa_eur: N; contrapartida: S; data_save: S; fonte_id: S; observacao: S }
export interface Lesao { lesao_id: string; temporada_id: string; jogador_id: string; competicao_id: S; adversario: S; tipo_lesao: S; dias_previstos: N; minuto: N; fonte_id: S; observacao: S }
export interface Premio { premio_id: string; temporada_id: string; competicao_id: S; jogador_id: S; premio: string; valor: N; natureza: S; fonte_id: S; observacao: S }

export interface Tables {
  clubes: Clube; treinadores: Treinador; fontes: Fonte; temporadas: Temporada; objetivos: Objetivo; competicoes: Competicao; jogadores: Jogador
  campanhas: Campanha; elenco: Elenco; estatisticas_competicao: EstatCompeticao; partidas: Partida; escalacoes: Escalacao; eventos: Evento; notas: Nota; metricas_partida: Metrica
  confrontos: Confronto; classificacao: Classificacao; boletins: Boletim; rankings: Ranking; transferencias: Transferencia; lesoes: Lesao; premios: Premio
}

/** De onde vêm os números da carreira: do save do usuário ou de um conjunto fabricado para testar a plataforma. */
export type Origem = 'save' | 'teste'

export interface LogEntry { em: string; acao: string; detalhe: string }

export interface Career {
  id: string
  nome: string
  jogo: string
  origem: Origem
  descricao?: string
  criadaEm: string
  atualizadaEm: string
  db: Database
  log: LogEntry[]
  /** Leituras escritas pela IA, por temporada. São texto de apoio, nunca entram nas tabelas. */
  leituras?: Record<string, { texto: string; em: string }>
}

export const emptyDb = (): Database => Object.fromEntries(TABLE_NAMES.map((t) => [t, []])) as unknown as Database

/** Leitura tipada de uma tabela. As linhas são objetos simples; o tipo descreve o que a validação garante. */
export const rows = <K extends TableName>(db: Database, table: K): Tables[K][] => (db[table] ?? []) as unknown as Tables[K][]

export const pkOf = (table: TableName, row: Row): string => String(row[TABLES[table].pk] ?? '')

export function byId<K extends TableName>(db: Database, table: K): Map<string, Tables[K]> {
  const key = TABLES[table].pk
  return new Map(rows(db, table).map((r) => [String((r as unknown as Row)[key]), r]))
}

/** Linha com todas as colunas do esquema, na ordem do esquema; o que faltar vira null. */
export function shape(table: TableName, row: Row): Row {
  const out: Row = {}
  for (const col of TABLES[table].columns) out[col.name] = row[col.name] ?? null
  return out
}

export function upsert(db: Database, table: TableName, row: Row): Database {
  const id = pkOf(table, row)
  const list = db[table] ?? []
  const i = list.findIndex((r) => pkOf(table, r) === id)
  const next = shape(table, row)
  return { ...db, [table]: i < 0 ? [...list, next] : list.map((r, k) => (k === i ? next : r)) }
}

export const remove = (db: Database, table: TableName, id: string): Database => ({ ...db, [table]: (db[table] ?? []).filter((r) => pkOf(table, r) !== id) })

export const countRows = (db: Database): number => TABLE_NAMES.reduce((n, t) => n + (db[t]?.length ?? 0), 0)

/** Texto → identificador estável: "Vinícius Júnior" → "vinicius_junior". */
export const slug = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

/** Próximo ID numerado no padrão da tabela: EV0162 → EV0163. Sem padrão, usa o prefixo dado. */
export function nextId(db: Database, table: TableName, prefix: string): string {
  let max = 0
  let width = 3
  for (const r of db[table] ?? []) {
    const m = pkOf(table, r).match(new RegExp(`^${prefix}(\\d+)$`))
    if (m) { max = Math.max(max, Number(m[1])); width = Math.max(width, m[1].length) }
  }
  return prefix + String(max + 1).padStart(width, '0')
}
