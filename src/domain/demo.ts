import { emptyDb, type Career, type Database, type Row } from './model'
import type { TableName } from './schema'

// Carreira de TESTE: clube, jogadores e resultados inventados por um gerador fixo, para experimentar a
// plataforma sem tocar num save real. Tudo aqui cita a fonte TESTE e a carreira nasce com origem "teste".

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const NOMES = ['Caio', 'Ravi', 'Téo', 'Davi', 'Ícaro', 'Noel', 'Benício', 'Otto', 'Luan', 'Yuri', 'Enzo', 'Gael', 'Tomás', 'Raul', 'Hugo', 'Iago', 'Ariel', 'Saulo', 'Dante', 'Levi', 'Nilo', 'Abel']
const SOBRENOMES = ['Aurora', 'Bragança', 'Castelo', 'Duarte', 'Esteves', 'Farias', 'Galvão', 'Horta', 'Ibáñez', 'Jardim', 'Lemos', 'Moura', 'Nóbrega', 'Outeiro', 'Prado', 'Queiroz', 'Rangel', 'Sardinha', 'Teles', 'Uchoa', 'Viana', 'Xavier']
const POSICOES = ['GL', 'GL', 'LD', 'LD', 'ZAG', 'ZAG', 'ZAG', 'ZAG', 'LE', 'LE', 'VOL', 'VOL', 'MC', 'MC', 'MEI', 'PD', 'PD', 'PE', 'PE', 'ATA', 'ATA', 'ATA']
const RIVAIS = ['Boreal SC', 'Atlético Maré', 'Vila Farol', 'Serra Azul', 'Porto Lume', 'União Cerrado', 'Estrela do Vale', 'Litoral FC', 'Real Pinhal', 'Ferroviário Leste', 'Dínamo Planalto']
const id = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_')

export function demoCareer(now = new Date()): Career {
  const rand = rng(20270)
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1))
  const db: Database = emptyDb()
  const add = (t: TableName, row: Row) => { db[t].push(row) }
  const F = 'TESTE'

  add('fontes', { fonte_id: F, descricao: 'Dados fabricados pelo gerador de teste da plataforma', localizador: 'src/domain/demo.ts', tipo: 'Dados de teste' })
  add('clubes', { clube_id: 'aurora_fc', nome: 'Aurora FC', pais: 'Fictício', cor: '#0E8A7A', observacao: 'Clube inventado para teste.' })
  add('treinadores', { treinador_id: 'treinador_teste', nome: 'Treinador de Teste', nome_no_jogo: null, observacao: null })
  add('competicoes', { competicao_id: 'LT', nome: 'Liga de Teste', tipo: 'Liga', ambito: 'Nacional' })
  add('competicoes', { competicao_id: 'CT', nome: 'Copa de Teste', tipo: 'Copa', ambito: 'Nacional' })

  const jogadores = NOMES.map((n, i) => ({ jid: id(`${n} ${SOBRENOMES[i]}`), nome: `${n} ${SOBRENOMES[i]}`, pos: POSICOES[i], idade: int(18, 33), ovr: int(68, 84) }))
  for (const j of jogadores) add('jogadores', { jogador_id: j.jid, nome: j.nome, posicao_principal: j.pos, posicoes_secundarias: j.pos === 'PD' ? 'MD' : j.pos === 'PE' ? 'ME' : j.pos === 'VOL' ? 'MC' : null, nacionalidade: null, observacao: null })

  const seasons = [{ tid: '2030-31', nome: 'Temporada de teste 1', rodadas: 12, status: 'encerrada', saiu: 20, chegou: 21 }, { tid: '2031-32', nome: 'Temporada de teste 2', rodadas: 8, status: 'ativa', saiu: -1, chegou: -1 }]
  let ev = 0
  seasons.forEach((s, si) => {
    const squad = jogadores.filter((_, i) => (si === 0 ? i < 21 : i !== s.saiu && i !== 20) || (si === 1 && i === 21))
    const stats = new Map(squad.map((j) => [j.jid, { jogos: 0, gols: 0, assist: 0, ssg: 0 }]))
    const tally = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 }
    const play = (pid: string, cid: string, fase: string, adversario: string, mando: string) => {
      const gp = int(0, 4), gc = int(0, 2)
      const res = gp > gc ? 'V' : gp < gc ? 'D' : 'E'
      add('partidas', { partida_id: pid, temporada_id: s.tid, competicao_id: cid, rodada_fase: fase, data_save: null, adversario, mando, gols_pro: gp, gols_contra: gc, resultado: res, penaltis_pro: null, penaltis_contra: null, qualidade_placar: 'Registrado', fonte_id: F, observacao: null })
      const onze = [squad[0], ...squad.slice(2).filter(() => rand() < 0.62).slice(0, 10)]
      for (const j of onze) { const st = stats.get(j.jid)!; st.jogos++; if (gc === 0 && j.pos === 'GL') st.ssg++ }
      const atacantes = onze.filter((j) => ['ATA', 'PD', 'PE', 'MEI', 'MC'].includes(j.pos))
      for (let g = 0; g < gp && atacantes.length; g++) {
        const autor = atacantes[Math.min(atacantes.length - 1, Math.floor(rand() * rand() * atacantes.length))]
        const passe = atacantes[int(0, atacantes.length - 1)]
        const minuto = int(3, 90)
        stats.get(autor.jid)!.gols++
        add('eventos', { evento_id: `EV${String(++ev).padStart(4, '0')}`, partida_id: pid, jogador_id: autor.jid, atleta_nome: autor.nome, lado: 'clube', tipo: 'Gol', minuto, quantidade: 1, fonte_id: F, observacao: null })
        if (passe !== autor && rand() < 0.7) { stats.get(passe.jid)!.assist++; add('eventos', { evento_id: `EV${String(++ev).padStart(4, '0')}`, partida_id: pid, jogador_id: passe.jid, atleta_nome: passe.nome, lado: 'clube', tipo: 'Assistência', minuto, quantidade: 1, fonte_id: F, observacao: null }) }
      }
      for (let g = 0; g < gc; g++) add('eventos', { evento_id: `EV${String(++ev).padStart(4, '0')}`, partida_id: pid, jogador_id: null, atleta_nome: `Atacante do ${adversario}`, lado: 'adversario', tipo: 'Gol', minuto: int(3, 90), quantidade: 1, fonte_id: F, observacao: null })
      if (rand() < 0.35) for (const j of onze) add('notas', { nota_id: `${pid}_${j.jid}`, partida_id: pid, jogador_id: j.jid, nota: Math.round((5.8 + rand() * 3.4) * 10) / 10, gols: null, assistencias: null, fonte_id: F, observacao: null })
      return { gp, gc, res }
    }
    for (let r = 1; r <= s.rodadas; r++) {
      const m = play(`${s.tid}_LT_${String(r).padStart(2, '0')}`, 'LT', `Rodada ${String(r).padStart(2, '0')}`, RIVAIS[(r - 1) % RIVAIS.length], r % 2 ? 'Casa' : 'Fora')
      tally.j++; tally.gp += m.gp; tally.gc += m.gc; if (m.res === 'V') tally.v++; else if (m.res === 'E') tally.e++; else tally.d++
      if (r % 4 === 0) add('boletins', { boletim_id: `${s.tid}_B${String(r / 4).padStart(2, '0')}`, temporada_id: s.tid, rodada: r, posicao: int(1, 6), pontos: tally.v * 3 + tally.e, vitorias: tally.v, empates: tally.e, derrotas: tally.d, gols_pro: tally.gp, gols_contra: tally.gc, fonte_id: F, observacao: null })
    }
    const pontos = tally.v * 3 + tally.e
    add('campanhas', { campanha_id: `${s.tid}_LT`, temporada_id: s.tid, competicao_id: 'LT', recorte: 'Clube inteiro', jogos: tally.j, vitorias: tally.v, empates: tally.e, derrotas: tally.d, gols_pro: tally.gp, gols_contra: tally.gc, pontos, posicao: si === 0 ? 2 : null, resultado: si === 0 ? 'Vice' : 'Em andamento', titulo: 0, fonte_id: F, observacao: null })
    if (si === 0) {
      const cup = ['Quartas', 'Semifinal', 'Final'].map((fase, i) => play(`${s.tid}_CT_0${i + 1}`, 'CT', fase, RIVAIS[i + 4], i === 2 ? 'Neutro' : 'Casa'))
      const c = cup.reduce((a, m) => ({ v: a.v + (m.res === 'V' ? 1 : 0), e: a.e + (m.res === 'E' ? 1 : 0), d: a.d + (m.res === 'D' ? 1 : 0), gp: a.gp + m.gp, gc: a.gc + m.gc }), { v: 0, e: 0, d: 0, gp: 0, gc: 0 })
      add('campanhas', { campanha_id: `${s.tid}_CT`, temporada_id: s.tid, competicao_id: 'CT', recorte: 'Clube inteiro', jogos: 3, vitorias: c.v, empates: c.e, derrotas: c.d, gols_pro: c.gp, gols_contra: c.gc, pontos: null, posicao: null, resultado: 'Campeão', titulo: 1, fonte_id: F, observacao: 'Título fabricado para testar o museu.' })
      ;[['Boreal SC', pontos + 3], ['Aurora FC', pontos], ['Atlético Maré', pontos - 2], ['Vila Farol', pontos - 5]].forEach(([clube, p], i) =>
        add('classificacao', { classificacao_id: `${s.tid}_LT_0${i + 1}`, temporada_id: s.tid, competicao_id: 'LT', posicao: i + 1, clube, jogos: tally.j, vitorias: clube === 'Aurora FC' ? tally.v : null, empates: clube === 'Aurora FC' ? tally.e : null, derrotas: clube === 'Aurora FC' ? tally.d : null, gols_pro: clube === 'Aurora FC' ? tally.gp : null, gols_contra: clube === 'Aurora FC' ? tally.gc : null, pontos: p, fonte_id: F }))
    }
    add('temporadas', { temporada_id: s.tid, nome: s.nome, clube_id: 'aurora_fc', treinador_id: 'treinador_teste', status: s.status, recorte_gestao: si === 0 ? 'Temporada inteira' : `Até a rodada ${s.rodadas}`, j_gestao: null, v_gestao: null, e_gestao: null, d_gestao: null, gp_gestao: null, gc_gestao: null, fonte_id: F, observacao: 'Dados de teste.' })
    for (const j of squad) {
      const st = stats.get(j.jid)!
      const ovr = j.ovr + (j.idade <= 23 ? si * int(1, 3) : j.idade >= 31 ? -si * int(0, 2) : 0)
      add('elenco', { elenco_id: `${s.tid}_${j.jid}`, temporada_id: s.tid, jogador_id: j.jid, jogos: st.jogos, gols: st.gols, assistencias: st.assist, sem_sofrer_gols: j.pos === 'GL' ? st.ssg : null, camisa: jogadores.indexOf(j) + 1,
        overall_base: ovr, overall_exibido: ovr, potencial: Math.max(ovr, Math.min(92, ovr + Math.max(0, 27 - j.idade))), idade: j.idade + si, valor_eur: Math.round((ovr - 60) ** 2 * 90_000 * (j.idade + si > 30 ? 0.4 : 1)), salario_eur: (ovr - 55) * 3_000, contrato_fim: 2032 + ((jogadores.indexOf(j) * 7) % 4),
        recorte: 'Temporada inteira', situacao: null, fonte_id: F, observacao: null })
    }
    add('objetivos', { objetivo_id: `${s.tid}_O1`, temporada_id: s.tid, descricao: 'Terminar a liga entre os três primeiros', estado: si === 0 ? 'cumprido' : 'pendente', fonte_id: F, observacao: null })
    add('objetivos', { objetivo_id: `${s.tid}_O2`, temporada_id: s.tid, descricao: 'Chegar à final da copa', estado: si === 0 ? 'cumprido' : 'pendente', fonte_id: F, observacao: null })
  })
  add('transferencias', { transferencia_id: 'TR001', temporada_acordo: '2031-32', temporada_chegada: '2031-32', jogador_id: jogadores[21].jid, tipo: 'Compra', origem: 'Litoral FC', destino: 'Aurora FC', taxa_eur: 18_500_000, contrapartida: null, data_save: '2031-07-10', fonte_id: F, observacao: null })
  add('transferencias', { transferencia_id: 'TR002', temporada_acordo: '2031-32', temporada_chegada: null, jogador_id: jogadores[20].jid, tipo: 'Venda', origem: 'Aurora FC', destino: 'Serra Azul', taxa_eur: 9_000_000, contrapartida: null, data_save: '2031-07-22', fonte_id: F, observacao: null })
  add('lesoes', { lesao_id: 'L001', temporada_id: '2030-31', jogador_id: jogadores[19].jid, competicao_id: 'LT', adversario: 'Vila Farol', tipo_lesao: 'Tornozelo', dias_previstos: 14, minuto: 61, fonte_id: F, observacao: null })
  add('lesoes', { lesao_id: 'L002', temporada_id: '2031-32', jogador_id: jogadores[14].jid, competicao_id: 'LT', adversario: 'Boreal SC', tipo_lesao: 'Coxa', dias_previstos: 21, minuto: 33, fonte_id: F, observacao: null })
  add('premios', { premio_id: 'PR001', temporada_id: '2030-31', competicao_id: 'CT', jogador_id: jogadores[19].jid, premio: 'Artilheiro da copa', valor: null, natureza: 'Ranking do jogo', fonte_id: F, observacao: null })
  const iso = now.toISOString()
  return { id: 'teste-aurora', nome: 'Carreira de teste · Aurora FC', jogo: 'EA SPORTS FC 27', origem: 'teste', descricao: 'Clube e números inventados para experimentar a plataforma. Nada aqui vem de um save.', criadaEm: iso, atualizadaEm: iso, db, log: [{ em: iso, acao: 'criação', detalhe: 'Carreira de teste gerada pela plataforma.' }] }
}
