/**
 * Relatórios financeiros detalhados do Bling (um lançamento por linha): leitura pela posição dos
 * textos, substituição dos resumos do mês, categoria, conciliação por nota e prazo de recebimento.
 */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { Base } from '../server/features/base/base'
import {
  financeiroDetalhadoDosItens,
  nfDaOrigem,
} from '../server/features/financeiro/leitor-financeiro-detalhado'
import { calcularFinanceiro } from '../server/features/financeiro/relatorio-financeiro'
import type { ItemPdf } from '../server/nucleo/leitura'
import { Periodo } from '../server/nucleo/periodo'
import type { Nota } from '../server/nucleo/tipos'
import { ENTRADA } from './comum'

/** Página no layout do Bling: cabeçalho em 2 linhas e lançamentos com nomes quebrados. */
function pagina(
  linhas: [string, string[], string, string, string, string, string, string][],
  {
    titulo = 'Relatório de Recebimentos - Mês 01/2026 - Categoria',
    contato = 'Cliente',
    total = '',
  }
): ItemPdf[] {
  const xs = [25, 94, 195, 264, 334, 403, 473, 531]
  const it: ItemPdf[] = [{ str: titulo, x: 133, y: 822 }]
  const cab: [number, string, number][] = [
    [0, 'Data', 801],
    [0, 'pagamento', 792],
    [1, contato, 797],
    [2, 'Categoria', 797],
    [3, 'Conta', 801],
    [3, 'financeira', 792],
    [4, 'Nº documento', 797],
    [5, 'Data', 801],
    [5, 'vencimento', 792],
    [6, 'Origem', 797],
    [7, 'Valor', 797],
  ]
  for (const [c, str, y] of cab) it.push({ str, x: xs[c], y })
  let y = 776
  for (const [data, nome, cat, conta, doc, venc, origem, valor] of linhas) {
    const cel = [
      [data],
      nome,
      [cat],
      [conta],
      doc ? [doc] : [],
      [venc],
      origem ? [origem] : [],
      [valor],
    ]
    cel.forEach((partes, c) => partes.forEach((str, k) => it.push({ str, x: xs[c], y: y - 9 * k })))
    y -= 39
  }
  if (total) it.push({ str: 'Total', x: 25, y }, { str: total, x: 94, y })
  return it
}

const RECEBIMENTOS = [
  pagina(
    [
      [
        '10/01/2026',
        ['ALBV ENGENHARIA', 'LTDA'],
        'Vendas',
        'Banco Itaú 99263',
        '031083/01',
        '10/01/2026',
        'NF 031083',
        '1.000,00',
      ],
      [
        '20/01/2026',
        ['ALBV ENGENHARIA', 'LTDA'],
        'Vendas',
        'Banco Itaú 99263',
        '031084/01',
        '20/01/2026',
        'NF 031084',
        '400,00',
      ],
    ],
    {}
  ),
  pagina(
    [
      [
        '25/01/2026',
        ['BANCO ITAU'],
        'Antecipação',
        'Banco Itaú 99263',
        '',
        '25/01/2026',
        '',
        '600,00',
      ],
    ],
    { titulo: '', total: '2.000,00' }
  ),
]

const nota = (nf: string, data: string, total: number): Nota => ({
  nf,
  data: `${data} 00:00:00`,
  cliente: 'ALBV ENGENHARIA LTDA',
  uf: 'SP',
  operacao: 'VENDA DE PRODUCAO DO ESTABELECIMENTO',
  vlr_produtos: total,
  frete: 0,
  desconto: 0,
  seguro: 0,
  outras: 0,
  total_faturado: total,
  total_nota: total,
  pedido: '',
  vendedor: '',
  cidade: '',
  cnpj: '',
  arquivo: 'x',
})

describe('leitor do relatório financeiro detalhado', () => {
  it('lê os lançamentos pela posição, junta os nomes quebrados e confere o Total', () => {
    const l = financeiroDetalhadoDosItens(RECEBIMENTOS, 'x.pdf')
    expect(l).toMatchObject({
      meses: ['2026-01'],
      de: '2026-01-01',
      ate: '2026-01-31',
      tipo: 'recebimento',
      total: 2000,
      avisos: [],
    })
    expect(l.linhas).toHaveLength(3)
    expect(l.linhas[0]).toEqual({
      mes: '2026-01',
      data: '2026-01-10',
      vencimento: '2026-01-10',
      contato: 'ALBV ENGENHARIA LTDA',
      categoria: 'Vendas',
      conta: 'Banco Itaú 99263',
      documento: '031083/01',
      origem: 'NF 031083',
      nf: '31083',
      valor: 1000,
    })
    expect(l.linhas[2]).toMatchObject({ contato: 'BANCO ITAU', documento: '', nf: null })
  })

  it('relatório de um período: cada lançamento conta no mês da sua data', () => {
    const p = [
      pagina(
        [
          ['30/11/2026', ['X'], 'Vendas', 'Itaú', '', '30/11/2026', '', '10,00'],
          ['01/12/2026', ['Y'], 'Vendas', 'Itaú', '', '01/12/2026', '', '5,00'],
        ],
        {
          titulo: 'Relatório de Recebimentos - Período 01/10/2026 a 31/12/2026 - Categoria',
          total: '15,00',
        }
      ),
    ]
    const l = financeiroDetalhadoDosItens(p, 'x.pdf')
    expect(l).toMatchObject({ meses: ['2026-10', '2026-11', '2026-12'], de: '2026-10-01' })
    expect(l.linhas.map((x) => x.mes)).toEqual(['2026-11', '2026-12'])
  })

  it('recusa quando a soma não fecha com o Total', () => {
    const errado = [RECEBIMENTOS[0], pagina([], { titulo: '', total: '9,99' })]
    expect(() => financeiroDetalhadoDosItens(errado, 'x.pdf')).toThrow('não fecha')
  })

  it('número da nota na origem', () => {
    expect(nfDaOrigem('NF 000281')).toBe('281')
    expect(nfDaOrigem('NF-e 31083')).toBe('31083')
    expect(nfDaOrigem('Pedido 123')).toBeNull()
  })
})

describe('financeiro detalhado na base e no relatório', () => {
  /** Base com as notas e o detalhado de recebimentos de jan/2026 (sem passar pelo PDF). */
  function baseComDetalhado() {
    const b = new Base()
    b.t.notas = [nota('031083', '2025-12-01', 1000), nota('031084', '2026-01-05', 1000)]
    const lido = financeiroDetalhadoDosItens(RECEBIMENTOS, 'x.pdf')
    const avisos: string[] = []
    // o resumo do mês (por contato) entra antes e é substituído pelo detalhado
    b.t.financeiro.push({
      mes: '2026-01',
      tipo: 'recebimento',
      agrupamento: 'contato',
      nome: 'RESUMO',
      valor: 1,
      arquivo: 'resumo',
    })
    b.t.arquivos.push({
      arquivo: 'resumo.pdf',
      tipo: 'financeiro',
      importado_em: '2026-02-01 00:00:00',
      linhas: 1,
      hash: 'resumo',
    })
    ;(
      b as unknown as {
        importarFinanceiroDetalhado: (l: typeof lido, h: string, a: string[]) => number
      }
    ).importarFinanceiroDetalhado(lido, 'det', avisos)
    return { b, avisos }
  }

  it('o detalhado substitui os resumos do mês e gera os totais por contato e por conta', () => {
    const { b, avisos } = baseComDetalhado()
    expect(avisos[0]).toContain('substitui resumo.pdf')
    expect(b.t.arquivos.map((a) => a.arquivo)).toEqual([])
    expect(b.t.financeiroDetalhe).toHaveLength(3)
    const soma = (ag: string) =>
      b.t.financeiro.filter((x) => x.agrupamento === ag).reduce((s, x) => s + x.valor, 0)
    expect(soma('contato')).toBe(2000)
    expect(soma('conta')).toBe(2000)
    expect(b.t.financeiro.find((x) => x.nome === 'ALBV ENGENHARIA LTDA')?.valor).toBe(1400)
  })

  it('categoria, lançamentos, conciliação por nota e prazo médio', () => {
    const { b } = baseComDetalhado()
    const f = calcularFinanceiro(b, Periodo.de('Mês', '2026-01-15'), null)
    expect(f.detalhado).toEqual({ recebimentos: ['2026-01'], pagamentos: [] })
    expect(f.porCategoria.linhas).toEqual([
      ['Vendas', 1400, null],
      ['Antecipação', 600, null],
    ])
    expect(f.lancamentos.linhas).toHaveLength(3)
    const j = (c: string) => f.porNota.colunas.indexOf(c)
    const n83 = f.porNota.linhas.find((l) => l[0] === '031083')!
    expect(n83[j('Situação')]).toBe('Quitada')
    expect(n83[j('Prazo (dias)')]).toBe(40) // 01/12 -> 10/01
    const n84 = f.porNota.linhas.find((l) => l[0] === '031084')!
    expect(n84[j('Situação')]).toBe('Parcial')
    expect(n84[j('Prazo (dias)')]).toBe(15)
    // prazo médio ponderado: (40 × 1000 + 15 × 400) / 1400
    expect(f.a.prazoMedio).toBeCloseTo((40 * 1000 + 15 * 400) / 1400, 6)
    const albv = f.prazoClientes.linhas.find((l) => l[0] === 'ALBV ENGENHARIA LTDA')!
    expect(albv).toEqual(['ALBV ENGENHARIA LTDA', 1400, 2, 33, 0])
    const banco = f.prazoClientes.linhas.find((l) => l[0] === 'BANCO ITAU')!
    expect(banco).toEqual(['BANCO ITAU', 0, 0, null, 600])
  })
})

const EXEMPLOS = path.join(ENTRADA, 'financeiro-detalhado-exemplos')
describe.skipIf(!fs.existsSync(EXEMPLOS))('relatórios detalhados reais', () => {
  it('recebimentos de um período (out a dez/2026): um total por mês, que fecha com o PDF', async () => {
    const b = new Base()
    const nome = fs.readdirSync(EXEMPLOS).find((n) => n.startsWith('Recebimentos'))!
    if (!nome) return
    const r = await b.importar([
      { nome, conteudo: new Uint8Array(fs.readFileSync(path.join(EXEMPLOS, nome))) },
    ])
    expect(r.erros).toEqual([])
    expect(b.t.arquivos[0].detalhe).toBe('Recebimentos 10/2026 a 12/2026 detalhado')
    const soma = b.t.financeiroDetalhe.reduce((s, x) => s + x.valor, 0)
    expect(soma).toBeCloseTo(6_636_319.63, 2)
    expect([...new Set(b.t.financeiro.map((x) => x.mes))].sort()).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ])
    const contato = b.t.financeiro
      .filter((x) => x.agrupamento === 'contato')
      .reduce((s, x) => s + x.valor, 0)
    expect(contato).toBeCloseTo(6_636_319.63, 1)
    expect(b.t.financeiroDetalhe.filter((x) => x.nf).length).toBeGreaterThan(0)
  })

  it('importa pelo conteúdo, fecha com o Total e soma por categoria e por conta', async () => {
    const b = new Base()
    const nome = fs.readdirSync(EXEMPLOS).find((n) => n.startsWith('Pagamentos'))!
    const r = await b.importar([
      { nome, conteudo: new Uint8Array(fs.readFileSync(path.join(EXEMPLOS, nome))) },
    ])
    expect(r.erros).toEqual([])
    expect(b.t.arquivos[0]).toMatchObject({
      tipo: 'financeiroDetalhe',
      detalhe: 'Pagamentos 01/2026 detalhado',
      linhas: 638,
    })
    const f = calcularFinanceiro(b, Periodo.de('Mês', '2026-01-15'), null)
    expect(f.a.pago).toBeCloseTo(3_293_970.74, 2)
    expect(f.porConta.linhas.reduce((s, l) => s + Number(l[2]), 0)).toBeCloseTo(3_293_970.74, 2)
    expect(f.porCategoria.linhas[0]).toEqual(['DARF', null, expect.closeTo(511_694.33, 2)])
    expect(f.a.prazoMedio).toBeNull() // pagamentos não ligam a notas de venda
  })
})
