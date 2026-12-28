import type { Career, Player, Season } from './types'
import { guessMapping, parseTable, rowsToPlayers } from './importer'
import { nameKey, uid } from './format'

// Carreira de exemplo para explorar o app antes de importar os seus dados.
// Os números são aproximados e inventados para demonstração: não vêm do jogo.
const SQUAD = `Nome;Idade;Posições;GER;Pot;Valor;Salário;Contrato;Situação;Jogos;Gols;Assistências;Nota;Moral
Senne Lammens;24;GOL;80;86;28M;70K;2030;;46;0;0;7,05;4
Altay Bayındır;28;GOL;76;77;6M;50K;2027;;8;0;0;6,70;3
Tom Heaton;40;GOL;68;68;200K;20K;2027;;0;0;0;;3
Diogo Dalot;27;LD LE;81;82;30M;110K;2028;;38;2;5;6,95;4
Noussair Mazraoui;28;LD LE ZAG;81;81;26M;120K;2028;;30;0;3;6,90;3
Patrick Dorgu;21;LE ME;78;86;30M;70K;2030;;33;1;4;6,80;4
Luke Shaw;31;LE ZAG;79;79;10M;150K;2027;;19;0;1;6,75;3
Matthijs de Ligt;27;ZAG;84;85;48M;190K;2029;;41;3;0;7,15;4
Lisandro Martínez;28;ZAG LE;83;83;35M;160K;2027;;29;1;1;7,10;4
Leny Yoro;20;ZAG;80;89;50M;110K;2029;;27;1;0;6,95;4
Harry Maguire;33;ZAG;79;79;5M;150K;2027;;14;2;0;6,85;3
Ayden Heaven;20;ZAG;72;84;8M;30K;2029;;4;0;0;6,60;3
Manuel Ugarte;25;VOL MC;80;83;30M;120K;2029;;35;1;2;6,85;3
Kobbie Mainoo;21;MC VOL;80;88;48M;80K;2027;;31;3;4;6,95;2
Casemiro;34;VOL;80;80;5M;300K;2027;;34;4;2;6,90;3
Bruno Fernandes;32;MEI MC;86;86;40M;250K;2027;;47;17;18;7,65;5
Mason Mount;27;MEI MC;78;79;18M;200K;2028;;21;3;2;6,70;2
Amad Diallo;24;PD MD MEI;82;86;50M;110K;2030;;40;9;11;7,20;4
Bryan Mbeumo;27;PD ATA;84;84;62M;150K;2030;;43;16;8;7,30;4
Matheus Cunha;27;PE MEI ATA;84;84;60M;150K;2030;;42;14;9;7,25;4
Benjamin Šeško;23;ATA;82;88;68M;120K;2030;;44;24;4;7,20;4
Joshua Zirkzee;25;ATA MEI;78;81;24M;100K;2029;;24;5;3;6,65;2
Chido Obi;18;ATA;68;85;4M;8K;2029;Base;2;0;0;;3
Shea Lacey;19;PD;66;83;3M;6K;2028;Base;0;0;0;;3
Toby Collyer;22;VOL MC;70;78;5M;20K;2028;Emprestado fora;0;0;0;;3`

// O que muda da primeira para a segunda temporada do exemplo.
const GROWTH: Record<string, number> = {
  'leny yoro': 3, 'patrick dorgu': 3, 'kobbie mainoo': 3, 'benjamin sesko': 2, 'amad diallo': 2, 'senne lammens': 2,
  'ayden heaven': 4, 'chido obi': 5, 'shea lacey': 4, 'toby collyer': 3, 'bruno fernandes': -1, 'luke shaw': -2,
  'manuel ugarte': 1, 'matthijs de ligt': 1, 'joshua zirkzee': -1,
}
const GONE = ['casemiro', 'tom heaton', 'harry maguire', 'mason mount']
const SIGNINGS = `Nome;Idade;Posições;GER;Pot;Valor;Salário;Contrato
Volante Exemplo;24;VOL MC;83;87;55M;130K;2032
Ponta Exemplo;22;PE ME;80;87;42M;90K;2032`

function parse(tsv: string, known?: Map<string, string>): Player[] {
  const table = parseTable(tsv)
  return rowsToPlayers(table, guessMapping(table.headers), known).players
}

export function demoCareer(): Career {
  const first = parse(SQUAD)
  const known = new Map(first.map((p) => [nameKey(p.name), p.id]))
  const second: Player[] = first
    .filter((p) => !GONE.includes(nameKey(p.name)))
    .map((p): Player => {
      const d = GROWTH[nameKey(p.name)] ?? 0
      const ovr = p.ovr + d
      return {
        ...p, age: p.age + 1, ovr, pot: Math.max(p.pot, ovr),
        value: p.value != null ? Math.round(p.value * (1 + d * 0.12 - (p.age >= 30 ? 0.25 : 0))) : undefined,
        contractEnd: nameKey(p.name) === 'kobbie mainoo' ? 2031 : p.contractEnd,
        status: nameKey(p.name) === 'chido obi' || nameKey(p.name) === 'toby collyer' ? 'elenco' : p.status,
        morale: 4, stats: undefined,
      }
    })
    .concat(parse(SIGNINGS, known))

  const now = new Date().toISOString()
  const season = (label: string, endYear: number, players: Player[], extra: Partial<Season>): Season => ({
    id: uid(), label, endYear, formation: '4-2-3-1', players, competitions: [], transfers: [], targets: [], ...extra,
  })
  return {
    id: 'exemplo-' + uid(),
    name: 'Exemplo: Manchester United',
    club: 'Manchester United',
    game: 'EA SPORTS FC 27',
    currency: '€',
    color: '#c8102e',
    createdAt: now,
    updatedAt: now,
    seasons: [
      season('2026/27', 2027, first, {
        record: { w: 24, d: 8, l: 6, gf: 78, ga: 41 },
        competitions: [
          { id: uid(), name: 'Premier League', result: '3º lugar' },
          { id: uid(), name: 'FA Cup', result: 'Semifinal' },
          { id: uid(), name: 'Liga Europa', result: 'Campeão' },
        ],
        objectives: 'Classificar para a Champions League. Desenvolver dois jogadores da base.',
        transferBudget: 120_000_000,
      }),
      season('2027/28', 2028, second, {
        transfers: [
          { id: uid(), dir: 'compra', name: 'Volante Exemplo', pos: 'CDM', age: 24, ovr: 83, fee: 58_000_000, sellOn: 10, terms: '3 parcelas + bônus por 20 jogos', window: 'verao' },
          { id: uid(), dir: 'compra', name: 'Ponta Exemplo', pos: 'LW', age: 22, ovr: 80, fee: 40_000_000, window: 'verao' },
          { id: uid(), dir: 'venda', name: 'Mason Mount', pos: 'CAM', age: 28, ovr: 78, fee: 20_000_000, window: 'verao' },
        ],
        targets: [
          { id: uid(), name: 'Lateral Exemplo', age: 23, positions: ['LB'], ovr: 82, pot: 86, club: 'Clube X', value: 38_000_000 },
        ],
        transferBudget: 90_000_000,
      }),
    ],
  }
}
