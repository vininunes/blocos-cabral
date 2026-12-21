import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { PedidoPrevisaoObra, ResultadoObras } from '@server/api/api-tipos'

export async function fetchObras(de: string, ate: string, signal?: AbortSignal) {
  return (await relatorioApiInstance.get<ResultadoObras>('/obras', { params: { de, ate }, signal }))
    .data
}

export async function salvarPrevisaoObra(pedido: PedidoPrevisaoObra) {
  return (await relatorioApiInstance.put<{ ok: boolean }>('/obras/previsao', pedido)).data
}
