import type { ReactNode } from 'react'

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-5">
      <h2>{title}</h2>
      <div className="mt-2 max-w-[70ch] space-y-2">{children}</div>
    </section>
  )
}

export function Guide() {
  return (
    <>
      <h1>Como o modo carreira do FC 27 funciona</h1>
      <p className="mt-1 max-w-[70ch] text-mute">
        O que mudou no jogo e como este auxiliar leva cada coisa em conta. Resumo de notas da EA e de guias da comunidade;
        a EA não publicou as fórmulas, então trate os números do jogo como estimativas.
      </p>

      <div className="mt-6">
        <Topic title="GER dinâmico">
          <p>O GER de cada jogador agora oscila durante a temporada. Sobre o GER base entram três fatores: forma e moral, que somam ou tiram, e preparo físico, que só tira. Um atacante de 85 em má fase pode entrar em campo valendo 80.</p>
          <p><strong>No app:</strong> as contas de elenco usam o GER base, que é estável. Se você anotar o GER dinâmico, moral, forma e preparo, o painel avisa quem está em má fase, quem está em alta fora do time e quem precisa ser poupado.</p>
        </Topic>

        <Topic title="Potencial dinâmico e perfis de crescimento">
          <p>O teto do jogador deixou de ser fixo: render acima do esperado sobe o potencial, e uma fase ruim longa ou ficar sem jogar derruba. A comissão técnica estima o potencial, por isso ele pode aparecer como uma faixa.</p>
          <p>Há seis perfis de crescimento, que definem quando o jogador evolui, atinge o auge e começa a cair. Alguns estouram cedo; outros seguem melhorando até o fim dos 20.</p>
          <p><strong>No app:</strong> jovens com muito potencial e poucos jogos viram alerta, e o plano de mercado separa quem emprestar de quem merece minutos. O perfil de crescimento é um campo livre na ficha do jogador.</p>
        </Topic>

        <Topic title="Até sete posições por jogador">
          <p>Cada jogador pode ter uma posição principal e até seis secundárias, e jogar numa secundária não tem mais punição: o jogo calcula o GER base de acordo com a posição ocupada.</p>
          <p><strong>No app:</strong> a escalação ideal considera todas as posições cadastradas. Fora delas, o jogador é tratado como improvisado e perde de 1 a 12 pontos conforme a distância da posição de origem.</p>
        </Topic>

        <Topic title="Mercado de transferências">
          <p>As negociações acontecem em etapas ao longo de dias, com clubes rivais podendo entrar na disputa. O preço de referência é o xTV (valor esperado de transferência), que considera idade, potencial e tempo de contrato e muda de uma temporada para outra.</p>
          <p>Os acordos aceitam parcelas, bônus por jogos, gols, assistências e jogos sem sofrer gol, cláusula de recompra e percentual de revenda. A tela de mercado se divide em Observação e Transferências.</p>
          <p><strong>No app:</strong> em Mercado você registra cada negócio com essas condições, acompanha gasto e saldo, e compara os alvos observados com quem já joga na posição.</p>
        </Topic>

        <Topic title="Contratos">
          <p>Jogador no último ano de contrato pode assinar pré-contrato com outro clube nos seis meses finais e sair de graça. Jogador insatisfeito com o papel no elenco ou com poucos minutos perde moral e pode pedir para sair.</p>
          <p><strong>No app:</strong> contrato que acaba na temporada atual pesa na saúde da posição e gera alerta crítico se for de um titular. A lista Renovar contrato ordena por urgência.</p>
        </Topic>

        <Topic title="Classificação de elenco e funções">
          <p>A classificação de elenco (Squad Rank) estima quanto um jogador contribuiria para o seu time, e a precisão depende da sua comissão: técnicos avaliam o elenco atual, olheiros avaliam contratações.</p>
          <p>As funções táticas continuam com três níveis de familiaridade: base, Role+ e Role++. Vale escalar cada um onde ele tem Role+ ou Role++.</p>
          <p><strong>No app:</strong> os dois são campos livres na ficha, para você consultar na hora de decidir.</p>
        </Topic>

        <Topic title="Lesões e imprevistos">
          <p>Lesões agora têm risco de recaída, e os eventos inesperados (lesão em treino, atrito de egos no vestiário) podem ter desdobramentos em vez de acabar em um aviso só.</p>
          <p><strong>No app:</strong> a profundidade de cada posição pesa bastante na nota. Marque quem se machuca com frequência e o painel cobra um reserva à altura.</p>
        </Topic>

        <Topic title="Como a saúde de uma posição é calculada">
          <p>Cada posição da formação começa com 100 pontos e perde por cinco motivos:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Qualidade:</strong> 8 pontos para cada ponto de GER que o titular fica abaixo do nível-alvo (até 40), e 15 se ele joga improvisado.</li>
            <li><strong>Profundidade:</strong> 25 se não há reserva, e 3 por ponto quando o reserva fica mais de 4 abaixo do titular (até 20).</li>
            <li><strong>Idade:</strong> 5 por ano a partir do limite da posição (30 nas laterais e pontas, 31 no meio e no ataque, 32 na zaga e no volante, 34 no gol). Conta pela metade se já há um sucessor jovem no clube.</li>
            <li><strong>Contrato:</strong> 12 se o titular fica sem contrato ao fim da temporada ou está emprestado, 4 se entra no último ano.</li>
            <li><strong>Desempenho:</strong> 8 se a nota média é menor que 6,60 com pelo menos 8 jogos; ganha 4 se passa de 7,40.</li>
          </ul>
          <p>De 82 para cima a posição é forte; de 66 a 81, OK; de 48 a 65 pede atenção; abaixo disso é crítica. O nível-alvo é a média do seu melhor XI, ou o valor que você definir em Temporada.</p>
        </Topic>
      </div>
    </>
  )
}
