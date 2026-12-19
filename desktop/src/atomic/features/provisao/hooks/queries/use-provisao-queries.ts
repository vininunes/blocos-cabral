import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  BANCO_QUERY_KEY,
  RELATORIO_BASE_QUERY_KEY,
} from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import {
  fetchProjecao,
  fetchProvisoes,
  lancarProvisaoEmLote,
  salvarMetas,
  salvarProvisoes,
  salvarValorTotal,
} from '../../api/http-provisao'

const CHAVE = BANCO_QUERY_KEY

export function useProvisoesQuery(cliente: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'provisoes', cliente],
    queryFn: ({ signal }) => fetchProvisoes(cliente!, signal),
    enabled: cliente !== null,
    staleTime: 0,
  })
}

export function useSalvarProvisoesMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      cliente,
      pedido,
    }: {
      cliente: string
      pedido: Parameters<typeof salvarProvisoes>[1]
    }) => salvarProvisoes(cliente, pedido),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}

export function useLancarProvisaoEmLoteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: lancarProvisaoEmLote,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}

/** Quadro de projeção (mês atual e seguinte); recarrega quando a provisão muda (mesmo prefixo). */
export function useProjecaoQuery() {
  return useQuery({
    queryKey: [...CHAVE, 'projecao'],
    queryFn: ({ signal }) => fetchProjecao(signal),
    staleTime: Infinity,
  })
}

export function useSalvarMetasMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: salvarMetas,
    onSuccess: (dados) => queryClient.setQueryData([...CHAVE, 'projecao'], dados),
  })
}

export function useSalvarValorTotalMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: salvarValorTotal,
    onSuccess: (dados) => queryClient.setQueryData([...CHAVE, 'projecao'], dados),
  })
}
