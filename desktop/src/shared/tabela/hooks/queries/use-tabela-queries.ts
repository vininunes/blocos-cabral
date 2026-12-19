import type { TabelaBanco } from '@server/relatorio/api-tipos'
import { useQuery } from '@tanstack/react-query'

import { BANCO_QUERY_KEY } from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { fetchTabelaBanco } from '../../api/http-tabela'

export function useTabelaBancoQuery(tabela: TabelaBanco) {
  return useQuery({
    queryKey: [...BANCO_QUERY_KEY, 'tabela', tabela],
    queryFn: ({ signal }) => fetchTabelaBanco(tabela, signal),
    staleTime: Infinity,
  })
}
