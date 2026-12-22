import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { RELATORIO_BASE_QUERY_KEY } from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { fetchAEntregar, fetchObras, salvarPrevisaoObra } from '../../api/http-obras'

const CHAVE = [...RELATORIO_BASE_QUERY_KEY, 'obras'] as const

/** Obras (entrega futura) ativas no período; recarrega quando a base muda. */
export function useObrasQuery(de: string, ate: string) {
  return useQuery({
    queryKey: [...CHAVE, de, ate],
    queryFn: ({ signal }) => fetchObras(de, ate, signal),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}

export function useSalvarPrevisaoObraMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: salvarPrevisaoObra,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

/** Pedidos a entregar ativos no período; recarrega quando a base muda. */
export function useAEntregarQuery(de: string, ate: string) {
  return useQuery({
    queryKey: [...RELATORIO_BASE_QUERY_KEY, 'a-entregar', de, ate],
    queryFn: ({ signal }) => fetchAEntregar(de, ate, signal),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}
