/**
 * Contrato da API local (server/relatorio-api.ts) — só tipos, importados também pela
 * interface (`@server/api/api-tipos`).
 */
import type { Filtro, FormatoKpi, Tabela } from '../motor/relatorio'
import type { ModoComparacao, TipoPeriodo } from '../nucleo/periodo'
import type { ResumoImportacao, TipoArquivo } from '../nucleo/tipos'

export type { Celula, Dimensao, Filtro, FormatoKpi, Tabela } from '../motor/relatorio'
export type { ModoComparacao, TipoPeriodo } from '../nucleo/periodo'
export type { ResumoImportacao, TipoArquivo } from '../nucleo/tipos'

/** Dia 'AAAA-MM-DD'. */
export type DiaIso = string

export type FonteDados = {
  nome: string
  quantidade: number
  inicio: DiaIso | null
  fim: DiaIso | null
}

/** GET /api/base */
export type EstadoBase = {
  vazia: boolean
  /** Período em que todas as fontes têm dados (o relatório "até agora" termina no fim). */
  cobertura: [DiaIso | null, DiaIso | null]
  /** Maior data entre as fontes (quando uma fonte vai além das outras). */
  fimMaximo: DiaIso | null
  fontes: FonteDados[]
  ultimaImportacao: string | null
  /** Data mais recente de notas/pedidos. */
  dataMaisRecente: DiaIso
  /**
   * Âncora do período ao abrir e após importar: o último dia que todas as fontes cobrem
   * (o painel Python usava a data mais recente, e a semana abria vazia quando os pedidos
   * iam além das notas).
   */
  ancoraPadrao: DiaIso
  /** Operações das notas sem classe (fora do faturamento até a equipe classificar). */
  operacoesSemClasse: string[]
}

/** POST /api/relatorio */
export type ConsultaRelatorio = {
  tipo: TipoPeriodo
  ancora: DiaIso
  de?: DiaIso | null
  ate?: DiaIso | null
  modo: ModoComparacao
  cmpDe?: DiaIso | null
  cmpAte?: DiaIso | null
  filtro: Filtro
}

export type PeriodoJson = {
  tipo: TipoPeriodo
  inicio: DiaIso
  fim: DiaIso
  parcial: boolean
  rotulo: string
  curto: string
}

export type KpiJson = {
  nome: string
  atual: number
  anterior: number | null
  formato: FormatoKpi
  inverso: boolean
  delta: number | null
  variacao: number | null
  melhorou: boolean | null
}

/** Para onde as setas ‹ › levam (mesmo tipo de período). */
export type Navegacao = { ancora: DiaIso; de: DiaIso | null; ate: DiaIso | null }

export type RespostaRelatorio = {
  a: PeriodoJson
  b: PeriodoJson | null
  modo: ModoComparacao
  filtro: Filtro
  nomeA: string
  nomeB: string
  compara: boolean
  coberturaB: 'total' | 'parcial' | 'nenhuma'
  cobertura: [DiaIso | null, DiaIso | null]
  navegacao: { anterior: Navegacao; proximo: Navegacao }
  grupos: { titulo: string; kpis: KpiJson[] }[]
  /** Curva acumulada por série (Todos: Faturado, Entregue e Aprovado; foco: o status). */
  acumulado: Record<string, Tabela>
  evolucao: Tabela
  vendedores: Tabela
  clientes: Tabela
  produtos: Tabela
  pedidos: { tabela: Tabela; explicacao: string }
  detalhamento: { titulo: string; tabela: Tabela; nota?: string }[]
  /** Pedidos em aberto (contratos) e quanto já foi entregue, na posição do fim do período A. */
  acompanhamento: import('../features/pedidos/acompanhamento').ResultadoAcompanhamento
  /** Recebimentos e pagamentos dos meses do período (null: nenhum relatório financeiro importado). */
  financeiro: import('../features/financeiro/relatorio-financeiro').ResultadoFinanceiro | null
  /** Provisão x realizado (faturamento) dos clientes no período A. */
  provisao: import('../features/provisao/provisao').ResultadoProvisao
}

/** POST /api/importacao */
export type ArquivoParaImportar = {
  nome: string
  tipo?: TipoArquivo
  conteudo: string /* base64 */
  /** Notas por produto/CFOP: período do relatório em meses ('AAAA-MM'). */
  periodo?: { de: string; ate: string }
}
export type PedidoImportacao = { arquivos: ArquivoParaImportar[] }

/** POST /api/importacao/verificar: tipo pelo conteúdo (null = não reconhecido) e importação anterior. */
export type RespostaVerificacao = { tipo: TipoArquivo | null; importadoComo: string | null }

export type RespostaImportacao = ResumoImportacao

/** POST /api/exportar/{ppt|excel|base}: arquivo gravado em saida/ */
export type ArquivoGerado = { nome: string; caminho: string }

// ---------------------------------------------------------------- banco de dados

export type TabelaBanco =
  | 'propostas'
  | 'itensPropostas'
  | 'pedidos'
  | 'notas'
  | 'financeiro'
  | 'financeiroDetalhe'
  | 'produtosCfop'
  | 'arquivos'

/** GET /api/banco: cobertura de cada fonte, dia a dia (dias com registros e quantos). */
export type EstadoBanco = {
  cobertura: [DiaIso | null, DiaIso | null]
  fontes: {
    tabela: 'propostas' | 'pedidos' | 'notas'
    nome: string
    quantidade: number
    inicio: DiaIso | null
    fim: DiaIso | null
    dias: [DiaIso, number][]
  }[]
  /** Meses com relatório financeiro (fonte mensal: não entra no período comum do relatório). */
  financeiro: { mes: string; recebimentos: boolean; pagamentos: boolean; contas: boolean }[]
  tabelas: { tabela: TabelaBanco | 'clientes'; nome: string; linhas: number }[]
}

export type ColunaBanco = { chave: string; titulo: string }
/** GET /api/banco/tabela/:nome */
/** POST /api/exportar/tabela: uma tabela do Banco de dados (as linhas da tela) em .xlsx. */
export type PedidoExportarTabela = {
  /** Nome do arquivo e da aba (ex.: 'Propostas'). */
  nome: string
  colunas: ColunaBanco[]
  linhas: Record<string, string | number | null>[]
}

export type ConteudoTabela = {
  colunas: ColunaBanco[]
  linhas: Record<string, string | number | null>[]
}

export type {
  ClienteIndicadores,
  ClasseAbc,
  ResumoAbc,
  Tendencia,
} from '../features/clientes/clientes'
/** GET /api/banco/clientes */
export type RespostaClientes = {
  clientes: import('../features/clientes/clientes').ClienteIndicadores[]
  resumo: import('../features/clientes/clientes').ResumoAbc
}
/** PUT /api/banco/clientes */
export type EdicaoClienteApi = Partial<{
  grupo: string
  segmento: string
  situacao: '' | 'ativo' | 'inativo'
  observacoes: string
}>
export type PedidoClientes = { edicoes: Record<string, EdicaoClienteApi> }
/** DELETE /api/banco/arquivos/:hash */
export type RespostaDesfazer = {
  removido: string
  propostas: number
  pedidos: number
  notas: number
}

/** Provisão do cliente (total R$ por mês). GET/PUT /api/banco/provisoes/:cliente */
export type { Provisao } from '../nucleo/tipos'
export type { ResultadoProvisao } from '../features/provisao/provisao'
/** Mês 'AAAA-MM' e o total previsto; valor null = sem provisão no mês. */
export type LancamentoProvisao = { mes: string; valor: number | null }
/** PUT: troca os 12 meses do `ano` do cliente pelos enviados. */
export type PedidoProvisoes = { ano: number; meses: LancamentoProvisao[] }
/** POST /api/banco/provisoes-lote: grava os meses preenchidos para vários clientes. */
export type PedidoProvisaoLote = { clientes: string[]; meses: LancamentoProvisao[] }

/** Quadro de projeção de vendas. GET /api/projecao */
export type { LinhaProjecao, MetaDoMes, ResultadoProjecao } from '../features/provisao/projecao'
/** PUT /api/projecao/metas: as três metas do mês (todas null = apaga o mês). */
export type PedidoMetas = {
  mes: string
  vender_mais: number | null
  meta_mensal: number | null
  parar_vender: number | null
}
/** PUT /api/projecao/valor-total: valor total do pedido do cliente (null = apaga). */
export type PedidoValorTotal = { cliente: string; valor: number | null }

/** Acompanhamento de pedidos (aba Acompanhamento). */
export type {
  Baixa,
  ItemAcompanhado,
  PedidoAcompanhado,
  ResultadoAcompanhamento,
  Situacao,
} from '../features/pedidos/acompanhamento'

/** GET /api/acompanhamento/pedidos?de&ate: pedidos a entregar ativos no período. */
export type ResultadoAEntregar =
  import('../features/pedidos/acompanhamento').ResultadoAcompanhamento & {
    de: DiaIso
    ate: DiaIso
  }

/** Obras (contratos de entrega futura). GET /api/obras?de&ate · PUT /api/obras/previsao */
export type { Obra, ResultadoObras, SituacaoObra } from '../features/pedidos/obras'
/** PUT /api/obras/previsao: previsão de término ou início da obra (null = apaga). */
export type PedidoPrevisaoObra = {
  chave: string
  cliente: string
  data: string | null
  /** Qual data: previsão de término (padrão) ou início da obra. */
  campo?: 'previsao' | 'inicio'
}

/** Classificação das operações das notas. GET/PUT /api/banco/operacoes */
export type { ClasseOperacao, ResumoOperacao } from '../features/faturamento/classificacao'
/** PUT /api/banco/operacoes: classe definida pela equipe (null = volta para a padrão). */
export type PedidoRegraOperacao = {
  operacao: string
  classe: import('../features/faturamento/classificacao').ClasseOperacao | null
}

/** Financeiro (recebimentos e pagamentos). */
export type {
  ResultadoFinanceiro,
  TotaisFinanceiro,
} from '../features/financeiro/relatorio-financeiro'
/** Contatos dos relatórios financeiros. GET/PUT /api/banco/contatos-financeiros */
export type { ResumoContato } from '../features/financeiro/contatos'
export type { TipoContatoFinanceiro } from '../nucleo/tipos'
export type PedidoContatoFinanceiro = {
  nome: string
  tipo: import('../nucleo/tipos').TipoContatoFinanceiro | null
}

/** Tela Acompanhamento (posição atual). GET /api/acompanhamento */
export type { FontePosicao, ResultadoPosicao } from '../motor/posicao'

/** Montador da exportação. GET /api/exportar/secoes */
export type { SecaoExportacao } from '../exportacao/secoes'
export type MontadorExportacao = {
  secoes: import('../exportacao/secoes').SecaoExportacao[]
  modelos: { id: string; titulo: string; secoes: string[] }[]
}
