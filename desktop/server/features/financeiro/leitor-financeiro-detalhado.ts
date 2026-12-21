/**
 * Relatório de Recebimentos ou de Pagamentos detalhado do Bling (PDF, "Relatório de Pagamentos -
 * Mês 01/2026 - Categoria" ou "Relatório de Recebimentos - Período 01/10/2026 a 31/12/2026 -
 * Categoria"): uma linha por lançamento, com data, contato, categoria, conta financeira, nº do
 * documento, vencimento, origem (ex.: "NF 000281") e valor. Os meses vêm do cabeçalho (o mês ou
 * os meses do período); cada lançamento conta no mês da sua data (no relatório de um mês, no mês
 * do cabeçalho). A soma das linhas tem de fechar com a linha Total.
 *
 * A tabela é lida pela posição dos textos (os nomes quebram em várias linhas dentro da célula):
 * as colunas saem do cabeçalho de cada página e cada lançamento começa na data da 1ª coluna.
 */
import { ArquivoInvalido, itensPdf, type ItemPdf } from '../../nucleo/leitura'
import type { LancamentoDetalhado, LancamentoFinanceiro } from '../../nucleo/tipos'
import { numBr } from '../../nucleo/utils'

export type LinhaDetalhada = Omit<LancamentoDetalhado, 'tipo' | 'arquivo'>

export type FinanceiroDetalhadoLido = {
  /** Meses 'AAAA-MM' que o relatório cobre (do cabeçalho): o detalhado substitui esses meses. */
  meses: string[]
  /** Período do cabeçalho 'AAAA-MM-DD' (no relatório de um mês, o mês inteiro). */
  de: string
  ate: string
  tipo: LancamentoFinanceiro['tipo']
  linhas: LinhaDetalhada[]
  total: number
  avisos: string[]
}

const TITULO =
  /Relat[óo]rio de (Recebimentos|Pagamentos) - (?:M[eê]s (\d\d)\/(\d{4})|Per[íi]odo (\d\d\/\d\d\/\d{4}) a (\d\d\/\d\d\/\d{4}))/
const DATA = /^(\d\d)\/(\d\d)\/(\d{4})$/
const VALOR = /^-?[\d.]+,\d\d$/
const iso = (s: string | undefined) => {
  const m = DATA.exec(s ?? '')
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}
const ultimoDia = (mes: string) =>
  `${mes}-${new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate()}`
/** Meses de `a` a `b` ('AAAA-MM'), inclusive. */
export function mesesEntre(a: string, b: string): string[] {
  const out: string[] = []
  let [y, m] = [Number(a.slice(0, 4)), Number(a.slice(5, 7))]
  for (let k = `${a}`; k <= b; ) {
    out.push(k)
    m++
    if (m > 12) [y, m] = [y + 1, 1]
    k = `${y}-${String(m).padStart(2, '0')}`
  }
  return out
}
/** "NF 000281" / "NF-e 281" -> "281". */
export const nfDaOrigem = (origem: string) => {
  const m = /\bNF(?:-?e)?\s*:?\s*n?º?\s*(\d+)/i.exec(origem)
  return m ? String(Number(m[1])) : null
}

type Coluna = keyof Omit<LinhaDetalhada, 'nf' | 'mes'>
/** Cabeçalho da coluna (1ª linha do título) -> campo. A 2ª "Data" é o vencimento. */
const CABECALHOS: [RegExp, Coluna][] = [
  [/^(Fornecedor|Cliente|Contato)$/i, 'contato'],
  [/^Categoria$/i, 'categoria'],
  [/^Conta$/i, 'conta'],
  [/^N[ºo°]\.? ?documento$/i, 'documento'],
  [/^Origem$/i, 'origem'],
  [/^Valor$/i, 'valor'],
]

/** O texto (de textoPdf) é de um relatório financeiro detalhado do Bling? */
export const ehRelatorioFinanceiroDetalhado = (texto: string) =>
  TITULO.test(texto) && /N[ºo°]\.? ?documento/i.test(texto) && /\bOrigem\b/.test(texto)

/** Colunas da página: início (x) de cada campo, pelo cabeçalho. */
function colunasDaPagina(itens: ItemPdf[]): { x: number; campo: Coluna }[] | null {
  const datas = itens.filter((i) => i.str === 'Data')
  const valor = itens.find((i) => /^Valor$/i.test(i.str))
  if (datas.length < 2 || !valor) return null
  const noCabecalho = (i: ItemPdf) => Math.abs(i.y - valor.y) <= 6
  const cols: { x: number; campo: Coluna }[] = []
  const [pag, venc] = datas.filter(noCabecalho).sort((a, b) => a.x - b.x)
  if (!pag || !venc) return null
  cols.push({ x: pag.x, campo: 'data' }, { x: venc.x, campo: 'vencimento' })
  for (const i of itens.filter(noCabecalho)) {
    const c = CABECALHOS.find(([re]) => re.test(i.str))
    if (c) cols.push({ x: i.x, campo: c[1] })
  }
  if (!cols.some((c) => c.campo === 'contato')) return null
  return cols.sort((a, b) => a.x - b.x)
}

/** Lê os itens (com posição) das páginas do PDF. */
export function financeiroDetalhadoDosItens(
  paginas: ItemPdf[][],
  nome: string
): FinanceiroDetalhadoLido {
  const tit = paginas
    .flat()
    .map((i) => TITULO.exec(i.str))
    .find(Boolean)
  if (!tit) throw new ArquivoInvalido('O PDF não traz o título "Relatório de ... - Mês MM/AAAA".')
  const tipo = tit[1] === 'Pagamentos' ? 'pagamento' : 'recebimento'
  const umMes = tit[2] ? `${tit[3]}-${tit[2]}` : null
  const de = umMes ? `${umMes}-01` : iso(tit[4])!
  const ate = umMes ? ultimoDia(umMes) : iso(tit[5])!
  if (de > ate) throw new ArquivoInvalido('Período do relatório com início depois do fim.')
  const meses = mesesEntre(de.slice(0, 7), ate.slice(0, 7))

  const linhas: LinhaDetalhada[] = []
  let semValor = 0
  let total: number | null = null
  for (const itens of paginas) {
    const cols = colunasDaPagina(itens)
    if (!cols) continue
    const topo = Math.min(...itens.filter((i) => i.str === 'Data').map((i) => i.y)) - 2
    const campoDe = (x: number) => {
      let c = cols[0].campo
      for (const k of cols) if (x >= k.x - 3) c = k.campo
      return c
    }
    let atual: Record<Coluna, string[]> | null = null
    let esperandoTotal = false
    const fechar = () => {
      if (!atual) return
      const v = (c: Coluna) => atual![c].join(' ').trim()
      const origem = v('origem')
      if (!VALOR.test(v('valor'))) semValor++
      const data = iso(v('data'))!
      linhas.push({
        mes: umMes ?? data.slice(0, 7),
        data,
        vencimento: iso(v('vencimento')),
        contato: v('contato'),
        categoria: v('categoria'),
        conta: v('conta'),
        documento: v('documento'),
        origem,
        nf: nfDaOrigem(origem),
        valor: numBr(v('valor')),
      })
      atual = null
    }
    // ordem de leitura: de cima para baixo, da esquerda para a direita
    const ordenados = itens.filter((i) => i.y < topo).sort((a, b) => b.y - a.y || a.x - b.x)
    for (const i of ordenados) {
      const campo = campoDe(i.x)
      if (campo === 'data' && /^Total$/i.test(i.str)) {
        fechar()
        esperandoTotal = true
        continue
      }
      if (esperandoTotal) {
        if (VALOR.test(i.str)) {
          total = numBr(i.str)
          esperandoTotal = false
        }
        continue
      }
      if (campo === 'data' && DATA.test(i.str)) {
        fechar()
        atual = {
          data: [i.str],
          vencimento: [],
          contato: [],
          categoria: [],
          conta: [],
          documento: [],
          origem: [],
          valor: [],
        }
        continue
      }
      if (atual) atual[campo].push(i.str)
    }
    fechar()
  }

  if (!linhas.length)
    throw new ArquivoInvalido('Nenhum lançamento encontrado no relatório financeiro detalhado.')
  if (semValor)
    throw new ArquivoInvalido('Há lançamentos sem valor: o layout do PDF pode ter mudado.')
  const soma = linhas.reduce((s, l) => s + l.valor, 0)
  const avisos: string[] = []
  if (total === null) avisos.push(`${nome}: sem a linha Total para conferir.`)
  else if (Math.abs(total - soma) > 0.05)
    throw new ArquivoInvalido(
      `A soma dos lançamentos (${soma.toFixed(2)}) não fecha com o Total do PDF (${total.toFixed(2)}): o arquivo pode estar incompleto ou o layout mudou.`
    )
  const fora = linhas.filter((l) => l.data < de || l.data > ate).length
  if (fora)
    avisos.push(
      umMes
        ? `${nome}: ${fora} lançamento(s) com data fora do mês ${tit[2]}/${tit[3]} (contam no mês do relatório).`
        : `${nome}: ${fora} lançamento(s) com data fora do período do relatório.`
    )
  return { meses, de, ate, tipo, linhas, total: total ?? soma, avisos }
}

export async function lerFinanceiroDetalhadoPdf(
  conteudo: Uint8Array,
  nome: string
): Promise<FinanceiroDetalhadoLido> {
  let paginas: ItemPdf[][]
  try {
    paginas = await itensPdf(conteudo)
  } catch {
    throw new ArquivoInvalido('Não foi possível ler o PDF.')
  }
  return financeiroDetalhadoDosItens(paginas, nome)
}

const mmaaaa = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`
/** "Pagamentos 01/2026 detalhado" / "Recebimentos 10/2026 a 12/2026 detalhado". */
export function descricaoFinanceiroDetalhado(l: Pick<FinanceiroDetalhadoLido, 'meses' | 'tipo'>) {
  const rot = l.tipo === 'recebimento' ? 'Recebimentos' : 'Pagamentos'
  const [a, b] = [l.meses[0], l.meses.at(-1)!]
  return `${rot} ${a === b ? mmaaaa(a) : `${mmaaaa(a)} a ${mmaaaa(b)}`} detalhado`
}
