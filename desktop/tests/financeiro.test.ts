/** Relatórios de Recebimentos e Pagamentos do Bling: leitura, conferência e cálculo. */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { Base } from '../server/features/base/base'
import { nomeComparavel, tipoSugerido } from '../server/features/financeiro/contatos'
import { financeiroDoTexto } from '../server/features/financeiro/leitor-financeiro'
import { calcularFinanceiro, mesesDe } from '../server/features/financeiro/relatorio-financeiro'
import { Periodo } from '../server/nucleo/periodo'
import { ENTRADA } from './comum'

const PAGINA = (corpo: string, mes = '10/2026', tipo = 'Recebimentos') =>
  `Blocos Cabral Indústria e Comercio de Art. de Cim. Ltda EPP \nCNPJ: 16.723.723/0001-59 \nMês ${mes} - Categoria \n${tipo} \n${corpo}\n19/12/26, 12:44   Relatório de ${tipo} - Bling \nhttps://www.bling.com.br/relatorio.financas.recebimentos.pagamentos.php?t=R   1/1 \n`

describe('leitor dos relatórios financeiros', () => {
  it('lê contato e valor, o mês do cabeçalho e confere com o Total', () => {
    const t = PAGINA(
      'Cliente   Valor \nALBV ENGENHARIA   9.655,73 \nBANCO ITAU   200.300,60 \nTotal   209.956,33 '
    )
    const l = financeiroDoTexto(t, 'Relatório de Recebimentos - Bling outubro.pdf')
    expect(l).toMatchObject({
      mes: '2026-10',
      tipo: 'recebimento',
      agrupamento: 'contato',
      total: 209_956.33,
    })
    expect(l.linhas).toEqual([
      { nome: 'ALBV ENGENHARIA', valor: 9_655.73 },
      { nome: 'BANCO ITAU', valor: 200_300.6 },
    ])
    expect(l.avisos).toEqual([])
  })

  it('avisa quando o nome do arquivo diz outro mês; recusa quando o Total não fecha', () => {
    const t = PAGINA(
      'Conta financeira   Valor \nBradesco   10,00 \nTotal   10,00 ',
      '10/2026',
      'Pagamentos'
    )
    const l = financeiroDoTexto(t, 'Relatório de Pagamentos - Bling novembro bancos.pdf')
    expect(l).toMatchObject({ mes: '2026-10', tipo: 'pagamento', agrupamento: 'conta' })
    expect(l.avisos[0]).toContain('o nome diz novembro')
    expect(() =>
      financeiroDoTexto(PAGINA('Cliente   Valor \nX   1,00 \nTotal   2,00 '), 'x.pdf')
    ).toThrow('não fecha')
  })

  it('meses do período e sugestão do tipo do contato', () => {
    expect(mesesDe({ inicio: '2026-10-26', fim: '2026-11-01' })).toEqual(['2026-10', '2026-11'])
    expect(nomeComparavel('BMB MATERIAL DE CONSTRUCAO S/A')).toBe(
      nomeComparavel('BMB Material de Construção S.A')
    )
    const clientes = new Set([nomeComparavel('ALBV ENGENHARIA LTDA')])
    expect(tipoSugerido('BANCO ITAU', 'recebimento', clientes)).toBe('banco')
    expect(tipoSugerido('ALBV ENGENHARIA', 'recebimento', clientes)).toBe('cliente')
    expect(tipoSugerido('FULANO DE TAL', 'recebimento', clientes)).toBe('nao_identificado')
    expect(tipoSugerido('FULANO DE TAL', 'pagamento', clientes)).toBe('fornecedor')
    expect(tipoSugerido('DARE- SP', 'pagamento', clientes)).toBe('impostos')
    expect(tipoSugerido('DARF', 'pagamento', clientes)).toBe('impostos')
  })
})

const EXEMPLOS = path.join(ENTRADA, 'financeiro-exemplos')
describe.skipIf(!fs.existsSync(EXEMPLOS))('relatórios reais (set a nov/2026)', () => {
  const arquivos = () =>
    fs.readdirSync(EXEMPLOS).map((nome) => ({
      nome,
      conteudo: new Uint8Array(fs.readFileSync(path.join(EXEMPLOS, nome))),
    }))

  it('importa pelo conteúdo, avisa os nomes trocados e fecha por conta x por contato', async () => {
    const b = new Base()
    const r = await b.importar(arquivos())
    expect(r.erros).toEqual([])
    expect(r.avisos.filter((a) => a.includes('o nome diz'))).toHaveLength(2)
    const total = (mes: string, tipo: string, ag: string) =>
      b.t.financeiro
        .filter((x) => x.mes === mes && x.tipo === tipo && x.agrupamento === ag)
        .reduce((s, x) => s + x.valor, 0)
    expect(total('2026-10', 'recebimento', 'contato')).toBeCloseTo(2_251_082.23, 2)
    expect(total('2026-10', 'recebimento', 'conta')).toBeCloseTo(2_251_082.23, 2)
    expect(total('2026-11', 'pagamento', 'conta')).toBeCloseTo(2_314_756.31, 2)
    expect(b.conferirTotaisFinanceiro('2026-11', 'pagamento')).toBeNull()
    const f = calcularFinanceiro(
      b,
      Periodo.de('Mês', '2026-10-15'),
      Periodo.de('Mês', '2026-09-15')
    )
    expect(f.a.recebido).toBeCloseTo(2_251_082.23, 2)
    expect(f.a.pago).toBeCloseTo(2_686_852.68, 2)
    expect(f.b!.recebido).toBeCloseTo(3_679_768.84, 2)
    expect(f.aviso).toBeNull() // mês inteiro
    expect(f.porConta.linhas.every((l) => l[2] === null)).toBe(true) // sem pagamentos por conta em out
  })
})
