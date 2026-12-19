import type { RespostaRelatorio } from '@server/relatorio/api-tipos'

import { RankingPeriodo } from '@/shared/ranking/components/ranking'

/** Ranking de vendedores no período (tabela ou gráfico, com o período B quando há comparação). */
export function RankingVendedores({ rel }: { rel: RespostaRelatorio }) {
  return <RankingPeriodo rel={rel} ranking="vendedores" />
}
