import type { RespostaRelatorio } from '@server/relatorio/api-tipos'
import { fmtMoeda, fmtMoedaCurta } from '@server/relatorio/utils'

import { GraficoBarras } from '@/shared/graficos/components/grafico-barras'
import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'
import { COR } from '@/shared/graficos/constants/grafico'

/** Relatório focado num status: o valor do status por dia, semana ou mês do período. */
export function KpiEvolucao({ rel }: { rel: RespostaRelatorio }) {
  const ev = rel.evolucao
  return (
    <GraficoMoldura altura={320} titulo={`${rel.filtro} por ${ev.colunas[0].toLowerCase()}`}>
      <GraficoBarras
        horizontal={false}
        barras={ev.linhas.map((l) => ({ rotulo: String(l[0]), valor: l[1] as number }))}
        formatar={fmtMoeda}
        formatarCurto={fmtMoedaCurta}
        cor={rel.filtro === 'Cancelado' ? COR.vermelho : COR.azul}
      />
    </GraficoMoldura>
  )
}
