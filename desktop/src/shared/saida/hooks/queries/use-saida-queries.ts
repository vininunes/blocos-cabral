import type { ConsultaRelatorio } from '@server/api/api-tipos'
import { useMutation, useQuery } from '@tanstack/react-query'

import { exportar, fetchMontador, type TipoExportacao } from '../../api/http-saida'

export function useExportarMutation() {
  return useMutation({
    mutationFn: ({
      tipo,
      consulta,
      secoes,
    }: {
      tipo: TipoExportacao
      consulta: ConsultaRelatorio | null
      secoes?: string[]
    }) => exportar(tipo, consulta, secoes),
  })
}

export function useMontadorQuery() {
  return useQuery({
    queryKey: ['montador'],
    queryFn: ({ signal }) => fetchMontador(signal),
    staleTime: Infinity,
  })
}
