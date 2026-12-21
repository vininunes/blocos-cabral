/**
 * Base histórica (dados/base.json): propostas, pedidos, itens, notas e arquivos importados.
 * Base do relatório, guardada em JSON (dados/base.json).
 *
 * Regras do fluxo:
 *   Processo de venda -> Aprovado -> Entregue (pedido Atendido) -> Faturado (nota emitida)
 *                     \-> Cancelado
 * - Data de entrega = data de emissão da nota do pedido. Sem nota, o pedido não tem data de entrega.
 * - A situação do Bling define Processo / Aprovado / Cancelado (config.MAPA_SITUACAO).
 * - A data de cada mudança vem da 'Última ocorrência' do Bling ou, se vazia, da data do export.
 * - Proposta aprovada é ligada a um pedido do mesmo CNPJ (valor igual tem prioridade).
 * - Nota fiscal é ligada a um pedido do mesmo cliente com o mesmo valor (a nota não traz CNPJ).
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import * as C from '../../nucleo/config'
import { addDias, agora, dia, difDias, difDiasAbs, type Data, type Dia } from '../../nucleo/datas'
import type {
  ArquivoImportado,
  ClasseOperacao,
  Cliente,
  ContatoFinanceiro,
  ContatoLido,
  ItemPedido,
  ItemProposta,
  LancamentoDetalhado,
  LancamentoFinanceiro,
  MetaVendas,
  Nota,
  PrevisaoObra,
  ProdutoCfop,
  Proposta,
  PropostaLida,
  Provisao,
  RegraOperacao,
  ResumoImportacao,
  TipoArquivo,
  TipoContatoFinanceiro,
  ValorTotalPedido,
} from '../../nucleo/tipos'
import { chaveNome, fmtData, fmtMoeda, norm } from '../../nucleo/utils'
import { lerContatos } from '../clientes/leitor-contatos'
import { lerNotasPdf, limparOperacao } from '../faturamento/leitor-notas'
import {
  descricaoFinanceiro,
  lerFinanceiroPdf,
  type FinanceiroLido,
} from '../financeiro/leitor-financeiro'
import {
  descricaoFinanceiroDetalhado,
  lerFinanceiroDetalhadoPdf,
  type FinanceiroDetalhadoLido,
} from '../financeiro/leitor-financeiro-detalhado'
import { lerVendas } from '../pedidos/leitor-vendas'
import { lerProdutosCfop, type ProdutoCfopLido } from '../produtos/leitor-produtos-cfop'
import { lerOrcamentos } from '../propostas/leitor-orcamentos'
import { detectarTipo } from './tipo-arquivo'

/**
 * 2: provisão mensal (total do mês); a provisão antiga (R$/dia útil a partir de uma data) é descartada.
 * 3: sem preços (tabela e arquivos do relatório de preços), sem motivo/comentário/correções do
 *    Feedback nas propostas e com a operação das notas limpa do cabeçalho de página do PDF.
 */
export const VERSAO_BASE = 3

export type Tabelas = {
  propostas: Proposta[]
  pedidos: ItemPedido[]
  notas: Nota[]
  itensPropostas: ItemProposta[]
  arquivos: ArquivoImportado[]
  clientes: Cliente[]
  provisoes: Provisao[]
  /** Quadro de projeção: metas do mês e valor total do pedido por cliente (dados da equipe). */
  metas: MetaVendas[]
  valoresPedido: ValorTotalPedido[]
  /** Previsão de término das obras (entrega futura) por cliente (dado da equipe). */
  previsoesObra: PrevisaoObra[]
  /** Classe das operações das notas definida pela equipe (sobre a classificação padrão). */
  regrasOperacao: RegraOperacao[]
  /** Recebimentos e pagamentos do mês (relatórios financeiros do Bling). */
  financeiro: LancamentoFinanceiro[]
  /** Lançamentos dos relatórios financeiros detalhados (um por recebimento/pagamento). */
  financeiroDetalhe: LancamentoDetalhado[]
  /** Tipo dos contatos financeiros definido pela equipe (sobre a sugestão do app). */
  contatosFinanceiros: ContatoFinanceiro[]
  /** Notas por produto e CFOP, um retrato por mês (relatório .xls do Bling). */
  produtosCfop: ProdutoCfop[]
}

const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/
/** Lançamento no formato mensal (os antigos, R$/dia útil a partir de uma data, são descartados). */
const provisaoMensal = (p: Provisao) =>
  typeof p?.mes === 'string' && MES_RE.test(p.mes) && typeof p.valor === 'number'

export type ArquivoEntrada = {
  nome: string
  conteudo: Uint8Array
  tipo?: TipoArquivo | ''
  /** Notas por produto/CFOP: período do relatório em meses (o arquivo não traz datas). */
  periodo?: PeriodoMeses | null
}

/** Campos da equipe na tabela Clientes (a importação nunca sobrescreve). */
export const EDITAVEIS_CLIENTE = ['grupo', 'segmento', 'situacao', 'observacoes'] as const
export type EdicaoCliente = Partial<Pick<Cliente, (typeof EDITAVEIS_CLIENTE)[number]>>

/** Chave do cliente: CNPJ/CPF ou, sem documento, o nome normalizado. */
export const chaveCliente = (cnpj: string, nome: string) =>
  cnpj ? cnpj : `nome:${chaveNome(nome)}`

const vazia = (): Tabelas => ({
  propostas: [],
  pedidos: [],
  notas: [],
  itensPropostas: [],
  arquivos: [],
  clientes: [],
  provisoes: [],
  metas: [],
  valoresPedido: [],
  previsoesObra: [],
  regrasOperacao: [],
  financeiro: [],
  financeiroDetalhe: [],
  contatosFinanceiros: [],
  produtosCfop: [],
})

/** Tipos de arquivo que a base ainda importa (os de preços saíram na versão 3). */
const TIPOS: readonly string[] = [
  'vendas',
  'orcamentos',
  'notas',
  'contatos',
  'financeiro',
  'financeiroDetalhe',
  'produtosCfop',
]

/** Ordena (estável) por várias chaves; null vai para o fim, como no pandas. */
export function ordenar<T>(linhas: T[], ...chaves: ((x: T) => string | number | null)[]): T[] {
  return [...linhas].sort((a, b) => {
    for (const k of chaves) {
      const va = k(a),
        vb = k(b)
      if (va === vb) continue
      if (va === null) return 1
      if (vb === null) return -1
      return va < vb ? -1 : 1
    }
    return 0
  })
}

export const statusBling = (situacao: string): C.Status =>
  C.MAPA_SITUACAO[norm(situacao)] ?? C.PROCESSO

/** Lista de pedidos de um campo 'pedido' ('123', '123, 124' ou '123; 124'). */
const pedidosDe = (v: string) =>
  v
    .replaceAll(';', ',')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

export type PeriodoMeses = { de: string; ate: string }

const mmaaaa = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`
/** 'Notas por produto 01/2026 a 11/2026' (ou só '11/2026' quando é um mês). */
const descricaoPeriodo = ({ de, ate }: PeriodoMeses) =>
  `Notas por produto ${de === ate ? mmaaaa(de) : `${mmaaaa(de)} a ${mmaaaa(ate)}`}`

/** O inverso de descricaoPeriodo (para refazer a base ao desfazer uma importação). */
const periodoDoDetalhe = (d?: string): PeriodoMeses | null => {
  const ms = [...(d ?? '').matchAll(/(\d\d)\/(\d{4})/g)].map((m) => `${m[2]}-${m[1]}`)
  return ms.length ? { de: ms[0], ate: ms.at(-1)! } : null
}

export class Base {
  t: Tabelas

  /** `caminho` = dados/base.json; sem caminho, a base fica só em memória (testes). */
  constructor(readonly caminho?: string) {
    this.t = vazia()
    if (caminho && fs.existsSync(caminho)) this.carregar()
  }

  // ------------------------------------------------------------ persistência

  /** Lê de novo o base.json (depois de restaurar um backup). */
  recarregar() {
    if (this.caminho && fs.existsSync(this.caminho)) this.carregar()
  }

  private carregar() {
    const dados = JSON.parse(fs.readFileSync(this.caminho!, 'utf-8')) as Partial<Tabelas> & {
      versao?: number
      precos?: unknown
    }
    delete dados.versao
    delete dados.precos
    this.t = { ...vazia(), ...dados }
    this.t.provisoes = this.t.provisoes.filter(provisaoMensal)
    this.t.arquivos = this.t.arquivos.filter((a) => TIPOS.includes(a.tipo))
    for (const n of this.t.notas) n.operacao = limparOperacao(n.operacao)
    for (const p of this.t.propostas as (Proposta & Record<string, unknown>)[]) {
      delete p.motivo
      delete p.comentario
      delete p.editados
    }
  }

  /** Grava em arquivo temporário e troca no fim: nunca deixa a base pela metade. */
  salvar() {
    if (!this.caminho) return
    fs.mkdirSync(path.dirname(this.caminho), { recursive: true })
    const tmp = `${this.caminho}.tmp`
    fs.writeFileSync(tmp, JSON.stringify({ versao: VERSAO_BASE, ...this.t }))
    fs.renameSync(tmp, this.caminho)
  }

  get propostas() {
    return this.t.propostas
  }
  get pedidos() {
    return this.t.pedidos
  }
  get notas() {
    return this.t.notas
  }
  get itensPropostas() {
    return this.t.itensPropostas
  }

  /** Uma linha por pedido (os itens repetem os dados do pedido), na ordem da base. */
  pedidosAgregados(): ItemPedido[] {
    const porPedido = new Map<string, ItemPedido>()
    for (const it of this.pedidos) {
      const p = porPedido.get(it.pedido)
      if (!p) porPedido.set(it.pedido, { ...it })
      else p.data ??= it.data
    }
    return [...porPedido.values()]
  }

  /** [início, fim] em que todas as fontes têm dados: do maior início ao menor fim. */
  /** Primeiro e último dia com qualquer dado (notas, vendas ou orçamentos): a base inteira. */
  extensao(): [Dia, Dia] | [null, null] {
    const dias = [this.notas, this.pedidos, this.propostas]
      .flatMap((t) => t.map((r) => dia(r.data)))
      .filter((d): d is Dia => d !== null)
    if (!dias.length) return [null, null]
    return [dias.reduce((a, b) => (b < a ? b : a)), dias.reduce((a, b) => (b > a ? b : a))]
  }

  cobertura(): [Dia, Dia] | [null, null] {
    const fontes = [this.notas, this.pedidos, this.propostas]
      .map((t) => t.map((r) => dia(r.data)).filter((d): d is Dia => d !== null))
      .filter((d) => d.length)
    if (!fontes.length) return [null, null]
    const ini = fontes
      .map((d) => d.reduce((a, b) => (b < a ? b : a)))
      .reduce((a, b) => (b > a ? b : a))
    const fim = fontes
      .map((d) => d.reduce((a, b) => (b > a ? b : a)))
      .reduce((a, b) => (b < a ? b : a))
    return [ini, fim]
  }

  ultimaImportacao(): Data | null {
    return this.t.arquivos.reduce<Data | null>(
      (a, r) => (a === null || r.importado_em > a ? r.importado_em : a),
      null
    )
  }

  // ------------------------------------------------------------ importação

  private hashes() {
    return new Map(this.t.arquivos.filter((a) => a.hash).map((a) => [a.hash, a.arquivo]))
  }

  /** Nome com que este mesmo conteúdo já foi importado (ou null). */
  importadoComo(conteudo: Uint8Array): string | null {
    return this.hashes().get(hashConteudo(conteudo)) ?? null
  }

  /**
   * Importa vendas, depois orçamentos, depois notas (sem tipo, ele é deduzido do conteúdo, ou
   * do nome se o conteúdo não decidir) e liga tudo.
   * Conteúdo já importado é ignorado, a menos que `forcar`.
   */
  async importar(arquivos: ArquivoEntrada[], forcar = false): Promise<ResumoImportacao> {
    const resumo: ResumoImportacao = {
      importados: [],
      ignorados: [],
      erros: [],
      mudancas: 0,
      novas_propostas: 0,
      avisos: [],
    }
    const vistos = this.hashes()
    const ordem: Record<string, number> = {
      vendas: 0,
      orcamentos: 1,
      notas: 2,
      contatos: 3,
      financeiro: 4,
      financeiroDetalhe: 5,
      produtosCfop: 6,
    }
    const comTipo = await Promise.all(
      arquivos.map(async (a) => ({
        ...a,
        tipo: a.tipo || (await detectarTipo(a.nome, a.conteudo)),
      }))
    )
    const fila = ordenar(
      comTipo,
      (a) => ordem[a.tipo] ?? 9,
      (a) => a.nome
    )
    for (const { nome, conteudo, tipo, periodo } of fila) {
      if (!tipo) {
        resumo.erros.push(
          `${nome}: tipo não reconhecido (não parece um export de orçamentos, vendas ou contatos do Bling, nem o PDF de notas ou de recebimentos/pagamentos)`
        )
        continue
      }
      const h = hashConteudo(conteudo)
      if (vistos.has(h) && !forcar) {
        const igual = vistos.get(h)!
        resumo.ignorados.push(
          norm(igual) === norm(nome) ? nome : `${nome} (mesmo conteúdo de ${igual})`
        )
        continue
      }
      let n: number
      let detalhe: string | undefined
      try {
        if (tipo === 'vendas') n = this.importarVendas(lerVendas(conteudo, nome))
        else if (tipo === 'orcamentos') {
          const { propostas, itens } = lerOrcamentos(conteudo, nome)
          n = this.importarOrcamentos(propostas, itens, resumo)
        } else if (tipo === 'contatos') n = this.importarContatos(lerContatos(conteudo))
        else if (tipo === 'financeiro') {
          const lido = await lerFinanceiroPdf(conteudo, nome)
          resumo.avisos.push(...lido.avisos)
          detalhe = descricaoFinanceiro(lido)
          const det = this.t.financeiroDetalhe.some(
            (x) => x.mes === lido.mes && x.tipo === lido.tipo
          )
          if (det)
            throw new Error(
              `${descricaoFinanceiroDetalhado({ meses: [lido.mes], tipo: lido.tipo })} já está na base e vale sobre o resumo do mês`
            )
          const anterior = this.t.arquivos.find(
            (a) => a.tipo === 'financeiro' && a.detalhe === detalhe && a.hash !== h
          )
          if (anterior) resumo.avisos.push(`${nome} substitui ${anterior.arquivo} (${detalhe}).`)
          n = this.importarFinanceiro(lido, h)
          const aviso = this.conferirTotaisFinanceiro(lido.mes, lido.tipo)
          if (aviso) resumo.avisos.push(aviso)
        } else if (tipo === 'financeiroDetalhe') {
          const lido = await lerFinanceiroDetalhadoPdf(conteudo, nome)
          resumo.avisos.push(...lido.avisos)
          detalhe = descricaoFinanceiroDetalhado(lido)
          n = this.importarFinanceiroDetalhado(lido, h, resumo.avisos)
        } else if (tipo === 'produtosCfop') {
          if (!periodo || !MES_RE.test(periodo.de) || !MES_RE.test(periodo.ate))
            throw new Error(
              'informe o período (meses) do relatório de notas por produto: o arquivo não traz datas'
            )
          if (periodo.de > periodo.ate)
            throw new Error('período do relatório: "de" depois de "até"')
          detalhe = descricaoPeriodo(periodo)
          const anterior = this.t.arquivos.find(
            (a) => a.tipo === 'produtosCfop' && a.detalhe === detalhe && a.hash !== h
          )
          if (anterior) resumo.avisos.push(`${nome} substitui ${anterior.arquivo} (${detalhe}).`)
          n = this.importarProdutosCfop(lerProdutosCfop(conteudo), periodo, h)
        } else n = this.importarNotas(await lerNotasPdf(conteudo, nome))
      } catch (e) {
        // mostra o erro do arquivo e segue com os outros
        resumo.erros.push(`${nome}: ${e instanceof Error ? e.message : String(e)}`)
        continue
      }
      this.t.arquivos = [
        ...this.t.arquivos.filter((a) => a.hash !== h),
        {
          arquivo: nome,
          tipo,
          importado_em: agora(),
          linhas: n,
          hash: h,
          ...(detalhe ? { detalhe } : {}),
        },
      ]
      vistos.set(h, nome)
      resumo.importados.push(`${nome} (${n} linhas)`)
    }
    resumo.ligacoes = this.ligar()
    this.sincronizarClientes()
    return resumo
  }

  /** Importa os CSV e PDF de uma pasta (ex.: entrada/); o tipo de cada um vem do conteúdo. */
  async importarPasta(pasta: string, forcar = false) {
    const nomes = fs
      .readdirSync(pasta)
      .filter(
        (n) =>
          !n.startsWith('.') && /\.(csv|pdf)$/i.test(n) && fs.statSync(path.join(pasta, n)).isFile()
      )
      .sort()
    return this.importar(
      nomes.map((nome) => ({ nome, conteudo: fs.readFileSync(path.join(pasta, nome)) })),
      forcar
    )
  }

  private importarVendas(novos: ItemPedido[]) {
    const ids = new Set(novos.map((r) => r.pedido))
    this.t.pedidos = ordenar(
      [...this.pedidos.filter((r) => !ids.has(r.pedido)), ...novos],
      (r) => r.data,
      (r) => r.pedido
    )
    return ids.size
  }

  /** Um relatório de notas por produto substitui o anterior do mesmo período. */
  private importarProdutosCfop(lidas: ProdutoCfopLido[], { de, ate }: PeriodoMeses, hash: string) {
    const mesmo = (x: ProdutoCfop) => x.de === de && x.ate === ate
    const substituidos = new Set(
      this.t.produtosCfop.filter((x) => mesmo(x) && x.arquivo !== hash).map((x) => x.arquivo)
    )
    this.t.arquivos = this.t.arquivos.filter((a) => !substituidos.has(a.hash))
    this.t.produtosCfop = [
      ...this.t.produtosCfop.filter((x) => !mesmo(x)),
      ...lidas.map((l) => ({ ...l, de, ate, arquivo: hash })),
    ]
    return lidas.length
  }

  /**
   * Um relatório financeiro substitui o anterior do mesmo mês, tipo e agrupamento (o arquivo
   * substituído sai da lista de arquivos).
   */
  private importarFinanceiro(lido: FinanceiroLido, hash: string) {
    const mesma = (x: { mes: string; tipo: string; agrupamento: string }) =>
      x.mes === lido.mes && x.tipo === lido.tipo && x.agrupamento === lido.agrupamento
    const substituidos = new Set(this.t.financeiro.filter(mesma).map((x) => x.arquivo))
    substituidos.delete(hash)
    this.t.arquivos = this.t.arquivos.filter((a) => !substituidos.has(a.hash))
    this.t.financeiro = [
      ...this.t.financeiro.filter((x) => !mesma(x)),
      ...lido.linhas.map((l) => ({
        mes: lido.mes,
        tipo: lido.tipo,
        agrupamento: lido.agrupamento,
        nome: l.nome,
        valor: l.valor,
        arquivo: hash,
      })),
    ]
    return lido.linhas.length
  }

  /**
   * O detalhado substitui, nos meses que cobre e no seu tipo, o detalhado anterior e os resumos
   * (por contato e por conta): os totais por contato e por conta passam a sair dos lançamentos.
   */
  private importarFinanceiroDetalhado(
    lido: FinanceiroDetalhadoLido,
    hash: string,
    avisos: string[]
  ) {
    const meses = new Set([...lido.meses, ...lido.linhas.map((l) => l.mes)])
    const mesmo = (x: { mes: string; tipo: string }) => meses.has(x.mes) && x.tipo === lido.tipo
    const antes = new Set([
      ...this.t.financeiro.filter(mesmo).map((x) => x.arquivo),
      ...this.t.financeiroDetalhe.filter(mesmo).map((x) => x.arquivo),
    ])
    antes.delete(hash)
    this.t.financeiroDetalhe = [
      ...this.t.financeiroDetalhe.filter((x) => !mesmo(x)),
      ...lido.linhas.map((l) => ({ ...l, tipo: lido.tipo, arquivo: hash })),
    ]
    // totais por contato e por conta de cada mês, no formato dos relatórios mensais
    const somar = (chave: (l: (typeof lido.linhas)[number]) => string) => {
      const m = new Map<string, { mes: string; nome: string; valor: number }>()
      for (const l of lido.linhas) {
        const k = `${l.mes}|${chave(l)}`
        const r = m.get(k) ?? { mes: l.mes, nome: chave(l), valor: 0 }
        r.valor += l.valor
        m.set(k, r)
      }
      return [...m.values()]
    }
    const linha =
      (agrupamento: 'contato' | 'conta') => (r: { mes: string; nome: string; valor: number }) => ({
        mes: r.mes,
        tipo: lido.tipo,
        agrupamento,
        nome: r.nome || '(sem nome)',
        valor: Math.round(r.valor * 100) / 100,
        arquivo: hash,
      })
    this.t.financeiro = [
      ...this.t.financeiro.filter((x) => !mesmo(x)),
      ...somar((l) => l.contato).map(linha('contato')),
      ...somar((l) => l.conta).map(linha('conta')),
    ]
    // arquivos substituídos por inteiro saem da lista (os que ainda têm outros meses ficam)
    const vivos = new Set([
      ...this.t.financeiro.map((x) => x.arquivo),
      ...this.t.financeiroDetalhe.map((x) => x.arquivo),
    ])
    const sairam = this.t.arquivos.filter((a) => antes.has(a.hash) && !vivos.has(a.hash))
    const parciais = this.t.arquivos.filter((a) => antes.has(a.hash) && vivos.has(a.hash))
    if (sairam.length || parciais.length)
      avisos.push(
        `${descricaoFinanceiroDetalhado(lido)} substitui ${[
          ...sairam.map((a) => a.arquivo),
          ...parciais.map((a) => `${a.arquivo} (só nos meses em comum)`),
        ].join(', ')}: os totais desses meses saem dos lançamentos.`
      )
    this.t.arquivos = this.t.arquivos.filter((a) => !sairam.includes(a))
    return lido.linhas.length
  }

  /** Total por contato x total por conta do mesmo mês e tipo (aviso quando não fecham). */
  conferirTotaisFinanceiro(mes: string, tipo: LancamentoFinanceiro['tipo']): string | null {
    const soma = (ag: string) => {
      const ls = this.t.financeiro.filter(
        (x) => x.mes === mes && x.tipo === tipo && x.agrupamento === ag
      )
      return ls.length ? ls.reduce((s, x) => s + x.valor, 0) : null
    }
    const contato = soma('contato'),
      conta = soma('conta')
    if (contato === null || conta === null || Math.abs(contato - conta) <= 0.05) return null
    const rot = tipo === 'recebimento' ? 'Recebimentos' : 'Pagamentos'
    return `${rot} ${mes.slice(5)}/${mes.slice(0, 4)}: o total por contato (${fmtMoeda(contato)}) não bate com o total por conta (${fmtMoeda(conta)}).`
  }

  private importarNotas(novas: Nota[]) {
    // mantém a ligação/edição já feita para notas reimportadas
    const manter = new Map(this.notas.map((n) => [n.nf, n]))
    const lidas = novas.map((n) => {
      const m = manter.get(n.nf)
      return {
        ...n,
        pedido: m?.pedido ?? '',
        vendedor: m?.vendedor ?? '',
        cidade: m?.cidade ?? '',
        cnpj: m?.cnpj ?? '',
      }
    })
    const ids = new Set(lidas.map((n) => n.nf))
    this.t.notas = ordenar(
      [...this.notas.filter((n) => !ids.has(n.nf)), ...lidas],
      (n) => n.data,
      (n) => n.nf
    )
    return lidas.length
  }

  private importarOrcamentos(
    props: PropostaLida[],
    itens: ItemProposta[],
    resumo: ResumoImportacao
  ) {
    const base = new Map(this.propostas.map((p) => [p.proposta, p]))
    const linhas: Proposta[] = []
    for (const p of props) {
      const snap = p.snapshot
      const statusNovo = statusBling(p.situacao_bling)
      const existente = base.get(p.proposta)
      let r: Proposta
      if (existente) {
        r = {
          ...existente,
          data: p.data,
          cliente: p.cliente,
          cnpj: p.cnpj,
          vendedor: p.vendedor,
          valor: p.valor,
        }
        if (p.cidade) r.cidade = p.cidade
        if (p.uf) r.uf = p.uf
        if (p.ult_ocorrencia) r.ult_ocorrencia = p.ult_ocorrencia
        r.ultima_atualizacao = snap
        if (norm(r.situacao_bling) !== norm(p.situacao_bling)) {
          const quando = p.ult_ocorrencia ?? snap
          historico(r, quando, `${r.situacao_bling} -> ${p.situacao_bling}`)
          r.situacao_bling = p.situacao_bling
          aplicarStatus(r, statusNovo, quando)
          resumo.mudancas++
        }
      } else {
        r = {
          proposta: p.proposta,
          data: p.data,
          cliente: p.cliente,
          cnpj: p.cnpj,
          cidade: p.cidade,
          uf: p.uf,
          vendedor: p.vendedor,
          valor: p.valor,
          situacao_bling: p.situacao_bling,
          status: '',
          dt_aprovacao: null,
          dt_cancelamento: null,
          pedido: '',
          dt_entrega: null,
          nf: '',
          dt_faturamento: null,
          ult_ocorrencia: p.ult_ocorrencia,
          primeira_importacao: snap,
          ultima_atualizacao: snap,
          historico: `${fmtData(p.data)}: criada (${p.situacao_bling})`,
        }
        // na 1ª importação a data da mudança só é conhecida se o Bling informar
        aplicarStatus(r, statusNovo, p.ult_ocorrencia)
        resumo.novas_propostas++
      }
      linhas.push(r)
    }
    const ids = new Set(linhas.map((r) => r.proposta))
    this.t.propostas = ordenar(
      [...this.propostas.filter((r) => !ids.has(r.proposta)), ...linhas],
      (r) => r.data,
      (r) => r.proposta
    )
    const comItens = new Set(itens.map((i) => i.proposta))
    this.t.itensPropostas = [
      ...this.itensPropostas.filter((i) => !comItens.has(i.proposta)),
      ...itens,
    ]
    return props.length
  }

  // ------------------------------------------------------------ clientes

  /**
   * Garante um cliente para cada CNPJ/CPF (ou nome, sem documento) que aparece nas propostas,
   * pedidos e notas. Cadastro vazio é completado pelos dados; o que veio do Bling (contatos) e
   * os campos da equipe não são tocados. Clientes que deixaram de aparecer são mantidos.
   */
  sincronizarClientes() {
    const porChave = new Map(this.t.clientes.map((c) => [c.chave, c]))
    const ver = (cnpj: string, nome: string, cidade: string, uf: string) => {
      if (!cnpj && !nome) return
      const chave = chaveCliente(cnpj, nome)
      let c = porChave.get(chave)
      if (!c) {
        c = {
          chave,
          cnpj,
          nome,
          fantasia: '',
          tipo_pessoa: cnpj.length === 11 ? 'F' : cnpj.length === 14 ? 'J' : '',
          cidade: '',
          uf: '',
          endereco: '',
          bairro: '',
          cep: '',
          telefone: '',
          email: '',
          codigo_bling: '',
          origem: 'dados',
          grupo: '',
          segmento: '',
          situacao: '',
          observacoes: '',
          atualizado_em: agora(),
        }
        porChave.set(chave, c)
        this.t.clientes.push(c)
      }
      if (!c.nome) c.nome = nome
      if (!c.cidade && cidade && !cidade.startsWith('(')) c.cidade = cidade
      if (!c.uf && uf) c.uf = uf
    }
    for (const p of this.propostas) ver(p.cnpj, p.cliente, p.cidade, p.uf)
    for (const p of this.pedidosAgregados()) ver(p.cnpj, p.cliente, p.cidade, p.uf)
    for (const n of this.notas) if (!n.pedido) ver(n.cnpj, n.cliente, '', n.uf)
    this.t.clientes = ordenar(
      this.t.clientes,
      (c) => norm(c.nome),
      (c) => c.chave
    )
  }

  private importarContatos(contatos: ContatoLido[]) {
    this.sincronizarClientes()
    const porChave = new Map(this.t.clientes.map((c) => [c.chave, c]))
    for (const ct of contatos) {
      const chave = chaveCliente(ct.cnpj, ct.nome)
      const c = porChave.get(chave)
      if (c) {
        for (const [k, v] of Object.entries(ct) as [keyof ContatoLido, string][]) if (v) c[k] = v
        c.origem = 'bling'
        c.atualizado_em = agora()
      } else {
        const novo: Cliente = {
          ...ct,
          chave,
          origem: 'bling',
          grupo: '',
          segmento: '',
          situacao: '',
          observacoes: '',
          atualizado_em: agora(),
        }
        porChave.set(chave, novo)
        this.t.clientes.push(novo)
      }
    }
    return contatos.length
  }

  /** Grava grupo econômico, segmento, situação e observações editados na tabela Clientes. */
  editarClientes(edicoes: Record<string, EdicaoCliente>) {
    for (const c of this.t.clientes) {
      const e = edicoes[c.chave]
      if (!e) continue
      for (const k of EDITAVEIS_CLIENTE) {
        if (!(k in e)) continue
        const v = String(e[k] ?? '').trim()
        if (k === 'situacao') c.situacao = v === 'ativo' || v === 'inativo' ? v : ''
        else c[k] = v
      }
      c.atualizado_em = agora()
    }
  }

  // ------------------------------------------------------------ provisões

  /** Provisões de um cliente, mês a mês. */
  provisoesDe(cliente: string) {
    return ordenar(
      this.t.provisoes.filter((p) => p.cliente === cliente),
      (p) => p.mes
    )
  }

  /** Grava (ou apaga, com valor null) os meses enviados de um cliente; os outros meses ficam. */
  private gravarMeses(cliente: string, meses: { mes: string; valor: number | null }[]) {
    const novos = new Map<string, number | null>()
    for (const l of meses) {
      if (!MES_RE.test(l.mes)) throw new Error(`Mês inválido na provisão: ${l.mes}`)
      const valor = l.valor === null || l.valor === undefined ? null : Number(l.valor)
      if (valor !== null && (!Number.isFinite(valor) || valor < 0))
        throw new Error('O valor da provisão deve ser zero ou positivo.')
      novos.set(l.mes, valor)
    }
    const quando = agora()
    this.t.provisoes = [
      ...this.t.provisoes.filter((p) => p.cliente !== cliente || !novos.has(p.mes)),
      ...[...novos]
        .filter(([, v]) => v) // vazio ou 0 = sem provisão no mês
        .map(([mes, valor]) => ({
          id: `${cliente}|${mes}`,
          cliente,
          mes,
          valor: valor!,
          atualizado_em: quando,
        })),
    ]
  }

  /** Troca os 12 meses do `ano` do cliente pelos enviados (mês ausente ou vazio = sem provisão). */
  salvarProvisoes(cliente: string, ano: number, meses: { mes: string; valor: number | null }[]) {
    if (!Number.isInteger(ano)) throw new Error(`Ano inválido na provisão: ${ano}`)
    const doAno = new Map(
      meses.filter((l) => l.mes?.startsWith(`${ano}-`)).map((l) => [l.mes, l.valor])
    )
    this.gravarMeses(
      cliente,
      Array.from({ length: 12 }, (_, i) => {
        const mes = `${ano}-${String(i + 1).padStart(2, '0')}`
        return { mes, valor: doAno.get(mes) ?? null }
      })
    )
    return this.provisoesDe(cliente)
  }

  /**
   * Grava os meses preenchidos para vários clientes; meses vazios não mexem no que cada cliente
   * já tem.
   */
  lancarProvisaoEmLote(clientes: string[], meses: { mes: string; valor: number | null }[]) {
    const unicos = [...new Set(clientes.filter(Boolean))]
    if (!unicos.length) throw new Error('Selecione ao menos um cliente.')
    const preenchidos = meses.filter((l) => l.valor !== null && l.valor !== undefined)
    if (!preenchidos.length) throw new Error('Preencha ao menos um mês.')
    for (const cliente of unicos) this.gravarMeses(cliente, preenchidos)
    return unicos.length
  }

  // ------------------------------------------------------------ projeção

  /** Grava as metas do mês; as três vazias apagam o mês (ele passa a usar o anterior). */
  salvarMeta(
    mes: string,
    valores: Partial<Record<'vender_mais' | 'meta_mensal' | 'parar_vender', number | null>>
  ) {
    if (!MES_RE.test(mes)) throw new Error(`Mês inválido nas metas: ${mes}`)
    const num = (v: number | null | undefined) => {
      if (v === null || v === undefined) return null
      const n = Number(v)
      if (!Number.isFinite(n) || n < 0) throw new Error('As metas devem ser zero ou positivas.')
      return n
    }
    const meta: MetaVendas = {
      mes,
      vender_mais: num(valores.vender_mais),
      meta_mensal: num(valores.meta_mensal),
      parar_vender: num(valores.parar_vender),
      atualizado_em: agora(),
    }
    this.t.metas = this.t.metas.filter((m) => m.mes !== mes)
    if (meta.vender_mais !== null || meta.meta_mensal !== null || meta.parar_vender !== null)
      this.t.metas = ordenar([...this.t.metas, meta], (m) => m.mes)
    return meta
  }

  /** Grava (ou apaga, com null) o valor total do pedido do cliente. */
  salvarValorTotalPedido(cliente: string, valor: number | null) {
    if (!cliente) throw new Error('Cliente não informado.')
    const v = valor === null || valor === undefined ? null : Number(valor)
    if (v !== null && (!Number.isFinite(v) || v < 0))
      throw new Error('O valor total do pedido deve ser zero ou positivo.')
    this.t.valoresPedido = this.t.valoresPedido.filter((x) => x.cliente !== cliente)
    if (v !== null) this.t.valoresPedido.push({ cliente, valor: v, atualizado_em: agora() })
  }

  // ------------------------------------------------------------ classificação das operações

  /** Classe da operação definida pela equipe; `null` volta para a classificação padrão. */
  salvarRegraOperacao(operacao: string, classe: ClasseOperacao | null) {
    if (!operacao) throw new Error('Operação não informada.')
    const validas: string[] = [
      'venda',
      'entrega_futura',
      'simples_faturamento',
      'outras_saidas',
      'devolucao',
    ]
    if (classe !== null && !validas.includes(classe)) throw new Error(`Classe inválida: ${classe}`)
    const chave = norm(operacao)
    this.t.regrasOperacao = this.t.regrasOperacao.filter((r) => norm(r.operacao) !== chave)
    if (classe) this.t.regrasOperacao.push({ operacao, classe, atualizado_em: agora() })
  }

  // ------------------------------------------------------------ contatos financeiros

  /** Tipo do contato financeiro definido pela equipe; `null` volta para a sugestão do app. */
  salvarContatoFinanceiro(nome: string, tipo: TipoContatoFinanceiro | null) {
    if (!nome) throw new Error('Contato não informado.')
    const validos: string[] = [
      'cliente',
      'banco',
      'transferencia',
      'fornecedor',
      'pessoal',
      'impostos',
      'outro',
      'nao_identificado',
    ]
    if (tipo !== null && !validos.includes(tipo)) throw new Error(`Tipo inválido: ${tipo}`)
    const chave = norm(nome)
    this.t.contatosFinanceiros = this.t.contatosFinanceiros.filter((c) => norm(c.nome) !== chave)
    if (tipo) this.t.contatosFinanceiros.push({ nome, tipo, atualizado_em: agora() })
  }

  // ------------------------------------------------------------ desfazer importação

  /**
   * Tira um arquivo importado da base: refaz a base com os demais arquivos (na ordem em que
   * foram importados, a partir das cópias em entrada/). Clientes, provisões, metas e valores
   * dos pedidos (dados da equipe) são mantidos; Clientes só é ressincronizada.
   */
  async desfazerImportacao(hash: string, pastaEntrada: string) {
    const alvo = this.t.arquivos.find((a) => a.hash === hash)
    if (!alvo) throw new Error('Arquivo não encontrado na base.')
    const restantes = ordenar(
      this.t.arquivos.filter((a) => a.hash !== hash),
      (a) => a.importado_em
    )
    const conteudos = restantes.map((a) => {
      const f = path.join(pastaEntrada, a.arquivo)
      return { a, conteudo: fs.existsSync(f) ? new Uint8Array(fs.readFileSync(f)) : null }
    })
    const faltando = conteudos
      .filter((x) => !x.conteudo || hashConteudo(x.conteudo) !== x.a.hash)
      .map((x) => x.a.arquivo)
    if (faltando.length)
      throw new Error(
        `Para desfazer, a base é refeita a partir de entrada/, e faltam (ou mudaram) estes arquivos: ${faltando.join(', ')}.`
      )

    const nova = new Base()
    for (const { a, conteudo } of conteudos) {
      await nova.importar(
        [
          {
            nome: a.arquivo,
            conteudo: conteudo!,
            tipo: a.tipo,
            periodo: periodoDoDetalhe(a.detalhe),
          },
        ],
        true
      )
      const reg = nova.t.arquivos.find((x) => x.hash === a.hash)
      if (reg) reg.importado_em = a.importado_em
    }
    nova.ligar()
    this.t = {
      ...nova.t,
      clientes: this.t.clientes,
      provisoes: this.t.provisoes,
      metas: this.t.metas,
      valoresPedido: this.t.valoresPedido,
      previsoesObra: this.t.previsoesObra,
      regrasOperacao: this.t.regrasOperacao,
      contatosFinanceiros: this.t.contatosFinanceiros,
    }
    this.sincronizarClientes()
    return {
      removido: alvo.arquivo,
      propostas: this.propostas.length,
      pedidos: new Set(this.pedidos.map((p) => p.pedido)).size,
      notas: this.notas.length,
    }
  }

  // ------------------------------------------------------------ ligações

  ligar() {
    const notas_pedidos = this.ligarNotasPedidos()
    const propostas_pedidos = this.ligarPropostasPedidos()
    return { notas_pedidos, propostas_pedidos }
  }

  private ligarNotasPedidos() {
    const notas = this.notas
    const peds = this.pedidosAgregados().map((p) => ({
      ...p,
      k: chaveNome(p.cliente),
      k2: doisNomes(p.cliente),
    }))
    if (!notas.length || !peds.length) return 0
    const usados = new Set(notas.map((n) => n.pedido).filter(Boolean))
    let n = 0
    for (const nf of notas) {
      if (nf.pedido) continue
      const k = chaveNome(nf.cliente),
        k2 = doisNomes(nf.cliente)
      const limite = nf.data ? addDias(nf.data, 3) : null
      let melhor: (typeof peds)[number] | null = null
      let menor = Infinity
      for (const p of peds) {
        if (!(p.k === k || p.k2 === k2) || usados.has(p.pedido)) continue
        if (!(Math.abs(p.total_pedido - nf.total_nota) < 0.05)) continue
        if (!p.data || !limite || !(p.data <= limite)) continue
        const dist = Math.abs(difDias(p.data, nf.data!))
        if (dist < menor) [melhor, menor] = [p, dist]
      }
      if (!melhor) continue
      nf.pedido = melhor.pedido
      usados.add(melhor.pedido)
      n++
    }
    // completa vendedor/cidade/CNPJ a partir do pedido
    const pi = new Map(peds.map((p) => [p.pedido, p]))
    for (const nf of notas) {
      const p = pi.get(nf.pedido)
      if (p) {
        nf.vendedor = p.vendedor
        nf.cnpj = p.cnpj
        nf.cidade = p.uf ? `${p.cidade}/${p.uf}` : p.cidade
      } else {
        if (!nf.vendedor) nf.vendedor = '(nota sem pedido)'
        if (!nf.cidade) nf.cidade = '(nota sem pedido)'
      }
    }
    return n
  }

  private ligarPropostasPedidos() {
    const props = this.propostas
    const peds = this.pedidosAgregados()
    const nfDoPedido = new Map<string, Nota>()
    for (const nf of this.notas) if (nf.pedido) nfDoPedido.set(nf.pedido, nf) // a última vence
    const usados = new Set(props.flatMap((p) => pedidosDe(p.pedido)))
    let n = 0
    for (const r of props) {
      const original = { historico: r.historico, data: r.data, ult_ocorrencia: r.ult_ocorrencia }
      const baseStatus = statusBling(r.situacao_bling)
      if (baseStatus === C.APROVADO && !r.pedido && peds.length) {
        const ref = r.dt_aprovacao ?? r.data
        const fimJanela = r.data ? addDias(r.data, 90) : null
        let melhor: ItemPedido | null = null
        let menor = Infinity
        for (const p of peds) {
          if (p.cnpj !== r.cnpj || r.cnpj === '' || usados.has(p.pedido)) continue
          if (!p.data || !r.data || !fimJanela || p.data < r.data || p.data > fimJanela) continue
          if (!ref) continue
          const score =
            difDiasAbs(p.data, ref) + (Math.abs(p.total_pedido - r.valor) >= 1 ? 1000 : 0)
          if (score < menor) [melhor, menor] = [p, score]
        }
        if (melhor) {
          r.pedido = melhor.pedido
          usados.add(melhor.pedido)
          const obs =
            Math.abs(melhor.total_pedido - r.valor) < 1 ? '' : ', valor diferente - conferir'
          const hist = { historico: original.historico }
          historico(hist, melhor.data, `entregue (pedido ${melhor.pedido}${obs})`)
          r.historico = hist.historico
          n++
        }
      }
      // status derivado
      const pedido = pedidosDe(r.pedido)[0] ?? ''
      let status: string = baseStatus
      let dataPedido: Data | null = null
      if (baseStatus === C.APROVADO && pedido) {
        // pedido gerado mas sem nota continua Aprovado: só a nota fiscal caracteriza a entrega
        const pp = peds.find((p) => p.pedido === pedido)
        if (pp) dataPedido = pp.data
        r.dt_entrega = null // só a nota fiscal define a data de entrega
        const nf = nfDoPedido.get(pedido)
        if (nf) {
          status = C.FATURADO // entregue e faturado (a data da nota é a data de entrega)
          r.nf = nf.nf
          r.dt_entrega = nf.data
          r.dt_faturamento ??= nf.data
        }
      }
      r.status = status
      // datas que faltam (aprovação sem data no Bling: usa a data do pedido gerado)
      if ([C.APROVADO, C.ENTREGUE, C.FATURADO].includes(status as C.Status) && !r.dt_aprovacao)
        r.dt_aprovacao = dataPedido ?? original.data
      if (status === C.CANCELADO && !r.dt_cancelamento)
        r.dt_cancelamento = original.ult_ocorrencia ?? original.data
    }
    return n
  }
}

export function hashConteudo(conteudo: Uint8Array) {
  return createHash('sha256').update(conteudo).digest('hex').slice(0, 16)
}

/**
 * Salva uma cópia em entrada/. Se já existir outro arquivo com o mesmo nome e conteúdo
 * diferente, usa um nome novo (ex.: 'Notas (2).pdf'). Devolve o nome usado.
 */
export function guardarEmEntrada(pasta: string, nome: string, conteudo: Uint8Array): string {
  fs.mkdirSync(pasta, { recursive: true })
  const ext = path.extname(nome)
  const stem = nome.slice(0, nome.length - ext.length)
  let destino = path.join(pasta, nome)
  for (
    let n = 2;
    fs.existsSync(destino) && !Buffer.from(conteudo).equals(fs.readFileSync(destino));
    n++
  ) {
    destino = path.join(pasta, `${stem} (${n})${ext}`)
  }
  fs.writeFileSync(destino, conteudo)
  return path.basename(destino)
}

const doisNomes = (s: string) =>
  norm(s).replaceAll('.', '').split(' ').filter(Boolean).slice(0, 2).join(' ')

function historico(r: { historico: string }, quando: Data | null, texto: string) {
  const h = `${fmtData(quando)}: ${texto}`
  r.historico = r.historico ? `${r.historico} | ${h}` : h
}

function aplicarStatus(r: Proposta, status: string, quando: Data | null) {
  r.status = status
  if (status === C.APROVADO && !r.dt_aprovacao && quando) r.dt_aprovacao = quando
  if (status === C.CANCELADO && !r.dt_cancelamento && quando) r.dt_cancelamento = quando
}
