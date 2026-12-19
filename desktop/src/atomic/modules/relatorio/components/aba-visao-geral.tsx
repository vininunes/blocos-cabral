import type { RespostaRelatorio } from '@server/relatorio/api-tipos'

import { FaturadoEntregue } from '@/atomic/features/faturamento/components/faturado-entregue'
import { KpiAcumulado } from '@/atomic/features/kpis/components/kpi-acumulado'
import { KpiAltasQuedas } from '@/atomic/features/kpis/components/kpi-altas-quedas'
import { KpiEvolucao } from '@/atomic/features/kpis/components/kpi-evolucao'
import { CarteiraPorIdade } from '@/atomic/features/propostas/components/carteira-por-idade'
import { FunilPropostas } from '@/atomic/features/propostas/components/funil-propostas'

/**
 * Aba Visão geral: curva A x B e altas e quedas (kpis); no relatório completo, Faturado x
 * Entregue (faturamento) e o funil (propostas); focado num status, a carteira por idade
 * (propostas em processo) ou a evolução do status.
 */
export function RelatorioVisaoGeral({ rel }: { rel: RespostaRelatorio }) {
  return (
    <div className="space-y-6">
      {rel.compara && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_1fr]">
          <KpiAcumulado rel={rel} />
          <KpiAltasQuedas rel={rel} />
        </div>
      )}
      {rel.filtro === 'Todos' ? (
        <>
          <FaturadoEntregue evolucao={rel.evolucao} />
          {rel.funil && <FunilPropostas funil={rel.funil} />}
        </>
      ) : rel.filtro === 'Em processo' ? (
        <CarteiraPorIdade evolucao={rel.evolucao} />
      ) : (
        <KpiEvolucao rel={rel} />
      )}
    </div>
  )
}
