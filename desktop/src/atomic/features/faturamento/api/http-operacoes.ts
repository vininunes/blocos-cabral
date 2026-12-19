import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { PedidoRegraOperacao, ResumoOperacao } from '@server/api/api-tipos'

export async function fetchOperacoes(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<ResumoOperacao[]>('/banco/operacoes', { signal })).data
}

export async function salvarRegraOperacao(pedido: PedidoRegraOperacao) {
  return (await relatorioApiInstance.put<ResumoOperacao[]>('/banco/operacoes', pedido)).data
}
