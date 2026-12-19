/**
 * Financeiro no relatório: entradas x saídas dos meses do período, por conta, maiores
 * pagadores e fornecedores, e a conciliação do recebido com o faturamento.
 *
 * Os relatórios do Bling são mensais (sem data dentro do mês): o período do relatório vira os
 * meses que ele toca. Faturado e recebido do mesmo mês não batem por causa do prazo de
 * pagamento; por isso a conciliação mostra o faturado do período e dos 2 meses anteriores, e
 * separa o adiantamento de entrega futura (o cliente paga o simples faturamento 5922 antes de o
 * material sair; o faturamento conta nas remessas 5116).
 */
import type { Tabela } from '../../motor/relatorio'
import type { Periodo } from '../../nucleo/periodo'
import type { TipoContatoFinanceiro } from '../../nucleo/tipos'
import type { Base } from '../base/base'
import { classificador, notasFaturadas } from '../faturamento/classificacao'
import { classificadorContatos, nomeComparavel, ROTULO_TIPO_CONTATO } from './contatos'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const rotuloMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`

/** Meses ('AAAA-MM') que o período toca. */
export function mesesDe(per: { inicio: string; fim: string }): string[] {
  const out: string[] = []
  let [a, m] = [Number(per.inicio.slice(0, 4)), Number(per.inicio.slice(5, 7))]
  const fim = per.fim.slice(0, 7)
  for (;;) {
    const k = `${a}-${String(m).padStart(2, '0')}`
    out.push(k)
    if (k >= fim) break
    m++
    if (m > 12) [a, m] = [a + 1, 1]
  }
  return out
}

const mesAnterior = (k: string, n: number) => {
  let [a, m] = [Number(k.slice(0, 4)), Number(k.slice(5, 7)) - n]
  while (m < 1) [a, m] = [a - 1, m + 12]
  return `${a}-${String(m).padStart(2, '0')}`
}

/** Meses com relatório financeiro: recebimentos e pagamentos (por contato) e por conta. */
export function coberturaFinanceiro(base: Base) {
  const fin = base.t.financeiro
  const tem = (mes: string, tipo: string, ag: string) =>
    fin.some((x) => x.mes === mes && x.tipo === tipo && x.agrupamento === ag)
  return [...new Set(fin.map((x) => x.mes))].sort().map((mes) => ({
    mes,
    recebimentos: tem(mes, 'recebimento', 'contato'),
    pagamentos: tem(mes, 'pagamento', 'contato'),
    contas: tem(mes, 'recebimento', 'conta') && tem(mes, 'pagamento', 'conta'),
  }))
}

export type TotaisFinanceiro = {
  meses: string[]
  /** Meses sem o relatório de recebimentos ou de pagamentos (por contato). */
  faltando: string[]
  recebido: number
  pago: number
  saldo: number
  recebidoPorTipo: Partial<Record<TipoContatoFinanceiro, number>>
  pagoPorTipo: Partial<Record<TipoContatoFinanceiro, number>>
}

export type ResultadoFinanceiro = {
  /** Meses que têm algum relatório financeiro importado. */
  cobertura: { mes: string; recebimentos: boolean; pagamentos: boolean; contas: boolean }[]
  a: TotaisFinanceiro
  b: TotaisFinanceiro | null
  /** Aviso quando o período não é feito de meses inteiros. */
  aviso: string | null
  porConta: Tabela
  porTipo: Tabela
  pagadores: Tabela
  fornecedores: Tabela
  mensal: Tabela
  conciliacao: Tabela
}

export function calcularFinanceiro(base: Base, a: Periodo, b: Periodo | null): ResultadoFinanceiro {
  const tipoContato = classificadorContatos(base)
  const fin = base.t.financeiro
  const temMes = (mes: string, tipo: string, ag: string) =>
    fin.some((x) => x.mes === mes && x.tipo === tipo && x.agrupamento === ag)

  const totais = (per: Periodo): TotaisFinanceiro => {
    const meses = mesesDe(per)
    const linhas = fin.filter((x) => x.agrupamento === 'contato' && meses.includes(x.mes))
    const t: TotaisFinanceiro = {
      meses,
      faltando: meses.filter(
        (m) => !temMes(m, 'recebimento', 'contato') || !temMes(m, 'pagamento', 'contato')
      ),
      recebido: 0,
      pago: 0,
      saldo: 0,
      recebidoPorTipo: {},
      pagoPorTipo: {},
    }
    for (const l of linhas) {
      const tipo = tipoContato(l).tipo
      const alvo = l.tipo === 'recebimento' ? t.recebidoPorTipo : t.pagoPorTipo
      alvo[tipo] = (alvo[tipo] ?? 0) + l.valor
      if (l.tipo === 'recebimento') t.recebido += l.valor
      else t.pago += l.valor
    }
    t.saldo = t.recebido - t.pago
    return t
  }
  const ta = totais(a)
  const tb = b ? totais(b) : null
  const doA = (ag: string) => fin.filter((x) => x.agrupamento === ag && ta.meses.includes(x.mes))

  // por conta financeira
  const contas = new Map<string, { r: number; p: number }>()
  for (const l of doA('conta')) {
    const c = contas.get(l.nome) ?? { r: 0, p: 0 }
    if (l.tipo === 'recebimento') c.r += l.valor
    else c.p += l.valor
    contas.set(l.nome, c)
  }
  // lado sem relatório por conta (ex.: só os recebimentos por conta foram exportados): vazio, não zero
  const temConta = (tipo: string) => ta.meses.some((m) => temMes(m, tipo, 'conta'))
  const [temR, temP] = [temConta('recebimento'), temConta('pagamento')]
  const porConta: Tabela = {
    colunas: ['Conta', 'Recebido', 'Pago', 'Saldo'],
    linhas: [...contas.entries()]
      .sort((x, y) => y[1].r + y[1].p - (x[1].r + x[1].p))
      .map(([n, c]) => [n, temR ? c.r : null, temP ? c.p : null, temR && temP ? c.r - c.p : null]),
  }

  // por tipo de contato (operacional x financeiro)
  const tipos = Object.keys(ROTULO_TIPO_CONTATO) as TipoContatoFinanceiro[]
  const porTipo: Tabela = {
    colunas: ['Tipo de contato', 'Recebido', 'Pago'],
    linhas: tipos
      .filter((t) => ta.recebidoPorTipo[t] || ta.pagoPorTipo[t])
      .map((t) => [ROTULO_TIPO_CONTATO[t], ta.recebidoPorTipo[t] ?? 0, ta.pagoPorTipo[t] ?? 0]),
  }

  // maiores pagadores e fornecedores
  const ranking = (tipo: 'recebimento' | 'pagamento', n = 15): Tabela => {
    const m = new Map<string, { nome: string; v: number }>()
    for (const l of doA('contato')) {
      if (l.tipo !== tipo) continue
      const k = nomeComparavel(l.nome)
      const r = m.get(k) ?? { nome: l.nome, v: 0 }
      r.v += l.valor
      m.set(k, r)
    }
    return {
      colunas: [tipo === 'recebimento' ? 'Pagador' : 'Fornecedor', 'Tipo', 'Valor'],
      linhas: [...m.values()]
        .sort((x, y) => y.v - x.v)
        .slice(0, n)
        .map((r) => [r.nome, ROTULO_TIPO_CONTATO[tipoContato({ nome: r.nome, tipo }).tipo], r.v]),
    }
  }

  // faturamento (vendas) por cliente e mês, e saldo de entrega futura (5922 - 5116) por cliente
  const fatMes = new Map<string, Map<string, number>>()
  const nomeCliente = new Map<string, string>()
  const fatTotalMes = new Map<string, number>()
  for (const n of notasFaturadas(base)) {
    if (!n.data) continue
    const k = nomeComparavel(n.cliente),
      mes = n.data.slice(0, 7)
    nomeCliente.set(k, n.cliente)
    const m = fatMes.get(k) ?? new Map<string, number>()
    m.set(mes, (m.get(mes) ?? 0) + n.total_nota)
    fatMes.set(k, m)
    fatTotalMes.set(mes, (fatTotalMes.get(mes) ?? 0) + n.total_nota)
  }
  const fimA = ta.meses.at(-1)!
  const classe = classificador(base)
  const saldoEF = new Map<string, number>()
  for (const n of base.notas) {
    if (!n.data || n.data.slice(0, 7) > fimA) continue
    const c = classe(n).classe
    if (c !== 'simples_faturamento' && c !== 'entrega_futura') continue
    const k = nomeComparavel(n.cliente)
    saldoEF.set(
      k,
      (saldoEF.get(k) ?? 0) + (c === 'simples_faturamento' ? n.total_nota : -n.total_nota)
    )
  }
  const faturado = (k: string, meses: string[]) =>
    meses.reduce((s, m) => s + (fatMes.get(k)?.get(m) ?? 0), 0)

  // mês a mês: recebido de clientes x faturamento do mês e dos anteriores
  const mensal: Tabela = {
    colunas: [
      'Mês',
      'Recebido de clientes',
      'Recebido de bancos',
      'Recebido não identificado',
      'Faturamento do mês',
      'Faturamento do mês anterior',
      'Faturamento de 2 meses antes',
    ],
    linhas: ta.meses.map((mes) => {
      const r: Partial<Record<TipoContatoFinanceiro, number>> = {}
      for (const l of fin)
        if (l.mes === mes && l.tipo === 'recebimento' && l.agrupamento === 'contato') {
          const t = tipoContato(l).tipo
          r[t] = (r[t] ?? 0) + l.valor
        }
      const outros =
        Object.entries(r)
          .filter(([t]) => t !== 'cliente' && t !== 'banco')
          .reduce((s, [, v]) => s + (v ?? 0), 0) || 0
      return [
        rotuloMes(mes),
        r.cliente ?? 0,
        r.banco ?? 0,
        outros,
        fatTotalMes.get(mes) ?? 0,
        fatTotalMes.get(mesAnterior(mes, 1)) ?? 0,
        fatTotalMes.get(mesAnterior(mes, 2)) ?? 0,
      ]
    }),
  }

  // conciliação por cliente: recebido no período x faturado no período e nos 2 meses antes
  const anteriores = [mesAnterior(ta.meses[0], 2), mesAnterior(ta.meses[0], 1)]
  const recebidoCli = new Map<string, { nome: string; v: number }>()
  for (const l of doA('contato')) {
    if (l.tipo !== 'recebimento' || tipoContato(l).tipo !== 'cliente') continue
    const k = nomeComparavel(l.nome)
    const r = recebidoCli.get(k) ?? { nome: l.nome, v: 0 }
    r.v += l.valor
    recebidoCli.set(k, r)
  }
  // clientes faturados no período que não pagaram nada também aparecem
  for (const [k, m] of fatMes)
    if (!recebidoCli.has(k) && ta.meses.some((mes) => m.has(mes))) {
      recebidoCli.set(k, { nome: nomeCliente.get(k) ?? k, v: 0 })
    }
  const conciliacao: Tabela = {
    colunas: [
      'Cliente',
      'Recebido',
      'Faturado no período',
      'Faturado nos 2 meses antes',
      'Adiantamento de entrega futura',
      'Situação',
    ],
    linhas: [...recebidoCli.entries()]
      .map(([k, r]) => {
        const noPeriodo = faturado(k, ta.meses)
        const antes = faturado(k, anteriores)
        const ef = Math.max(0, saldoEF.get(k) ?? 0)
        const adiantamento = Math.min(r.v, ef)
        const situacao =
          r.v === 0
            ? 'Faturado, sem recebimento no período'
            : adiantamento > 0
              ? 'Adiantamento de entrega futura'
              : noPeriodo + antes === 0
                ? 'Recebido sem faturamento recente'
                : 'Recebendo'
        return { r, noPeriodo, antes, adiantamento, situacao }
      })
      .sort((x, y) => y.r.v + y.noPeriodo - (x.r.v + x.noPeriodo))
      .map((x) => [x.r.nome, x.r.v, x.noPeriodo, x.antes, x.adiantamento, x.situacao]),
  }

  const ultimoDia = new Date(Number(fimA.slice(0, 4)), Number(fimA.slice(5, 7)), 0).getDate()
  const mesesInteiros = a.inicio.endsWith('-01') && a.fim.slice(0, 10) === `${fimA}-${ultimoDia}`
  const aviso = mesesInteiros
    ? null
    : `Os relatórios financeiros do Bling são mensais: aqui aparecem os meses inteiros de ${ta.meses.map(rotuloMes).join(', ')}.`

  return {
    cobertura: coberturaFinanceiro(base),
    a: ta,
    b: tb,
    aviso,
    porConta,
    porTipo,
    pagadores: ranking('recebimento'),
    fornecedores: ranking('pagamento'),
    mensal,
    conciliacao,
  }
}
