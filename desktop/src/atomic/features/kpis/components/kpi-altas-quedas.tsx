import { useState } from 'react'

import type { Dimensao, RespostaRelatorio } from '@server/relatorio/api-tipos'
import { fmtMoeda, fmtMoedaCurta, fmtPct } from '@server/relatorio/utils'

import {
  GraficoAltasQuedas,
  type Movimento,
} from '@/shared/graficos/components/grafico-altas-quedas'
import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'
import { Segmentos } from '@/shared/graficos/components/segmentos'

const DIMENSOES: Dimensao[] = ['Clientes', 'Vendedores', 'Produtos']

/** Maiores altas e quedas entre A e B, por cliente, vendedor ou produto. */
export function KpiAltasQuedas({ rel }: { rel: RespostaRelatorio }) {
  const [dim, setDim] = useState<Dimensao>('Clientes')
  const t = rel.variacoes[dim]
  const movimentos: Movimento[] = t.linhas.map((l) => ({
    movimento: l[0] as Movimento['movimento'],
    nome: String(l[1]),
    valorA: l[2] as number,
    valorB: l[3] as number,
    diferenca: l[4] as number,
    variacao: l[5] as number | null,
  }))
  const semB = rel.coberturaB === 'nenhuma'
  return (
    <GraficoMoldura
      altura={300}
      titulo="Maiores altas e quedas"
      acoes={<Segmentos valor={dim} opcoes={DIMENSOES} onChange={setDim} />}
      rodape={`Diferença de valor (${rel.filtro === 'Todos' ? 'faturamento' : rel.filtro.toLowerCase()}) entre ${rel.nomeA} e ${rel.nomeB}.`}
    >
      {semB || !movimentos.length ? (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          {semB
            ? `Sem dados de ${rel.nomeB} para comparar.`
            : 'Sem variações entre os dois períodos.'}
        </div>
      ) : (
        <GraficoAltasQuedas
          movimentos={movimentos}
          nomeA={rel.nomeA}
          nomeB={rel.nomeB}
          formatar={fmtMoeda}
          formatarCurto={fmtMoedaCurta}
          formatarPct={(v) => fmtPct(v, 1, true)}
          inverso={rel.filtro === 'Cancelado'}
        />
      )}
    </GraficoMoldura>
  )
}
