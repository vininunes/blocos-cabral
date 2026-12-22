import { addMeses, ultimoDiaDoMes } from '@server/nucleo/datas'
import { fmtData, MESES } from '@server/nucleo/utils'

export const iso = (d: Date) => d.toISOString().slice(0, 10)

export type PeriodoDias = { de: string; ate: string }

export type TipoPeriodoAcomp = 'Mês' | 'Trimestre' | 'Ano' | 'Personalizado' | 'Todo o período'
export const TIPOS_PERIODO: TipoPeriodoAcomp[] = [
  'Mês',
  'Trimestre',
  'Ano',
  'Personalizado',
  'Todo o período',
]

/** Escolha do período: tipo + um dia dentro dele (ou o intervalo, no Personalizado). */
export type EstadoPeriodo = { tipo: TipoPeriodoAcomp; ancora: string; de?: string; ate?: string }

/** Meses que cada tipo navegável cobre. */
const MESES_DO_TIPO: Partial<Record<TipoPeriodoAcomp, number>> = { Mês: 1, Trimestre: 3, Ano: 12 }

/** Primeiro dia do período (Mês, Trimestre ou Ano) que contém `ancora`. */
function inicioDe(tipo: TipoPeriodoAcomp, ancora: string) {
  const y = Number(ancora.slice(0, 4))
  const m = Number(ancora.slice(5, 7))
  if (tipo === 'Ano') return `${y}-01-01`
  if (tipo === 'Trimestre')
    return `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`
  return `${ancora.slice(0, 7)}-01`
}

const fimDe = (inicio: string, meses: number) => {
  const ultimo = addMeses(inicio, meses - 1)
  const y = Number(ultimo.slice(0, 4))
  const m = Number(ultimo.slice(5, 7))
  return `${ultimo.slice(0, 7)}-${String(ultimoDiaDoMes(y, m)).padStart(2, '0')}`
}

/** Datas do período escolhido (`referencia`: último dia com dados, fim do "Todo o período"). */
export function diasDoPeriodo(e: EstadoPeriodo, referencia: string): PeriodoDias {
  if (e.tipo === 'Personalizado') return { de: e.de ?? referencia, ate: e.ate ?? referencia }
  if (e.tipo === 'Todo o período') return { de: '2000-01-01', ate: referencia }
  const de = inicioDe(e.tipo, e.ancora)
  return { de, ate: fimDe(de, MESES_DO_TIPO[e.tipo]!) }
}

/** Mesmo tipo de período, `passo` períodos para frente (+1) ou para trás (-1). */
export function navegar(e: EstadoPeriodo, passo: number): EstadoPeriodo {
  const meses = MESES_DO_TIPO[e.tipo]
  if (!meses) return e
  return { ...e, ancora: addMeses(inicioDe(e.tipo, e.ancora), passo * meses) }
}

export const navegavel = (e: EstadoPeriodo) => !!MESES_DO_TIPO[e.tipo]

/** Nome do período: 'Dezembro de 2026', '4º trimestre de 2026', '2026', '01/10 a 21/12/2026'. */
export function rotuloPeriodo(e: EstadoPeriodo, p: PeriodoDias): string {
  const y = e.ancora.slice(0, 4)
  const m = Number(e.ancora.slice(5, 7))
  switch (e.tipo) {
    case 'Mês':
      return `${MESES[m - 1]} de ${y}`
    case 'Trimestre':
      return `${Math.floor((m - 1) / 3) + 1}º trimestre de ${y}`
    case 'Ano':
      return y
    case 'Todo o período':
      return 'Todo o período'
    default:
      return `${fmtData(p.de)} a ${fmtData(p.ate)}`
  }
}
