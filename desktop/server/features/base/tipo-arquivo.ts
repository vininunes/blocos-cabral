/** Tipo de um arquivo do Bling pelo conteúdo (ou, se ele não decidir, pelo nome). */
import { lerCsv } from '../../nucleo/csv'
import { decodificar, ehPdf, textoPdf } from '../../nucleo/leitura'
import type { TipoArquivo } from '../../nucleo/tipos'
import { norm } from '../../nucleo/utils'
import { COLUNAS_CONTATOS } from '../clientes/leitor-contatos'
import { ehRelatorioFinanceiro } from '../financeiro/leitor-financeiro'
import { ehRelatorioFinanceiroDetalhado } from '../financeiro/leitor-financeiro-detalhado'
import { ehPlanilhaExcel, ehRelatorioProdutosCfop } from '../produtos/leitor-produtos-cfop'

export function tipoArquivo(nome: string): TipoArquivo | '' {
  const n = norm(nome.split(/[\\/]/).pop())
  if (n.endsWith('.pdf')) return 'notas'
  if (n.startsWith('vendas')) return 'vendas'
  if (n.startsWith('orcamento')) return 'orcamentos'
  if (n.startsWith('contato') || n.startsWith('cliente')) return 'contatos'
  return ''
}

/**
 * Tipo do arquivo pelo conteúdo. PDF pelo texto: relatório de Recebimentos/Pagamentos =
 * financeiro (detalhado, com Nº documento e Origem = financeiroDetalhe); o resto, notas (o leitor confirma que é o "Notas Fiscais por Operação"). CSV pelas
 * colunas do cabeçalho (vendas: "Número pedido"; orçamentos: "Número da proposta"; contatos:
 * nome ou CNPJ/CPF). Se o conteúdo não decidir, vale o nome (tipoArquivo).
 */
export async function detectarTipo(nome: string, conteudo: Uint8Array): Promise<TipoArquivo | ''> {
  if (ehPlanilhaExcel(conteudo)) return ehRelatorioProdutosCfop(conteudo) ? 'produtosCfop' : ''
  if (ehPdf(conteudo)) {
    const texto = await textoPdf(conteudo).catch(() => '')
    if (ehRelatorioFinanceiroDetalhado(texto)) return 'financeiroDetalhe'
    return ehRelatorioFinanceiro(texto) ? 'financeiro' : 'notas'
  }
  const texto = decodificar(conteudo.subarray(0, 64 * 1024))
  const primeira = texto.split(/\r?\n/, 1)[0] ?? ''
  if (primeira.trim()) {
    const conta = (c: string) => primeira.split(c).length - 1
    const colunas = new Set(
      (lerCsv(primeira, conta(';') >= conta(',') ? ';' : ',').colunas ?? []).map((c) => norm(c))
    )
    if (colunas.has('numero pedido')) return 'vendas'
    if (colunas.has('numero da proposta')) return 'orcamentos'
    const contato = [...COLUNAS_CONTATOS.nome, ...COLUNAS_CONTATOS.cnpj]
    if (contato.some((c) => colunas.has(c))) return 'contatos'
  }
  return tipoArquivo(nome)
}
