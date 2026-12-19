import type { RespostaRelatorio } from '@server/relatorio/api-tipos'

import { RankingPeriodo } from '@/shared/ranking/components/ranking'

/** Ranking de clientes no período (tabela ou gráfico, com o período B quando há comparação). */
export function RankingClientes({ rel }: { rel: RespostaRelatorio }) {
  return <RankingPeriodo rel={rel} ranking="clientes" />
}
