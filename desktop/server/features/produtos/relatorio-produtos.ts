/**
 * Ranking de produtos do período (pelos itens dos pedidos ou das propostas), com o preço médio
 * (valor ÷ quantidade) no período. O mesmo produto pode vir em unidades diferentes (m², UN,
 * palete): aí a coluna Un lista as unidades e o preço médio fica vazio, porque somar quantidades
 * de unidades diferentes não dá um preço.
 */
import { agrupar, desc } from '../../motor/auxiliares'
import type { Relatorio, Tabela } from '../../motor/relatorio'

export function produtos(rel: Relatorio, n = 10): Tabela {
  const st = rel.focoOuFaturado()
  const g = agrupar(
    rel.itens(st, rel.conjunto(st)),
    (x) => x.produto,
    () => ({ uns: new Set<string>(), q: 0, v: 0 }),
    (s, x) => {
      if (x.un) s.uns.add(x.un)
      s.q += x.qtd
      s.v += x.valor
    }
  )
  const linhas = desc([...g.entries()], ([, s]) => s.v)
    .slice(0, n)
    .map(([k, s]) => [
      k,
      s.uns.size ? [...s.uns].join(', ') : null,
      s.q,
      s.v,
      s.uns.size <= 1 && s.q ? s.v / s.q : null,
    ])
  return rel.comAnterior({ colunas: ['Produto', 'Un', 'Quantidade', 'Valor', 'Preço médio'], linhas }, 'produto')
}
