/** Ranking de produtos do período (pelos itens dos pedidos ou das propostas). */
import { agrupar, desc } from '../../motor/auxiliares'
import type { Relatorio, Tabela } from '../../motor/relatorio'

export function produtos(rel: Relatorio, n = 10): Tabela {
  const st = rel.focoOuFaturado()
  const g = agrupar(
    rel.itens(st, rel.conjunto(st)),
    (x) => x.produto,
    () => ({ un: null as string | null, q: 0, v: 0 }),
    (s, x) => {
      s.un ??= x.un
      s.q += x.qtd
      s.v += x.valor
    }
  )
  const linhas = desc([...g.entries()], ([, s]) => s.v)
    .slice(0, n)
    .map(([k, s]) => [k, s.un, s.q, s.v])
  return rel.comAnterior({ colunas: ['Produto', 'Un', 'Quantidade', 'Valor'], linhas }, 'produto')
}
