import { atom } from 'jotai'

/** Tela aberta: o relatório ou o Admin (banco de dados: importação e tabelas). */
export type Tela = 'relatorio' | 'banco'
export const telaAtom = atom<Tela>('relatorio')
