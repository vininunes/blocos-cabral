import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { PedidoPrevisaoObra, ResultadoAEntregar, ResultadoObras } from '@server/api/api-tipos'

export async function fetchObras(de: string, ate: string, signal?: AbortSignal) {
  return (await relatorioApiInstance.get<ResultadoObras>('/obras', { params: { de, ate }, signal }))
    .data
}

export async function salvarPrevisaoObra(pedido: PedidoPrevisaoObra) {
  return (await relatorioApiInstance.put<{ ok: boolean }>('/obras/previsao', pedido)).data
}

export async function fetchAEntregar(de: string, ate: string, signal?: AbortSignal) {
  return (
    await relatorioApiInstance.get<ResultadoAEntregar>('/acompanhamento/pedidos', {
      params: { de, ate },
      signal,
    })
  ).data
}
