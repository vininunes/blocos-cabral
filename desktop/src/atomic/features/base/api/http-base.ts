import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { EstadoBanco, RespostaDesfazer } from '@server/relatorio/api-tipos'

export async function fetchEstadoBanco(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<EstadoBanco>('/banco', { signal })).data
}

export async function desfazerImportacao(hash: string) {
  return (await relatorioApiInstance.delete<RespostaDesfazer>(`/banco/arquivos/${hash}`)).data
}
