import { relatorioApiInstance } from '@/services/relatorio-api-instance'

export type EstadoAdmin = { ativo: boolean }

export async function fetchAdmin(signal?: AbortSignal) {
  return (await relatorioApiInstance.get<EstadoAdmin>('/admin', { signal })).data
}

export async function entrarAdmin(codigo: string) {
  return (
    await relatorioApiInstance.post<EstadoAdmin>(
      '/admin/entrar',
      { codigo },
      { skipErrorToast: true }
    )
  ).data
}

export async function sairAdmin() {
  return (await relatorioApiInstance.post<EstadoAdmin>('/admin/sair')).data
}
