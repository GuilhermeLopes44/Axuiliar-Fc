// Modelo de dados. Tudo é por carreira → temporada → elenco, para servir a qualquer clube e qualquer save.

export type Pos = 'GK' | 'RB' | 'CB' | 'LB' | 'CDM' | 'CM' | 'CAM' | 'RM' | 'LM' | 'RW' | 'LW' | 'ST'

/** Escala 1–5 usada para forma, moral e preparo físico (1 = muito ruim, 5 = excelente). */
export type Level = 1 | 2 | 3 | 4 | 5

export type SquadRole = 'crucial' | 'importante' | 'rodizio' | 'esporadico' | 'promessa'

/** Onde o jogador está nesta temporada. */
export type PlayerStatus = 'elenco' | 'emprestadoPraNos' | 'emprestadoFora' | 'base'

export interface PlayerStats {
  apps?: number
  minutes?: number
  goals?: number
  assists?: number
  cleanSheets?: number
  avgRating?: number
  yellow?: number
  red?: number
}

export interface Player {
  /** Estável entre temporadas da mesma carreira: é o que liga o jogador de um ano ao outro. */
  id: string
  name: string
  number?: number
  age: number
  nationality?: string
  /** Primeira = principal. O FC 27 permite até 7 (1 principal + 6 secundárias). */
  positions: Pos[]
  foot?: 'D' | 'E' | 'A'
  /** GER base. */
  ovr: number
  /** GER dinâmico do FC 27 (base + forma/moral − preparo físico), se você anotar. */
  dynOvr?: number
  /** Potencial. No FC 27 é uma estimativa da comissão e pode subir ou cair. */
  pot: number
  /** Teto da faixa quando o jogo mostra um intervalo (ex.: 85–91). */
  potMax?: number
  value?: number
  wage?: number
  /** Ano em que o contrato termina. */
  contractEnd?: number
  releaseClause?: number
  squadRole?: SquadRole
  /** Texto livre: classificação de elenco (Squad Rank) do FC 27. */
  squadRank?: string
  /** Texto livre: perfil de crescimento (Growth Profile) do FC 27. */
  growthProfile?: string
  /** Texto livre: funções em que tem Role+ / Role++. */
  roles?: string
  form?: Level
  morale?: Level
  fitness?: Level
  status: PlayerStatus
  injuryProne?: boolean
  stats?: PlayerStats
  notes?: string
}

export type TransferDir = 'compra' | 'venda' | 'emprestimoEntrada' | 'emprestimoSaida'

export interface Transfer {
  id: string
  dir: TransferDir
  name: string
  pos?: Pos
  age?: number
  ovr?: number
  club?: string
  fee?: number
  wage?: number
  /** % de revenda futura. */
  sellOn?: number
  /** Valor da cláusula de recompra. */
  buyBack?: number
  /** Parcelas, bônus por desempenho, preferência etc. */
  terms?: string
  window?: 'verao' | 'inverno'
}

/** Jogador observado no mercado. */
export interface Target {
  id: string
  name: string
  age: number
  positions: Pos[]
  ovr: number
  pot: number
  club?: string
  /** Preço pedido ou xTV. */
  value?: number
  wage?: number
  notes?: string
}

export interface CompetitionResult {
  id: string
  name: string
  result: string
}

export interface Season {
  id: string
  /** Ex.: "2026/27". */
  label: string
  /** Ano em que a temporada termina (2026/27 → 2027). Usado nas contas de contrato. */
  endYear: number
  formation: string
  players: Player[]
  competitions: CompetitionResult[]
  record?: { w?: number; d?: number; l?: number; gf?: number; ga?: number }
  transferBudget?: number
  wageBudget?: number
  objectives?: string
  transfers: Transfer[]
  targets: Target[]
  notes?: string
  /** Última leitura escrita pela IA para esta temporada. */
  aiReport?: { text: string; at: string }
}

export interface Career {
  id: string
  name: string
  club: string
  game: string
  manager?: string
  /** Símbolo da moeda (€, £, R$…). */
  currency: string
  /** Cor do clube, usada como destaque da interface. */
  color: string
  /** GER que você quer para um titular. Vazio = média do melhor XI. */
  targetOvr?: number
  seasons: Season[]
  createdAt: string
  updatedAt: string
}
