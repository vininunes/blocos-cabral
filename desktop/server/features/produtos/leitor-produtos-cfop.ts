/**
 * Relatório de notas por produto do Bling (.xls): valor, quantidade e impostos por produto e
 * CFOP. O arquivo não traz datas, cliente nem nota: o mês (AAAA-MM) é informado na importação,
 * um arquivo por mês. Os números vêm no formato americano ("202,663.17").
 */
import * as XLSX from 'xlsx'

import { ArquivoInvalido } from '../../nucleo/leitura'
import { limpo, norm } from '../../nucleo/utils'

export type ProdutoCfopLido = {
  produto: string
  codigo: string
  cfop: string
  ncm: string
  qtd: number
  valor: number
  frete: number
  icms: number
  ipi: number
  pis: number
  cofins: number
  st: number
}

const COLUNAS = ['produto', 'codigo', 'valor total', 'quantidade', 'cfop'] as const

/** Primeiros bytes de uma planilha Excel: .xls (CFB, D0 CF 11 E0) ou .xlsx (zip, PK). */
export const ehPlanilhaExcel = (c: Uint8Array) =>
  (c[0] === 0xd0 && c[1] === 0xcf && c[2] === 0x11 && c[3] === 0xe0) ||
  (c[0] === 0x50 && c[1] === 0x4b)

function linhas(conteudo: Uint8Array): unknown[][] {
  const wb = XLSX.read(conteudo, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return ws
    ? (XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) as unknown[][])
    : []
}

/** A planilha é o relatório de notas por produto (colunas Produto, Código, Valor total, CFOP...)? */
export function ehRelatorioProdutosCfop(conteudo: Uint8Array): boolean {
  try {
    const cab = (linhas(conteudo)[0] ?? []).map((c) => norm(c))
    return COLUNAS.every((c) => cab.includes(c))
  } catch {
    return false
  }
}

/** "202,663.17" -> 202663.17 (também aceita número). */
const numUs = (v: unknown) => {
  if (typeof v === 'number') return v
  const n = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

export function lerProdutosCfop(conteudo: Uint8Array): ProdutoCfopLido[] {
  let ls: unknown[][]
  try {
    ls = linhas(conteudo)
  } catch {
    throw new ArquivoInvalido('Não foi possível ler a planilha.')
  }
  const cab = (ls[0] ?? []).map((c) => norm(c))
  const j = (c: string) => cab.indexOf(c)
  if (!COLUNAS.every((c) => j(c) >= 0))
    throw new ArquivoInvalido(
      'A planilha não é o relatório de notas por produto do Bling (Produto, Código, CFOP...).'
    )
  const pega = (l: unknown[], c: string) => (j(c) >= 0 ? l[j(c)] : null)
  const out: ProdutoCfopLido[] = []
  for (const l of ls.slice(1)) {
    const produto = limpo(pega(l, 'produto'))
    if (!produto) continue
    out.push({
      produto,
      codigo: limpo(pega(l, 'codigo')),
      cfop: limpo(pega(l, 'cfop')),
      ncm: limpo(pega(l, 'ncm')).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3'),
      qtd: numUs(pega(l, 'quantidade')),
      valor: numUs(pega(l, 'valor total')),
      frete: numUs(pega(l, 'frete')),
      icms: numUs(pega(l, 'icms')),
      ipi: numUs(pega(l, 'ipi')),
      pis: numUs(pega(l, 'pis')),
      cofins: numUs(pega(l, 'cofins')),
      st: numUs(pega(l, 'st')),
    })
  }
  if (!out.length) throw new ArquivoInvalido('Nenhum produto encontrado na planilha.')
  return out
}
