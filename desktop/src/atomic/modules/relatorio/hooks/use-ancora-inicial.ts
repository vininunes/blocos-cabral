import { useEffect, useRef } from 'react'

import { useSetAtom } from 'jotai'

import { useEstadoBaseQuery } from '@/shared/relatorio/hooks/queries/use-relatorio-queries'
import { relatorioFiltrosAtom } from '@/shared/relatorio/store/periodo-state'

/**
 * Leva o período para o último dia coberto por todas as fontes ao abrir e após cada importação.
 * Fica na casca do app (sempre montada): trocar de tela não volta o período escolhido.
 */
export function useAncoraInicial() {
  const { data: estado } = useEstadoBaseQuery()
  const setF = useSetAtom(relatorioFiltrosAtom)
  const vista = useRef<string | null>(null)
  useEffect(() => {
    if (!estado || estado.vazia || estado.ancoraPadrao === vista.current) return
    vista.current = estado.ancoraPadrao
    setF((f) => ({ ...f, ancora: estado.ancoraPadrao }))
  }, [estado, setF])
  return estado
}
