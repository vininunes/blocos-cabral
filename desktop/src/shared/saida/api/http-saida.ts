import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { ArquivoGerado, ConsultaRelatorio, MontadorExportacao } from '@server/api/api-tipos'

export type TipoExportacao = 'ppt' | 'excel' | 'carteira' | 'base' | 'backup'

export async function exportar(
  tipo: TipoExportacao,
  consulta: ConsultaRelatorio | null,
  secoes?: string[]
) {
  const response = await relatorioApiInstance.post<ArquivoGerado>(`/exportar/${tipo}`, {
    ...(consulta ?? {}),
    ...(secoes ? { secoes } : {}),
  })
  return response.data
}

/** Abre o arquivo de saida/ no programa padrão (ou mostra na pasta). */
export async function abrirArquivo(nome: string, mostrarNaPasta = false) {
  await relatorioApiInstance.post(
    `/saida/${encodeURIComponent(nome)}/abrir${mostrarNaPasta ? '?mostrar=1' : ''}`
  )
}

/** Seções do montador e os modelos prontos. */
export async function fetchMontador(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<MontadorExportacao>('/exportar/secoes', { signal })).data
}
