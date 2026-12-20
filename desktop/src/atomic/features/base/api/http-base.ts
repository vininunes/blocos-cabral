import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { EstadoBanco, RespostaDesfazer } from '@server/api/api-tipos'

export async function fetchEstadoBanco(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<EstadoBanco>('/banco', { signal })).data
}

export async function desfazerImportacao(hash: string) {
  return (await relatorioApiInstance.delete<RespostaDesfazer>(`/banco/arquivos/${hash}`)).data
}

export type RespostaRestaurar = {
  propostas: number
  pedidos: number
  notas: number
  arquivos: number
}

/** Troca a base pela do backup (.zip em base64). Só no modo admin. */
export async function restaurarBackup(conteudo: string) {
  return (await relatorioApiInstance.post<RespostaRestaurar>('/backup/restaurar', { conteudo }))
    .data
}
