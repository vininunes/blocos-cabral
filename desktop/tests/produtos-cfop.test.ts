/**
 * Notas por produto e CFOP (.xls do Bling): leitura, detecção pelo conteúdo, importação com o
 * período informado (reimportar o mesmo período substitui) e a conferência com as notas.
 */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { Base } from '../server/features/base/base'
import { detectarTipo } from '../server/features/base/tipo-arquivo'
import { lerProdutosCfop } from '../server/features/produtos/leitor-produtos-cfop'
import { classeDoCfop, conferenciaCfop } from '../server/features/produtos/relatorio-produtos-cfop'

const PASTA = path.join(__dirname, '../../entrada/cfop-exemplos')
const exemplos = fs.existsSync(PASTA)
  ? fs
      .readdirSync(PASTA)
      .filter((f) => f.endsWith('.xls'))
      .sort()
  : []
const ler = (f: string) => new Uint8Array(fs.readFileSync(path.join(PASTA, f)))

describe('classe do CFOP', () => {
  it('venda, entrega futura, simples faturamento, devolução, entrada', () => {
    expect(classeDoCfop('5101')).toBe('venda')
    expect(classeDoCfop('6102')).toBe('venda')
    expect(classeDoCfop('5116')).toBe('entrega_futura')
    expect(classeDoCfop('5922')).toBe('simples_faturamento')
    expect(classeDoCfop('5202')).toBe('devolucao')
    expect(classeDoCfop('5949')).toBe('outras_saidas')
    expect(classeDoCfop('1202')).toBe('entrada')
  })
})

describe.skipIf(!exemplos.length)('relatório de notas por produto (.xls)', () => {
  it('lê produtos, CFOP e números no formato americano', () => {
    const l = lerProdutosCfop(ler(exemplos[0]))
    expect(l.length).toBeGreaterThan(100)
    expect(l.every((x) => /^\d{4}$/.test(x.cfop))).toBe(true)
    expect(l.some((x) => x.qtd > 1000)).toBe(true) // "202,663.17" -> 202663.17
  })

  it('o tipo vem do conteúdo', async () => {
    expect(await detectarTipo(exemplos[0], ler(exemplos[0]))).toBe('produtosCfop')
  })

  it('importa com o período informado; sem período dá erro; mesmo período substitui', async () => {
    const b = new Base()
    const sem = await b.importar([{ nome: exemplos[0], conteudo: ler(exemplos[0]) }])
    expect(sem.erros[0]).toMatch(/informe o período/)
    await b.importar([
      { nome: exemplos[0], conteudo: ler(exemplos[0]), periodo: { de: '2026-10', ate: '2026-10' } },
    ])
    const n = b.t.produtosCfop.length
    expect(n).toBeGreaterThan(0)
    expect(b.t.arquivos[0].detalhe).toBe('Notas por produto 10/2026')
    const outro = await new Base().importar([
      { nome: 'x.xls', conteudo: ler(exemplos[0]), periodo: { de: '2026-11', ate: '2026-10' } },
    ])
    expect(outro.erros[0]).toMatch(/depois de/)
    if (exemplos[1]) {
      const r = await b.importar([
        {
          nome: exemplos[1],
          conteudo: ler(exemplos[1]),
          periodo: { de: '2026-10', ate: '2026-10' },
        },
      ])
      expect(r.avisos.some((a) => a.includes('substitui'))).toBe(true)
      expect(b.t.arquivos).toHaveLength(1)
      expect(new Set(b.t.produtosCfop.map((x) => x.arquivo)).size).toBe(1)
    }
    const c = conferenciaCfop(b)
    expect(c.linhas.length).toBeGreaterThan(0)
    expect(c.linhas[0][1]).toBe('sem notas')
  })
})
