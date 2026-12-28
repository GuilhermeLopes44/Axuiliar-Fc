import { useMemo, useState } from 'react'
import type { Career, Player, Season } from '../domain/types'
import { analyze, potOf } from '../domain/analysis'
import { careerTrend, compareSeasons } from '../domain/compare'
import { money, num, signed } from '../domain/format'
import { Card, Empty, HealthBadge, PosTag } from '../components/ui'
import { DeltaBars, TrendChart } from '../components/charts'

function People({ list, empty }: { list: Player[]; empty: string }) {
  if (list.length === 0) return <p className="text-mute">{empty}</p>
  return (
    <ul className="space-y-2">
      {list.map((p) => (
        <li key={p.id} className="flex items-center gap-2">
          <PosTag pos={p.positions[0]} />
          <span className="font-semibold">{p.name}</span>
          <span className="text-sm text-mute">{p.age} anos, GER {p.ovr}, pot. {potOf(p)}</span>
        </li>
      ))}
    </ul>
  )
}

export function Evolution({ career, season }: { career: Career; season: Season }) {
  const filled = career.seasons.filter((s) => s.players.length > 0)
  const idx = filled.findIndex((s) => s.id === season.id)
  const [fromId, setFromId] = useState<string | undefined>()
  const to = idx >= 0 ? season : filled[filled.length - 1]
  const from = filled.find((s) => s.id === fromId) ?? filled[Math.max(0, filled.indexOf(to) - 1)]

  const trend = useMemo(() => careerTrend(career.seasons, career.targetOvr), [career])
  const cmp = useMemo(() => (from && to && from.id !== to.id ? compareSeasons(from, to) : undefined), [from, to])
  const health = useMemo(() => {
    if (!from || !to || from.id === to.id) return []
    const a = analyze(from, career), b = analyze(to, career)
    return b.positions.map((r) => ({ now: r, before: a.positions.find((x) => x.pos === r.pos) })).sort((x, y) => x.now.health - y.now.health)
  }, [from, to, career])

  if (filled.length < 2 || !cmp) {
    return (
      <>
        <h1>Evolução da carreira</h1>
        <div className="mt-6">
          <Empty title="Precisa de duas temporadas com elenco">
            Quando a segunda temporada tiver jogadores, aqui aparece quem evoluiu, quem caiu, quem chegou e quem saiu.
            Crie a próxima em Temporada.
          </Empty>
        </div>
      </>
    )
  }

  const moved = cmp.stayed.filter((d) => d.dOvr !== 0)
  const maxDelta = Math.max(...moved.map((d) => Math.abs(d.dOvr)), 1)
  const cur = career.currency
  const avgGrowth = cmp.stayed.length ? cmp.stayed.reduce((s, d) => s + d.dOvr, 0) / cmp.stayed.length : 0

  return (
    <>
      <h1>Evolução da carreira</h1>
      <p className="mt-1 text-mute">Como o elenco mudou de uma temporada para outra.</p>

      <Card title="A carreira em números" className="mt-6">
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <TrendChart title="GER do melhor XI" points={trend.map((t) => ({ label: t.label, value: t.xiAvg }))} format={(v) => num(v, 1)} />
          <TrendChart title="Idade média do elenco" points={trend.map((t) => ({ label: t.label, value: t.squadAge }))} format={(v) => num(v, 1)} />
          <TrendChart title="Valor do elenco" points={trend.map((t) => ({ label: t.label, value: t.totalValue }))} format={(v) => money(v, cur)} />
          <TrendChart title="Saúde da posição mais frágil" points={trend.map((t) => ({ label: t.label, value: t.weakest }))} format={(v) => num(v)} />
        </div>
      </Card>

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <h2>Comparar</h2>
        <select className="input w-auto" value={from.id} onChange={(e) => setFromId(e.target.value)} aria-label="Temporada de origem">
          {filled.filter((s) => s.id !== to.id).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <span>com {to.label}</span>
      </div>

      <Card title="Quem mudou de GER" className="mt-4">
        <p className="mb-3 text-mute">
          Dos {cmp.stayed.length} que ficaram, {moved.filter((d) => d.dOvr > 0).length} subiram e {moved.filter((d) => d.dOvr < 0).length} caíram.
          Variação média: {signed(avgGrowth, 1)}.
        </p>
        {moved.length === 0 ? <p className="text-mute">Ninguém mudou de GER entre as duas temporadas.</p> : (
          <DeltaBars max={maxDelta} rows={moved.map((d) => ({ key: d.id, label: d.name, detail: `${d.before.ovr} para ${d.after.ovr}`, delta: d.dOvr }))} />
        )}
      </Card>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card title={`Chegaram (${cmp.arrived.length})`}><People list={cmp.arrived} empty="Ninguém novo." /></Card>
        <Card title={`Saíram (${cmp.left.length})`}><People list={cmp.left} empty="Ninguém saiu." /></Card>
      </div>

      <Card title="Saúde das posições" className="mt-6">
        <div className="overflow-x-auto">
          <table className="grid-table">
            <thead><tr><th>Posição</th><th className="num">{from.label}</th><th className="num">{to.label}</th><th className="num">Mudou</th><th>Hoje</th></tr></thead>
            <tbody>
              {health.map(({ now, before }) => (
                <tr key={now.pos}>
                  <td><PosTag pos={now.pos} /></td>
                  <td className="num">{before ? before.health : '–'}</td>
                  <td className="num font-bold">{now.health}</td>
                  <td className="num">{before ? signed(now.health - before.health) : '–'}</td>
                  <td><HealthBadge level={now.level} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {from.formation !== to.formation && <p className="mt-3 text-sm text-mute">As formações são diferentes ({from.formation} e {to.formation}); posições que só existem em uma delas ficam sem comparação.</p>}
      </Card>
    </>
  )
}
