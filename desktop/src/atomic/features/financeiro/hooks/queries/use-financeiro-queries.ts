import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  BANCO_QUERY_KEY,
  RELATORIO_BASE_QUERY_KEY,
} from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { fetchContatosFinanceiros, salvarContatoFinanceiro } from '../../api/http-financeiro'

export function useContatosFinanceirosQuery() {
  return useQuery({
    queryKey: [...BANCO_QUERY_KEY, 'contatos-financeiros'],
    queryFn: ({ signal }) => fetchContatosFinanceiros(signal),
    staleTime: Infinity,
  })
}

/** Trocar o tipo muda a conciliação e os totais por tipo: recarrega o que depende da base. */
export function useSalvarContatoFinanceiroMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: salvarContatoFinanceiro,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}
