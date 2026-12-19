/** Propostas no relatório do período: carteira em processo por cliente e o funil. */
import { desc, entre, soma } from '../../motor/auxiliares'
import { APROVADOS, type Props, type Relatorio, type Tabela } from '../../motor/relatorio'
import * as C from '../../nucleo/config'
import { difDias, type Dia } from '../../nucleo/datas'

/**
 * Carteira em processo no fim do período, por cliente (exportação): propostas em aberto com até
 * 90 dias, somadas por cliente (CNPJ ou nome). Maiores valores primeiro.
 */
export function carteiraPorCliente(rel: Relatorio): Tabela {
  const ref = rel.refIdade(rel.p.fim)
  type Acc = {
    cliente: string
    cnpj: string
    cidade: string
    vendedores: Set<string>
    q: number
    v: number
    maisAntiga: Dia | null
  }
  const g = new Map<string, Acc>()
  for (const r of rel.conjunto(C.PROCESSO)) {
    const k = r.cnpj || `nome:${r.cliente.trim().toLowerCase()}`
    let a = g.get(k)
    if (!a) {
      a = {
        cliente: r.cliente,
        cnpj: r.cnpj,
        cidade: r.cidade,
        vendedores: new Set(),
        q: 0,
        v: 0,
        maisAntiga: null,
      }
      g.set(k, a)
    }
    if (r.vendedor) a.vendedores.add(r.vendedor)
    a.q++
    a.v += r.valor
    if (r.criacao && (!a.maisAntiga || r.criacao < a.maisAntiga)) a.maisAntiga = r.criacao
  }
  return {
    colunas: [
      'Cliente',
      'CNPJ/CPF',
      'Cidade',
      'Vendedores',
      'Propostas',
      'Valor em aberto',
      'Proposta mais antiga',
      'Idade máxima (dias)',
    ],
    linhas: desc([...g.values()], (a) => a.v).map((a) => [
      a.cliente,
      a.cnpj,
      a.cidade,
      [...a.vendedores].sort().join(', '),
      a.q,
      a.v,
      a.maisAntiga,
      a.maisAntiga ? difDias(ref, a.maisAntiga) : null,
    ]),
  }
}

/** Propostas emitidas no período e a situação atual delas. */
export function funil(rel: Relatorio): Tabela {
  const e = rel.props.filter((r) => entre(r.data, rel.p.inicio, rel.p.fim))
  const aprov = e.filter((r) => APROVADOS.includes(r.status))
  const etapas: [string, Props[]][] = [
    ['Propostas emitidas', e],
    ['Em processo', e.filter((r) => r.status === C.PROCESSO)],
    ['Aprovadas', aprov],
    ['Com pedido, aguardando nota', aprov.filter((r) => r.pedido !== '' && r.nf === '')],
    ['Entregues (com nota)', e.filter((r) => r.status === C.FATURADO)],
    ['Canceladas', e.filter((r) => r.status === C.CANCELADO)],
  ]
  return {
    colunas: ['Etapa', 'Qtd', 'Valor', '% das emitidas'],
    linhas: etapas.map(([n, d]) => [
      n,
      d.length,
      soma(d.map((r) => r.valor)),
      e.length ? d.length / e.length : 0,
    ]),
  }
}
