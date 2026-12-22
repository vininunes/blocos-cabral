/**
 * Montador do PowerPoint e do Excel: as seções que podem entrar na exportação, de que feature
 * vêm e em que relatórios existem (completo ou focado num status). O usuário escolhe as seções
 * (ou um modelo pronto); sem escolha, entra tudo (como antes).
 */
import * as C from '../nucleo/config'

export type SecaoExportacao = {
  id: string
  titulo: string
  feature: string
  /** Relatórios em que a seção existe: 'Todos' e/ou os status do relatório focado. */
  filtros: string[]
}

const TODOS_STATUS = ['Todos', C.PROCESSO, C.APROVADO, C.ENTREGUE, C.FATURADO, C.CANCELADO]

export const SECOES: SecaoExportacao[] = [
  { id: 'resumo', titulo: 'Resumo e indicadores', feature: 'kpis', filtros: TODOS_STATUS },
  {
    id: 'comparativo',
    titulo: 'Comparação A x B (acumulado, altas e quedas)',
    feature: 'kpis',
    filtros: TODOS_STATUS,
  },
  {
    id: 'evolucao',
    titulo: 'Evolução no período (Faturado x Entregue / status)',
    feature: 'faturamento',
    filtros: TODOS_STATUS,
  },
  { id: 'funil', titulo: 'Funil de propostas', feature: 'propostas', filtros: ['Todos'] },
  { id: 'vendedores', titulo: 'Vendedores', feature: 'vendedores', filtros: TODOS_STATUS },
  { id: 'clientes', titulo: 'Clientes (todos)', feature: 'clientes', filtros: TODOS_STATUS },
  {
    id: 'produtos',
    titulo: 'Produtos (todos, por unidade)',
    feature: 'produtos',
    filtros: TODOS_STATUS,
  },
  {
    id: 'provisao',
    titulo: 'Provisão x realizado',
    feature: 'provisao',
    filtros: ['Todos', C.FATURADO],
  },
  {
    id: 'projecao',
    titulo: 'Meta de vendas e projeção',
    feature: 'provisao',
    filtros: ['Todos', C.FATURADO],
  },
  { id: 'aprovadas', titulo: 'Vendas aprovadas', feature: 'propostas', filtros: ['Todos'] },
  {
    id: 'cancelamentos',
    titulo: 'Cancelamentos',
    feature: 'propostas',
    filtros: ['Todos', C.CANCELADO],
  },
  {
    id: 'aguardandoNota',
    titulo: 'Pedidos aguardando nota',
    feature: 'pedidos',
    filtros: ['Todos', C.ENTREGUE],
  },
  {
    id: 'acompanhamento',
    titulo: 'A entregar (acompanhamento de pedidos)',
    feature: 'pedidos',
    filtros: ['Todos', C.ENTREGUE],
  },
  {
    id: 'detalhamento',
    titulo: 'Detalhamento (listas e notas)',
    feature: 'faturamento',
    filtros: TODOS_STATUS,
  },
  {
    id: 'financeiro',
    titulo: 'Financeiro (recebido x pago, conciliação)',
    feature: 'financeiro',
    filtros: TODOS_STATUS,
  },
]

/** Modelos prontos do montador. */
export const MODELOS: { id: string; titulo: string; secoes: string[] }[] = [
  { id: 'completo', titulo: 'Completo', secoes: SECOES.map((s) => s.id) },
  {
    id: 'reuniao',
    titulo: 'Reunião mensal',
    secoes: [
      'resumo',
      'comparativo',
      'evolucao',
      'funil',
      'vendedores',
      'clientes',
      'provisao',
      'projecao',
      'acompanhamento',
      'financeiro',
    ],
  },
  { id: 'numeros', titulo: 'Só os números', secoes: ['resumo', 'comparativo'] },
]

/** Escolha do usuário: undefined/vazio = tudo. */
export const incluidas = (secoes?: string[] | null) =>
  secoes && secoes.length ? new Set(secoes) : null

/** Aba do Excel -> seção do montador. */
export const SECAO_DA_ABA: Record<string, string> = {
  Indicadores: 'resumo',
  Acumulado: 'comparativo',
  'Altas e quedas': 'comparativo',
  Evolução: 'evolucao',
  'Faturamento por operação': 'evolucao',
  Vendedores: 'vendedores',
  Clientes: 'clientes',
  Produtos: 'produtos',
  'Produtos por CFOP': 'produtos',
  'Conferência CFOP': 'produtos',
  Funil: 'funil',
  Aprovadas: 'aprovadas',
  Canceladas: 'cancelamentos',
  'Aguardando nota': 'aguardandoNota',
  Notas: 'detalhamento',
  'Fora do faturamento': 'detalhamento',
  Detalhamento: 'detalhamento',
  Acompanhamento: 'acompanhamento',
  'Entregas dos pedidos': 'acompanhamento',
  'Financeiro mês a mês': 'financeiro',
  'Financeiro por conta': 'financeiro',
  'Financeiro por tipo': 'financeiro',
  Conciliação: 'financeiro',
  'Financeiro por categoria': 'financeiro',
  'Lançamentos financeiros': 'financeiro',
  'Recebimentos por nota': 'financeiro',
  'Prazo de recebimento': 'financeiro',
}
