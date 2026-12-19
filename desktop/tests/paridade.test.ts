/**
 * Regressão dos números: tests/golden/*.json é um gabarito congelado com a base e os relatórios
 * esperados (192 cenários: períodos × modos de comparação × status). Mesma base, mesmos
 * cenários, mesmos números.
 *
 * Quando uma regra muda de propósito, o gabarito é regerado pelo próprio app:
 *   ATUALIZAR_GABARITO=1 npx vitest run tests/paridade.test.ts
 * grava os .json novos e o resumo do que mudou em tests/golden/mudancas.txt (para revisar).
 * Histórico: gerado pelo app Python; regerado em 19/12/2026 com o faturamento só de vendas
 * (CFOP: sai a "Remessa em garantia" da base de teste) e sem Feedback/cidades.
 */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import type { Base } from '../server/features/base/base'
import {
  DIMENSOES,
  Relatorio,
  type Dimensao,
  type Filtro,
  type Tabela,
} from '../server/motor/relatorio'
import {
  comparacao,
  Periodo,
  type ModoComparacao,
  type TipoPeriodo,
} from '../server/nucleo/periodo'
import { baseCom, diferencas } from './comum'

type TabelaJson = { colunas: string[]; linhas: unknown[][] }
type Cenario = {
  tipo: TipoPeriodo
  ancora: string
  de: string | null
  ate: string | null
  modo: ModoComparacao
  filtro: Filtro
  a: unknown
  b: unknown
  rel: Record<string, unknown>
}
type Golden = {
  arquivos: string[]
  resumo: Record<string, unknown>
  base: Record<string, TabelaJson | unknown[]>
  cenarios: Cenario[]
}

const ATUALIZAR = process.env.ATUALIZAR_GABARITO === '1'
const PASTA = path.join(__dirname, 'golden')
const golden = (nome: string): Golden =>
  JSON.parse(fs.readFileSync(path.join(PASTA, nome), 'utf-8'))
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x))

/** Registros da base no formato { colunas, linhas } do gabarito. */
function comoTabela(registros: object[], colunas: string[]) {
  return {
    colunas,
    linhas: registros.map((r) => colunas.map((c) => (r as Record<string, unknown>)[c] ?? null)),
  }
}

/** Listas ordenadas por valor: compara as linhas ordenadas por todas as colunas. */
const ordenada = (t: TabelaJson | Tabela) => ({
  colunas: t.colunas,
  linhas: [...t.linhas].sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1)),
})

/** Rankings: ordena pela coluna do ranking e, no empate, pela linha. */
function ranking(t: TabelaJson | Tabela, coluna: string) {
  const j = t.colunas.indexOf(coluna)
  return {
    colunas: t.colunas,
    linhas: [...t.linhas].sort((x, y) => {
      const d = Number(y[j]) - Number(x[j])
      if (Math.abs(d) > 1e-6) return d
      return JSON.stringify(x) < JSON.stringify(y) ? -1 : 1
    }),
  }
}
const RANKINGS: Record<string, string> = { clientes: 'Valor', produtos: 'Valor' }

/** Tudo o que o relatório de um cenário calcula (formato JSON do gabarito). */
function relatorioDoCenario(b: Base, c: Cenario) {
  const p = Periodo.de(c.tipo, c.ancora, c.de, c.ate)
  const [a, bb] = comparacao(p, c.modo, b.cobertura()[1]!)
  const r = new Relatorio(b, a, c.filtro, bb, c.modo)
  const pf = r.pedidosFiltrados()
  const rel: Record<string, unknown> = {
    nomeA: r.nomeA,
    nomeB: r.nomeB,
    coberturaB: r.coberturaB,
    kpis: r.kpis(),
    grupos: r.grupos().map(([t, ks]) => [t, ks.map((k) => k.nome)]),
    acumulado: r.acumulado(),
    evolucao: r.evolucao(),
    vendedores: r.vendedores(),
    clientes: r.clientes(50),
    produtos: r.produtos(50),
    funil: r.funil(),
    operacoes: r.operacoes(),
    foraDoFaturamento: r.foraDoFaturamento(),
    lista: r.lista(),
    aguardandoNota: r.aguardandoNota(),
    pedidosFiltrados: pf.tabela,
    pedidosExplicacao: pf.explicacao,
    variacoes: Object.fromEntries(
      Object.keys(DIMENSOES).map((d) => [d, r.variacoes(d as Dimensao, 10)])
    ),
  }
  if (c.filtro === 'Todos') rel.todosPedidos = r.todosPedidos()
  return { periodos: json([a, bb]), rel: json(rel) }
}

/** Ordem estável para comparar: listas por linha, rankings pelo valor. */
function normalizar(rel: Record<string, unknown>, filtro: Filtro) {
  const n = { ...rel }
  for (const k of ['lista', 'aguardandoNota', 'foraDoFaturamento'])
    if (n[k]) n[k] = ordenada(n[k] as TabelaJson)
  const colVendedores = filtro === 'Todos' ? 'Faturado' : 'Valor'
  for (const [k, col] of [...Object.entries(RANKINGS), ['vendedores', colVendedores]])
    n[k] = ranking(n[k] as TabelaJson, col)
  return n
}

/** Só o que existe nos dois lados (o que saiu do app não conta como mudança no resumo). */
function emComum(antigo: unknown, novo: unknown): unknown {
  if (Array.isArray(antigo)) return antigo
  if (!antigo || typeof antigo !== 'object' || !novo || typeof novo !== 'object') return antigo
  const a = antigo as Record<string, unknown>,
    b = novo as Record<string, unknown>
  if (Array.isArray(a.colunas) && Array.isArray(b.colunas) && Array.isArray(a.linhas)) {
    const manter = (a.colunas as string[]).map((c) => (b.colunas as string[]).includes(c))
    return {
      ...a,
      colunas: (a.colunas as string[]).filter((_, j) => manter[j]),
      linhas: (a.linhas as unknown[][]).map((l) => l.filter((_, j) => manter[j])),
    }
  }
  return Object.fromEntries(
    Object.keys(a)
      .filter((k) => k in b)
      .map((k) => [k, emComum(a[k], b[k])])
  )
}

const TABELAS_BASE = ['propostas', 'pedidos', 'pedidosAgregados', 'notas', 'itensPropostas']
function tabelasDaBase(b: Base): Record<string, object[]> {
  return {
    propostas: b.propostas,
    pedidos: b.pedidos,
    pedidosAgregados: b.pedidosAgregados(),
    notas: b.notas,
    itensPropostas: b.itensPropostas,
  }
}

describe.each(['base1.json', 'base2.json'])('gabarito (%s)', (arquivo) => {
  const g = golden(arquivo)
  const pronto = baseCom(g.arquivos)

  it('importa igual (resumo e tabelas da base)', async () => {
    const { b, r } = await pronto
    const t = tabelasDaBase(b)
    if (ATUALIZAR) {
      g.resumo = json(r)
      for (const nome of TABELAS_BASE) {
        const colunas = Object.keys(t[nome][0] ?? {})
        g.base[nome] = json(comoTabela(t[nome], colunas))
      }
      g.base.cobertura = b.cobertura()
      return
    }
    expect(diferencas(json(r), g.resumo)).toEqual([])
    for (const nome of TABELAS_BASE) {
      const esperado = g.base[nome] as TabelaJson
      expect(diferencas(comoTabela(t[nome], esperado.colunas), esperado), nome).toEqual([])
    }
    expect(b.cobertura()).toEqual(g.base.cobertura)
  })

  it(`relatórios iguais em ${g.cenarios.length} cenários`, async () => {
    const { b } = await pronto
    const mudancas = new Map<string, number>()
    for (const c of g.cenarios) {
      const { periodos, rel } = relatorioDoCenario(b, c)
      const nome = `${c.tipo} ${c.ancora} · ${c.modo} · ${c.filtro}`
      if (ATUALIZAR) {
        const antes = normalizar(emComum(c.rel, rel) as Record<string, unknown>, c.filtro)
        for (const e of diferencas(normalizar(rel, c.filtro), antes, '$', [], Infinity)) {
          const chave = e.replace(/\[\d+\]/g, '[]').split(':')[0]
          mudancas.set(chave, (mudancas.get(chave) ?? 0) + 1)
        }
        ;[c.a, c.b] = periodos
        c.rel = rel
        continue
      }
      expect(diferencas(periodos, [c.a, c.b]), `${nome} · períodos`).toEqual([])
      const erros = diferencas(normalizar(rel, c.filtro), normalizar(c.rel, c.filtro))
      expect(erros, nome).toEqual([])
    }
    if (ATUALIZAR) {
      fs.writeFileSync(path.join(PASTA, arquivo), JSON.stringify(g))
      const linhas = [...mudancas.entries()]
        .sort((x, y) => y[1] - x[1])
        .map(([k, n]) => `${String(n).padStart(6)}  ${k}`)
      fs.appendFileSync(
        path.join(PASTA, 'mudancas.txt'),
        `# ${arquivo} (${new Date().toISOString()})\n${linhas.join('\n') || '(nada mudou)'}\n\n`
      )
    }
  })
})
