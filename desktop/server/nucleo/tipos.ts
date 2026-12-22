/** Registros da base. Datas em texto (ver datas.ts). */
import type { Data, DataHora, Dia } from './datas'

export type Proposta = {
  proposta: string
  data: Dia | null
  cliente: string
  cnpj: string
  cidade: string
  uf: string
  vendedor: string
  valor: number
  situacao_bling: string
  status: string
  dt_aprovacao: Data | null
  dt_cancelamento: Data | null
  pedido: string
  dt_entrega: Data | null
  nf: string
  dt_faturamento: Data | null
  ult_ocorrencia: Data | null
  primeira_importacao: Data | null
  ultima_atualizacao: Data | null
  historico: string
}

/** Uma linha por item de pedido (os dados do pedido se repetem em cada item). */
export type ItemPedido = {
  pedido: string
  data: Dia | null
  cliente: string
  cnpj: string
  cidade: string
  uf: string
  produto: string
  sku: string
  un: string
  qtd: number
  vlr_unit: number
  vlr_item: number
  total_pedido: number
  frete: number
  desconto: number
  vendedor: string
  pagamento: string
  arquivo: string
}

export type Nota = {
  nf: string
  data: Dia | null
  cliente: string
  uf: string
  operacao: string
  vlr_produtos: number
  frete: number
  desconto: number
  seguro: number
  outras: number
  total_faturado: number
  total_nota: number
  pedido: string
  vendedor: string
  cidade: string
  cnpj: string
  arquivo: string
}

export type ItemProposta = {
  proposta: string
  produto: string
  codigo: string
  un: string
  qtd: number
  vlr_unit: number
  vlr_total: number
}

export type ArquivoImportado = {
  arquivo: string
  tipo: TipoArquivo
  importado_em: DataHora
  linhas: number
  hash: string
  /** Relatório financeiro: o que o arquivo traz (ex.: "Recebimentos 11/2026 por contato"). */
  detalhe?: string
}

export type TipoArquivo =
  | 'vendas'
  | 'orcamentos'
  | 'notas'
  | 'contatos'
  | 'financeiro'
  | 'financeiroDetalhe'
  | 'produtosCfop'

/** Proposta lida do CSV de orçamentos (antes de entrar na base). */
export type PropostaLida = Pick<
  Proposta,
  | 'proposta'
  | 'data'
  | 'cliente'
  | 'cnpj'
  | 'cidade'
  | 'uf'
  | 'vendedor'
  | 'valor'
  | 'situacao_bling'
  | 'ult_ocorrencia'
> & { snapshot: Data }

export type ResumoImportacao = {
  importados: string[]
  ignorados: string[]
  erros: string[]
  mudancas: number
  novas_propostas: number
  ligacoes?: { notas_pedidos: number; propostas_pedidos: number }
  /** Conferências que não impedem a importação (ex.: mês do PDF diferente do nome do arquivo). */
  avisos: string[]
}

/**
 * Cliente (tabela Clientes). Chave = CNPJ/CPF ou, sem documento, 'nome:' + nome normalizado.
 * Cadastro vem dos dados (propostas/pedidos/notas) e do CSV de Contatos do Bling; grupo,
 * segmento, situação e observações são da equipe (nunca sobrescritos pela importação).
 */
export type Cliente = {
  chave: string
  cnpj: string
  nome: string
  fantasia: string
  tipo_pessoa: string
  cidade: string
  uf: string
  endereco: string
  bairro: string
  cep: string
  telefone: string
  email: string
  codigo_bling: string
  /** 'dados' (só apareceu nas vendas) ou 'bling' (veio do CSV de contatos) */
  origem: 'dados' | 'bling'
  grupo: string
  segmento: string
  situacao: '' | 'ativo' | 'inativo'
  observacoes: string
  atualizado_em: DataHora | null
}

/**
 * Provisão do cliente: o total (R$) que se espera faturar para ele num mês. No relatório, o
 * total é dividido igualmente pelos dias úteis do mês (períodos parciais levam a parte deles).
 */
export type Provisao = {
  id: string
  cliente: string // chave do cliente (CNPJ/CPF ou nome:...)
  mes: string // 'AAAA-MM'
  valor: number
  atualizado_em: DataHora
}

/**
 * Metas de vendas do mês (R$): referências do quadro de projeção. Mês sem metas usa as do último
 * mês lançado antes dele.
 */
export type MetaVendas = {
  mes: string // 'AAAA-MM'
  vender_mais: number | null
  meta_mensal: number | null
  parar_vender: number | null
  atualizado_em: DataHora
}

/** Valor total do pedido (contrato) do cliente, digitado pela equipe para o quadro de projeção. */
/** Previsão de término de uma obra (contrato de entrega futura), definida pela equipe. */
/** Datas da obra definidas pela equipe (cada uma opcional; sem nenhuma, o registro sai). */
export type PrevisaoObra = {
  /** Chave do cliente (nome normalizado). */
  chave: string
  cliente: string
  /** Previsão de término 'AAAA-MM-DD'. */
  data?: string
  /** Início da obra 'AAAA-MM-DD' (no lugar do 1º simples faturamento). */
  inicio?: string
}

export type ValorTotalPedido = {
  cliente: string // chave do cliente
  valor: number
  atualizado_em: DataHora
}

/** Contato lido do CSV de Contatos do Bling. */
export type ContatoLido = Pick<
  Cliente,
  | 'cnpj'
  | 'nome'
  | 'fantasia'
  | 'tipo_pessoa'
  | 'cidade'
  | 'uf'
  | 'endereco'
  | 'bairro'
  | 'cep'
  | 'telefone'
  | 'email'
  | 'codigo_bling'
>

/** Classe de uma natureza de operação das notas (ver features/faturamento/classificacao.ts). */
export type ClasseOperacao =
  | 'venda'
  | 'entrega_futura'
  | 'simples_faturamento'
  | 'outras_saidas'
  | 'devolucao'

/** Regra da equipe: troca a classe padrão de uma operação. */
export type RegraOperacao = { operacao: string; classe: ClasseOperacao; atualizado_em: string }

/**
 * Uma linha dos relatórios de Recebimentos/Pagamentos do Bling: o total do mês por contato
 * (cliente ou fornecedor) ou por conta financeira. O PDF não traz data dentro do mês,
 * categoria nem documento.
 */
export type LancamentoFinanceiro = {
  /** 'AAAA-MM' (do cabeçalho "Mês MM/AAAA" do PDF, não do nome do arquivo). */
  mes: string
  tipo: 'recebimento' | 'pagamento'
  agrupamento: 'contato' | 'conta'
  nome: string
  valor: number
  /** hash do arquivo de origem */
  arquivo: string
}

/**
 * Lançamento do relatório financeiro detalhado do Bling (uma linha por recebimento/pagamento).
 * No mês e tipo com o detalhado, os totais por contato e por conta (LancamentoFinanceiro) saem
 * destas linhas e substituem os relatórios mensais resumidos.
 */
export type LancamentoDetalhado = {
  /** 'AAAA-MM' do cabeçalho do relatório. */
  mes: string
  tipo: 'recebimento' | 'pagamento'
  /** Data do pagamento/recebimento 'AAAA-MM-DD'. */
  data: string
  vencimento: string | null
  contato: string
  categoria: string
  conta: string
  documento: string
  origem: string
  /** Número da nota da origem ("NF 000281" -> "281"), sem zeros à esquerda. */
  nf: string | null
  valor: number
  /** hash do arquivo de origem */
  arquivo: string
}

/** Tipo de um contato dos relatórios financeiros (sugerido pelo app, corrigido pela equipe). */
export type TipoContatoFinanceiro =
  | 'cliente'
  | 'banco'
  | 'transferencia'
  | 'fornecedor'
  | 'pessoal'
  | 'impostos'
  | 'outro'
  | 'nao_identificado'

/** Tipo de um contato definido pela equipe (sobre a sugestão do app). */
export type ContatoFinanceiro = { nome: string; tipo: TipoContatoFinanceiro; atualizado_em: string }

/**
 * Notas por produto e CFOP de um período (relatório .xls do Bling, sem datas: o período, em
 * meses, é informado na importação). Reimportar o mesmo período substitui.
 */
export type ProdutoCfop = {
  /** Primeiro e último mês ('AAAA-MM') do relatório. */
  de: string
  ate: string
  produto: string
  codigo: string
  cfop: string
  ncm: string
  qtd: number
  valor: number
  frete: number
  icms: number
  ipi: number
  pis: number
  cofins: number
  st: number
  arquivo: string
}
