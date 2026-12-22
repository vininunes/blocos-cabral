/**
 * Indicadores, rankings e listas do relatório para um período e um filtro de status.
 * Tabelas saem no formato { colunas, linhas }; os nomes de coluna são os títulos mostrados
 * na tela, no Excel e no PPT.
 */
import type { Base } from '../features/base/base'
import * as clientesFeature from '../features/clientes/relatorio-clientes'
import { classificador, notasFaturadas } from '../features/faturamento/classificacao'
import * as faturamentoFeature from '../features/faturamento/relatorio-faturamento'
import * as kpisFeature from '../features/kpis/relatorio-kpis'
import * as pedidosFeature from '../features/pedidos/relatorio-pedidos'
import * as produtosFeature from '../features/produtos/relatorio-produtos'
import * as propostasFeature from '../features/propostas/relatorio-propostas'
import * as vendedoresFeature from '../features/vendedores/relatorio-vendedores'
import * as C from '../nucleo/config'
import { dia, difDias, type Dia } from '../nucleo/datas'
import { ANTERIOR, Periodo, SEM_COMPARACAO, type ModoComparacao } from '../nucleo/periodo'
import type { ItemPedido, Nota, Proposta } from '../nucleo/tipos'
import { cidadeDe, desc, diferenca, entre, soma, somaPor } from './auxiliares'

export const TODOS = 'Todos'
export const FILTROS = [TODOS, C.PROCESSO, C.APROVADO, C.ENTREGUE, C.FATURADO, C.CANCELADO] as const
export type Filtro = (typeof FILTROS)[number]
export const APROVADOS: string[] = [C.APROVADO, C.ENTREGUE, C.FATURADO]

/** organização dos cartões (relatório completo): destaques + blocos na ordem do fluxo da venda */
export const GRUPOS_TODOS: [string, string[]][] = [
  ['Destaques', ['Faturamento (vendas)', 'Entregue (pedidos)', 'Vendas aprovadas']],
  [
    'Propostas',
    [
      'Propostas emitidas',
      'Taxa de aprovação',
      'Propostas canceladas',
      'Carteira em processo',
      'Orçamentos grandes em aberto',
    ],
  ],
  ['Pedidos', ['Pedidos entregues', 'Aguardando nota']],
  [
    'Faturamento',
    ['Notas emitidas', 'Ticket médio por nota', 'Clientes faturados', 'Total das notas (Bling)'],
  ],
]
export const DIMENSOES = {
  Clientes: ['cliente', 'Cliente'],
  Vendedores: ['vendedor', 'Vendedor'],
  Produtos: ['produto', 'Produto'],
} as const
export type Dimensao = keyof typeof DIMENSOES

export type Celula = string | number | null
export type Tabela = { colunas: string[]; linhas: Celula[][] }
export type FormatoKpi = 'moeda' | 'int' | 'pct' | 'dias'

/** Registro de um status no período (notas, pedidos ou propostas no mesmo formato). */
export type Registro = {
  chave: string
  data: Dia
  criacao: Dia | null
  valor: number
  cliente: string
  cnpj: string
  cidade: string
  vendedor: string
  info: string
  ref: string
}

export class KPI {
  constructor(
    readonly nome: string,
    readonly atual: number,
    readonly anterior: number | null,
    readonly formato: FormatoKpi = 'int',
    /** true quando subir é ruim (ex.: cancelamentos) */
    readonly inverso = false
  ) {}

  /** Diferença absoluta A - B (em fração para percentuais; exibida em p.p.). null sem base. */
  get delta(): number | null {
    return this.anterior === null ? null : this.atual - this.anterior
  }

  /** Variação relativa A / B - 1 (ou em p.p. para percentuais). null sem base. */
  get variacao(): number | null {
    if (this.formato === 'pct') return this.delta
    if (!this.anterior) return null
    return this.atual / this.anterior - 1
  }

  /** true se A está melhor que B (considerando o `inverso`); null se igual/sem base. */
  get melhorou(): boolean | null {
    const d = this.delta
    if (!d) return null
    return d > 0 !== this.inverso
  }

  toJSON() {
    const { nome, atual, anterior, formato, inverso, delta, variacao, melhorou } = this
    return { nome, atual, anterior, formato, inverso, delta, variacao, melhorou }
  }
}

export type Props = Proposta & {
  data: Dia | null
  dt_aprovacao: Dia | null
  dt_cancelamento: Dia | null
}

export class Relatorio {
  readonly ant: Periodo
  readonly compara: boolean
  private _kpis: KPI[] | null = null
  /** Último dia com qualquer dado (cache: a carteira consulta para cada proposta). */
  private _ultimoDia: Dia | null = null
  readonly peds: ItemPedido[]
  /** Notas que entram no faturamento: venda e venda de entrega futura (5116). */
  readonly notasFaturadas: Nota[]
  readonly props: Props[]

  /**
   * periodo = A (analisado); comparar = B (padrão: período anterior). Com 'Sem comparação'
   * o anterior ainda é calculado por dentro, mas não aparece nas saídas.
   */
  constructor(
    readonly base: Base,
    readonly p: Periodo,
    readonly filtro: Filtro = TODOS,
    comparar: Periodo | null = null,
    readonly modo: ModoComparacao = ANTERIOR
  ) {
    this.ant = comparar ?? p.anterior()
    this.compara = modo !== SEM_COMPARACAO
    this.peds = base.pedidosAgregados()
    this.notasFaturadas = notasFaturadas(base)
    this.props = base.propostas.map((r) => ({
      ...r,
      data: dia(r.data),
      dt_aprovacao: dia(r.dt_aprovacao),
      dt_cancelamento: dia(r.dt_cancelamento),
    }))
  }

  // ------------------------------------------------------------ conjuntos por status

  /** Primeira nota de cada pedido (drop_duplicates('pedido')). */
  notaPorPedido() {
    // o simples faturamento (5922) não é entrega: o pedido só entra em Entregue com outra nota
    const classe = classificador(this.base)
    const m = new Map<string, (typeof this.base.notas)[number]>()
    for (const n of this.base.notas)
      if (n.pedido !== '' && !m.has(n.pedido) && classe(n).classe !== 'simples_faturamento')
        m.set(n.pedido, n)
    return m
  }

  decidida(r: Props, d: Dia) {
    return (
      (APROVADOS.includes(r.status) && r.dt_aprovacao !== null && r.dt_aprovacao <= d) ||
      (r.status === C.CANCELADO && r.dt_cancelamento !== null && r.dt_cancelamento <= d)
    )
  }

  /** Registros do status no período. */
  conjunto(status: string, per: Periodo = this.p): Registro[] {
    const { inicio: ini, fim } = per
    if (status === C.FATURADO) {
      // só as notas que entram no faturamento (venda e entrega futura 5116)
      return this.notasFaturadas
        .filter((n) => entre(dia(n.data), ini, fim))
        .map((n) => ({
          chave: n.nf,
          data: dia(n.data)!,
          criacao: dia(n.data),
          valor: n.total_nota,
          cliente: n.cliente,
          cnpj: n.cnpj,
          cidade: n.cidade,
          vendedor: n.vendedor,
          info: n.pedido ? `ped. ${n.pedido}` : 'sem pedido',
          ref: n.pedido,
        }))
    }
    if (status === C.ENTREGUE) {
      // data de entrega = emissão da nota ligada ao pedido; pedido sem nota não tem data de entrega
      const nota = this.notaPorPedido()
      return this.peds
        .filter((p) => nota.has(p.pedido) && entre(dia(nota.get(p.pedido)!.data), ini, fim))
        .map((p) => {
          const n = nota.get(p.pedido)!
          return {
            chave: p.pedido,
            data: dia(n.data)!,
            criacao: dia(p.data),
            valor: p.total_pedido,
            cliente: p.cliente,
            cnpj: p.cnpj,
            cidade: cidadeDe(p),
            vendedor: p.vendedor,
            info: `NF ${n.nf}`,
            ref: p.pedido,
          }
        })
    }
    const registro = (r: Props, data: Dia, info: string): Registro => ({
      chave: r.proposta,
      data,
      criacao: r.data,
      valor: r.valor,
      cliente: r.cliente,
      cnpj: r.cnpj,
      cidade: cidadeDe(r),
      vendedor: r.vendedor,
      info,
      ref: r.proposta,
    })
    if (status === C.APROVADO) {
      return this.props
        .filter((r) => APROVADOS.includes(r.status) && entre(r.dt_aprovacao, ini, fim))
        .map((r) =>
          registro(r, r.dt_aprovacao!, r.status + (r.pedido ? ` (ped. ${r.pedido})` : ''))
        )
    }
    if (status === C.CANCELADO) {
      return this.props
        .filter((r) => r.status === C.CANCELADO && entre(r.dt_cancelamento, ini, fim))
        .map((r) => registro(r, r.dt_cancelamento!, r.status))
    }
    // processo: carteira aberta no último dia do período (só propostas com até 90 dias)
    return this.props
      .filter((r) => this.naCarteira(r, fim))
      .map((r) => registro(r, r.data!, `${difDias(this.refIdade(fim), r.data!)} dias`))
  }

  /** Pedidos feitos no período (data do pedido) que ainda não têm nota fiscal. */
  aguardandoNota(per: Periodo = this.p): Tabela {
    return pedidosFeature.aguardandoNota(this, per)
  }

  /** Todos os pedidos da base, indicando se já foram entregues (têm nota) e a proposta de origem. */
  todosPedidos(): Tabela {
    return pedidosFeature.todosPedidos(this)
  }

  /** Pedidos da aba Pedidos conforme período e status, com a explicação do que é mostrado. */
  pedidosFiltrados(): { tabela: Tabela; explicacao: string } {
    return pedidosFeature.pedidosFiltrados(this)
  }

  /**
   * Carteira em processo no fim do período, por cliente (exportação): propostas em aberto com até
   * 90 dias, somadas por cliente (CNPJ ou nome). Maiores valores primeiro.
   */
  carteiraPorCliente(): Tabela {
    return propostasFeature.carteiraPorCliente(this)
  }

  /** Itens (produto, un, qtd, valor) dos registros do conjunto. */
  itens(status: string, conj: Registro[]) {
    const refs = new Set(conj.map((r) => r.ref))
    if (status === C.ENTREGUE || status === C.FATURADO) {
      refs.delete('')
      return this.base.pedidos
        .filter((it) => refs.has(it.pedido))
        .map((it) => ({ produto: it.produto, un: it.un, qtd: it.qtd, valor: it.vlr_item }))
    }
    return this.base.itensPropostas
      .filter((it) => refs.has(it.proposta))
      .map((it) => ({ produto: it.produto, un: it.un, qtd: it.qtd, valor: it.vlr_total }))
  }

  // ------------------------------------------------------------ KPIs

  kpis(): KPI[] {
    this._kpis ??= this.filtro === TODOS ? this.kpisTodos() : this.kpisFoco(this.filtro)
    return this._kpis
  }

  /** [título, KPIs]: primeiro os destaques, depois os blocos por etapa do fluxo. */
  grupos(): [string, KPI[]][] {
    const k = this.kpis()
    if (this.filtro === TODOS) {
      const porNome = new Map(k.map((x) => [x.nome, x]))
      return GRUPOS_TODOS.map(([t, nomes]) => [t, nomes.map((n) => porNome.get(n)!)])
    }
    return [
      ['Destaques', [k[1], k[0], k[2]]],
      ['Indicadores', k.slice(3)],
    ]
  }

  // ------------------------------------------------------------ comparação A x B

  get nomeA() {
    return this.p.curto
  }

  get nomeB() {
    return this.ant.curto !== this.p.curto ? this.ant.curto : this.ant.curto + ' (B)'
  }

  /** Quanto do período B a base cobre: 'total', 'parcial' ou 'nenhuma'. */
  get coberturaB(): 'total' | 'parcial' | 'nenhuma' {
    const [ini, fim] = this.base.cobertura()
    const b = this.ant
    if (!this.compara) return 'total'
    if (ini === null || b.fim < ini || b.inicio > fim!) return 'nenhuma'
    return b.inicio < ini || b.fim > fim! ? 'parcial' : 'total'
  }

  /** Sem comparação: tira as colunas do período B (anterior, diferença, variação). */
  semB(t: Tabela): Tabela {
    if (this.compara) return t
    const manter = t.colunas.map(
      (c) => !(c.includes('anterior') || c === 'Diferença' || c === 'Variação')
    )
    return {
      colunas: t.colunas.filter((_, j) => manter[j]),
      linhas: t.linhas.map((l) => l.filter((_, j) => manter[j])),
    }
  }

  /** 'Valor anterior' -> 'Valor (Set/26)' para exibição. */
  renomear(t: Tabela): Tabela {
    return { ...t, colunas: t.colunas.map((c) => c.replace('anterior', `(${this.nomeB})`)) }
  }

  /**
   * Proposta em aberto no dia `d`, criada há no máximo IDADE_MAX_CARTEIRA dias. A idade conta até
   * `d` ou até o último dia com dados, o que vier antes (num período que termina no futuro, a
   * proposta de hoje não "envelhece" até o fim dele).
   */
  naCarteira(r: Props, d: Dia) {
    if (r.data === null || r.data > d || this.decidida(r, d)) return false
    return difDias(this.refIdade(d), r.data) <= C.IDADE_MAX_CARTEIRA
  }

  /** Dia até o qual a idade da proposta conta: `d` ou o último dia com dados, o que vier antes. */
  refIdade(d: Dia): Dia {
    this._ultimoDia ??= this.base.extensao()[1] ?? ''
    return this._ultimoDia && this._ultimoDia < d ? this._ultimoDia : d
  }

  carteira(d: Dia) {
    return soma(this.props.filter((r) => this.naCarteira(r, d)).map((r) => r.valor))
  }

  /**
   * Valor acumulado dia a dia de A e de B, alinhados pelo dia do período (Em processo:
   * carteira no dia). Dias depois do último dia com dados ficam vazios.
   * Colunas: Dia, Rótulo, <A>, <B>.
   */
  acumulado(status?: string): Tabela {
    return kpisFeature.acumulado(this, status)
  }

  por(col: 'cliente' | 'vendedor' | 'produto', per: Periodo) {
    const st = this.focoOuFaturado()
    const c = this.conjunto(st, per)
    if (col === 'produto')
      return somaPor(
        this.itens(st, c),
        (x) => x.produto,
        (x) => x.valor
      )
    return somaPor(
      c,
      (x) => x[col],
      (x) => x.valor
    )
  }

  /** Acrescenta Valor anterior, Diferença e Variação a um ranking (linhas escolhidas pelo período A). */
  comAnterior(t: Tabela, col: 'cliente' | 'produto'): Tabela {
    if (!this.compara) return t
    // produtos: uma linha por produto e unidade, comparada com a mesma unidade em B
    const b =
      col === 'produto'
        ? somaPor(
            this.itens(this.focoOuFaturado(), this.conjunto(this.focoOuFaturado(), this.ant)),
            (x) => produtosFeature.chaveProdutoUn(x.produto, x.un || null),
            (x) => x.valor
          )
        : this.por(col, this.ant)
    const jValor = t.colunas.indexOf('Valor')
    return {
      colunas: [...t.colunas, 'Valor anterior', 'Diferença', 'Variação'],
      linhas: t.linhas.map((l) => {
        const k = col === 'produto' ? produtosFeature.chaveProdutoUn(l[0], l[1]) : (l[0] as string)
        const ant = b.get(k) ?? 0
        return [...l, ant, ...diferenca(l[jValor] as number, ant)]
      }),
    }
  }

  /** Maiores altas e maiores quedas de valor entre A e B (inclui quem só aparece em um dos dois). */
  variacoes(dim: Dimensao = 'Clientes', n = 5): Tabela {
    return kpisFeature.variacoes(this, dim, n)
  }

  private kpisTodos(): KPI[] {
    return kpisFeature.kpisTodos(this)
  }

  private kpisFoco(st: string): KPI[] {
    return kpisFeature.kpisFoco(this, st)
  }

  // ------------------------------------------------------------ evolução

  /** Todos: Faturado x Entregue por balde. Foco: valor e qtd do status (Processo: carteira por idade). */
  evolucao(): Tabela {
    return kpisFeature.evolucao(this)
  }

  // ------------------------------------------------------------ rankings

  focoOuFaturado() {
    return this.filtro === TODOS ? C.FATURADO : this.filtro
  }

  vendedores(): Tabela {
    return vendedoresFeature.vendedores(this)
  }

  clientes(n = Infinity): Tabela {
    return clientesFeature.clientes(this, n)
  }

  produtos(n = Infinity): Tabela {
    return produtosFeature.produtos(this, n)
  }

  /** Propostas emitidas no período e a situação atual delas. */
  funil(): Tabela {
    return propostasFeature.funil(this)
  }

  lista(status?: string, n?: number): Tabela {
    const st = status ?? this.focoOuFaturado()
    let c = desc(this.conjunto(st), (x) => x.valor)
    if (n) c = c.slice(0, n)
    const rot = {
      [C.FATURADO]: ['Nota', 'Emissão', 'Pedido'],
      [C.ENTREGUE]: ['Pedido', 'Entrega', 'Nota'],
      [C.APROVADO]: ['Proposta', 'Aprovada em', 'Status'],
      [C.CANCELADO]: ['Proposta', 'Cancelada em', 'Status'],
      [C.PROCESSO]: ['Proposta', 'Criação', 'Idade'],
    }[st]!
    return {
      colunas: [rot[0], 'Cliente', 'Vendedor', 'Valor', rot[1], rot[2]],
      linhas: c.map((x) => [x.chave, x.cliente, x.vendedor, x.valor, x.data, x.info]),
    }
  }

  /** Notas do período por tipo de operação (classe, CFOP, quantidade, valor e se conta). */
  operacoes(): Tabela {
    return faturamentoFeature.operacoes(this)
  }

  /** Notas do período fora do faturamento (simples faturamento, remessas, devoluções...). */
  foraDoFaturamento(): Tabela {
    return faturamentoFeature.foraDoFaturamento(this)
  }

  // ------------------------------------------------------------ Excel

  /** Abas do Excel do relatório (port de tabelas_excel). Indicadores trazem o formato por linha. */
  tabelasExcel(): Record<string, Tabela & { formatos?: FormatoKpi[] }> {
    const k = this.kpis()
    const formatos = k.map((x) => x.formato)
    const ind = this.compara
      ? {
          colunas: ['Indicador', this.nomeA, this.nomeB, 'Diferença', 'Variação'],
          linhas: k.map((x) => [x.nome, x.atual, x.anterior, x.delta, x.variacao]),
          formatos,
        }
      : { colunas: ['Indicador', 'Valor'], linhas: k.map((x) => [x.nome, x.atual]), formatos }
    const mov: Tabela = {
      colunas: [
        'Dimensão',
        'Movimento',
        'Nome',
        'Valor',
        'Valor anterior',
        'Diferença',
        'Variação',
      ],
      linhas: (Object.keys(DIMENSOES) as Dimensao[]).flatMap((d) =>
        this.variacoes(d, 10).linhas.map((l) => [d, l[0], l[1], l[2], l[3], l[4], l[5]])
      ),
    }
    const ac = this.acumulado()
    const t: Record<string, Tabela & { formatos?: FormatoKpi[] }> = {
      Indicadores: ind,
      Acumulado: {
        colunas: ac.colunas.filter((c) => c !== 'Rótulo'),
        linhas: ac.linhas.map((l) => l.filter((_, j) => ac.colunas[j] !== 'Rótulo')),
      },
      'Altas e quedas': this.renomear(mov),
      Evolução: this.evolucao(),
      Vendedores: this.renomear(this.vendedores()),
      Clientes: this.renomear(this.clientes()),
      Produtos: this.renomear(this.produtos()),
    }
    if (!this.compara) {
      delete t.Acumulado
      delete t['Altas e quedas']
    }
    if (this.filtro === TODOS || this.filtro === C.FATURADO)
      t['Faturamento por operação'] = this.operacoes()
    if (this.filtro === TODOS) {
      t.Funil = this.funil()
      t.Aprovadas = this.lista(C.APROVADO)
      t.Canceladas = this.lista(C.CANCELADO)
      t['Aguardando nota'] = this.aguardandoNota()
      t.Notas = this.lista(C.FATURADO)
      t['Fora do faturamento'] = this.foraDoFaturamento()
    } else {
      t.Detalhamento = this.lista()
      if (this.filtro === C.ENTREGUE) t['Aguardando nota'] = this.aguardandoNota()
    }
    return t
  }
}
