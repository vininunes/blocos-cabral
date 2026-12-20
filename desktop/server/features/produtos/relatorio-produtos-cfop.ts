/**
 * Notas por produto e CFOP (relatório .xls do Bling, de um período em meses): o CFOP real de
 * cada produto.
 * Serve para conferir a classificação que o app faz das notas pela natureza da operação (o PDF
 * de notas não traz o CFOP): por período, valor por classe no relatório de produtos x nas notas.
 */
import type { Tabela } from '../../motor/relatorio'
import type { ClasseOperacao } from '../../nucleo/tipos'
import type { Base } from '../base/base'
import { classificador, ROTULO_CLASSE } from '../faturamento/classificacao'

/** Classe de um CFOP de saída (1xxx/2xxx/3xxx são entradas: fora). */
export function classeDoCfop(cfop: string): ClasseOperacao | 'entrada' | 'sem_classe' {
  const c = cfop.replace(/\D/g, '')
  if (!/^\d{4}$/.test(c)) return 'sem_classe'
  if ('123'.includes(c[0])) return 'entrada'
  const r = c.slice(1)
  if (r === '116' || r === '117') return 'entrega_futura'
  if (r === '922') return 'simples_faturamento'
  if (/^(101|102|103|104|105|106|109|110|401|402|403|405)$/.test(r)) return 'venda'
  if (/^(201|202|410|411|553|556)$/.test(r)) return 'devolucao'
  return 'outras_saidas'
}

const CLASSES = [
  'venda',
  'entrega_futura',
  'simples_faturamento',
  'outras_saidas',
  'devolucao',
] as const

type PeriodoMeses = { de: string; ate: string }

const mmaaaa = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`
/** '10/2026' ou '01/2026 a 11/2026'. */
export const rotuloPeriodo = ({ de, ate }: PeriodoMeses) =>
  de === ate ? mmaaaa(de) : `${mmaaaa(de)} a ${mmaaaa(ate)}`

/** Períodos importados (um por relatório), do mais antigo ao mais novo. */
export function periodosProdutosCfop(base: Base): PeriodoMeses[] {
  const m = new Map<string, PeriodoMeses>()
  for (const x of base.t.produtosCfop) m.set(`${x.de}|${x.ate}`, { de: x.de, ate: x.ate })
  return [...m.values()].sort((a, b) =>
    a.de === b.de ? (a.ate < b.ate ? -1 : 1) : a.de < b.de ? -1 : 1
  )
}

/** Meses ('AAAA-MM') cobertos por algum relatório de produtos importado. */
export function mesesProdutosCfop(base: Base): string[] {
  const s = new Set<string>()
  for (const p of periodosProdutosCfop(base))
    for (let m = p.de; m <= p.ate; m = proximoMes(m)) s.add(m)
  return [...s].sort()
}

const proximoMes = (m: string) => {
  const [a, mm] = [Number(m.slice(0, 4)), Number(m.slice(5, 7))]
  return mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`
}

/**
 * Conferência por período importado e classe: valor dos produtos pelo CFOP real x valor das
 * notas do mesmo período pela classificação do app. Diferenças pequenas são normais (o total
 * da nota inclui frete, IPI e ST); grandes indicam classificação a revisar ou notas faltando na
 * base (a coluna "Notas na base" mostra o que a base cobre do período).
 */
export function conferenciaCfop(
  base: Base,
  periodos: PeriodoMeses[] = periodosProdutosCfop(base)
): Tabela {
  const classe = classificador(base)
  const [ini, fim] = base.cobertura()
  const linhas: Tabela['linhas'] = []
  for (const per of periodos) {
    const prod = base.t.produtosCfop.filter((x) => x.de === per.de && x.ate === per.ate)
    if (!prod.length) continue
    const notas = base.notas.filter((n) => {
      const m = n.data?.slice(0, 7)
      return !!m && m >= per.de && m <= per.ate
    })
    const deDia = `${per.de}-01`
    const ateDia = `${per.ate}-31`
    const cobre =
      !notas.length || !ini || !fim
        ? 'sem notas'
        : ini <= deDia && fim >= `${per.ate}-28`
          ? 'período inteiro'
          : `só ${fmtDia(ini > deDia ? ini : deDia)} a ${fmtDia(fim < ateDia ? fim : ateDia)}`
    for (const c of CLASSES) {
      const p = prod.filter((x) => classeDoCfop(x.cfop) === c)
      const ns = notas.filter((n) => classe(n).classe === c)
      const vp = p.reduce((s, x) => s + x.valor, 0)
      const vn = ns.reduce((s, n) => s + n.total_nota, 0)
      if (!vp && !vn) continue
      const cfops = [...new Set(p.map((x) => x.cfop))].sort().join(', ')
      const dif = vn - vp
      linhas.push([
        rotuloPeriodo(per),
        cobre,
        ROTULO_CLASSE[c],
        cfops,
        vp,
        vn,
        dif,
        vp ? dif / vp : null,
      ])
    }
  }
  return {
    colunas: [
      'Período',
      'Notas na base',
      'Classe',
      'CFOPs no relatório de produtos',
      'Produtos (CFOP real)',
      'Notas (classificação do app)',
      'Diferença',
      'Diferença %',
    ],
    linhas,
  }
}

const fmtDia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`

/** Produtos dos relatórios que tocam os meses do período, com a classe do CFOP (aba do Excel). */
export function produtosPorCfop(base: Base, periodos: PeriodoMeses[]): Tabela {
  const chaves = new Set(periodos.map((p) => `${p.de}|${p.ate}`))
  const linhas = base.t.produtosCfop
    .filter((x) => chaves.has(`${x.de}|${x.ate}`))
    .sort((a, b) => (a.de === b.de && a.ate === b.ate ? b.valor - a.valor : a.de < b.de ? -1 : 1))
    .map((x) => {
      const c = classeDoCfop(x.cfop)
      return [
        rotuloPeriodo(x),
        x.produto,
        x.codigo,
        x.cfop,
        c === 'entrada' ? 'Entrada' : ROTULO_CLASSE[c],
        x.qtd,
        x.valor,
      ]
    })
  return {
    colunas: ['Período', 'Produto', 'Código', 'CFOP', 'Classe', 'Quantidade', 'Valor total'],
    linhas,
  }
}
