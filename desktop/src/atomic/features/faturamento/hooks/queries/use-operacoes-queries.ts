import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  BANCO_QUERY_KEY,
  RELATORIO_BASE_QUERY_KEY,
} from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { fetchOperacoes, salvarRegraOperacao } from '../../api/http-operacoes'

export function useOperacoesQuery() {
  return useQuery({
    queryKey: [...BANCO_QUERY_KEY, 'operacoes'],
    queryFn: ({ signal }) => fetchOperacoes(signal),
    staleTime: Infinity,
  })
}

/** Trocar a classe muda o faturamento: recarrega tudo o que depende da base. */
export function useSalvarRegraOperacaoMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: salvarRegraOperacao,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}
