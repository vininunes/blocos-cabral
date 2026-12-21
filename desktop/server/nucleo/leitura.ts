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

/** Texto de uma página do PDF com a posição (x da esquerda, y de baixo para cima). */
export type ItemPdf = { str: string; x: number; y: number }

/** Itens de texto de cada página, com a posição: para os relatórios em colunas. */
export async function itensPdf(conteudo: Uint8Array): Promise<ItemPdf[][]> {
  const doc = await abrirPdf(conteudo)
  try {
    const paginas: ItemPdf[][] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent()
      paginas.push(
        tc.items.flatMap((it) =>
          'str' in it && it.str.trim()
            ? [{ str: it.str.trim(), x: it.transform[4] as number, y: it.transform[5] as number }]
            : []
        )
      )
    }
    return paginas
  } finally {
    await doc.destroy()
  }
}

/**
 * Texto de todas as páginas do PDF (pdf.js na mesma thread). O worker é importado aqui e
 * exposto em `globalThis.pdfjsWorker`: assim o pdf.js não tenta carregar o arquivo do
 * worker pelo caminho — que não existe depois que o esbuild junta tudo num main.mjs.
 */
export async function textoPdf(conteudo: Uint8Array): Promise<string> {
  const doc = await abrirPdf(conteudo)
  try {
    const paginas: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent()
      paginas.push(
        tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('')
      )
    }
    return paginas.join('\n')
  } finally {
    await doc.destroy()
  }
}

async function abrirPdf(conteudo: Uint8Array) {
  const g = globalThis as Record<string, unknown>
  // Só a extração de texto é usada: DOMMatrix/Path2D/ImageData servem para desenhar a
  // página. Fora do navegador (processo main do Electron) bastam classes vazias, que o
  // pdf.js instancia ao carregar o módulo; sem elas ele exige o @napi-rs/canvas (nativo).
  for (const nome of ['DOMMatrix', 'Path2D', 'ImageData']) g[nome] ??= class {}
  // @ts-expect-error o worker não tem tipos; só é preciso o objeto do módulo
  g.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  return getDocument({
    data: new Uint8Array(conteudo),
    useSystemFonts: false,
    verbosity: 0,
  }).promise
}
