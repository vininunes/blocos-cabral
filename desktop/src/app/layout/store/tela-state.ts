import { atom } from 'jotai'

/** Tela aberta: o relatório (período), o acompanhamento (posição atual) ou o Admin (banco de dados). */
export type Tela = 'relatorio' | 'acompanhamento' | 'banco'
export const telaAtom = atom<Tela>('relatorio')
