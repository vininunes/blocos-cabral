import type { RespostaRelatorio } from '@server/api/api-tipos'

import { KpiAcumulado } from '@/atomic/features/kpis/components/kpi-acumulado'
import { KpiEvolucao } from '@/atomic/features/kpis/components/kpi-evolucao'
import { KpisCartoes } from '@/atomic/features/kpis/components/kpis-cartoes'
import { CarteiraPorIdade } from '@/atomic/features/propostas/components/carteira-por-idade'

/**
 * Aba KPIs: os cartões (destaques e blocos por etapa do fluxo); com comparação, a curva
 * acumulada A x B; focado num status, a evolução dele (Em processo: a carteira por idade).
 */
export function AbaKpis({ rel }: { rel: RespostaRelatorio }) {
  return (
    <div className="space-y-6">
      <KpisCartoes rel={rel} />
      {rel.compara && <KpiAcumulado rel={rel} />}
      {rel.filtro === 'Em processo' ? (
        <CarteiraPorIdade evolucao={rel.evolucao} />
      ) : rel.filtro !== 'Todos' ? (
        <KpiEvolucao rel={rel} />
      ) : null}
    </div>
  )
}
