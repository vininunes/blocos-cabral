import { useQuery } from '@tanstack/react-query'

import { RELATORIO_BASE_QUERY_KEY } from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { fetchPosicao } from '../api/http-posicao'

/** Posição atual; recarrega junto com o resto quando a base muda (mesmo prefixo). */
export function usePosicaoQuery() {
  return useQuery({
    queryKey: [...RELATORIO_BASE_QUERY_KEY, 'posicao'],
    queryFn: ({ signal }) => fetchPosicao(signal),
    staleTime: Infinity,
  })
}
