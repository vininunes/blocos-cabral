/**
 * Serviço do relatório: mantém a base carregada e monta as respostas da API.
 */
import JSZip from 'jszip'
import fs from 'node:fs'
import path from 'node:path'

import { COLUNAS_BASE, excelRelatorio, exportarBase, exportarTabela } from '../exportacao/planilha'
import { gerarPpt, nomeArquivo } from '../exportacao/ppt'
import { incluidas, MODELOS, SECAO_DA_ABA, SECOES } from '../exportacao/secoes'
import { Base, guardarEmEntrada, VERSAO_BASE } from '../features/base/base'
import { detectarTipo } from '../features/base/tipo-arquivo'
import { indicadoresClientes } from '../features/clientes/clientes'
import {
  operacoesSemClasse,
  resumoOperacoes,
  type ResumoOperacao,
} from '../features/faturamento/classificacao'
import { resumoContatos } from '../features/financeiro/contatos'
import {
  calcularFinanceiro,
  coberturaFinanceiro,
} from '../features/financeiro/relatorio-financeiro'
import {
  acompanhamentoNoPeriodo,
  calcularAcompanhamento,
  tabelasAcompanhamento,
} from '../features/pedidos/acompanhamento'
import { calcularObras, salvarPrevisaoObra as salvarPrevisao } from '../features/pedidos/obras'
import {
  conferenciaCfop,
  periodosProdutosCfop,
  produtosPorCfop,
} from '../features/produtos/relatorio-produtos-cfop'
import { calcularProjecao } from '../features/provisao/projecao'
import { calcularProvisao } from '../features/provisao/provisao'
import { calcularPosicao } from '../motor/posicao'
import { Relatorio, TODOS, type Tabela } from '../motor/relatorio'
import * as C from '../nucleo/config'
import { agora, dia, type Dia } from '../nucleo/datas'
import { comparacao, Periodo, SEM_COMPARACAO, TODO_PERIODO } from '../nucleo/periodo'
import type { TipoArquivo } from '../nucleo/tipos'
import { fmtMoeda } from '../nucleo/utils'
import type {
  ArquivoGerado,
  ConsultaRelatorio,
  ConteudoTabela,
  EstadoBanco,
  EstadoBase,
  FonteDados,
  KpiJson,
  Navegacao,
  PedidoClientes,
  PedidoContatoFinanceiro,
  PedidoExportarTabela,
  PedidoImportacao,
  PedidoMetas,
  PedidoPrevisaoObra,
  PedidoProvisaoLote,
  PedidoProvisoes,
  PedidoRegraOperacao,
  PedidoValorTotal,
  RespostaRelatorio,
  RespostaVerificacao,
  TabelaBanco,
} from './api-tipos'

const NOTA_FORA =
  'Notas que não entram no faturamento: simples faturamento da entrega futura (5922), remessas, comodato, bonificação, devoluções. A classe de cada operação fica no Banco de dados → Operações.'

export type Pastas = { entrada: string; dados: string; saida: string }

function faixa(datas: (string | null)[]): [Dia | null, Dia | null] {
  const d = datas.map(dia).filter((x): x is Dia => x !== null)
  if (!d.length) return [null, null]
  return [d.reduce((a, b) => (b < a ? b : a)), d.reduce((a, b) => (b > a ? b : a))]
}

/** Data local de hoje (toISOString seria UTC e viraria o dia à noite no Brasil). */
const hoje = () => agora().slice(0, 10)

export function criarServico(pastas: Pastas) {
  const base = new Base(path.join(pastas.dados, 'base.json'))

  function dataMaisRecente(): Dia {
    const datas = [...base.notas, ...base.pedidos]
      .map((r) => r.data)
      .filter((d): d is Dia => d !== null)
    return datas.length ? datas.reduce((a, b) => (b > a ? b : a)) : hoje()
  }

  function estado(): EstadoBase {
    const fontes: FonteDados[] = [
      ['Notas fiscais', base.notas, base.notas.length],
      ['Pedidos entregues', base.pedidos, new Set(base.pedidos.map((p) => p.pedido)).size],
      ['Propostas', base.propostas, base.propostas.length],
    ].map(([nome, linhas, quantidade]) => {
      const [inicio, fim] = faixa((linhas as { data: string | null }[]).map((r) => r.data))
      return { nome: nome as string, quantidade: quantidade as number, inicio, fim }
    })
    const fins = fontes.map((f) => f.fim).filter((d): d is Dia => d !== null)
    return {
      vazia: !base.notas.length && !base.pedidos.length && !base.propostas.length,
      cobertura: base.cobertura(),
      fimMaximo: fins.length ? fins.reduce((a, b) => (b > a ? b : a)) : null,
      fontes,
      ultimaImportacao: base.ultimaImportacao(),
      dataMaisRecente: dataMaisRecente(),
      ancoraPadrao: base.cobertura()[1] ?? dataMaisRecente(),
      operacoesSemClasse: operacoesSemClasse(base),
    }
  }

  function periodoDe(q: ConsultaRelatorio) {
    if (q.tipo === TODO_PERIODO) {
      // do primeiro ao último dia com dados (base vazia: o dia da âncora)
      const [ini, fim] = base.extensao()
      return Periodo.de(TODO_PERIODO, q.ancora, ini ?? q.ancora, fim ?? q.ancora)
    }
    return q.tipo === 'Personalizado'
      ? Periodo.de('Personalizado', q.ancora, q.de ?? q.ancora, q.ate ?? q.ancora)
      : Periodo.de(q.tipo, q.ancora)
  }

  /** Setas ‹ ›: mesmo tipo de período, deslocado (Todo o período não se move). */
  function navegar(q: ConsultaRelatorio, n: number): Navegacao {
    if (q.tipo === TODO_PERIODO) return { ancora: q.ancora, de: q.de ?? null, ate: q.ate ?? null }
    const p = periodoDe(q).deslocar(n)
    return q.tipo === 'Personalizado'
      ? { ancora: q.ancora, de: p.inicio, ate: p.fim }
      : { ancora: p.inicio, de: null, ate: null }
  }

  function relatorioDe(q: ConsultaRelatorio) {
    const ultimoDia = base.cobertura()[1] ?? dataMaisRecente()
    // Todo o período não tem período anterior: sempre sem comparação
    const modo = q.tipo === TODO_PERIODO ? SEM_COMPARACAO : q.modo
    const [a, b] = comparacao(periodoDe(q), modo, ultimoDia, q.cmpDe, q.cmpAte)
    return { a, b, modo, rel: new Relatorio(base, a, q.filtro, b, modo) }
  }

  /** Grava em saida/ e devolve o nome e o caminho do arquivo. */
  function gravarSaida(nome: string, dados: Uint8Array): ArquivoGerado {
    fs.mkdirSync(pastas.saida, { recursive: true })
    const caminho = path.join(pastas.saida, nome)
    fs.writeFileSync(caminho, dados)
    return { nome, caminho }
  }

  /**
   * PowerPoint ou Excel do relatório na tela. `secoes`: as seções escolhidas no montador
   * (vazio = todas).
   */
  async function exportar(tipo: 'ppt' | 'excel', q: ConsultaRelatorio & { secoes?: string[] }) {
    const { rel } = relatorioDe(q)
    const inc = incluidas(q.secoes)
    const projecao = !inc || inc.has('projecao') ? calcularProjecao(base, hoje()) : null
    if (tipo === 'ppt')
      return gravarSaida(nomeArquivo(rel, 'pptx'), await gerarPpt(rel, projecao, q.secoes))
    const abas = {
      ...rel.tabelasExcel(),
      ...abasAcompanhamento(rel.p.fim),
      ...abasFinanceiro(rel),
      ...abasProdutosCfop(rel),
    }
    const escolhidas = inc
      ? Object.fromEntries(
          Object.entries(abas).filter(([nome]) => inc.has(SECAO_DA_ABA[nome] ?? ''))
        )
      : abas
    return gravarSaida(nomeArquivo(rel, 'xlsx'), await excelRelatorio(escolhidas, projecao))
  }

  /** Abas do financeiro no Excel (só quando há relatórios financeiros importados). */
  function abasFinanceiro(rel: Relatorio): Record<string, Tabela> {
    if (!base.t.financeiro.length) return {}
    const f = calcularFinanceiro(base, rel.p, null)
    return {
      'Financeiro mês a mês': f.mensal,
      'Financeiro por conta': f.porConta,
      'Financeiro por tipo': f.porTipo,
      Conciliação: f.conciliacao,
      ...(f.lancamentos.linhas.length
        ? {
            'Financeiro por categoria': f.porCategoria,
            'Lançamentos financeiros': f.lancamentos,
          }
        : {}),
      ...(f.porNota.linhas.length
        ? { 'Recebimentos por nota': f.porNota, 'Prazo de recebimento': f.prazoClientes }
        : {}),
    }
  }

  /** Abas de produtos × CFOP (relatórios importados cujo período toca o do relatório). */
  function abasProdutosCfop(rel: Relatorio): Record<string, Tabela> {
    const [ini, fim] = [rel.p.inicio.slice(0, 7), rel.p.fim.slice(0, 7)]
    const periodos = periodosProdutosCfop(base).filter((x) => x.de <= fim && x.ate >= ini)
    if (!periodos.length) return {}
    return {
      'Produtos por CFOP': produtosPorCfop(base, periodos),
      'Conferência CFOP': conferenciaCfop(base, periodos),
    }
  }

  /** Abas do acompanhamento de pedidos no Excel (só quando há pedidos em aberto). */
  function abasAcompanhamento(fim: Dia) {
    const ac = calcularAcompanhamento(base, fim)
    return ac.pedidos.length ? tabelasAcompanhamento(ac) : {}
  }

  /** Carteira em processo no fim do período da consulta: por cliente e as propostas. */
  async function exportarCarteira(q: ConsultaRelatorio) {
    const { rel } = relatorioDe({ ...q, filtro: TODOS })
    const xlsx = await excelRelatorio({
      Clientes: rel.carteiraPorCliente(),
      Propostas: rel.lista(C.PROCESSO),
    })
    return gravarSaida(`Carteira_em_processo_${rel.p.fim}.xlsx`, xlsx)
  }

  /** Uma tabela do Banco de dados como está na tela (busca e ordenação) em saida/. */
  async function exportarTabelaBanco(pedido: PedidoExportarTabela) {
    const nome =
      String(pedido.nome || 'Tabela')
        .replace(/[^\p{L}\p{N} _-]/gu, '')
        .trim() || 'Tabela'
    const xlsx = await exportarTabela(nome, pedido.colunas ?? [], pedido.linhas ?? [])
    return gravarSaida(`${nome.replaceAll(' ', '_')}_${hoje()}.xlsx`, xlsx)
  }

  async function exportarBaseXlsx() {
    return gravarSaida(`Base_Blocos_Cabral_${hoje()}.xlsx`, await exportarBase(base))
  }

  /**
   * Backup para levar os dados a outro computador: a base (dados/base.json, com clientes,
   * provisões, metas e classificações) e as cópias dos arquivos importados (entrada/), que o
   * desfazer importação usa.
   */
  async function exportarBackup() {
    const zip = new JSZip()
    zip.file('dados/base.json', JSON.stringify({ versao: VERSAO_BASE, ...base.t }))
    if (fs.existsSync(pastas.entrada))
      for (const nome of fs.readdirSync(pastas.entrada)) {
        const f = path.join(pastas.entrada, nome)
        if (fs.statSync(f).isFile()) zip.file(`entrada/${nome}`, fs.readFileSync(f))
      }
    const dados = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
    return gravarSaida(`Backup_Blocos_Cabral_${hoje()}.zip`, dados)
  }

  /**
   * Restaura um backup: troca a base pela do backup (a atual fica guardada em dados/ como
   * base.antes-restaurar-<data>.json) e traz os arquivos importados que faltam em entrada/.
   */
  async function restaurarBackup(conteudoBase64: string) {
    let zip: JSZip
    try {
      zip = await JSZip.loadAsync(Buffer.from(conteudoBase64, 'base64'))
    } catch {
      throw new Error('O arquivo não é um backup do app (.zip).')
    }
    const json = zip.file('dados/base.json')
    if (!json) throw new Error('O backup não tem dados/base.json.')
    const texto = await json.async('string')
    let dados: { propostas?: unknown[]; notas?: unknown[]; pedidos?: unknown[] }
    try {
      dados = JSON.parse(texto)
    } catch {
      throw new Error('O base.json do backup está corrompido.')
    }
    if (!Array.isArray(dados.propostas) || !Array.isArray(dados.notas))
      throw new Error('O base.json do backup não tem o formato da base do app.')
    const caminho = path.join(pastas.dados, 'base.json')
    fs.mkdirSync(pastas.dados, { recursive: true })
    if (fs.existsSync(caminho))
      fs.copyFileSync(
        caminho,
        path.join(pastas.dados, `base.antes-restaurar-${agora().replace(/[:T]/g, '-')}.json`)
      )
    fs.writeFileSync(caminho, texto)
    fs.mkdirSync(pastas.entrada, { recursive: true })
    let arquivos = 0
    for (const f of Object.values(zip.files)) {
      if (f.dir || !f.name.startsWith('entrada/')) continue
      const nome = path.basename(f.name)
      const destino = path.join(pastas.entrada, nome)
      if (!nome || fs.existsSync(destino)) continue
      fs.writeFileSync(destino, await f.async('uint8array'))
      arquivos++
    }
    base.recarregar()
    return {
      propostas: base.propostas.length,
      pedidos: new Set(base.pedidos.map((p) => p.pedido)).size,
      notas: base.notas.length,
      arquivos,
    }
  }

  /** Caminho de um arquivo de saida/ pelo nome (sem sair da pasta). */
  function arquivoDeSaida(nome: string) {
    const caminho = path.resolve(pastas.saida, nome)
    if (path.dirname(caminho) !== path.resolve(pastas.saida) || !fs.existsSync(caminho)) return null
    return caminho
  }

  function relatorio(q: ConsultaRelatorio): RespostaRelatorio {
    // todas as abas no período escolhido (Todo o período = a base inteira)
    const { a, b, modo, rel } = relatorioDe(q)
    const kpi = (k: ReturnType<Relatorio['kpis']>[number]) => k.toJSON() as KpiJson
    const series = q.filtro === TODOS ? [C.FATURADO, C.ENTREGUE, C.APROVADO] : [q.filtro]
    const ren = (t: Tabela) => rel.renomear(t)
    const soma = (t: Tabela, col: string) =>
      t.linhas.reduce((s, l) => s + Number(l[t.colunas.indexOf(col)] ?? 0), 0)

    let detalhamento: RespostaRelatorio['detalhamento']
    const ag = rel.aguardandoNota()
    const notaAguardando = `${ag.linhas.length} pedidos ainda sem nota fiscal: ${fmtMoeda(soma(ag, 'Valor'))}. Eles entram em Entregue quando a nota for emitida.`
    if (q.filtro === TODOS) {
      const notas = rel.lista(C.FATURADO)
      detalhamento = [
        { titulo: 'Notas emitidas', tabela: notas },
        { titulo: 'Vendas aprovadas', tabela: rel.lista(C.APROVADO) },
        { titulo: 'Cancelamentos', tabela: rel.lista(C.CANCELADO) },
        { titulo: 'Aguardando nota', tabela: ag, nota: notaAguardando },
        {
          titulo: 'Notas sem pedido',
          tabela: {
            ...notas,
            linhas: notas.linhas.filter((l) => l[notas.colunas.indexOf('Pedido')] === 'sem pedido'),
          },
        },
        { titulo: 'Fora do faturamento', tabela: rel.foraDoFaturamento(), nota: NOTA_FORA },
      ]
    } else {
      detalhamento = [{ titulo: q.filtro, tabela: rel.lista() }]
      if (q.filtro === C.ENTREGUE)
        detalhamento.push({ titulo: 'Aguardando nota', tabela: ag, nota: notaAguardando })
      if (q.filtro === C.FATURADO)
        detalhamento.push({
          titulo: 'Fora do faturamento',
          tabela: rel.foraDoFaturamento(),
          nota: NOTA_FORA,
        })
    }

    const provisao = calcularProvisao(base, a, base.cobertura()[1])
    const acompanhamento = calcularAcompanhamento(base, a.fim)

    return {
      a: a.toJSON(),
      b: b?.toJSON() ?? null,
      modo,
      filtro: q.filtro,
      nomeA: rel.nomeA,
      nomeB: rel.nomeB,
      compara: rel.compara,
      coberturaB: rel.coberturaB,
      cobertura: base.cobertura(),
      navegacao: { anterior: navegar(q, -1), proximo: navegar(q, 1) },
      grupos: rel.grupos().map(([titulo, ks]) => ({ titulo, kpis: ks.map(kpi) })),
      acumulado: rel.compara ? Object.fromEntries(series.map((s) => [s, rel.acumulado(s)])) : {},
      evolucao: rel.evolucao(),
      vendedores: ren(rel.vendedores()),
      clientes: ren(rel.clientes(Infinity)), // todos: a aba tem busca
      produtos: ren(rel.produtos()),
      pedidos: rel.pedidosFiltrados(),
      detalhamento,
      provisao,
      acompanhamento,
      financeiro: base.t.financeiro.length
        ? calcularFinanceiro(base, a, rel.compara ? b : null)
        : null,
    }
  }

  async function importar(pedido: PedidoImportacao) {
    // cópia em entrada/ (sem sobrescrever outro arquivo de mesmo nome) e importação
    const arquivos = pedido.arquivos.map((a) => {
      const conteudo = new Uint8Array(Buffer.from(a.conteudo, 'base64'))
      return {
        nome: guardarEmEntrada(pastas.entrada, a.nome, conteudo),
        conteudo,
        tipo: a.tipo as TipoArquivo,
        periodo: a.periodo ?? null,
      }
    })
    const resumo = await base.importar(arquivos)
    base.salvar()
    return resumo
  }

  /** Antes de importar: tipo identificado pelo conteúdo e se já foi importado (com que nome). */
  async function verificarArquivo(
    nome: string,
    conteudoBase64: string
  ): Promise<RespostaVerificacao> {
    const conteudo = new Uint8Array(Buffer.from(conteudoBase64, 'base64'))
    return {
      tipo: (await detectarTipo(nome, conteudo)) || null,
      importadoComo: base.importadoComo(conteudo),
    }
  }

  // ------------------------------------------------------------ banco de dados

  const TABELAS: Record<TabelaBanco, [string, string]> = {
    propostas: ['Propostas', 'Propostas'],
    itensPropostas: ['ItensPropostas', 'Itens das propostas'],
    pedidos: ['Pedidos', 'Pedidos (itens)'],
    notas: ['Notas', 'Notas fiscais'],
    financeiro: ['Financeiro', 'Financeiro (recebimentos e pagamentos)'],
    financeiroDetalhe: ['FinanceiroDetalhe', 'Financeiro detalhado (lançamentos)'],
    produtosCfop: ['ProdutosCfop', 'Produtos × CFOP'],
    arquivos: ['Arquivos', 'Arquivos importados'],
  }

  function estadoBanco(): EstadoBanco {
    const porDia = (datas: (string | null)[]) => {
      const m = new Map<string, number>()
      for (const d of datas.map(dia)) if (d) m.set(d, (m.get(d) ?? 0) + 1)
      return [...m.entries()].sort(([x], [y]) => (x < y ? -1 : 1))
    }
    const fontes = (
      [
        ['propostas', 'Propostas', base.propostas.map((p) => p.data)],
        ['pedidos', 'Pedidos', base.pedidosAgregados().map((p) => p.data)],
        ['notas', 'Notas fiscais', base.notas.map((n) => n.data)],
      ] as const
    ).map(([tabela, nome, datas]) => {
      const dias = porDia([...datas])
      return {
        tabela,
        nome,
        quantidade: datas.length,
        inicio: dias[0]?.[0] ?? null,
        fim: dias.at(-1)?.[0] ?? null,
        dias,
      }
    })
    base.sincronizarClientes()
    return {
      cobertura: base.cobertura(),
      fontes,
      financeiro: coberturaFinanceiro(base),
      tabelas: [
        ...(Object.keys(TABELAS) as TabelaBanco[]).map((t) => ({
          tabela: t,
          nome: TABELAS[t][1],
          linhas: (base.t[t] as unknown[]).length,
        })),
        { tabela: 'clientes' as const, nome: 'Clientes', linhas: base.t.clientes.length },
      ],
    }
  }

  function tabelaBanco(nome: TabelaBanco): ConteudoTabela {
    if (!(nome in TABELAS)) throw new Error(`Tabela desconhecida: ${nome}`)
    const cols = COLUNAS_BASE[TABELAS[nome][0]]
    return {
      colunas: Object.entries(cols).map(([chave, titulo]) => ({ chave, titulo })),
      linhas: (base.t[nome] as unknown as Record<string, string | number | null>[]).map((r) =>
        Object.fromEntries(Object.keys(cols).map((k) => [k, r[k] ?? null]))
      ),
    }
  }

  // ------------------------------------------------------------ classificação das operações

  function operacoes(): ResumoOperacao[] {
    return resumoOperacoes(base)
  }

  function salvarRegraOperacao(pedido: PedidoRegraOperacao) {
    base.salvarRegraOperacao(String(pedido.operacao ?? ''), pedido.classe ?? null)
    base.salvar()
    return operacoes()
  }

  // ------------------------------------------------------------ contatos financeiros

  function contatosFinanceiros() {
    return resumoContatos(base)
  }

  function salvarContatoFinanceiro(pedido: PedidoContatoFinanceiro) {
    base.salvarContatoFinanceiro(String(pedido.nome ?? ''), pedido.tipo ?? null)
    base.salvar()
    return contatosFinanceiros()
  }

  function salvarClientes(pedido: PedidoClientes) {
    base.editarClientes(pedido.edicoes)
    base.salvar()
  }

  function provisoes(cliente: string) {
    return base.provisoesDe(cliente)
  }

  function lancarProvisaoEmLote(pedido: PedidoProvisaoLote) {
    const n = base.lancarProvisaoEmLote(pedido.clientes ?? [], pedido.meses ?? [])
    base.salvar()
    return { clientes: n }
  }

  function salvarProvisoes(cliente: string, pedido: PedidoProvisoes) {
    const r = base.salvarProvisoes(cliente, Number(pedido.ano), pedido.meses ?? [])
    base.salvar()
    return r
  }

  // ------------------------------------------------------------ projeção

  function projecao() {
    return calcularProjecao(base, hoje())
  }

  /** Tela Acompanhamento: posição na data dos dados e até quando cada fonte tem dados. */
  function posicao() {
    return calcularPosicao(base, hoje())
  }

  function salvarMetas(pedido: PedidoMetas) {
    base.salvarMeta(String(pedido.mes ?? ''), pedido)
    base.salvar()
    return projecao()
  }

  /** Período das telas de acompanhamento (padrão: do início do ano até a posição). */
  function periodoAcompanhamento(de?: string | null, ate?: string | null) {
    const ref = calcularPosicao(base, hoje()).referencia ?? hoje()
    const fim = ate && /^\d{4}-\d{2}-\d{2}$/.test(ate) ? ate : ref
    const ini = de && /^\d{4}-\d{2}-\d{2}$/.test(de) ? de : `${fim.slice(0, 4)}-01-01`
    return { ref, ini, fim }
  }

  /** Obras ativas no período. */
  function obras(de?: string | null, ate?: string | null) {
    const { ref, ini, fim } = periodoAcompanhamento(de, ate)
    return calcularObras(base, ini, fim, ref)
  }

  /** Pedidos a entregar ativos no período (posição no último dia com dados). */
  function pedidosAEntregar(de?: string | null, ate?: string | null) {
    const { ref, ini, fim } = periodoAcompanhamento(de, ate)
    return acompanhamentoNoPeriodo(calcularAcompanhamento(base, ref), ini, fim)
  }

  function salvarPrevisaoObra(pedido: PedidoPrevisaoObra) {
    salvarPrevisao(base, {
      chave: String(pedido.chave ?? ''),
      cliente: String(pedido.cliente ?? ''),
      data: pedido.data || null,
      campo: pedido.campo === 'inicio' ? 'inicio' : 'previsao',
    })
    base.salvar()
  }

  function salvarValorTotal(pedido: PedidoValorTotal) {
    base.salvarValorTotalPedido(String(pedido.cliente ?? ''), pedido.valor ?? null)
    base.salvar()
    return projecao()
  }

  async function desfazerImportacao(hash: string) {
    const r = await base.desfazerImportacao(hash, pastas.entrada)
    base.salvar()
    return r
  }

  return {
    estadoBanco,
    tabelaBanco,
    provisoes,
    salvarProvisoes,
    lancarProvisaoEmLote,
    projecao,
    posicao,
    salvarMetas,
    salvarValorTotal,
    obras,
    pedidosAEntregar,
    salvarPrevisaoObra,
    clientes: () => indicadoresClientes(base),
    salvarClientes,
    contatosFinanceiros,
    salvarContatoFinanceiro,
    operacoes,
    salvarRegraOperacao,
    desfazerImportacao,
    base,
    pastas,
    estado,
    relatorio,
    importar,
    verificarArquivo,
    exportar,
    exportarBase: exportarBaseXlsx,
    exportarBackup,
    conferenciaCfop: () => conferenciaCfop(base),
    secoesExportacao: () => ({ secoes: SECOES, modelos: MODELOS }),
    restaurarBackup,
    exportarCarteira,
    exportarTabela: exportarTabelaBanco,
    arquivoDeSaida,
  }
}

export type Servico = ReturnType<typeof criarServico>
