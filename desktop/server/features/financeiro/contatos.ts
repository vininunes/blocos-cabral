/**
 * Tipo dos contatos dos relatórios financeiros: cliente, banco, fornecedor... O PDF do Bling não
 * traz categoria, então o app sugere pelo nome e a equipe corrige no Admin.
 *
 * Sugestão: nome de banco -> banco (antecipação, empréstimo ou transferência: a confirmar com o
 * financeiro); recebimento de um nome que aparece nas notas, pedidos ou propostas -> cliente;
 * recebimento de outro nome -> não identificado; guia de imposto (DARF, DARE, GPS...) ->
 * impostos; outros pagamentos -> fornecedor.
 */
import type { LancamentoFinanceiro, TipoContatoFinanceiro } from '../../nucleo/tipos'
import { norm } from '../../nucleo/utils'
import type { Base } from '../base/base'

export const ROTULO_TIPO_CONTATO: Record<TipoContatoFinanceiro, string> = {
  cliente: 'Cliente',
  banco: 'Banco',
  transferencia: 'Transferência entre contas',
  fornecedor: 'Fornecedor',
  pessoal: 'Pessoal (folha, pró-labore)',
  impostos: 'Impostos e taxas',
  outro: 'Outro',
  nao_identificado: 'Não identificado',
}

const SUFIXOS = /\b(ltda|me|epp|eireli|spe|s ?a|s ?\/ ?a|cia|industria e comercio)\b/g
/** Nome para comparar contatos entre relatórios (sem acento, pontuação e sufixos de empresa). */
export const nomeComparavel = (nome: string) =>
  norm(nome)
    .replace(/[^a-z0-9 /]/g, ' ')
    .replace(SUFIXOS, ' ')
    .replace(/[/]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .join(' ')

const BANCO =
  /\b(banco|bradesco|itau|santander|safra|caixa economica|sicoob|sicredi|nubank|btg|c6 bank)\b/

const IMPOSTOS =
  /\b(darf|dare|gare|gps|fgts|inss|iptu|ipva|simples nacional|receita federal|sefaz|prefeitura)\b/

/** Nomes de clientes que a base conhece (notas, pedidos, propostas e cadastro). */
export function nomesDeClientes(base: Base): Set<string> {
  const s = new Set<string>()
  for (const n of base.notas) s.add(nomeComparavel(n.cliente))
  for (const p of base.pedidos) s.add(nomeComparavel(p.cliente))
  for (const p of base.propostas) s.add(nomeComparavel(p.cliente))
  for (const c of base.t.clientes) {
    s.add(nomeComparavel(c.nome))
    if (c.fantasia) s.add(nomeComparavel(c.fantasia))
  }
  s.delete('')
  return s
}

export function tipoSugerido(
  nome: string,
  tipo: LancamentoFinanceiro['tipo'],
  clientes: Set<string>
): TipoContatoFinanceiro {
  const n = nomeComparavel(nome)
  if (BANCO.test(n)) return 'banco'
  if (IMPOSTOS.test(n)) return 'impostos'
  if (tipo === 'pagamento') return 'fornecedor'
  return clientes.has(n) ? 'cliente' : 'nao_identificado'
}

export type TipoDoContato = { tipo: TipoContatoFinanceiro; origem: 'sugestão' | 'equipe' }

/** Tipo de cada linha por contato: o da equipe vale sobre a sugestão. */
export function classificadorContatos(base: Base) {
  const clientes = nomesDeClientes(base)
  const equipe = new Map(base.t.contatosFinanceiros.map((c) => [nomeComparavel(c.nome), c.tipo]))
  return (l: Pick<LancamentoFinanceiro, 'nome' | 'tipo'>): TipoDoContato => {
    const t = equipe.get(nomeComparavel(l.nome))
    return t
      ? { tipo: t, origem: 'equipe' }
      : { tipo: tipoSugerido(l.nome, l.tipo, clientes), origem: 'sugestão' }
  }
}

export type ResumoContato = {
  nome: string
  recebido: number
  pago: number
  meses: string[]
  tipo: TipoContatoFinanceiro
  origem: 'sugestão' | 'equipe'
}

/** Contatos dos relatórios financeiros (por contato), com totais e o tipo (Admin). */
export function resumoContatos(base: Base): ResumoContato[] {
  const tipo = classificadorContatos(base)
  const m = new Map<string, ResumoContato>()
  for (const l of base.t.financeiro) {
    if (l.agrupamento !== 'contato') continue
    const k = nomeComparavel(l.nome)
    let r = m.get(k)
    if (!r) {
      r = { nome: l.nome, recebido: 0, pago: 0, meses: [], ...tipo(l) }
      m.set(k, r)
    }
    if (l.tipo === 'recebimento') r.recebido += l.valor
    else r.pago += l.valor
    if (!r.meses.includes(l.mes)) r.meses.push(l.mes)
  }
  return [...m.values()]
    .map((r) => ({ ...r, meses: r.meses.sort() }))
    .sort((a, b) => b.recebido + b.pago - (a.recebido + a.pago))
}
