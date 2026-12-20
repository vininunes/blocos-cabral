/** Leitura do texto do PDF "Notas Fiscais por Operação": cabeçalho e rodapé de página do Bling. */
import { describe, expect, it } from 'vitest'

import { limparOperacao, notasDoTexto } from '../server/features/faturamento/leitor-notas'

const VALORES = Array.from({ length: 13 }, () => '1.000,00').join(' ')
const CABECALHO = '06/11/26, 13:44 Notas Fiscais por Operação - Bling'
const RODAPE = 'https://www.bling.com.br/relatorio.notas.fiscais.operacao.php 1/21'

describe('leitor do PDF de notas', () => {
  it('não grava o cabeçalho de página no nome da operação', () => {
    const texto = [
      `Operação: VENDA DE MERCADORIAS ${CABECALHO} ${RODAPE} Número Cliente UF`,
      `000123 CLIENTE A LTDA SP 05/11/2026 ${VALORES}`,
    ].join('\n')
    const [n] = notasDoTexto(texto, 'x.pdf')
    expect(n.operacao).toBe('VENDA DE MERCADORIAS')
    expect(n.nf).toBe('000123')
  })

  it('lê a nota cuja linha foi cortada pela troca de página', () => {
    const [v1, ...resto] = VALORES.split(' ')
    const texto = [
      'Operação: REMESSA EM BONIFICAÇÃO Número Cliente UF',
      `000124 CLIENTE B LTDA SP 05/11/2026 ${v1}`,
      RODAPE,
      CABECALHO,
      resto.join(' '),
    ].join('\n')
    const notas = notasDoTexto(texto, 'x.pdf')
    expect(notas.map((n) => [n.nf, n.operacao, n.total_nota])).toEqual([
      ['000124', 'REMESSA EM BONIFICAÇÃO', 1000],
    ])
  })

  it('limpa a operação de bases importadas antes da correção', () => {
    expect(limparOperacao(`VENDA DE MERCADORIAS ${CABECALHO} ${RODAPE}`)).toBe(
      'VENDA DE MERCADORIAS'
    )
    expect(limparOperacao('REMESSA EM GARANTIA')).toBe('REMESSA EM GARANTIA')
  })
})
