import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type {
  PedidoMetas,
  PedidoProvisaoLote,
  PedidoProvisoes,
  PedidoValorTotal,
  Provisao,
  ResultadoProjecao,
} from '@server/relatorio/api-tipos'

export async function fetchProvisoes(cliente: string, signal?: AbortSignal) {
  return (
    await relatorioApiInstance.get<Provisao[]>(`/banco/provisoes/${encodeURIComponent(cliente)}`, {
      signal,
    })
  ).data
}

export async function salvarProvisoes(cliente: string, pedido: PedidoProvisoes) {
  return (
    await relatorioApiInstance.put<Provisao[]>(
      `/banco/provisoes/${encodeURIComponent(cliente)}`,
      pedido
    )
  ).data
}

export async function lancarProvisaoEmLote(pedido: PedidoProvisaoLote) {
  return (await relatorioApiInstance.post<{ clientes: number }>('/banco/provisoes-lote', pedido))
    .data
}

export async function fetchProjecao(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<ResultadoProjecao>('/projecao', { signal })).data
}

export async function salvarMetas(pedido: PedidoMetas) {
  return (await relatorioApiInstance.put<ResultadoProjecao>('/projecao/metas', pedido)).data
}

export async function salvarValorTotal(pedido: PedidoValorTotal) {
  return (await relatorioApiInstance.put<ResultadoProjecao>('/projecao/valor-total', pedido)).data
}
