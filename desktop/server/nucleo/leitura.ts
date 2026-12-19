/**
 * Leitura dos arquivos exportados do Bling: o que é comum aos leitores de cada feature
 * (CSV com separador ; ou , e colunas pelo nome, PDF pelos primeiros bytes).
 */
import { lerCsv } from './csv'
import { limpo, norm } from './utils'

export class ArquivoInvalido extends Error {}

export type TabelaCsv = { colunas: string[]; linhas: string[][] }

/** Primeiros bytes de um PDF ("%PDF"). */
export function ehPdf(conteudo: Uint8Array) {
  return (
    conteudo[0] === 0x25 && conteudo[1] === 0x50 && conteudo[2] === 0x44 && conteudo[3] === 0x46
  )
}

export function decodificar(conteudo: Uint8Array) {
  // utf-8-sig com errors="replace": o TextDecoder já tira o BOM e troca bytes inválidos
  return new TextDecoder('utf-8').decode(conteudo)
}

export function tabelaCsv(conteudo: Uint8Array): TabelaCsv {
  const texto = decodificar(conteudo)
  const primeira = texto.split('\n', 1)[0]
  const conta = (c: string) => primeira.split(c).length - 1
  return lerCsv(texto, conta(';') >= conta(',') ? ';' : ',')
}

/** Coluna pelo nome normalizado; `obrigatoria` lança erro com as colunas do arquivo. */
export function coluna(
  t: TabelaCsv,
  nome: string,
  obrigatoria = true
): (linha: string[]) => string {
  const alvo = norm(nome)
  const j = t.colunas.findIndex((c) => norm(c) === alvo)
  if (j >= 0) return (l) => l[j]
  if (obrigatoria) {
    const lista = t.colunas
      .slice(0, 12)
      .map((c) => `'${c}'`)
      .join(', ')
    throw new ArquivoInvalido(`Coluna '${nome}' não encontrada. Colunas do arquivo: [${lista}]...`)
  }
  return () => ''
}

/** Vendedor do export; vazio vira '(sem vendedor)'. */
export const vendedor = (s: string) => limpo(s) || '(sem vendedor)'
