// API local do relatório. Roda dentro do dev server do Vite (yarn dev) e, no app
// instalado, dentro do processo main do Electron (electron/main.ts) — o mesmo handler.
//
//   GET  /api/health                versão e pastas de dados
//   GET  /api/base                  cobertura da base, fontes e última importação
//   POST /api/relatorio             relatório do período/comparação/status (ConsultaRelatorio)
//   POST /api/importacao            importa arquivos enviados (base64) e grava cópia em entrada/
//   POST /api/importacao/verificar  { nome, conteudo } -> tipo identificado e nome com que já foi importado
//   POST /api/exportar/ppt|excel    gera o PowerPoint/Excel do relatório em saida/ (ConsultaRelatorio)
//   POST /api/exportar/carteira     carteira em processo (clientes e propostas) em .xlsx
//   POST /api/exportar/tabela       uma tabela do Banco de dados (linhas da tela) em .xlsx
//   POST /api/exportar/base         exporta a base inteira em .xlsx para saida/
//   POST /api/exportar/backup       backup (.zip: base.json + entrada/) para levar a outro computador
//   POST /api/backup/restaurar      { conteudo } troca a base pela do backup (admin)
//   GET  /api/admin                 modo admin ativo?   POST /api/admin/entrar { codigo } · /sair
//   GET  /api/banco                 cobertura dia a dia por fonte e tamanho das tabelas
//   GET  /api/banco/tabela/:nome    conteúdo de uma tabela (propostas, itensPropostas, pedidos, notas, arquivos)
//   GET  /api/banco/clientes        clientes com indicadores e a curva ABC
//   PUT  /api/banco/clientes        grava grupo/segmento/situação/observações
//   GET  /api/banco/operacoes       operações das notas com a classe (faturamento ou fora)
//   GET  /api/banco/contatos-financeiros  contatos dos relatórios financeiros com o tipo
//   PUT  /api/banco/contatos-financeiros  tipo de um contato definido pela equipe
//   PUT  /api/banco/operacoes       classe de uma operação definida pela equipe
//   DELETE /api/banco/arquivos/:hash desfaz a importação de um arquivo (refaz a base sem ele)
//   GET  /api/banco/provisoes/:cliente  provisão do cliente (total R$ por mês)
//   PUT  /api/banco/provisoes/:cliente  troca os 12 meses de um ano da provisão do cliente
//   POST /api/banco/provisoes-lote      meses preenchidos da provisão para vários clientes
//   GET  /api/acompanhamento            posição atual: dados até por fonte, a entregar, carteira, financeiro do mês
//   GET  /api/projecao                  quadro de projeção (mês atual e seguinte, metas, valor total)
//   PUT  /api/projecao/metas            metas de vendas de um mês
//   PUT  /api/projecao/valor-total      valor total do pedido de um cliente
//   GET  /api/saida/:nome           baixa um arquivo de saida/
//   POST /api/saida/:nome/abrir     abre o arquivo no programa padrão (?mostrar=1: mostra na pasta)
import type { Plugin } from 'vite'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'

import type {
  ConsultaRelatorio,
  PedidoClientes,
  PedidoContatoFinanceiro,
  PedidoExportarTabela,
  PedidoImportacao,
  PedidoMetas,
  PedidoProvisaoLote,
  PedidoProvisoes,
  PedidoRegraOperacao,
  PedidoValorTotal,
  TabelaBanco,
} from './api/api-tipos'
import { criarServico } from './api/servico'
import { codigoAdminConfere } from './nucleo/admin'

export const RELATORIO_ACCESS_COOKIE = 'rbc_access'

/** Gravações da equipe: só no modo admin (além de PUT provisões/:cliente e DELETE arquivos). */
const ROTAS_ADMIN = new Set([
  'PUT /api/banco/operacoes',
  'PUT /api/banco/contatos-financeiros',
  'PUT /api/banco/clientes',
  'POST /api/banco/provisoes-lote',
  'PUT /api/projecao/metas',
  'PUT /api/projecao/valor-total',
  'POST /api/exportar/tabela',
  'POST /api/backup/restaurar',
])

export type RelatorioApiOptions = {
  /** Pasta com entrada/ (exports do Bling), dados/ (base) e saida/ (PPT/Excel). */
  dataRoot: string
  /** App instalado: exige o cookie de sessão definido pelo Electron. */
  accessToken?: string
  version?: string
  /** Abre um arquivo (ou mostra na pasta). No Electron: shell; no `yarn dev`: comando do sistema. */
  abrirArquivo?: (caminho: string, mostrarNaPasta: boolean) => void
}

/** Abrir arquivo sem Electron (yarn dev): open (macOS), explorer (Windows), xdg-open (Linux). */
export function abrirComSistema(caminho: string, mostrarNaPasta: boolean) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', mostrarNaPasta ? ['-R', caminho] : [caminho]]
      : process.platform === 'win32'
        ? ['explorer', mostrarNaPasta ? [`/select,${caminho}`] : [caminho]]
        : ['xdg-open', [mostrarNaPasta ? path.dirname(caminho) : caminho]]
  spawn(cmd, args as string[], { detached: true, stdio: 'ignore' }).unref()
}

const MIME_SAIDA: Record<string, string> = {
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

export function dataDirs(dataRoot: string) {
  return {
    entrada: path.join(dataRoot, 'entrada'),
    dados: path.join(dataRoot, 'dados'),
    saida: path.join(dataRoot, 'saida'),
  }
}

export function createRelatorioApi(options: RelatorioApiOptions) {
  const dirs = dataDirs(options.dataRoot)
  for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true })
  const servico = criarServico(dirs)
  // importação e gravações alteram a base: uma de cada vez
  let trabalho: string | null = null
  async function exclusivo<T>(nome: string, fn: () => Promise<T> | T): Promise<T> {
    if (trabalho) throw new HttpError(409, `Aguarde: ${trabalho.toLowerCase()} em andamento.`)
    trabalho = nome
    try {
      return await fn()
    } finally {
      trabalho = null
    }
  }
  const json = async <T>(req: IncomingMessage) =>
    JSON.parse((await readBody(req)).toString('utf-8') || '{}') as T

  // modo admin desta sessão do app (liberado pelo código; volta a travar ao fechar o app)
  let admin = false
  function exigeAdmin(rota: string) {
    const ehAdmin =
      ROTAS_ADMIN.has(rota) ||
      /^PUT \/api\/banco\/provisoes\//.test(rota) ||
      /^DELETE \/api\/banco\/arquivos\//.test(rota)
    if (ehAdmin && !admin) throw new HttpError(403, 'Disponível só no modo admin.')
  }

  async function route(req: IncomingMessage, res: ServerResponse, url: URL) {
    const rota = `${req.method} ${url.pathname}`
    exigeAdmin(rota)
    switch (rota) {
      case 'GET /api/banco/conferencia-cfop':
        return sendJson(res, 200, servico.conferenciaCfop())
      case 'GET /api/exportar/secoes':
        return sendJson(res, 200, servico.secoesExportacao())
      case 'GET /api/admin':
        return sendJson(res, 200, { ativo: admin })
      case 'POST /api/admin/entrar': {
        const { codigo } = await json<{ codigo?: string }>(req)
        if (!codigoAdminConfere(codigo)) throw new HttpError(403, 'Código de admin incorreto.')
        admin = true
        return sendJson(res, 200, { ativo: true })
      }
      case 'POST /api/admin/sair':
        admin = false
        return sendJson(res, 200, { ativo: false })
      case 'POST /api/exportar/backup':
        return sendJson(
          res,
          200,
          await exclusivo('Geração do backup', () => servico.exportarBackup())
        )
      case 'POST /api/backup/restaurar': {
        const { conteudo } = await json<{ conteudo?: string }>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Restauração do backup', () => servico.restaurarBackup(conteudo ?? ''))
        )
      }
      case 'GET /api/health':
        return sendJson(res, 200, {
          ok: true,
          version: options.version ?? 'dev',
          dataRoot: options.dataRoot,
          dirs,
        })
      case 'GET /api/base':
        return sendJson(res, 200, servico.estado())
      case 'POST /api/relatorio':
        return sendJson(res, 200, servico.relatorio(await json<ConsultaRelatorio>(req)))
      case 'POST /api/importacao': {
        const pedido = await json<PedidoImportacao>(req)
        return sendJson(res, 200, await exclusivo('Importação', () => servico.importar(pedido)))
      }
      case 'POST /api/importacao/verificar': {
        const { nome, conteudo } = await json<{ nome: string; conteudo: string }>(req)
        return sendJson(res, 200, await servico.verificarArquivo(nome ?? '', conteudo))
      }
      case 'POST /api/exportar/ppt':
      case 'POST /api/exportar/excel': {
        const consulta = await json<ConsultaRelatorio & { secoes?: string[] }>(req)
        const tipo = url.pathname.endsWith('ppt') ? 'ppt' : 'excel'
        return sendJson(
          res,
          200,
          await exclusivo('Geração do arquivo', () => servico.exportar(tipo, consulta))
        )
      }
      case 'GET /api/banco':
        return sendJson(res, 200, servico.estadoBanco())
      case 'GET /api/banco/clientes':
        return sendJson(res, 200, servico.clientes())
      case 'GET /api/banco/contatos-financeiros':
        return sendJson(res, 200, servico.contatosFinanceiros())
      case 'PUT /api/banco/contatos-financeiros': {
        const pedido = await json<PedidoContatoFinanceiro>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Gravação do contato', () => servico.salvarContatoFinanceiro(pedido))
        )
      }
      case 'GET /api/banco/operacoes':
        return sendJson(res, 200, servico.operacoes())
      case 'PUT /api/banco/operacoes': {
        const pedido = await json<PedidoRegraOperacao>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Gravação da classificação', () => servico.salvarRegraOperacao(pedido))
        )
      }
      case 'PUT /api/banco/clientes': {
        const pedido = await json<PedidoClientes>(req)
        await exclusivo('Gravação dos clientes', () => servico.salvarClientes(pedido))
        return sendJson(res, 200, { ok: true })
      }
      case 'POST /api/banco/provisoes-lote': {
        const pedido = await json<PedidoProvisaoLote>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Gravação da provisão', () => servico.lancarProvisaoEmLote(pedido))
        )
      }
      case 'GET /api/acompanhamento':
        return sendJson(res, 200, servico.posicao())
      case 'GET /api/projecao':
        return sendJson(res, 200, servico.projecao())
      case 'PUT /api/projecao/metas': {
        const pedido = await json<PedidoMetas>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Gravação das metas', () => servico.salvarMetas(pedido))
        )
      }
      case 'PUT /api/projecao/valor-total': {
        const pedido = await json<PedidoValorTotal>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Gravação do valor total', () => servico.salvarValorTotal(pedido))
        )
      }
      case 'POST /api/exportar/carteira': {
        const consulta = await json<ConsultaRelatorio>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Geração do arquivo', () => servico.exportarCarteira(consulta))
        )
      }
      case 'POST /api/exportar/tabela': {
        const pedido = await json<PedidoExportarTabela>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Geração do arquivo', () => servico.exportarTabela(pedido))
        )
      }
      case 'POST /api/exportar/base':
        return sendJson(
          res,
          200,
          await exclusivo('Exportação da base', () => servico.exportarBase())
        )
    }
    const tabela = /^\/api\/banco\/tabela\/([A-Za-z]+)$/.exec(url.pathname)
    if (tabela && req.method === 'GET')
      return sendJson(res, 200, servico.tabelaBanco(tabela[1] as TabelaBanco))
    const prov = /^\/api\/banco\/provisoes\/(.+)$/.exec(url.pathname)
    if (prov) {
      const cliente = decodeURIComponent(prov[1])
      if (req.method === 'GET') return sendJson(res, 200, servico.provisoes(cliente))
      if (req.method === 'PUT') {
        const pedido = await json<PedidoProvisoes>(req)
        return sendJson(
          res,
          200,
          await exclusivo('Gravação da provisão', () => servico.salvarProvisoes(cliente, pedido))
        )
      }
    }
    const arquivo = /^\/api\/banco\/arquivos\/([0-9a-f]+)$/.exec(url.pathname)
    if (arquivo && req.method === 'DELETE')
      return sendJson(
        res,
        200,
        await exclusivo('Desfazer importação', () => servico.desfazerImportacao(arquivo[1]))
      )
    const saida = /^\/api\/saida\/([^/]+)(\/abrir)?$/.exec(url.pathname)
    if (saida) {
      const caminho = servico.arquivoDeSaida(decodeURIComponent(saida[1]))
      if (!caminho) throw new HttpError(404, 'Arquivo não encontrado em saida/')
      if (saida[2] && req.method === 'POST') {
        ;(options.abrirArquivo ?? abrirComSistema)(caminho, url.searchParams.get('mostrar') === '1')
        return sendJson(res, 200, { ok: true })
      }
      if (req.method === 'GET') {
        const nome = path.basename(caminho)
        res.statusCode = 200
        res.setHeader('Content-Type', MIME_SAIDA[path.extname(nome)] ?? 'application/octet-stream')
        res.setHeader(
          'Content-Disposition',
          `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`
        )
        fs.createReadStream(caminho).pipe(res)
        return
      }
    }
    throw new HttpError(404, 'Rota não encontrada')
  }

  function authorized(req: IncomingMessage) {
    if (!options.accessToken) return true
    const cookies = Object.fromEntries(
      (req.headers.cookie ?? '').split(';').map((part) => {
        const [key, ...value] = part.trim().split('=')
        return [key, value.join('=')]
      })
    )
    return cookies[RELATORIO_ACCESS_COOKIE] === options.accessToken
  }

  /** Atende /api; devolve false para o resto (estáticos do app). */
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/')) return false
    if (!authorized(req)) {
      sendJson(res, 403, { message: 'Acesso negado' })
      return true
    }
    try {
      await route(req, res, url)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      if (status === 500) console.error('[relatorio-api]', error)
      sendJson(res, status, { message: error instanceof Error ? error.message : String(error) })
    }
    return true
  }

  return {
    handle,
    /** Trabalho em andamento que não deve ser interrompido ao fechar (null = nenhum). */
    busy: (): string | null => trabalho,
    /** Teste sem interação (RELATORIO_SMOKE_IMPORT): importa os arquivos de entrada/ de uma vez. */
    importarPasta: () =>
      exclusivo('Importação', async () => {
        const r = await servico.base.importarPasta(dirs.entrada)
        servico.base.salvar()
        return r
      }),
    shutdown: () => {},
  }
}

/** Plugin do Vite: a mesma API no `yarn dev`, com os dados na raiz do projeto. */
export function relatorioApi({ dataRoot }: { dataRoot: string }): Plugin {
  return {
    name: 'relatorio-api',
    configureServer(server) {
      const api = createRelatorioApi({ dataRoot })
      server.middlewares.use(async (req, res, next) => {
        if (!(await api.handle(req, res))) next()
      })
      server.httpServer?.on('close', api.shutdown)
    },
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}
