import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { PedidoContatoFinanceiro, ResumoContato } from '@server/api/api-tipos'

export async function fetchContatosFinanceiros(signal?: AbortSignal) {
  return (
    await relatorioApiInstance.get<ResumoContato[]>('/banco/contatos-financeiros', { signal })
  ).data
}

export async function salvarContatoFinanceiro(pedido: PedidoContatoFinanceiro) {
  return (await relatorioApiInstance.put<ResumoContato[]>('/banco/contatos-financeiros', pedido))
    .data
}
