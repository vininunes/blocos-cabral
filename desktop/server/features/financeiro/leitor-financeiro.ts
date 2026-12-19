/**
 * Relatórios de Recebimentos e de Pagamentos do Bling (PDF): o total do mês por contato
 * (cliente/fornecedor) ou por conta financeira. O mês vem do cabeçalho ("Mês 11/2026"), nunca
 * do nome do arquivo; a soma das linhas tem de fechar com a linha Total.
 */
import { ArquivoInvalido, textoPdf } from '../../nucleo/leitura'
import type { LancamentoFinanceiro } from '../../nucleo/tipos'
import { norm, numBr } from '../../nucleo/utils'

export type FinanceiroLido = {
  mes: string
  tipo: LancamentoFinanceiro['tipo']
  agrupamento: LancamentoFinanceiro['agrupamento']
  linhas: { nome: string; valor: number }[]
  total: number
  /** Conferências que não impedem a importação. */
  avisos: string[]
}

const MESES = [
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
const LINHA = /^(.+?)\s{2,}(-?[\d.]+,\d\d)\s*$/
const CABECALHO_PAGINA = /^\d\d\/\d\d\/\d\d,? \d\d:\d\d\s+Relat[óo]rio de (Recebimentos|Pagamentos)/
const NAO_E_LINHA = /^(cnpj:|https?:\/\/|m[eê]s \d\d\/\d{4})/i

/** O texto é de um relatório de Recebimentos ou Pagamentos do Bling? */
export const ehRelatorioFinanceiro = (texto: string) =>
  /Relat[óo]rio de (Recebimentos|Pagamentos) - Bling/.test(texto) &&
  /M[eê]s \d\d\/\d{4}/.test(texto)

/** Lê o texto do PDF (uma linha por contato/conta, valor no fim). */
export function financeiroDoTexto(texto: string, nome: string): FinanceiroLido {
  const m = /M[eê]s (\d\d)\/(\d{4})/.exec(texto)
  if (!m) throw new ArquivoInvalido('O PDF não traz o mês ("Mês MM/AAAA").')
  const mes = `${m[2]}-${m[1]}`
  const tipo = /\bPagamentos\b/.test(texto.split('\n').slice(0, 12).join('\n'))
    ? 'pagamento'
    : 'recebimento'
  const agrupamento = /Conta financeira\s+Valor/.test(texto) ? 'conta' : 'contato'
  const linhas: { nome: string; valor: number }[] = []
  let total: number | null = null
  let dentro = false
  for (const bruta of texto.split('\n')) {
    const l = bruta.trim()
    if (/^(Cliente|Fornecedor|Contato|Conta financeira)\s+Valor$/i.test(l)) {
      dentro = true
      continue
    }
    if (!dentro || CABECALHO_PAGINA.test(l) || NAO_E_LINHA.test(l)) continue
    const x = LINHA.exec(l)
    if (!x) continue
    const valor = numBr(x[2])
    if (norm(x[1]) === 'total') {
      total = valor
      continue
    }
    linhas.push({ nome: x[1].trim(), valor })
  }
  if (!linhas.length) throw new ArquivoInvalido('Nenhuma linha encontrada no relatório financeiro.')
  const soma = linhas.reduce((s, x) => s + x.valor, 0)
  const avisos: string[] = []
  if (total === null) avisos.push(`${nome}: sem a linha Total para conferir.`)
  else if (Math.abs(total - soma) > 0.05)
    throw new ArquivoInvalido(
      `A soma das linhas (${soma.toFixed(2)}) não fecha com o Total do PDF (${total.toFixed(2)}): o arquivo pode estar incompleto.`
    )
  // nome do arquivo com outro mês (ex.: "novembro bancos.pdf" com o relatório de outubro)
  const n = norm(nome)
  const noNome = MESES.findIndex((x) => n.includes(x))
  if (noNome >= 0 && noNome + 1 !== Number(m[1]))
    avisos.push(
      `${nome}: o nome diz ${MESES[noNome]}, mas o relatório é do mês ${m[1]}/${m[2]} (vale o mês do relatório).`
    )
  return { mes, tipo, agrupamento, linhas, total: total ?? soma, avisos }
}

export async function lerFinanceiroPdf(
  conteudo: Uint8Array,
  nome: string
): Promise<FinanceiroLido> {
  let texto: string
  try {
    texto = await textoPdf(conteudo)
  } catch {
    throw new ArquivoInvalido('Não foi possível ler o PDF.')
  }
  if (!ehRelatorioFinanceiro(texto))
    throw new ArquivoInvalido('O PDF não é o relatório de Recebimentos ou de Pagamentos do Bling.')
  return financeiroDoTexto(texto, nome)
}

/** "Recebimentos 11/2026 por contato" (lista de arquivos importados). */
export function descricaoFinanceiro(l: Pick<FinanceiroLido, 'mes' | 'tipo' | 'agrupamento'>) {
  const rot = l.tipo === 'recebimento' ? 'Recebimentos' : 'Pagamentos'
  return `${rot} ${l.mes.slice(5)}/${l.mes.slice(0, 4)} por ${l.agrupamento === 'conta' ? 'conta' : 'contato'}`
}
