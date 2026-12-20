import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  BANCO_QUERY_KEY,
  RELATORIO_BASE_QUERY_KEY,
} from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { desfazerImportacao, fetchEstadoBanco, restaurarBackup } from '../../api/http-base'

export function useEstadoBancoQuery() {
  return useQuery({
    queryKey: [...BANCO_QUERY_KEY, 'estado'],
    queryFn: ({ signal }) => fetchEstadoBanco(signal),
    staleTime: Infinity,
  })
}

export function useDesfazerImportacaoMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: desfazerImportacao,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}

/** Restaurar troca a base inteira: recarrega tudo. */
export function useRestaurarBackupMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: restaurarBackup,
    onSuccess: () => queryClient.invalidateQueries(),
  })
}
