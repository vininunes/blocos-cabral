/**
 * Posição atual (tela Acompanhamento): como estamos na data dos dados — sem período e sem
 * comparação. Tudo vem de exports manuais do Bling, então a "posição de hoje" é a posição no
 * último dia que as fontes diárias cobrem; cada fonte mostra até quando tem dados e se está
 * atrasada em relação a hoje.
 */
import type { Base } from '../features/base/base'
import { coberturaFinanceiro, rotuloMes } from '../features/financeiro/relatorio-financeiro'
import {
  calcularAcompanhamento,
  type ResultadoAcompanhamento,
} from '../features/pedidos/acompanhamento'
import { mesesProdutosCfop } from '../features/produtos/relatorio-produtos-cfop'
import * as C from '../nucleo/config'
import { dia, difDias, type Dia } from '../nucleo/datas'
import { Periodo } from '../nucleo/periodo'
import { Relatorio, type Tabela } from './relatorio'

/** Fonte diária com mais de tantos dias sem dado novo: atrasada. */
export const DIAS_ATRASO = 7

export type FontePosicao = {
  nome: string
  /** Último dia (fontes diárias) ou último mês 'AAAA-MM' (financeiro) com dados. */
  ate: string | null
  rotulo: string
  /** Dias desde o último dado (fontes diárias). */
  dias: number | null
  atrasada: boolean
  mensal: boolean
}

export type ResultadoPosicao = {
  hoje: Dia
  /** Dia da posição: o último que propostas, pedidos e notas cobrem. */
  referencia: Dia | null
  fontes: FontePosicao[]
  /** Meses com relatório financeiro (recebimentos, pagamentos e por conta). */
  financeiroMeses: ReturnType<typeof coberturaFinanceiro>
  /** Meses com o relatório de notas por produto × CFOP (opcional). */
  produtosCfopMeses: string[]
  aEntregar: ResultadoAcompanhamento | null
  carteira: Tabela | null
  /** Carteira até o teto (C.TETO_CARTEIRA) e os orçamentos grandes à parte. */
  carteiraTotal: { valor: number; qtd: number; grandesValor: number; grandesQtd: number } | null
  financeiroMes: {
    mes: string
    rotulo: string
    recebido: number
    pago: number
    saldo: number
    faltando: string[]
  } | null
}

const mesAnterior = (d: Dia) => {
  let [a, m] = [Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1]
  if (m < 1) [a, m] = [a - 1, 12]
  return `${a}-${String(m).padStart(2, '0')}`
}
const fmtDia = (d: Dia) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`

export function calcularPosicao(base: Base, hoje: Dia): ResultadoPosicao {
  const ultimo = (datas: (string | null)[]) =>
    datas.map(dia).reduce<Dia | null>((m, d) => (d && (!m || d > m) ? d : m), null)
  const diaria = (nome: string, ate: Dia | null): FontePosicao => {
    const dias = ate ? difDias(hoje, ate) : null
    return {
      nome,
      ate,
      rotulo: ate ? `até ${fmtDia(ate)}` : 'sem dados',
      dias,
      atrasada: dias === null || dias > DIAS_ATRASO,
      mensal: false,
    }
  }
  const cobFin = coberturaFinanceiro(base)
  const ultimoMes = cobFin.at(-1)?.mes ?? null
  const fontes: FontePosicao[] = [
    diaria('Propostas', ultimo(base.propostas.map((p) => p.data))),
    diaria('Pedidos', ultimo(base.pedidos.map((p) => p.data))),
    diaria('Notas fiscais', ultimo(base.notas.map((n) => n.data))),
    {
      nome: 'Financeiro',
      ate: ultimoMes,
      rotulo: ultimoMes ? `até ${rotuloMes(ultimoMes)}` : 'sem dados',
      dias: null,
      // o último mês fechado (o anterior a hoje) já deveria estar importado
      atrasada: !ultimoMes || ultimoMes < mesAnterior(hoje),
      mensal: true,
    },
  ]

  const referencia = base.cobertura()[1]
  let carteira: Tabela | null = null
  let carteiraTotal: ResultadoPosicao['carteiraTotal'] = null
  if (referencia) {
    const r = new Relatorio(base, Periodo.de('Dia', referencia), C.PROCESSO)
    carteira = r.evolucao()
    const props = r.conjunto(C.PROCESSO)
    const ate = props.filter((x) => x.valor <= C.TETO_CARTEIRA)
    const grandes = props.filter((x) => x.valor > C.TETO_CARTEIRA)
    carteiraTotal = {
      valor: ate.reduce((s, x) => s + x.valor, 0),
      qtd: ate.length,
      grandesValor: grandes.reduce((s, x) => s + x.valor, 0),
      grandesQtd: grandes.length,
    }
  }

  let financeiroMes: ResultadoPosicao['financeiroMes'] = null
  if (ultimoMes) {
    const ls = base.t.financeiro.filter((x) => x.mes === ultimoMes && x.agrupamento === 'contato')
    const soma = (t: string) => ls.filter((x) => x.tipo === t).reduce((s, x) => s + x.valor, 0)
    const c = cobFin.at(-1)!
    financeiroMes = {
      mes: ultimoMes,
      rotulo: rotuloMes(ultimoMes),
      recebido: soma('recebimento'),
      pago: soma('pagamento'),
      saldo: soma('recebimento') - soma('pagamento'),
      faltando: [!c.recebimentos && 'recebimentos', !c.pagamentos && 'pagamentos'].filter(
        (x): x is string => Boolean(x)
      ),
    }
  }

  return {
    hoje,
    referencia,
    fontes,
    financeiroMeses: cobFin,
    produtosCfopMeses: mesesProdutosCfop(base),
    aEntregar: referencia ? calcularAcompanhamento(base, referencia) : null,
    carteira,
    carteiraTotal,
    financeiroMes,
  }
}
