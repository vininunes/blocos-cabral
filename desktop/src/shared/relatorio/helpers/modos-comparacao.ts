import type { ModoComparacao } from '@server/api/api-tipos'

/**
 * Modos de comparação na ordem do select ("Não comparar" primeiro). O valor é o do servidor;
 * o rótulo completa a frase "Comparar com …" e o resumo vai na faixa do período.
 */
export const MODOS_COMPARACAO: {
  valor: ModoComparacao
  rotulo: string
  resumo: string
  /** false: fora do select (o "até o mesmo dia" de um período fechado já é o anterior completo). */
  naTela?: boolean
}[] = [
  { valor: 'Sem comparação', rotulo: 'Não comparar', resumo: '' },
  {
    valor: 'Até a mesma data',
    rotulo: 'Período anterior, até o mesmo dia',
    resumo: 'até o mesmo dia',
  },
  {
    valor: 'Período anterior',
    rotulo: 'Período anterior completo',
    resumo: 'período completo',
    naTela: false,
  },
  {
    valor: 'Mesmo período do ano anterior',
    rotulo: 'Mesmo período do ano passado',
    resumo: 'um ano antes',
  },
  {
    valor: 'Personalizado',
    rotulo: 'Personalizado',
    resumo: 'período escolhido',
  },
]

export const resumoModo = (modo: ModoComparacao) =>
  MODOS_COMPARACAO.find((m) => m.valor === modo)?.resumo ?? ''
