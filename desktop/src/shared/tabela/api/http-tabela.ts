import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type {
  ArquivoGerado,
  ConteudoTabela,
  PedidoExportarTabela,
  TabelaBanco,
} from '@server/relatorio/api-tipos'

export async function fetchTabelaBanco(tabela: TabelaBanco, signal?: AbortSignal) {
  return (await relatorioApiInstance.get<ConteudoTabela>(`/banco/tabela/${tabela}`, { signal }))
    .data
}

/** Gera em saida/ o .xlsx de uma tabela da base (as linhas da tela). */
export async function exportarTabela(pedido: PedidoExportarTabela) {
  return (await relatorioApiInstance.post<ArquivoGerado>('/exportar/tabela', pedido)).data
}
