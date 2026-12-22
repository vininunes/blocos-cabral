/**
 * Obras = contratos de entrega futura, um por cliente.
 *
 * - Começa na 1ª nota de simples faturamento (CFOP 5922) do cliente.
 * - Contratado = soma das notas 5922; entregue = soma das remessas (5116); saldo = a diferença.
 * - Termina quando as remessas zeram o saldo (data da remessa que zerou); um 5922 novo depois
 *   disso reabre a obra.
 * - Previsão de término: data definida pela equipe por cliente; com saldo e a previsão já
 *   passada, a obra fica "Em atraso".
 * - Início: a equipe pode trocar a data (vale na tela e no filtro do período); apagar volta para
 *   a do 1º simples faturamento.
 * - Ativa no período: começou até o fim do período e não terminou antes do início dele.
 */
import { dia, difDias, type Dia } from '../../nucleo/datas'
import type { PrevisaoObra } from '../../nucleo/tipos'
import { chaveNome } from '../../nucleo/utils'
import type { Base } from '../base/base'
import { classificador } from '../faturamento/classificacao'

export type SituacaoObra = 'Em andamento' | 'Em atraso' | 'Terminada'

export type Obra = {
  /** Chave do cliente (nome normalizado): a mesma da previsão de término. */
  chave: string
  cliente: string
  /** Início que vale: o definido pela equipe ou o do 1º simples faturamento. */
  inicio: Dia
  /** Início pelas notas (1º simples faturamento). */
  inicio_auto: Dia
  inicio_editado: boolean
  contratado: number
  entregue: number
  saldo: number
  /** 0 a 1 */
  pct_entregue: number
  ultima_remessa: Dia | null
  /** Dia em que as remessas zeraram o saldo; null enquanto houver saldo. */
  termino: Dia | null
  previsao: Dia | null
  /** Dias da posição até a previsão (negativo = passou). */
  dias_previsao: number | null
  situacao: SituacaoObra
}

export type ResultadoObras = {
  de: Dia
  ate: Dia
  /** Posição: notas até este dia. */
  referencia: Dia
  obras: Obra[]
  totais: { obras: number; contratado: number; entregue: number; saldo: number }
}

/** Diferenças menores que um centavo contam como saldo zerado. */
const TOLERANCIA = 0.01

/** Todas as obras na posição de `referencia` (notas até esse dia). */
export function obrasNaPosicao(base: Base, referencia: Dia): Obra[] {
  const classe = classificador(base)
  const eventos = new Map<string, { cliente: string; data: Dia; valor: number }[]>()
  for (const n of base.notas) {
    const d = dia(n.data)
    if (!d || d > referencia) continue
    const c = classe(n).classe
    if (c !== 'simples_faturamento' && c !== 'entrega_futura') continue
    const k = chaveNome(n.cliente)
    const v = c === 'simples_faturamento' ? n.total_nota : -n.total_nota
    eventos.set(k, [...(eventos.get(k) ?? []), { cliente: n.cliente, data: d, valor: v }])
  }
  const definidas = new Map(base.t.previsoesObra.map((p) => [p.chave, p]))
  const obras: Obra[] = []
  for (const [chave, evs] of eventos) {
    evs.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : b.valor - a.valor))
    const inicioIdx = evs.findIndex((e) => e.valor > 0)
    if (inicioIdx < 0) continue // só remessas: sem contrato de entrega futura na base
    let saldo = 0,
      contratado = 0,
      entregue = 0
    let termino: Dia | null = null
    let ultima: Dia | null = null
    for (const e of evs.slice(inicioIdx)) {
      saldo += e.valor
      if (e.valor > 0) {
        contratado += e.valor
        termino = null
      } else {
        entregue -= e.valor
        ultima = e.data
        if (saldo <= TOLERANCIA && !termino) termino = e.data
      }
    }
    saldo = Math.max(0, saldo)
    if (saldo <= TOLERANCIA) saldo = 0
    else termino = null
    const def = definidas.get(chave)
    const previsao = def?.data ?? null
    const inicioAuto = evs[inicioIdx].data
    const dias = previsao ? difDias(previsao, referencia) : null
    obras.push({
      chave,
      cliente: evs[inicioIdx].cliente,
      inicio: def?.inicio ?? inicioAuto,
      inicio_auto: inicioAuto,
      inicio_editado: !!def?.inicio,
      contratado,
      entregue,
      saldo,
      pct_entregue: contratado ? Math.min(1, entregue / contratado) : 0,
      ultima_remessa: ultima,
      termino,
      previsao,
      dias_previsao: dias,
      situacao: termino ? 'Terminada' : dias !== null && dias < 0 ? 'Em atraso' : 'Em andamento',
    })
  }
  return obras
}

/** Obras ativas no período [de, ate], na posição de `referencia`. */
export function calcularObras(base: Base, de: Dia, ate: Dia, referencia: Dia): ResultadoObras {
  const obras = obrasNaPosicao(base, referencia)
    .filter((o) => o.inicio <= ate && (!o.termino || o.termino >= de))
    .sort(
      (a, b) =>
        Number(a.situacao === 'Terminada') - Number(b.situacao === 'Terminada') ||
        b.saldo - a.saldo ||
        b.contratado - a.contratado
    )
  return {
    de,
    ate,
    referencia,
    obras,
    totais: {
      obras: obras.length,
      contratado: obras.reduce((s, o) => s + o.contratado, 0),
      entregue: obras.reduce((s, o) => s + o.entregue, 0),
      saldo: obras.reduce((s, o) => s + o.saldo, 0),
    },
  }
}

/** Previsão de término (ou o início, com `campo: 'inicio'`) de uma obra; `null` apaga. */
export function salvarPrevisaoObra(
  base: Base,
  {
    chave,
    cliente,
    data,
    campo = 'previsao',
  }: { chave: string; cliente: string; data: string | null; campo?: 'previsao' | 'inicio' }
) {
  if (!chave) throw new Error('Obra (cliente) não informada.')
  if (data !== null && !/^\d{4}-\d{2}-\d{2}$/.test(data))
    throw new Error('Data inválida (use AAAA-MM-DD).')
  const atual = base.t.previsoesObra.find((x) => x.chave === chave)
  const novo: PrevisaoObra = { ...atual, chave, cliente }
  const k = campo === 'inicio' ? 'inicio' : 'data'
  if (data) novo[k] = data
  else delete novo[k]
  const resto = base.t.previsoesObra.filter((x) => x.chave !== chave)
  base.t.previsoesObra = novo.data || novo.inicio ? [...resto, novo] : resto
}
