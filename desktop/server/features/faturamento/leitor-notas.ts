/** Relatório "Notas Fiscais por Operação" do Bling (PDF): uma linha por nota. */
import { dia } from '../../nucleo/datas'
import { ArquivoInvalido, textoPdf } from '../../nucleo/leitura'
import type { Nota } from '../../nucleo/tipos'
import { dataBr, limpo, numBr } from '../../nucleo/utils'

const VAL = String.raw`[\d\.]+,\d\d`
const NF = new RegExp(
  String.raw`(?<!\d)(\d{6}) (.+?) ([A-Z]{2}) (\d\d/\d\d/\d{4}) ((?:${VAL} ?){12}${VAL})`,
  'g'
)
const OP = /Operação: (.*?) Número/g

/**
 * Cabeçalho e rodapé que o navegador põe em cada página do PDF impresso do Bling
 * ("06/11/26, 13:44 Notas Fiscais por Operação - Bling" e "https://www.bling.com.br/... 1/21").
 * No meio do texto eles grudavam no nome da operação ou cortavam a linha de uma nota.
 */
const CABECALHO_PAGINA = /\d\d\/\d\d\/\d\d,? \d\d:\d\d Notas Fiscais por Opera\S* - Bling/g
const RODAPE_PAGINA = /https?:\/\/\S*bling\.com\.br\S* \d+\/\d+/g

/** Nome da operação sem o cabeçalho de página que vinha grudado (bases importadas antes da correção). */
export const limparOperacao = (op: string) =>
  op
    .replace(CABECALHO_PAGINA, ' ')
    .replace(RODAPE_PAGINA, ' ')
    .replace(/\s\d\d\/\d\d\/\d\d,? \d\d:\d\d\b.*$/, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Notas do texto do relatório 'Notas Fiscais por Operação' (sem cabeçalho/rodapé de página). */
export function notasDoTexto(texto: string, nome: string): Nota[] {
  const flat = texto
    .replace(/\s+/g, ' ')
    .replace(CABECALHO_PAGINA, ' ')
    .replace(RODAPE_PAGINA, ' ')
    .replace(/\s+/g, ' ')
  const ops = [...flat.matchAll(OP)].map((m) => [m.index, m[1].trim()] as const)
  const notas: Nota[] = []
  for (const m of flat.matchAll(NF)) {
    const v = m[5].split(' ').map(numBr)
    const op = ops.filter(([p]) => p < m.index)
    notas.push({
      nf: m[1],
      cliente: limpo(m[2]),
      uf: m[3],
      data: dia(dataBr(m[4])),
      operacao: op.length ? op[op.length - 1][1] : '',
      vlr_produtos: v[0],
      frete: v[1],
      desconto: v[2],
      seguro: v[3],
      outras: v[4],
      total_faturado: v[11],
      total_nota: v[12],
      pedido: '',
      vendedor: '',
      cidade: '',
      cnpj: '',
      arquivo: nome,
    })
  }
  return notas
}

/** Relatório 'Notas Fiscais por Operação' do Bling (PDF). */
export async function lerNotasPdf(conteudo: Uint8Array, nome: string): Promise<Nota[]> {
  let texto: string
  try {
    texto = await textoPdf(conteudo)
  } catch {
    throw new ArquivoInvalido('Não foi possível ler o PDF.')
  }
  if (!texto.includes('Notas Fiscais por Opera')) {
    throw new ArquivoInvalido("O PDF não é o relatório 'Notas Fiscais por Operação' do Bling.")
  }
  const notas = notasDoTexto(texto, nome)
  if (!notas.length) throw new ArquivoInvalido('Nenhuma nota encontrada no PDF.')
  return notas
}
