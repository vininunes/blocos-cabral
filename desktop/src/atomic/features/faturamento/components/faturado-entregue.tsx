import type { Tabela } from '@server/relatorio/api-tipos'
import { fmtMoeda, fmtMoedaCurta } from '@server/relatorio/utils'

import { GraficoBarrasAgrupadas } from '@/shared/graficos/components/grafico-barras-agrupadas'
import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'
import { COR } from '@/shared/graficos/constants/grafico'
import { coluna } from '@/shared/tabela/helpers/coluna'

/** Faturado (notas) x Entregue (pedidos) por dia, semana ou mês do período. */
export function FaturadoEntregue({ evolucao }: { evolucao: Tabela }) {
  const eixo = evolucao.colunas[0]
  return (
    <GraficoMoldura
      altura={340}
      titulo={`Faturado (notas) x Entregue (pedidos) por ${eixo.toLowerCase()}`}
    >
      <GraficoBarrasAgrupadas
        categorias={evolucao.linhas.map((l) => String(l[0]))}
        series={[
          { nome: 'Faturado', cor: COR.azul, valores: coluna(evolucao, 'Faturado') as number[] },
          { nome: 'Entregue', cor: COR.cinza, valores: coluna(evolucao, 'Entregue') as number[] },
        ]}
        formatar={fmtMoeda}
        formatarCurto={fmtMoedaCurta}
      />
    </GraficoMoldura>
  )
}
