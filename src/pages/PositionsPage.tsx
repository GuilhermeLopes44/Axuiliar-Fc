import type { Season } from '../domain/types'
import { potOf, type Analysis, type PosReport } from '../domain/analysis'
import { POS_LABEL, POS_NAME } from '../domain/positions'
import { num } from '../domain/format'
import { Card, HealthBadge, LEVEL_COLOR, PosTag } from '../components/ui'

function Row({ label, name, detail, rating }: { label: string; name: string; detail: string; rating?: number }) {
  return (
    <li className="grid grid-cols-[4.6rem_1fr_auto] items-baseline gap-2 py-1.5">
      <span className="text-sm text-mute">{label}</span>
      <span><span className="font-semibold">{name}</span> <span className="text-sm text-mute">{detail}</span></span>
      <span className="figure text-lg">{rating ?? ''}</span>
    </li>
  )
}

function PositionCard({ r, season, analysis }: { r: PosReport; season: Season; analysis: Analysis }) {
  const used = new Set([...r.starters, ...r.backups].map((k) => k.player?.id))
  const others = r.naturals.filter((p) => !used.has(p.id))
  const house = season.players.filter((p) => (p.status === 'base' || p.status === 'emprestadoFora') && p.positions.includes(r.pos))
  return (
    <section className="card overflow-hidden" id={r.pos}>
      <div className="h-1.5" style={{ width: `${r.health}%`, background: LEVEL_COLOR[r.level] }} />
      <div className="p-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2"><PosTag pos={r.pos} /> {POS_NAME[r.pos]}{r.slots > 1 && <span className="text-base font-normal text-mute">{r.slots} vagas</span>}</h2>
          <HealthBadge level={r.level} health={r.health} />
        </header>

        <ul className="mt-3 divide-y divide-[#e8ece8]">
          {r.starters.map((k) => k.player
            ? <Row key={k.slot} label="Titular" name={k.player.name} rating={k.rating} detail={`${k.player.age} anos, pot. ${potOf(k.player)}${k.player.contractEnd ? `, contrato até ${k.player.contractEnd}` : ''}`} />
            : <Row key={k.slot} label="Titular" name="Vaga aberta" detail="ninguém do elenco joga aqui" />)}
          {r.backups.map((k) => <Row key={`b${k.slot}`} label="Reserva" name={k.player!.name} rating={k.rating} detail={`${k.player!.age} anos, pot. ${potOf(k.player!)}${k.penalty >= 2 ? ', improvisado' : ''}`} />)}
          {others.map((p) => {
            const at = analysis.xi.picks.find((k) => k.player?.id === p.id)
            return <Row key={p.id} label="Opção" name={p.name} rating={p.ovr} detail={at ? `titular de ${POS_LABEL[at.pos]}` : `${p.age} anos, pot. ${potOf(p)}`} />
          })}
          {house.map((p) => <Row key={p.id} label={p.status === 'base' ? 'Base' : 'Emprestado'} name={p.name} rating={p.ovr} detail={`${p.age} anos, pot. ${potOf(p)}`} />)}
        </ul>

        {r.reasons.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
            {r.reasons.map((x, i) => (
              <li key={i} className="flex gap-2">
                <span className={`tnum w-9 shrink-0 text-right font-bold ${x.weight > 0 ? 'text-[#b3261e]' : 'text-[#006c10]'}`}>{x.weight > 0 ? '−' : '+'}{num(Math.abs(x.weight))}</span>
                <span>{x.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export function PositionsPage({ season, analysis }: { season: Season; analysis: Analysis }) {
  const sorted = analysis.positions.slice().sort((a, b) => a.health - b.health)
  return (
    <>
      <h1>Posições no {season.formation}</h1>
      <p className="mt-1 max-w-3xl text-mute">
        Da mais frágil para a mais forte. A saúde vai de 0 a 100 e começa em 100: cada problema tira pontos.
        O nível de referência para um titular é GER {analysis.target}.
      </p>
      {analysis.kpis.squadSize === 0 ? (
        <Card className="mt-6"><p className="text-mute">Cadastre o elenco para ver a leitura por posição.</p></Card>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">{sorted.map((r) => <PositionCard key={r.pos} r={r} season={season} analysis={analysis} />)}</div>
      )}
    </>
  )
}
