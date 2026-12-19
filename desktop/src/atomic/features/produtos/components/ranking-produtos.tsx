import type { RespostaRelatorio } from '@server/relatorio/api-tipos'

import { RelatorioRanking } from '@/shared/ranking/components/ranking'

/** Ranking de produtos no período (tabela ou gráfico, com o período B quando há comparação). */
export function RankingProdutos({ rel }: { rel: RespostaRelatorio }) {
  return <RelatorioRanking rel={rel} ranking="produtos" />
}
