import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { ResultadoPosicao } from '@server/api/api-tipos'

export async function fetchPosicao(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<ResultadoPosicao>('/acompanhamento', { signal })).data
}
