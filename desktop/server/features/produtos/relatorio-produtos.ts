/**
 * Ranking de produtos do período (pelos itens dos pedidos ou das propostas), uma linha por
 * produto e unidade: o mesmo produto vendido em UN, m² ou palete sai em linhas separadas, cada
 * uma com a quantidade, o valor e o preço médio (valor ÷ quantidade) naquela unidade.
 */
import { agrupar, desc } from '../../motor/auxiliares'
import type { Relatorio, Tabela } from '../../motor/relatorio'

/** Chave produto + unidade (a mesma do valor anterior na comparação). */
export const chaveProdutoUn = (produto: unknown, un: unknown) => `${produto}\u0001${un ?? ''}`

export function produtos(rel: Relatorio, n = Infinity): Tabela {
  const st = rel.focoOuFaturado()
  const g = agrupar(
    rel.itens(st, rel.conjunto(st)),
    (x) => chaveProdutoUn(x.produto, x.un || null),
    () => ({ produto: '', un: null as string | null, q: 0, v: 0 }),
    (s, x) => {
      s.produto = x.produto
      s.un = x.un || null
      s.q += x.qtd
      s.v += x.valor
    }
  )
  const linhas = desc([...g.values()], (s) => s.v)
    .slice(0, n)
    .map((s) => [s.produto, s.un, s.q, s.v, s.q ? s.v / s.q : null])
  return rel.comAnterior(
    { colunas: ['Produto', 'Un', 'Quantidade', 'Valor', 'Preço médio'], linhas },
    'produto'
  )
}
