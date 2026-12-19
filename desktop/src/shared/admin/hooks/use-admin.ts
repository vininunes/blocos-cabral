import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { entrarAdmin, fetchAdmin, sairAdmin } from '../api/http-admin'

const CHAVE = ['admin'] as const

/** Modo admin desta sessão do app (liberado pelo código; trava de novo ao fechar o app). */
export function useAdmin() {
  const { data } = useQuery({
    queryKey: CHAVE,
    queryFn: ({ signal }) => fetchAdmin(signal),
    staleTime: Infinity,
  })
  return data?.ativo ?? false
}

export function useEntrarAdminMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: entrarAdmin,
    onSuccess: (r) => queryClient.setQueryData(CHAVE, r),
  })
}

export function useSairAdminMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: sairAdmin,
    onSuccess: (r) => queryClient.setQueryData(CHAVE, r),
  })
}
