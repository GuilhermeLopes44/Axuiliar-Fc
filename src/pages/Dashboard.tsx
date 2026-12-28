import type { Career, Season } from '../domain/types'
import type { Analysis } from '../domain/analysis'
import { FORMATION_NAMES } from '../domain/formations'
import { POS_LABEL } from '../domain/positions'
import { money, num } from '../domain/format'
import { useStore } from '../store'
import { Pitch } from '../components/Pitch'
import { Card, Empty, HealthBadge, PosTag, Stat, StatusIcon } from '../components/ui'
import type { PageId } from '../App'

export function Dashboard({ career, season, analysis: a, go }: { career: Career; season: Season; analysis: Analysis; go: (p: PageId) => void }) {
  const updateSeason = useStore((s) => s.updateSeason)
  if (a.kpis.squadSize === 0) {
    return (
      <>
        <h1>{career.club}, {season.label}</h1>
        <div className="mt-6">
          <Empty title="Esta temporada ainda não tem elenco">
            <p>Importe sua planilha ou cadastre os jogadores para o auxiliar começar a ler o time.</p>
            <button className="btn btn-primary mt-4" onClick={() => go('elenco')}>Montar o elenco</button>
          </Empty>
        </div>
      </>
    )
  }

  const best = a.formations[0]
  const worst = a.positions.slice().sort((x, y) => x.health - y.health)
  const weakest = worst[0]
  const headline =
    a.priorities.length === 0
      ? 'Elenco equilibrado: nenhuma posição pede reforço agora.'
      : `${a.priorities.length === 1 ? 'Uma posição pede' : `${a.priorities.length} posições pedem`} atenção. A mais frágil é ${POS_LABEL[weakest.pos]}.`

  return (
    <>
      <h1>{career.club}, {season.label}</h1>
      <p className="mt-1 text-lg text-mute">{headline}</p>

      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="GER do melhor XI" value={num(a.kpis.xiAvg, 1)} hint={`Elenco: ${num(a.kpis.squadAvg, 1)}`} />
        <Stat label="Idade média do XI" value={num(a.kpis.xiAge, 1)} hint={`Elenco: ${num(a.kpis.squadAge, 1)}`} />
        <Stat label="Jogadores" value={a.kpis.squadSize} hint={`${a.kpis.u23} sub-23 com potencial ${a.target}+`} />
        <Stat label="Valor do elenco" value={money(a.kpis.totalValue, career.currency)} />
        <Stat label="Folha salarial" value={money(a.kpis.wageBill, career.currency)} hint="por semana" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <h2>Melhor XI</h2>
            <label className="flex items-center gap-2 text-sm">
              Formação
              <select className="input w-auto" value={season.formation} onChange={(e) => updateSeason({ formation: e.target.value })}>
                {FORMATION_NAMES.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
          </div>
          <Pitch lineup={a.xi} reports={a.positions} onPick={() => go('posicoes')} />
          <p className="mt-2 text-sm text-mute">
            O número é o GER do jogador na vaga; o anel mostra a saúde da posição.
            {best.formation !== season.formation && best.avg - a.kpis.xiAvg >= 0.3 && (
              <> Com este elenco, o {best.formation} renderia mais (GER {num(best.avg, 1)}).{' '}
                <button className="cursor-pointer font-semibold text-ink underline" onClick={() => updateSeason({ formation: best.formation })}>Usar {best.formation}</button>
              </>
            )}
          </p>
        </div>

        <div className="space-y-6">
          <Card title="Onde reforçar primeiro" action={<button className="btn" onClick={() => go('mercado')}>Abrir o plano de mercado</button>}>
            {a.priorities.length === 0 ? (
              <p className="text-mute">Nada urgente. Use a janela para rejuvenescer o elenco ou subir o nível-alvo em Temporada.</p>
            ) : (
              <ol className="space-y-4">
                {a.priorities.slice(0, 4).map((p) => (
                  <li key={p.pos} className="flex gap-3">
                    <PosTag pos={p.pos} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3>{p.title}</h3>
                        <HealthBadge level={p.level} health={p.health} />
                      </div>
                      <p className="text-mute">{p.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card title="Saúde por posição" action={<button className="btn" onClick={() => go('posicoes')}>Ver detalhes</button>}>
            <ul className="space-y-2">
              {worst.map((r) => (
                <li key={r.pos} className="grid grid-cols-[2.6rem_1fr_6.5rem] items-center gap-3" title={r.reasons[0]?.text}>
                  <PosTag pos={r.pos} />
                  <div className="h-2.5 rounded-full bg-chalk">
                    <div className="h-2.5 rounded-r-full" style={{ width: `${Math.max(r.health, 3)}%`, background: '#16201b' }} />
                  </div>
                  <HealthBadge level={r.level} health={r.health} />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Card title={`Alertas (${a.alerts.length})`} className="mt-6">
        {a.alerts.length === 0 ? <p className="text-mute">Sem alertas no momento.</p> : (
          <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
            {a.alerts.slice(0, 12).map((al, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-0.5"><StatusIcon kind={al.severity} /></span>
                <div><div className="font-semibold">{al.title}</div><div className="text-sm text-mute">{al.detail}</div></div>
              </li>
            ))}
          </ul>
        )}
        {a.alerts.length > 12 && <p className="mt-3 text-sm text-mute">E mais {a.alerts.length - 12}. Resolva os primeiros e a lista encolhe.</p>}
      </Card>
    </>
  )
}
