/** KPIs do período: cartões (completo e focado num status), acumulado A x B, altas e quedas e evolução. */
import { desc, diferenca, entre, soma, somaPor } from '../../motor/auxiliares'
import {
  DIMENSOES,
  KPI,
  TODOS,
  type Celula,
  type Dimensao,
  type FormatoKpi,
  type Relatorio,
  type Tabela,
} from '../../motor/relatorio'
import * as C from '../../nucleo/config'
import { addDias, ano, dia, diaSemana, difDias, formatar, intervalo, mes } from '../../nucleo/datas'
import { Periodo } from '../../nucleo/periodo'
import { DIAS, MESES } from '../../nucleo/utils'

export function kpisTodos(rel: Relatorio): KPI[] {
  const calc = (per: Periodo): (number | null)[] => {
    const fat = rel.conjunto(C.FATURADO, per),
      ent = rel.conjunto(C.ENTREGUE, per)
    const apr = rel.conjunto(C.APROVADO, per),
      can = rel.conjunto(C.CANCELADO, per)
    const car = rel.conjunto(C.PROCESSO, per)
    const emit = rel.props.filter((r) => entre(r.data, per.inicio, per.fim))
    const decid = apr.length + can.length
    const vFat = soma(fat.map((x) => x.valor))
    const bling = soma(
      rel.base.notas.filter((n) => entre(dia(n.data), per.inicio, per.fim)).map((n) => n.total_nota)
    )
    return [
      vFat,
      fat.length,
      fat.length ? vFat / fat.length : 0,
      new Set(fat.map((x) => x.cliente)).size,
      soma(ent.map((x) => x.valor)),
      ent.length,
      soma(apr.map((x) => x.valor)),
      emit.length,
      decid ? apr.length / decid : null,
      can.length,
      soma(car.filter((x) => x.valor <= C.TETO_CARTEIRA).map((x) => x.valor)),
      soma(rel.aguardandoNota(per).linhas.map((l) => l[3] as number)),
      bling,
      soma(car.filter((x) => x.valor > C.TETO_CARTEIRA).map((x) => x.valor)),
    ]
  }
  const a = calc(rel.p),
    b = calc(rel.ant)
  const nomes = [
    'Faturamento (vendas)',
    'Notas emitidas',
    'Ticket médio por nota',
    'Clientes faturados',
    'Entregue (pedidos)',
    'Pedidos entregues',
    'Vendas aprovadas',
    'Propostas emitidas',
    'Taxa de aprovação',
    'Propostas canceladas',
    'Carteira em processo',
    'Aguardando nota',
    'Total das notas (Bling)',
    'Orçamentos grandes em aberto',
  ]
  const fmts: FormatoKpi[] = [
    'moeda',
    'int',
    'moeda',
    'int',
    'moeda',
    'int',
    'moeda',
    'int',
    'pct',
    'int',
    'moeda',
    'moeda',
    'moeda',
    'moeda',
  ]
  return nomes.map((n, i) => new KPI(n, a[i] ?? 0, b[i], fmts[i], i === 9 || i === 11))
}

export function kpisFoco(rel: Relatorio, st: string): KPI[] {
  const media = (xs: number[]) => (xs.length ? soma(xs) / xs.length : 0)
  const calc = (per: Periodo): number[] => {
    const c = rel.conjunto(st, per)
    const q = c.length,
      v = soma(c.map((x) => x.valor))
    const base = [q, v, q ? v / q : 0, new Set(c.map((x) => x.cliente)).size]
    const cidades = new Set(c.map((x) => x.cidade)).size
    const dias = c.filter((x) => x.criacao !== null).map((x) => difDias(x.data, x.criacao!))
    let extra: number[]
    if (st === C.FATURADO) extra = [cidades, c.filter((x) => x.info === 'sem pedido').length]
    else if (st === C.ENTREGUE)
      extra = [cidades, soma(rel.aguardandoNota(per).linhas.map((l) => l[3] as number))]
    else if (st === C.APROVADO)
      extra = [
        c.filter((x) => x.info.startsWith(C.ENTREGUE) || x.info.startsWith(C.FATURADO)).length,
        media(dias),
      ]
    else if (st === C.CANCELADO) extra = [media(dias)]
    else {
      const idade = c.filter((x) => x.criacao !== null).map((x) => difDias(per.fim, x.criacao!))
      extra = [idade.filter((d) => d > 30).length, media(idade)]
    }
    return [...base, ...extra].map((x) => (Number.isNaN(x) ? 0 : x))
  }
  const a = calc(rel.p),
    b = calc(rel.ant)
  const nomes = {
    [C.FATURADO]: [
      'Notas emitidas',
      'Faturamento',
      'Ticket médio',
      'Clientes',
      'Cidades',
      'Notas sem pedido',
    ],
    [C.ENTREGUE]: [
      'Pedidos entregues',
      'Valor entregue',
      'Ticket médio',
      'Clientes',
      'Cidades',
      'Aguardando nota',
    ],
    [C.APROVADO]: [
      'Propostas aprovadas',
      'Valor aprovado',
      'Ticket médio',
      'Clientes',
      'Já entregues/faturadas',
      'Dias médios até aprovar',
    ],
    [C.CANCELADO]: [
      'Propostas canceladas',
      'Valor perdido',
      'Ticket médio',
      'Clientes',
      'Dias médios até cancelar',
    ],
    [C.PROCESSO]: [
      'Propostas em aberto',
      'Valor em aberto',
      'Ticket médio',
      'Clientes',
      'Paradas há mais de 30 dias',
      'Idade média (dias)',
    ],
  }[st]!
  const fmts: FormatoKpi[] = ['int', 'moeda', 'moeda', 'int', 'int', 'dias']
  if (st === C.ENTREGUE) fmts[5] = 'moeda'
  if (st === C.CANCELADO) fmts.splice(4, 1)
  const inverso = st === C.CANCELADO
  return nomes.map(
    (n, i) =>
      new KPI(
        n,
        a[i],
        b[i],
        fmts[i],
        inverso ||
          (st === C.PROCESSO && i >= 4) ||
          (st === C.ENTREGUE && i === 5) ||
          (st === C.FATURADO && i === 5)
      )
  )
}

/**
 * Valor acumulado dia a dia de A e de B, alinhados pelo dia do período (Em processo:
 * carteira no dia). Dias depois do último dia com dados ficam vazios.
 * Colunas: Dia, Rótulo, <A>, <B>.
 */
export function acumulado(rel: Relatorio, status?: string): Tabela {
  const st = status ?? rel.focoOuFaturado()
  const ultimo = rel.base.cobertura()[1]
  const serie = (per: Periodo): (number | null)[] => {
    const dias = intervalo(per.inicio, per.fim)
    let v: number[]
    if (st === C.PROCESSO) v = dias.map((d) => rel.carteira(d))
    else {
      const porDia = somaPor(
        rel.conjunto(st, per),
        (r) => r.data,
        (r) => r.valor
      )
      let acc = 0
      v = dias.map((d) => (acc += porDia.get(d) ?? 0))
    }
    return dias.map((d, i) => (ultimo !== null && d > ultimo ? null : v[i]))
  }
  const a = serie(rel.p)
  let b = serie(rel.ant)
  if (rel.coberturaB === 'nenhuma') b = b.map(() => null) // sem dados de B: linha vazia em vez de zerada
  const n = Math.max(a.length, b.length)
  const semana = rel.p.tipo === 'Semana' && rel.ant.tipo === 'Semana'
  const linhas: Celula[][] = Array.from({ length: n }, (_, i) => [
    i + 1,
    semana ? DIAS[i % 7].slice(0, 3) : String(i + 1),
    a[i] ?? null,
    b[i] ?? null,
  ])
  if (rel.compara) return { colunas: ['Dia', 'Rótulo', rel.nomeA, rel.nomeB], linhas }
  return {
    colunas: ['Dia', 'Rótulo', rel.nomeA],
    linhas: linhas.filter((l) => l[2] !== null).map((l) => l.slice(0, 3)),
  }
}

/** Maiores altas e maiores quedas de valor entre A e B (inclui quem só aparece em um dos dois). */
export function variacoes(rel: Relatorio, dim: Dimensao = 'Clientes', n = 5): Tabela {
  const [col, nome] = DIMENSOES[dim]
  const a = rel.por(col, rel.p),
    b = rel.por(col, rel.ant)
  const chaves = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) =>
    x < y ? -1 : x > y ? 1 : 0
  )
  const t = chaves.map((k) => {
    const va = a.get(k) ?? 0,
      vb = b.get(k) ?? 0
    const [d, v] = diferenca(va, vb)
    return { k, va, vb, d, v }
  })
  const altas = desc(
    t.filter((x) => x.d > 0.005),
    (x) => x.d
  ).slice(0, n)
  const quedas = desc(
    t.filter((x) => x.d < -0.005),
    (x) => -x.d
  ).slice(0, n)
  return {
    colunas: ['Movimento', nome, 'Valor', 'Valor anterior', 'Diferença', 'Variação'],
    linhas: [
      ...altas.map((x) => ['Alta', x.k, x.va, x.vb, x.d, x.v]),
      ...quedas.map((x) => ['Queda', x.k, x.va, x.vb, x.d, x.v]),
    ],
  }
}

function baldesDoPeriodo(per: Periodo) {
  const fim = per.fim
  const ini = per.tipo === 'Dia' ? addDias(fim, -6) : per.inicio
  const g = new Periodo('Personalizado', ini, fim).granularidade()
  const mapa = intervalo(ini, fim).map((d) => {
    if (g === 'dia')
      return {
        dia: d,
        balde: d,
        rotulo: `${DIAS[diaSemana(d)].slice(0, 3)} ${formatar(d, '%d/%m')}`,
      }
    if (g === 'semana') {
      const seg = addDias(d, -diaSemana(d))
      return { dia: d, balde: seg, rotulo: `Sem ${formatar(seg, '%d/%m')}` }
    }
    const m1 = `${d.slice(0, 7)}-01`
    return {
      dia: d,
      balde: m1,
      rotulo: `${MESES[mes(d) - 1].slice(0, 3)}/${String(ano(d)).slice(2)}`,
    }
  })
  return { g, mapa, ini, fim }
}

/** Todos: Faturado x Entregue por balde. Foco: valor e qtd do status (Processo: carteira por idade). */
export function evolucao(rel: Relatorio): Tabela {
  if (rel.filtro === C.PROCESSO) {
    const faixas = ['0 a 7 dias', '8 a 15 dias', '16 a 30 dias', '31 a 60 dias', '61 a 90 dias'] // a carteira só tem propostas com até 90 dias (C.IDADE_MAX_CARTEIRA)
    const limites = [7, 15, 30, 60, C.IDADE_MAX_CARTEIRA]
    const t = faixas.map(() => ({ v: 0, q: 0 }))
    const ref = rel.refIdade(rel.p.fim) // mesma idade da carteira
    for (const c of rel.conjunto(C.PROCESSO)) {
      if (c.criacao === null) continue
      const idade = difDias(ref, c.criacao)
      const j = limites.findIndex((l) => idade <= l)
      if (j >= 0 && idade > -1) {
        t[j].v += c.valor
        t[j].q++
      }
    }
    return {
      colunas: ['Idade', 'Valor', 'Qtd'],
      linhas: faixas.map((f, j) => [f, t[j].v, t[j].q]),
    }
  }
  const { g, mapa, ini, fim } = baldesDoPeriodo(rel.p)
  const per = new Periodo('Personalizado', ini, fim)
  const baldeDoDia = new Map(mapa.map((x) => [x.dia, x.balde]))
  const baldes = [...new Map(mapa.map((x) => [x.balde, x.rotulo])).entries()].sort(([a], [b]) =>
    a < b ? -1 : 1
  )
  const series = rel.filtro === TODOS ? [C.FATURADO, C.ENTREGUE] : [rel.filtro]
  const colunas = [
    g.charAt(0).toUpperCase() + g.slice(1),
    ...series,
    ...(rel.filtro !== TODOS ? ['Qtd'] : []),
  ]
  const valores = series.map((st) => {
    const c = rel.conjunto(st, per).filter((r) => baldeDoDia.has(r.data))
    return {
      v: somaPor(
        c,
        (r) => baldeDoDia.get(r.data)!,
        (r) => r.valor
      ),
      q: somaPor(
        c,
        (r) => baldeDoDia.get(r.data)!,
        () => 1
      ),
    }
  })
  return {
    colunas,
    linhas: baldes.map(([b, rot]) => [
      rot,
      ...valores.map((s) => s.v.get(b) ?? 0),
      ...(rel.filtro !== TODOS ? [valores[0].q.get(b) ?? 0] : []),
    ]),
  }
}
