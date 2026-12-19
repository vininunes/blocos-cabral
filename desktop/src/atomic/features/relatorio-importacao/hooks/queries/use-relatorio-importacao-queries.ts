import { useMutation, useQueryClient } from '@tanstack/react-query'

import { RELATORIO_BASE_QUERY_KEY } from '@/atomic/features/relatorio-consulta/hooks/queries/use-relatorio-queries'

import { importarArquivos } from '../../api/http-relatorio-importacao'

export function useImportarMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: importarArquivos,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RELATORIO_BASE_QUERY_KEY }),
  })
}
