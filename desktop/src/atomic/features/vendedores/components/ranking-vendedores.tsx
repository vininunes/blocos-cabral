import type { RespostaRelatorio } from '@server/relatorio/api-tipos'

import { RelatorioRanking } from '@/shared/ranking/components/ranking'

/** Ranking de vendedores no período (tabela ou gráfico, com o período B quando há comparação). */
export function RankingVendedores({ rel }: { rel: RespostaRelatorio }) {
  return <RelatorioRanking rel={rel} ranking="vendedores" />
}
