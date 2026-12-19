import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { PedidoClientes, RespostaClientes } from '@server/relatorio/api-tipos'

export async function fetchClientes(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<RespostaClientes>('/banco/clientes', { signal })).data
}

export async function salvarClientes(pedido: PedidoClientes) {
  await relatorioApiInstance.put('/banco/clientes', pedido)
}
