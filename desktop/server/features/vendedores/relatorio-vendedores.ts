/** Ranking de vendedores do período (relatório completo: faturado, entregue, aprovado...). */
import { agrupar, desc, diferenca, entre, somaPor } from '../../motor/auxiliares'
import { TODOS, type Relatorio, type Tabela } from '../../motor/relatorio'
import * as C from '../../nucleo/config'

export function vendedores(rel: Relatorio): Tabela {
  if (rel.filtro !== TODOS) {
    const a = agrupar(
      rel.conjunto(rel.filtro),
      (x) => x.vendedor,
      () => ({ q: 0, v: 0 }),
      (s, x) => {
        s.q++
        s.v += x.valor
      }
    )
    const b = somaPor(
      rel.conjunto(rel.filtro, rel.ant),
      (x) => x.vendedor,
      (x) => x.valor
    )
    const linhas = desc([...a.entries()], ([, s]) => s.v).map(([k, s]) => {
      const ant = b.get(k) ?? 0
      return [k, s.q, s.v, ant, ...diferenca(s.v, ant)]
    })
    return rel.semB({
      colunas: ['Vendedor', 'Qtd', 'Valor', 'Valor anterior', 'Diferença', 'Variação'],
      linhas,
    })
  }
  const conta = <T>(xs: T[], k: (x: T) => string) => somaPor(xs, k, () => 1)
  const fat = rel.conjunto(C.FATURADO)
  const emit = rel.props.filter((r) => entre(r.data, rel.p.inicio, rel.p.fim))
  const series = [
    somaPor(
      fat,
      (x) => x.vendedor,
      (x) => x.valor
    ),
    conta(fat, (x) => x.vendedor),
    somaPor(
      rel.conjunto(C.ENTREGUE),
      (x) => x.vendedor,
      (x) => x.valor
    ),
    somaPor(
      rel.conjunto(C.APROVADO),
      (x) => x.vendedor,
      (x) => x.valor
    ),
    conta(emit, (x) => x.vendedor),
    conta(rel.conjunto(C.CANCELADO), (x) => x.vendedor),
    somaPor(
      rel.conjunto(C.FATURADO, rel.ant),
      (x) => x.vendedor,
      (x) => x.valor
    ),
  ]
  const chaves = [...new Set(series.flatMap((s) => [...s.keys()]))].sort((x, y) =>
    x < y ? -1 : x > y ? 1 : 0
  )
  const linhas = desc(
    chaves
      .map((k) => series.map((s) => s.get(k) ?? 0))
      .map((v, i) => ({ k: chaves[i], v }))
      .filter(({ v }) => v.slice(0, 6).some((x) => x !== 0)),
    ({ v }) => v[0]
  ).map(({ k, v }) => [k, ...v, ...diferenca(v[0], v[6])])
  return rel.semB({
    colunas: [
      'Vendedor',
      'Faturado',
      'Notas',
      'Entregue',
      'Aprovado',
      'Propostas',
      'Canceladas',
      'Faturado anterior',
      'Diferença',
      'Variação',
    ],
    linhas,
  })
}
