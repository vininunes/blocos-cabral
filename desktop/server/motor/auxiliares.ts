/** Auxiliares dos cálculos do relatório (somas, agrupamentos e comparação A x B). */
import type { Dia } from '../nucleo/datas'

export const entre = (d: Dia | null, ini: Dia, fim: Dia) => d !== null && d >= ini && d <= fim

export const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** A - B e A / B - 1 (null quando B <= 0). */
export function diferenca(atual: number, anterior: number): [number, number | null] {
  return [atual - anterior, anterior > 0 ? atual / anterior - 1 : null]
}

export function cidadeDe(r: { cidade: string; uf: string }) {
  const c = r.uf === '' ? r.cidade : `${r.cidade}/${r.uf}`
  return c === '' ? '(não informada)' : c
}

/** groupby(...).agg: chaves em ordem (como o pandas), um acumulador por chave. */
export function agrupar<T, A>(
  linhas: T[],
  chave: (x: T) => string,
  novo: () => A,
  somar: (a: A, x: T) => void
) {
  const m = new Map<string, A>()
  for (const x of linhas) {
    const k = chave(x)
    let a = m.get(k)
    if (!a) m.set(k, (a = novo()))
    somar(a, x)
  }
  return new Map([...m.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

export function somaPor<T>(linhas: T[], chave: (x: T) => string, valor: (x: T) => number) {
  const g = agrupar(
    linhas,
    chave,
    () => ({ v: 0 }),
    (a, x) => (a.v += valor(x))
  )
  return new Map([...g].map(([k, a]) => [k, a.v]))
}

/** Ordem decrescente estável por uma coluna numérica. */
export const desc = <T>(linhas: T[], v: (x: T) => number) => [...linhas].sort((a, b) => v(b) - v(a))
