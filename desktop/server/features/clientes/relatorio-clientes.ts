/** Ranking de clientes do período. */
import { agrupar, desc } from '../../motor/auxiliares'
import type { Relatorio, Tabela } from '../../motor/relatorio'

export function clientes(rel: Relatorio, n = Infinity): Tabela {
  const g = agrupar(
    rel.conjunto(rel.focoOuFaturado()),
    (x) => x.cliente,
    () => ({ c: null as string | null, q: 0, v: 0 }),
    (s, x) => {
      s.c ??= x.cidade
      s.q++
      s.v += x.valor
    }
  )
  const linhas = desc([...g.entries()], ([, s]) => s.v)
    .slice(0, n)
    .map(([k, s]) => [k, s.c, s.q, s.v])
  return rel.comAnterior({ colunas: ['Cliente', 'Cidade', 'Qtd', 'Valor'], linhas }, 'cliente')
}
