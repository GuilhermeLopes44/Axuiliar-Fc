import type { Lineup } from '../../domain/planner/lineup'
import type { PosReport } from '../../domain/planner/analysis'
import { slotsOf } from '../../domain/planner/formations'
import { POS_LABEL } from '../../domain/planner/positions'
import { LEVEL_COLOR } from './ui'

const short = (name: string) => {
  const parts = name.trim().split(/\s+/)
  return parts.length > 1 ? parts.slice(1).join(' ') : name
}

/** O campo com o melhor XI. O anel de cada jogador mostra a saúde da posição dele. */
export function Pitch({ lineup, reports, onPick }: { lineup: Lineup; reports: PosReport[]; onPick?: (pos: PosReport) => void }) {
  const slots = slotsOf(lineup.formation)
  const W = 100
  const H = 138
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full rounded-lg" role="img" aria-label={`Melhor escalação no ${lineup.formation}`}>
      <rect width={W} height={H} fill="#12382a" />
      {[0, 2, 4, 6, 8].map((i) => <rect key={i} y={(i * H) / 10} width={W} height={H / 10} fill="#154232" />)}
      <g fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.4">
        <rect x="3" y="3" width={W - 6} height={H - 6} />
        <path d={`M3 ${H / 2}H${W - 3}`} />
        <circle cx={W / 2} cy={H / 2} r="11" />
        <rect x="24" y="3" width="52" height="18" />
        <rect x="38" y="3" width="24" height="7" />
        <rect x="24" y={H - 21} width="52" height="18" />
        <rect x="38" y={H - 10} width="24" height="7" />
      </g>
      {lineup.picks.map((k) => {
        const s = slots[k.slot]
        const x = 6 + (s.x / 100) * (W - 12)
        const y = H - 13 - (s.y / 100) * (H - 26)
        const rep = reports.find((r) => r.pos === k.pos)
        const ring = rep ? LEVEL_COLOR[rep.level] : '#8d96a0'
        return (
          <g key={k.slot} transform={`translate(${x} ${y})`} onClick={() => rep && onPick?.(rep)} className={onPick ? 'cursor-pointer' : undefined}>
            <title>{k.player ? `${k.player.name} · ${POS_LABEL[k.pos]} · overall ${k.rating}` : `${POS_LABEL[k.pos]} sem jogador`}</title>
            <circle r="6.2" fill={ring} />
            <circle r="4.9" fill={k.player ? '#ffffff' : '#12382a'} stroke={k.player ? 'none' : '#ffffff'} strokeWidth="0.4" strokeDasharray="1 1" />
            <text y="1.7" textAnchor="middle" fontSize="5" fontWeight="700" fill="#16201b" style={{ fontStretch: '68%' }}>{k.player ? k.rating : '?'}</text>
            <text y="-7.6" textAnchor="middle" fontSize="2.7" fontWeight="700" fill="#ffffff" fillOpacity="0.8" style={{ fontStretch: '72%' }}>{POS_LABEL[k.pos]}</text>
            <text y="10.2" textAnchor="middle" fontSize="3.1" fontWeight="600" fill="#ffffff" style={{ fontStretch: '72%' }}>{k.player ? short(k.player.name).slice(0, 14) : 'vaga aberta'}</text>
          </g>
        )
      })}
    </svg>
  )
}
