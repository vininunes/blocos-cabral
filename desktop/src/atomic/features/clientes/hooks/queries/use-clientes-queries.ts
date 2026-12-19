import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  BANCO_QUERY_KEY,
  RELATORIO_BASE_QUERY_KEY,
} from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { fetchClientes, salvarClientes } from '../../api/http-clientes'

export function useClientesQuery() {
  return useQuery({
    queryKey: [...BANCO_QUERY_KEY, 'clientes'],
    queryFn: ({ signal }) => fetchClientes(signal),
    staleTime: Infinity,
  })
}

export function useSalvarClientesMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: salvarClientes,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}
