import { atom } from 'jotai'

import type { RelatorioTab } from '../constants/relatorio-tabs'

export const relatorioTabAtom = atom<RelatorioTab>('indicadores')
