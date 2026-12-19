/**
 * Classificação das notas pela natureza da operação (o equivalente do CFOP no PDF do Bling).
 *
 * Faturamento = Venda + Venda de entrega futura (CFOP 5116, quando o material sai). Ficam fora:
 * o simples faturamento da entrega futura (5922, que vira o saldo a entregar), as outras
 * saídas (remessas, comodato, bonificação, ativo imobilizado...) e as devoluções. Operação que
 * a regra não conhece fica fora e gera aviso até a equipe classificar (tabela no Admin).
 */
import type { ClasseOperacao, Nota, RegraOperacao } from '../../nucleo/tipos'
import { norm } from '../../nucleo/utils'
import type { Base } from '../base/base'

export type { ClasseOperacao, RegraOperacao } from '../../nucleo/tipos'

export const CLASSES: readonly ClasseOperacao[] = [
  'venda',
  'entrega_futura',
  'simples_faturamento',
  'outras_saidas',
  'devolucao',
]

export const ROTULO_CLASSE: Record<ClasseOperacao | 'sem_classe', string> = {
  venda: 'Venda',
  entrega_futura: 'Venda – entrega futura (5116)',
  simples_faturamento: 'Simples faturamento (5922)',
  outras_saidas: 'Outras saídas',
  devolucao: 'Devolução',
  sem_classe: 'Sem classe',
}

/** Classes que entram no faturamento. */
export const CONTA_NO_FATURAMENTO: ReadonlySet<string> = new Set(['venda', 'entrega_futura'])

export type Classificacao = {
  operacao: string
  classe: ClasseOperacao | 'sem_classe'
  /** CFOP de referência (o PDF do Bling não traz o código, só a natureza da operação). */
  cfop: string
  origem: 'padrão' | 'equipe' | 'sem regra'
}

/** Classe e CFOP de referência pela natureza da operação (nomes usados no Bling da Cabral). */
export function classePadrao(operacao: string): { classe: ClasseOperacao; cfop: string } | null {
  const o = norm(operacao)
  if (o.includes('simples faturamento')) return { classe: 'simples_faturamento', cfop: '5922' }
  if (o.startsWith('venda') && (o.includes('ent. futura') || o.includes('entrega futura')))
    return { classe: 'entrega_futura', cfop: '5116' }
  if (o.includes('ativo imobilizado')) return { classe: 'outras_saidas', cfop: '5551' }
  if (o.startsWith('revenda')) return { classe: 'venda', cfop: '5102' }
  if (o.startsWith('venda'))
    return { classe: 'venda', cfop: /outros? estados?/.test(o) ? '6101' : '5101' }
  if (o.startsWith('devolu')) return { classe: 'devolucao', cfop: '5201/5202' }
  if (o.includes('bonifica')) return { classe: 'outras_saidas', cfop: '5910' }
  if (o.includes('conserto')) return { classe: 'outras_saidas', cfop: '5915' }
  if (o.includes('comodato')) return { classe: 'outras_saidas', cfop: '5909' }
  if (o.includes('amostra')) return { classe: 'outras_saidas', cfop: '5911' }
  if (o.startsWith('remessa') || o.startsWith('retorno') || o.startsWith('outras saidas'))
    return { classe: 'outras_saidas', cfop: '5949' }
  return null
}

/** Classificação de uma operação: a regra da equipe vale sobre a padrão. */
export function classificar(operacao: string, regras: RegraOperacao[]): Classificacao {
  const padrao = classePadrao(operacao)
  const regra = regras.find((r) => norm(r.operacao) === norm(operacao))
  if (regra)
    return {
      operacao,
      classe: regra.classe,
      cfop: classePadrao(operacao)?.cfop ?? '',
      origem: 'equipe',
    }
  if (padrao) return { operacao, ...padrao, origem: 'padrão' }
  return { operacao, classe: 'sem_classe', cfop: '', origem: 'sem regra' }
}

/** Classificação de cada operação que aparece nas notas (memo por base e versão das regras). */
export function classificador(base: Base): (n: Nota) => Classificacao {
  const cache = new Map<string, Classificacao>()
  const regras = base.t.regrasOperacao
  return (n) => {
    let c = cache.get(n.operacao)
    if (!c) cache.set(n.operacao, (c = classificar(n.operacao, regras)))
    return c
  }
}

/** Notas que entram no faturamento (venda e entrega futura 5116). */
export function notasFaturadas(base: Base): Nota[] {
  const classe = classificador(base)
  return base.notas.filter((n) => CONTA_NO_FATURAMENTO.has(classe(n).classe))
}

export type ResumoOperacao = Classificacao & {
  notas: number
  valor: number
  conta: boolean
  inicio: string | null
  fim: string | null
}

/** Uma linha por operação das notas (as de `notas`, ou todas): classe, notas e valor. */
export function resumoOperacoes(base: Base, notas: Nota[] = base.notas): ResumoOperacao[] {
  const classe = classificador(base)
  const m = new Map<string, ResumoOperacao>()
  for (const n of notas) {
    let r = m.get(n.operacao)
    if (!r) {
      const c = classe(n)
      r = {
        ...c,
        notas: 0,
        valor: 0,
        conta: CONTA_NO_FATURAMENTO.has(c.classe),
        inicio: null,
        fim: null,
      }
      m.set(n.operacao, r)
    }
    r.notas++
    r.valor += n.total_nota
    const d = n.data?.slice(0, 10) ?? null
    if (d && (!r.inicio || d < r.inicio)) r.inicio = d
    if (d && (!r.fim || d > r.fim)) r.fim = d
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor)
}

/** Operações das notas que nenhuma regra classifica (ficam fora do faturamento, com aviso). */
export function operacoesSemClasse(base: Base): string[] {
  return resumoOperacoes(base)
    .filter((r) => r.classe === 'sem_classe')
    .map((r) => r.operacao)
}
