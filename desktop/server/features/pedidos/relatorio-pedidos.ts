/** Pedidos no relatório do período: aguardando nota, todos os pedidos e a lista da aba Pedidos. */
import { cidadeDe, desc, entre } from '../../motor/auxiliares'
import { TODOS, type Celula, type Relatorio, type Tabela } from '../../motor/relatorio'
import * as C from '../../nucleo/config'
import { dia, type Dia } from '../../nucleo/datas'
import { Periodo } from '../../nucleo/periodo'

/** Pedidos feitos no período (data do pedido) que ainda não têm nota fiscal. */
export function aguardandoNota(rel: Relatorio, per: Periodo = rel.p): Tabela {
  const colunas = ['Pedido', 'Cliente', 'Vendedor', 'Valor', 'Data do pedido']
  const ligados = new Set(rel.base.notas.map((n) => n.pedido).filter(Boolean))
  const p = desc(
    rel.peds.filter((x) => !ligados.has(x.pedido) && entre(dia(x.data), per.inicio, per.fim)),
    (x) => x.total_pedido
  )
  return {
    colunas,
    linhas: p.map((x) => [x.pedido, x.cliente, x.vendedor, x.total_pedido, dia(x.data)]),
  }
}

/** Todos os pedidos da base, indicando se já foram entregues (têm nota) e a proposta de origem. */
export function todosPedidos(rel: Relatorio): Tabela {
  const colunas = [
    'Pedido',
    'Entregue',
    'Data do pedido',
    'Data entrega',
    'Nota',
    'Cliente',
    'Valor',
    'Vendedor',
    'Cidade',
    'Proposta',
  ]
  const nota = rel.notaPorPedido()
  const proposta = new Map<string, string>()
  for (const r of rel.base.propostas)
    if (r.pedido !== '' && !proposta.has(r.pedido)) proposta.set(r.pedido, r.proposta)
  const linhas = rel.peds.map((p): Celula[] => {
    const n = nota.get(p.pedido)
    return [
      p.pedido,
      n ? 'Sim' : 'Não',
      dia(p.data),
      n ? dia(n.data) : null,
      n?.nf ?? '',
      p.cliente,
      p.total_pedido,
      p.vendedor,
      cidadeDe(p),
      proposta.get(p.pedido) ?? '',
    ]
  })
  // sort_values(['Data do pedido', 'Pedido'], ascending=False)
  linhas.sort((a, b) => {
    for (const j of [2, 0]) {
      const x = a[j] as string | null,
        y = b[j] as string | null
      if (x === y) continue
      if (x === null) return 1
      if (y === null) return -1
      return x < y ? 1 : -1
    }
    return 0
  })
  return { colunas, linhas }
}

/** Pedidos da aba Pedidos conforme período e status, com a explicação do que é mostrado. */
export function pedidosFiltrados(rel: Relatorio): { tabela: Tabela; explicacao: string } {
  const todos = rel.todosPedidos()
  const so = (ids: Set<string>) => ({
    ...todos,
    linhas: todos.linhas.filter((l) => ids.has(l[0] as string)),
  })
  const f = rel.filtro
  if (f === TODOS) {
    return {
      tabela: {
        ...todos,
        linhas: todos.linhas.filter((l) => entre(l[2] as Dia | null, rel.p.inicio, rel.p.fim)),
      },
      explicacao: 'Pedidos feitos no período (pela data do pedido).',
    }
  }
  if (f === C.ENTREGUE || f === C.FATURADO) {
    const refs = new Set(
      rel
        .conjunto(f)
        .map((r) => r.ref)
        .filter(Boolean)
    )
    return {
      tabela: so(refs),
      explicacao:
        f === C.ENTREGUE
          ? 'Pedidos entregues no período (pela data da nota fiscal).'
          : 'Pedidos das notas emitidas no período.',
    }
  }
  if (f === C.APROVADO) {
    const chaves = new Set(rel.conjunto(C.APROVADO).map((r) => r.chave))
    const peds = new Set(
      rel.base.propostas
        .filter((r) => chaves.has(r.proposta))
        .map((r) => r.pedido)
        .filter(Boolean)
    )
    return {
      tabela: so(peds),
      explicacao: 'Pedidos gerados pelas propostas aprovadas no período.',
    }
  }
  return {
    tabela: { ...todos, linhas: [] },
    explicacao: `Propostas com status '${f}' ainda não geraram pedido.`,
  }
}
