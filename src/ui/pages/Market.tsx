import { useState } from 'react'
import { seasonLabel, previousSeason, seasonsOf } from '../../domain/analytics'
import { balanceOf, balances, dealsOf, signingReviews, squadTurnover, type Deal, type SigningReview } from '../../domain/market'
import type { PageProps } from '../App'
import { Card, DataTable, Empty, Missing, Money, Note, PlayerLink, Pos, Stat, Tabs, V, eurShort, nf, pct, type Col } from '../components/ui'
import { GroupedBars, SERIES } from '../components/charts'
import { useRecordForm } from '../components/RecordForm'

const USO = { Titular: 'chip-win', 'Rotação': 'chip-info', 'Pouco utilizado': 'chip-warn', 'Sem dados': '' } as const

export function Market({ db, tid }: PageProps) {
  const form = useRecordForm()
  const [tab, setTab] = useState<'chegadas' | 'saidas'>('chegadas')
  const deals = dealsOf(db, tid)
  const bal = balanceOf(db, tid)
  const all = balances(db)
  const reviews = signingReviews(db).filter((r) => r.temporada === tid)
  const prev = previousSeason(db, tid)
  const turn = prev ? squadTurnover(db, prev.temporada_id, tid) : undefined
  const list = deals.filter((d) => d.direcao === (tab === 'chegadas' ? 'chegada' : 'saida'))
  const add = () => form.open({ table: 'transferencias', defaults: { temporada_acordo: tid, temporada_chegada: tid, tipo: 'Compra' } })
  const cols: Col<Deal>[] = [
    { key: 'j', label: 'Jogador', sort: (d) => d.jogador?.nome, render: (d) => <PlayerLink id={d.jogador_id}>{d.jogador?.nome ?? d.jogador_id}</PlayerLink> },
    { key: 'p', label: 'Pos.', sort: (d) => d.jogador?.posicao_principal, render: (d) => <Pos p={d.jogador?.posicao_principal} /> },
    { key: 't', label: 'Tipo', sort: (d) => d.tipo, render: (d) => <span className="chip">{d.tipo}</span> },
    { key: 'r', label: tab === 'chegadas' ? 'Veio de' : 'Foi para', sort: (d) => (tab === 'chegadas' ? d.origem : d.destino), render: (d) => (tab === 'chegadas' ? d.origem : d.destino) ?? <Missing why="Clube não registrado" /> },
    { key: 'x', label: 'Taxa', num: true, sort: (d) => d.taxa_eur, render: (d) => <b><Money v={d.taxa_eur} why={d.contrapartida ?? 'Taxa não registrada'} /></b> },
    { key: 'c', label: 'Condições', render: (d) => <span className="text-[0.86rem] text-muted">{[d.contrapartida, d.temporada_acordo !== d.temporada ? `acordo em ${seasonLabel(d.temporada_acordo)}` : '', d.observacao].filter(Boolean).join(' · ')}</span> },
    { key: 'e', label: '', render: (d) => <button className="btn btn-ghost btn-sm" aria-label={`Editar negócio de ${d.jogador?.nome ?? d.jogador_id}`} onClick={() => form.open({ table: 'transferencias', row: db.transferencias.find((t) => t.transferencia_id === d.transferencia_id) })}>Editar</button> },
  ]
  const rcols: Col<SigningReview>[] = [
    { key: 'j', label: 'Contratação', sort: (r) => r.deal.jogador?.nome, render: (r) => <PlayerLink id={r.deal.jogador_id}>{r.deal.jogador?.nome ?? r.deal.jogador_id}</PlayerLink> },
    { key: 'x', label: 'Taxa', num: true, sort: (r) => r.deal.taxa_eur, render: (r) => <Money v={r.deal.taxa_eur} why={r.deal.contrapartida ?? 'Taxa não registrada'} /> },
    { key: 'g', label: 'Jogos', num: true, sort: (r) => r.jogos, render: (r) => <V v={r.jogos} why="Sem números no elenco da temporada" /> },
    { key: 'u', label: 'Uso', sort: (r) => r.participacao, render: (r) => <span className={`chip ${USO[r.uso]}`} title={r.participacao != null ? `${pct(r.participacao, 0)} dos jogos de quem mais atuou` : 'Sem jogos registrados'}>{r.uso}</span> },
    { key: 'ga', label: 'G+A', num: true, title: 'Gols + assistências na temporada de chegada', sort: (r) => r.ga, render: (r) => <b><V v={r.ga} /></b> },
    { key: 'gaj', label: 'G+A/J', num: true, sort: (r) => r.gaPorJogo, render: (r) => <V v={r.gaPorJogo} digits={2} /> },
    { key: 'c', label: 'Custo por G+A', num: true, title: 'Taxa ÷ (gols + assistências). Só existe com taxa maior que zero e pelo menos uma participação.', sort: (r) => r.custoPorGa, render: (r) => <Money v={r.custoPorGa} why="Precisa de taxa e de pelo menos um gol ou assistência" /> },
    { key: 'p', label: 'Prêmios', render: (r) => r.premios.length ? <span className="text-[0.86rem]">{r.premios.map((p) => p.premio).join(', ')}</span> : <span className="text-faint">nenhum</span> },
  ]

  return (
    <div className="grid gap-5">
      <Card title={`Janela de ${seasonLabel(tid)}`} hint="As taxas contam na temporada em que o jogador chega. Trocas e negócios sem valor registrado ficam fora da soma e são contados à parte." actions={<button className="btn btn-primary" onClick={add}>Registrar negócio</button>}>
        {deals.length === 0 ? <p className="text-muted">Nenhum negócio registrado nesta temporada.</p> : (
          <div className="grid grid-cols-2 gap-x-5 gap-y-5 lg:grid-cols-[1.3fr_1.3fr_1.5fr_0.7fr_0.7fr]">
            <Stat label="Investido em chegadas" accent sub={bal.chegadasSemTaxa ? `${bal.chegadasSemTaxa} sem taxa registrada` : 'todas com taxa registrada'}><Money v={bal.gasto} /></Stat>
            <Stat label="Recebido em vendas" sub={bal.saidasSemTaxa ? `${bal.saidasSemTaxa} sem taxa registrada` : undefined}><Money v={bal.receita} why="Nenhuma venda com valor registrado" /></Stat>
            <Stat label="Saldo das taxas conhecidas" sub="recebido − investido">{bal.saldo == null ? <Missing /> : <span className="whitespace-nowrap" title={`€ ${nf(bal.saldo)}`} style={{ color: bal.saldo < 0 ? '#ff8a84' : 'var(--win)' }}>{bal.saldo < 0 ? '−' : '+'}{eurShort(Math.abs(bal.saldo))}</span>}</Stat>
            <Stat label="Chegadas">{bal.chegadas}</Stat>
            <Stat label="Saídas">{bal.saidas}</Stat>
          </div>
        )}
      </Card>

      {deals.length === 0 ? <Empty title="Sem movimentação" action={<button className="btn btn-primary" onClick={add}>Registrar negócio</button>}>Compras, vendas e empréstimos entram aqui com clube de origem, destino, taxa e condições.</Empty> : (
        <Card pad={false} title="Compras, vendas e empréstimos" actions={<Tabs label="Direção" value={tab} onChange={setTab} options={[{ id: 'chegadas', label: 'Chegadas', count: bal.chegadas }, { id: 'saidas', label: 'Saídas', count: bal.saidas }]} />}>
          <div className="px-1 pb-2"><DataTable caption={tab === 'chegadas' ? 'Chegadas da temporada' : 'Saídas da temporada'} rows={list} cols={cols} rowKey={(d) => d.transferencia_id} initial={{ key: 'x', dir: 'desc' }} empty={tab === 'chegadas' ? 'Nenhuma chegada registrada.' : 'Nenhuma saída registrada.'} /></div>
        </Card>
      )}

      <Card pad={false} title="Avaliação das contratações" hint="O que cada chegada entregou na temporada em que chegou. Uso: titular a partir de 60% dos jogos de quem mais atuou, rotação de 30% a 60%, abaixo disso pouco utilizado.">
          <div className="px-1 pb-2"><DataTable caption="Avaliação das contratações" rows={reviews} cols={rcols} rowKey={(r) => r.deal.transferencia_id} initial={{ key: 'ga', dir: 'desc' }} empty="Nenhuma chegada nesta temporada para avaliar." /></div>
      </Card>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card className="self-start" title="Histórico financeiro" hint="Taxas conhecidas por temporada, em milhões de euros. O acervo não traz salários nem o orçamento do clube.">
          {all.every((b) => b.gasto == null && b.receita == null) ? <p className="text-muted">Nenhuma taxa registrada na carreira.</p> : (
            <GroupedBars caption="Investido e recebido por temporada, em milhões de euros" names={['Investido', 'Recebido']} colors={[SERIES.main, SERIES.other]} unit=" mi" format={(v) => nf(v, 1)}
              groups={all.map((b) => ({ label: seasonLabel(b.temporada_id), values: [b.gasto == null ? null : b.gasto / 1e6, b.receita == null ? null : b.receita / 1e6], note: `${b.chegadas} chegadas, ${b.saidas} saídas` }))} />
          )}
        </Card>
        <Card title="Evolução do elenco" hint={turn ? `Quem ficou, chegou e saiu entre ${seasonLabel(prev!.temporada_id)} e ${seasonLabel(tid)}, pelo registro de elenco das duas temporadas.` : undefined}>
        {!turn ? <p className="text-muted">A comparação aparece a partir da segunda temporada da carreira.</p> : (
          <div className="grid gap-5 md:grid-cols-[1.7fr_1fr_1fr]">
            {([['Ficaram', turn.ficaram, ''], ['Chegaram', turn.chegaram, 'chip-win'], ['Saíram', turn.sairam, 'chip-loss']] as const).map(([label, lines, tone]) => (
              <div key={label}>
                <h3 className="mb-2 flex items-center gap-2">{label}<span className={`chip ${tone}`}>{lines.length}</span></h3>
                {lines.length === 0 ? <p className="text-muted">Ninguém.</p> : <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">{lines.map((l) => <li key={l.jogador.jogador_id} className="chip"><a href={`#elenco/${encodeURIComponent(l.jogador.jogador_id)}`}>{l.jogador.nome}</a></li>)}</ul>}
              </div>
            ))}
          </div>
        )}
      </Card>
      </div>
      {seasonsOf(db).length > 1 && <Note>Empréstimos de saída e contratos fechados para a temporada seguinte aparecem na temporada em que o jogador de fato muda de clube.</Note>}
      {form.node}
    </div>
  )
}
