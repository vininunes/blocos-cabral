/**
 * PowerPoint do relatório com a identidade da Blocos Cabral.
 * Gráficos nativos do PowerPoint (editáveis); valores em R$ aparecem em milhares nos gráficos.
 * Coordenadas em pontos (slide 960 x 540, 16:9), convertidas para polegadas no pptxgenjs.
 */
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import PptxGenJS from 'pptxgenjs'
import path from 'node:path'

import { indicadoresClientes } from '../features/clientes/clientes'
import { calcularFinanceiro, rotuloMes } from '../features/financeiro/relatorio-financeiro'
import { calcularAcompanhamento } from '../features/pedidos/acompanhamento'
import type { LinhaProjecao, ResultadoProjecao } from '../features/provisao/projecao'
import { calcularProvisao } from '../features/provisao/provisao'
import { TODOS, type Celula, type KPI, type Relatorio, type Tabela } from '../motor/relatorio'
import * as C from '../nucleo/config'
import { LOGO_PNG_BASE64, LOGO_PROPORCAO } from '../nucleo/logo'
import {
  chaveNome,
  fmtData,
  fmtMoeda,
  fmtMoedaCurta,
  fmtNum,
  fmtPct,
  fmtQtd,
  fmtSinal,
  norm,
} from '../nucleo/utils'
import { CORES_PROJECAO, METAS_PROJECAO, temProjecao } from './planilha'
import { incluidas } from './secoes'

const SW = 960
const SH = 540
const M = 40
const CINZA_TXT = '787878'
const pol = (pt: number) => pt / 72
const DATA = /^\d{4}-\d{2}-\d{2}$/
const MESTRE = 'CABRAL'
/** Cor da letra da classe ABC (A verde, B azul, C cinza), como no app. */
const COR_ABC: Record<string, string> = { A: C.VERDE, B: C.AZUL, C: '8A8F99' }

type Slide = PptxGenJS.Slide
/** Dados de cada gráfico, na ordem em que entram no deck (chart1.xml, chart2.xml...). */
type DadosGrafico = { categorias: string[]; series: { nome: string; valores: (number | null)[] }[] }
type Alin = 'left' | 'right' | 'center'
/** t texto · r já formatado (à direita) · m moeda · dm diferença em R$ · i quantidade · p % · v variação · d data */
type Fmt = 't' | 'r' | 'm' | 'dm' | 'i' | 'p' | 'v' | 'd'

// ---------------------------------------------------------------- formatação

function fmtKpi(v: number | null, formato: string) {
  if (v === null) return '-'
  if (formato === 'moeda') return fmtMoeda(v)
  if (formato === 'pct') return fmtPct(v)
  if (formato === 'dias') return fmtNum(v, 1)
  return fmtNum(v)
}

/** Diferença absoluta com sinal (+R$ 50.615,45; +3; +2,5 p.p.). */
function fmtDelta(d: number | null, formato: string, curto = false) {
  if (d === null || Number.isNaN(d)) return ''
  if (formato === 'pct') return fmtSinal(d * 100, (x) => fmtNum(x, 1)) + ' p.p.'
  if (formato === 'moeda') return fmtSinal(d, curto ? fmtMoedaCurta : (x) => fmtMoeda(x))
  return fmtSinal(d, (x) => fmtNum(x, formato === 'dias' ? 1 : 0))
}

function fmtVar(k: KPI) {
  const v = k.variacao
  if (v === null) return ''
  return k.formato === 'pct' ? `${v > 0 ? '+' : ''}${fmtNum(v * 100, 1)} p.p.` : fmtPct(v, 1, true)
}

function formatar(v: Celula, f: Fmt): string {
  if (v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))) return ''
  if (typeof v === 'string' && f !== 't') return f === 'd' && DATA.test(v) ? fmtData(v) : v // já formatado
  if (typeof v === 'number') {
    if (f === 'dm') return fmtSinal(v, (x) => fmtMoeda(x))
    if (f === 'm') return fmtMoeda(v)
    if (f === 'i') return fmtQtd(v)
    if (f === 'p') return fmtPct(v)
    if (f === 'v') return fmtPct(v, 1, true)
  }
  const s = String(v)
  return s.length <= 60 ? s : s.slice(0, 57) + '...'
}

/** Largura aproximada (em em) de um caractere no Arial: maiúsculas são mais largas. */
const emArial = (ch: string) =>
  ch === ' ' ? 0.28 : /[.,:;'|!il1]/.test(ch) ? 0.3 : /[A-ZÀ-ÝMW@%&]/.test(ch) ? 0.7 : 0.56

/** Corta o texto (com …) para caber numa linha da coluna de `largura` pt, na fonte `tam`. */
function caber(txt: string, largura: number, tam: number) {
  const max = (largura - 12) / tam // margens da célula (5 + 5) e folga
  let usado = 0
  for (let i = 0; i < txt.length; i++) {
    usado += emArial(txt[i])
    if (usado > max) return txt.slice(0, Math.max(1, i - 1)).trimEnd() + '…'
  }
  return txt
}

// ---------------------------------------------------------------- tabelas {colunas, linhas}

const col = (t: Tabela, nome: string) => t.linhas.map((l) => l[t.colunas.indexOf(nome)])
const num = (t: Tabela, nome: string) => col(t, nome).map((v) => Number(v ?? 0))

function selecionar(t: Tabela, colunas: string[]): Tabela {
  const js = colunas.map((c) => t.colunas.indexOf(c))
  return { colunas, linhas: t.linhas.map((l) => js.map((j) => (j >= 0 ? l[j] : null))) }
}

const sem = (t: Tabela, fora: readonly string[]) =>
  selecionar(
    t,
    t.colunas.filter((c) => !fora.includes(c))
  )

// ---------------------------------------------------------------- deck

class Deck {
  readonly pptx = new PptxGenJS()
  readonly graficos: DadosGrafico[] = []
  private readonly rotulo: string
  private _abc: Map<string, string> | null = null

  /** Classe ABC (curva da base inteira, por grupo econômico) pelo nome do cliente. */
  abc(nome: Celula): string {
    if (!this._abc) {
      this._abc = new Map()
      for (const c of indicadoresClientes(this.rel.base).clientes)
        if (!this._abc.has(chaveNome(c.nome))) this._abc.set(chaveNome(c.nome), c.abc)
    }
    return this._abc.get(chaveNome(nome)) ?? '-'
  }

  /** Coluna ABC logo depois de Cliente, com a letra na cor da classe (como no app). */
  comAbc(t: Tabela): { tabela: Tabela; cores: Record<string, string> } {
    const j = t.colunas.indexOf('Cliente')
    const cores: Record<string, string> = {}
    const linhas = t.linhas.map((l, i) => {
      const classe = this.abc(l[j])
      if (COR_ABC[classe]) cores[`${i}|ABC`] = COR_ABC[classe]
      return [...l.slice(0, j + 1), classe, ...l.slice(j + 1)]
    })
    return {
      tabela: { colunas: [...t.colunas.slice(0, j + 1), 'ABC', ...t.colunas.slice(j + 1)], linhas },
      cores,
    }
  }

  constructor(
    readonly rel: Relatorio,
    private readonly proj: ResultadoProjecao | null = null,
    /** Seções escolhidas no montador (null = todas). */
    private readonly secoes: Set<string> | null = null
  ) {
    this.pptx.layout = 'LAYOUT_WIDE' // 13,333 x 7,5 pol = 960 x 540 pt
    this.pptx.author = 'Blocos Cabral'
    this.pptx.title = 'Relatório de Vendas'
    this.rotulo = rel.p.rotulo + (rel.filtro === TODOS ? '' : `  ·  ${rel.filtro}`)
    // barra do topo, rodapé, logo e número no slide mestre: o logo entra uma vez só no arquivo
    const txt = (
      text: string,
      l: number,
      t: number,
      w: number,
      h: number,
      alin: Alin = 'left'
    ) => ({
      text: {
        text,
        options: {
          x: pol(l),
          y: pol(t),
          w: pol(w),
          h: pol(h),
          fontFace: 'Arial',
          fontSize: 9,
          color: '828282',
          align: alin,
          valign: 'top' as const,
          margin: 0,
        },
      },
    })
    this.pptx.defineSlideMaster({
      title: MESTRE,
      background: { color: 'FFFFFF' },
      objects: [
        {
          rect: {
            x: 0,
            y: 0,
            w: pol(SW),
            h: pol(8),
            fill: { color: C.AZUL },
            line: { color: C.AZUL, width: 0 },
          },
        },
        {
          line: {
            x: pol(M),
            y: pol(SH - 36),
            w: pol(SW - 2 * M),
            h: 0,
            line: { color: C.CINZA, width: 0.75 },
          },
        },
        txt(`Blocos Cabral · Relatório de Vendas · ${this.rotulo}`, M, SH - 30, 600, 16),
        {
          image: {
            data: `image/png;base64,${LOGO_PNG_BASE64}`,
            x: pol(SW - M - 160),
            y: pol(SH - 31),
            h: pol(20),
            w: pol(20 * LOGO_PROPORCAO),
          },
        },
      ],
      slideNumber: {
        x: pol(SW - M - 30),
        y: pol(SH - 30),
        w: pol(30),
        h: pol(16),
        fontFace: 'Arial',
        fontSize: 9,
        color: '828282',
        align: 'right',
        margin: 0,
      },
    })
  }

  // ------------------------------------------------------------ primitivas

  texto(
    s: Slide,
    txt: string,
    l: number,
    t: number,
    w: number,
    h: number,
    tam = 12,
    negrito = false,
    cor = C.GRAFITE,
    alin: Alin = 'left',
    quebra = true
  ) {
    s.addText(String(txt), {
      x: pol(l),
      y: pol(t),
      w: pol(w),
      h: pol(h),
      fontFace: 'Arial',
      fontSize: tam,
      bold: negrito,
      color: cor,
      align: alin,
      valign: 'top',
      margin: 0,
      wrap: quebra,
      fit: 'none',
    })
  }

  retangulo(s: Slide, l: number, t: number, w: number, h: number, cor: string) {
    s.addShape(this.pptx.ShapeType.rect, {
      x: pol(l),
      y: pol(t),
      w: pol(w),
      h: pol(h),
      fill: { color: cor },
      line: { color: cor, width: 0 },
    })
  }

  logo(s: Slide, l: number, t: number, altura: number) {
    s.addImage({
      data: `image/png;base64,${LOGO_PNG_BASE64}`,
      x: pol(l),
      y: pol(t),
      h: pol(altura),
      w: pol(altura * LOGO_PROPORCAO),
    })
  }

  slide(titulo: string, subtitulo = '') {
    const s = this.pptx.addSlide({ masterName: MESTRE })
    const tam = titulo.length <= 40 ? 24 : titulo.length <= 48 ? 20 : 17 // título sempre em uma linha
    this.texto(s, titulo, M, 24 + (24 - tam) / 2, 620, 36, tam, true, C.AZUL, 'left', false)
    this.texto(s, this.rotulo, SW - M - 320, 32, 320, 20, 12, false, CINZA_TXT, 'right')
    if (subtitulo) this.texto(s, subtitulo, M, 66, SW - 2 * M, 20, 13)
    return s
  }

  /** coresCelulas: {'linha|coluna': cor} para colorir o texto de células (linha 0 = 1º registro). */
  tabela(
    s: Slide,
    t: Tabela,
    fmts: Record<string, Fmt>,
    larguras: number[],
    {
      l = M,
      top = 84,
      maxLinhas = 12,
      tam,
      coresCelulas,
    }: {
      l?: number
      top?: number
      maxLinhas?: number
      tam?: number
      coresCelulas?: Record<string, string>
    } = {}
  ) {
    const df = this.rel.renomear({ colunas: t.colunas, linhas: t.linhas.slice(0, maxLinhas) })
    const fmtsR = Object.fromEntries(
      Object.entries(fmts).map(([c, f]) => [
        this.rel.renomear({ colunas: [c], linhas: [] }).colunas[0],
        f,
      ])
    )
    if (!df.linhas.length) {
      this.texto(
        s,
        'Sem registros no período.',
        M,
        220,
        SW - 2 * M,
        30,
        16,
        false,
        CINZA_TXT,
        'center'
      )
      return
    }
    const nl = df.linhas.length + 1
    const fonte = tam ?? (nl > 11 ? 10 : 11)
    const linhas: PptxGenJS.TableRow[] = []
    for (let i = 0; i < nl; i++) {
      linhas.push(
        df.colunas.map((c, j) => {
          const f = fmtsR[c] ?? 't'
          const bruto = i === 0 ? c : formatar(df.linhas[i - 1][j], f)
          // texto cortado na largura da coluna: cada registro em uma linha (a tabela não estoura o slide)
          const txt = i > 0 && f === 't' ? caber(bruto, larguras[j], fonte) : bruto
          let cor = i === 0 ? 'FFFFFF' : C.GRAFITE
          if (i > 0 && (f === 'v' || f === 'dm') && txt && txt !== '0,0%' && txt !== 'R$ 0,00')
            cor = txt.startsWith('-') ? C.VERMELHO : C.VERDE
          const original = t.colunas[j]
          if (i > 0 && coresCelulas?.[`${i - 1}|${original}`])
            cor = coresCelulas[`${i - 1}|${original}`]
          return {
            text: txt,
            options: {
              fill: { color: i === 0 ? C.AZUL : i % 2 === 0 ? C.CINZA_CLARO : 'FFFFFF' },
              color: cor,
              bold: i === 0,
              fontFace: 'Arial',
              fontSize: fonte,
              valign: 'middle' as const,
              align: (f === 't' ? 'left' : 'right') as Alin,
              margin: [2, 5, 2, 5] as [number, number, number, number],
            },
          }
        })
      )
    }
    s.addTable(linhas, {
      x: pol(l),
      y: pol(top),
      w: pol(larguras.reduce((a, b) => a + b, 0)),
      colW: larguras.map(pol),
      rowH: pol(20),
      border: { type: 'none' },
      autoPage: false,
    })
  }

  grafico(
    s: Slide,
    categorias: string[],
    series: Record<string, number[]>,
    l: number,
    t: number,
    w: number,
    h: number,
    {
      tipo = 'col',
      cores,
      mil = true,
      legenda = false,
      coresPontos,
    }: {
      tipo?: 'col' | 'bar'
      cores?: string[]
      mil?: boolean
      legenda?: boolean
      coresPontos?: string[]
    } = {}
  ) {
    const dados = Object.entries(series).map(([name, vals]) => ({
      name,
      labels: categorias.map(String),
      values: vals.map((v) => (mil ? Math.round((v / 1000) * 10) / 10 : v)),
    }))
    this.graficos.push({
      categorias: categorias.map(String),
      series: dados.map((d) => ({ nome: d.name, valores: d.values })),
    })
    const todos = dados.flatMap((d) => d.values)
    const maior = Math.max(0, ...Object.values(series).flat())
    const pequeno = categorias.length > 12
    s.addChart(this.pptx.ChartType.bar, dados, {
      x: pol(l),
      y: pol(t),
      w: pol(w),
      h: pol(h),
      barDir: tipo,
      barGrouping: 'clustered',
      barGapWidthPct: 60,
      barOverlapPct: dados.length > 1 ? -10 : 0,
      chartColors:
        coresPontos && dados.length === 1
          ? coresPontos.slice(0, categorias.length)
          : (cores ?? [C.AZUL, C.CINZA, C.VERDE]),
      showLegend: legenda,
      legendPos: 't',
      legendFontFace: 'Arial',
      legendFontSize: 10,
      showValue: true,
      dataLabelPosition: 'outEnd',
      dataLabelFontFace: 'Arial',
      dataLabelFontSize: pequeno ? 9 : 10,
      dataLabelFormatCode: mil ? '#,##0;-#,##0;;' : '#,##0;-#,##0;0',
      valGridLine: { color: 'E6E6E6', size: 0.75 },
      valAxisLabelFontSize: 9,
      valAxisLabelFontFace: 'Arial',
      valAxisLabelFormatCode: '#,##0',
      valAxisLineShow: false,
      ...(!mil && maior < 10 ? { valAxisMajorUnit: 1 } : {}),
      catAxisLabelFontSize: pequeno ? 9 : 10,
      catAxisLabelFontFace: 'Arial',
      catAxisLineColor: C.CINZA,
      // 'maxMin' (barras de cima para baixo) existe no pptxgenjs, mas o tipo só declara 'minMax'
      ...(tipo === 'bar' ? { catAxisOrientation: 'maxMin' as unknown as 'minMax' } : {}),
      ...(todos.some((v) => v < 0) ? { catAxisLabelPos: 'low' as const } : {}),
    })
    if (mil) this.texto(s, 'valores em R$ mil', l, t - 14, 200, 12, 9, false, CINZA_TXT)
  }

  /**
   * Gráfico de linhas (valores em R$ mil); dias sem dados ficam vazios. A contínua e B
   * tracejada — o pptxgenjs só tem um tracejado por gráfico, então a 2ª série é ajustada
   * em `ajustarPacote`.
   */
  linha(
    s: Slide,
    categorias: string[],
    series: [string, (number | null)[], string][],
    l: number,
    t: number,
    w: number,
    h: number
  ) {
    const marcador = categorias.length <= 31
    const dados = series.map(([name, vals]) => ({
      name,
      labels: categorias.map(String),
      values: vals.map((v) => (v === null ? null : Math.round((v / 1000) * 10) / 10)),
    }))
    this.graficos.push({
      categorias: categorias.map(String),
      series: dados.map((d) => ({ nome: d.name, valores: d.values })),
    })
    s.addChart(
      this.pptx.ChartType.line,
      dados as { name: string; labels: string[]; values: number[] }[],
      {
        x: pol(l),
        y: pol(t),
        w: pol(w),
        h: pol(h),
        chartColors: series.map(([, , cor]) => cor),
        lineSize: 2.5,
        lineDataSymbol: marcador ? 'circle' : 'none',
        lineDataSymbolSize: 5,
        showLegend: true,
        legendPos: 't',
        legendFontFace: 'Arial',
        legendFontSize: 10,
        displayBlanksAs: 'gap',
        valGridLine: { color: 'E6E6E6', size: 0.75 },
        valAxisLabelFontSize: 9,
        valAxisLabelFontFace: 'Arial',
        valAxisLabelFormatCode: '#,##0',
        valAxisLineShow: false,
        catAxisLabelFontSize: 9,
        catAxisLabelFontFace: 'Arial',
        catAxisLineColor: C.CINZA,
      }
    )
    this.texto(s, 'valores em R$ mil', l, t - 14, 200, 12, 9, false, CINZA_TXT)
  }

  /** Texto e cor da variação de um KPI: verde/vermelho conforme subir ser bom ou ruim. */
  delta(k: KPI): [string, string] {
    const r = this.rel
    const d = k.delta
    if (!r.compara) return ['', '828282']
    if (r.coberturaB === 'nenhuma') return ['sem dados para comparar', '828282']
    if (d === null || (k.formato !== 'pct' && !k.anterior && !k.atual))
      return ['sem movimento', '828282']
    const seta = d > 0 ? '▲' : d < 0 ? '▼' : '■'
    let txt: string
    if (k.formato === 'pct') txt = `${seta} ${d > 0 ? '+' : ''}${fmtNum(d * 100, 1)} p.p.`
    else {
      const abs = fmtDelta(d, k.formato, true)
      txt =
        k.variacao !== null ? `${seta} ${fmtPct(k.variacao, 1, true)}  (${abs})` : `${seta} ${abs}`
    }
    return [txt, k.melhorou === true ? C.VERDE : k.melhorou === false ? C.VERMELHO : '828282']
  }

  cartaoDestaque(s: Slide, l: number, t: number, w: number, h: number, k: KPI) {
    const r = this.rel
    this.retangulo(s, l, t, w, h, C.CINZA_CLARO)
    this.retangulo(s, l, t, 5, h, C.AZUL)
    const val = fmtKpi(k.atual, k.formato)
    this.texto(s, k.nome, l + 16, t + 10, w - 26, 16, 11, false, '5A5A5A')
    this.texto(s, val, l + 16, t + 28, w - 24, 30, val.length > 14 ? 20 : 24, true, C.AZUL)
    if (!r.compara) return
    const [txt, cor] = this.delta(k)
    this.texto(s, txt, l + 16, t + 62, w - 24, 16, 11, true, cor)
    const linhas: [string, number | null, string][] = [[r.nomeA, k.atual, C.AZUL]]
    if (r.coberturaB !== 'nenhuma') linhas.push([r.nomeB, k.anterior, C.CINZA])
    const maior = Math.max(Math.abs(k.atual ?? 0), Math.abs(k.anterior ?? 0)) || 1
    const trilhoL = l + 16 + 96,
      trilhoW = w - 16 - 96 - 70
    linhas.forEach(([rot, v, cb], j) => {
      const y = t + 84 + j * 15
      this.texto(s, rot, l + 16, y, 94, 12, 8, false, '5A5A5A', 'left', false)
      this.retangulo(s, trilhoL, y + 2, trilhoW, 8, 'FFFFFF')
      if (v) this.retangulo(s, trilhoL, y + 2, Math.max((trilhoW * Math.abs(v)) / maior, 1), 8, cb)
      const numero = k.formato === 'moeda' && v !== null ? fmtMoedaCurta(v) : fmtKpi(v, k.formato)
      this.texto(s, numero, l + w - 68, y, 58, 12, 8, false, '5A5A5A', 'right')
    })
  }

  cartaoLinha(s: Slide, l: number, t: number, w: number, h: number, k: KPI) {
    this.retangulo(s, l, t, w, h, C.CINZA_CLARO)
    this.retangulo(s, l, t, 4, h, C.CINZA)
    this.texto(s, k.nome, l + 12, t + 6, w * 0.55, 14, 10, false, '5A5A5A')
    this.texto(
      s,
      fmtKpi(k.atual, k.formato),
      l + w * 0.4,
      t + 4,
      w * 0.6 - 10,
      18,
      13,
      true,
      C.AZUL,
      'right'
    )
    if (!this.rel.compara) return
    const [txt, cor] = this.delta(k)
    this.texto(s, txt, l + 12, t + 24, w - 22, 12, 9, true, cor)
    if (this.rel.coberturaB !== 'nenhuma')
      this.texto(
        s,
        `${this.rel.nomeB}: ${fmtKpi(k.anterior, k.formato)}`,
        l + 12,
        t + 37,
        w - 22,
        12,
        8,
        false,
        CINZA_TXT
      )
  }

  /** Destaques no topo e os demais indicadores por etapa do fluxo (A x B). */
  resumo(titulo: string) {
    const r = this.rel
    const s = this.slide(
      titulo,
      r.compara ? `${r.p.rotulo}  x  ${r.ant.rotulo}  (${r.modo.toLowerCase()})` : r.p.rotulo
    )
    const grupos = r.grupos()
    const gap = 16
    const dest = grupos[0][1]
    let w = (SW - 2 * M - (dest.length - 1) * gap) / dest.length
    dest.forEach((k, i) =>
      this.cartaoDestaque(s, M + i * (w + gap), 90, w, r.compara ? 120 : 72, k)
    )
    const blocos = grupos.slice(1)
    if (!r.compara) {
      // sem variações: cartões compactos com só o valor
      if (blocos.length === 1) {
        const ks = blocos[0][1]
        w = (SW - 2 * M - (ks.length - 1) * gap) / ks.length
        ks.forEach((k, i) => this.cartaoLinha(s, M + i * (w + gap), 182, w, 30, k))
        return s
      }
      w = (SW - 2 * M - (blocos.length - 1) * gap) / blocos.length
      blocos.forEach(([tb, ks], j) => {
        const l = M + j * (w + gap)
        this.texto(s, tb.toUpperCase(), l, 182, w, 14, 9, true, C.AZUL)
        this.retangulo(s, l, 198, w, 2, C.AZUL)
        ks.forEach((k, i) => this.cartaoLinha(s, l, 206 + i * 38, w, 30, k))
      })
      return s
    }
    if (blocos.length === 1) {
      const ks = blocos[0][1]
      w = (SW - 2 * M - (ks.length - 1) * gap) / ks.length
      ks.forEach((k, i) => this.cartaoLinha(s, M + i * (w + gap), 226, w, 52, k))
    } else {
      w = (SW - 2 * M - (blocos.length - 1) * gap) / blocos.length
      blocos.forEach(([tb, ks], j) => {
        const l = M + j * (w + gap)
        this.texto(s, tb.toUpperCase(), l, 222, w, 14, 9, true, C.AZUL)
        this.retangulo(s, l, 238, w, 2, C.AZUL)
        ks.forEach((k, i) => this.cartaoLinha(s, l, 246 + i * 58, w, 52, k))
      })
    }
    if (r.coberturaB !== 'total') {
      const aviso =
        r.coberturaB === 'nenhuma'
          ? 'A base não tem dados do período de comparação.'
          : 'A base cobre só parte do período de comparação: variações podem estar distorcidas.'
      this.texto(s, aviso, M, SH - 56, SW - 2 * M, 14, 9, true, C.VERMELHO)
    }
    return s
  }

  /** Slides de comparação: curva acumulada, tabela de indicadores e maiores altas e quedas. */
  comparativo() {
    const r = this.rel
    const st = r.filtro === TODOS ? C.FATURADO : r.filtro
    const ac = r.acumulado(st)
    const a = r.nomeA,
      b = r.nomeB
    const va = col(ac, a) as (number | null)[],
      vb = col(ac, b) as (number | null)[],
      rot = col(ac, 'Rótulo') as string[]
    const ult = va.findLastIndex((v) => v !== null)
    let sub = ''
    if (ult >= 0) {
      const dia = rot[ult]
      sub = `${a} x ${b}  ·  ${/^\d+$/.test(dia) ? 'no dia ' + dia : 'na ' + dia.toLowerCase()}: ${fmtMoeda(va[ult])} em ${a}`
      if (vb[ult] !== null)
        sub +=
          `  x  ${fmtMoeda(vb[ult])} em ${b}` +
          (vb[ult] ? `  (${fmtPct(va[ult]! / vb[ult]! - 1, 1, true)})` : '')
    }
    const nome = st === C.FATURADO ? 'Faturamento' : st === C.PROCESSO ? 'Carteira em aberto' : st
    let s = this.slide(
      `${nome} ${st === C.PROCESSO ? 'dia a dia' : 'acumulado'}`,
      sub || `${a} x ${b}`
    )
    this.linha(
      s,
      rot,
      [
        [a, va, C.AZUL],
        [b, vb, C.CINZA],
      ],
      M,
      110,
      SW - 2 * M,
      370
    )

    const k = r.kpis()
    const semB = r.coberturaB === 'nenhuma'
    const ind: Tabela = {
      colunas: ['Indicador', a, b, 'Diferença', 'Variação'],
      linhas: k.map((x) => [
        x.nome,
        fmtKpi(x.atual, x.formato),
        semB ? '-' : fmtKpi(x.anterior, x.formato),
        semB ? '' : fmtDelta(x.delta, x.formato),
        semB ? '' : fmtVar(x),
      ]),
    }
    const cores: Record<string, string> = {}
    k.forEach((x, i) => {
      if (x.delta && !semB)
        cores[`${i}|Diferença`] = cores[`${i}|Variação`] = x.melhorou ? C.VERDE : C.VERMELHO
    })
    s = this.slide('Indicadores lado a lado', `${r.p.rotulo}  x  ${r.ant.rotulo}`)
    this.tabela(
      s,
      ind,
      { [a]: 'r', [b]: 'r', Diferença: 'r', Variação: 'r' },
      [300, 160, 160, 160, 100],
      { maxLinhas: 14, coresCelulas: cores }
    )
    this.texto(
      s,
      'Verde = melhora, vermelho = piora (para cancelamentos e pedidos aguardando nota, subir é ruim). Taxas comparadas em pontos percentuais (p.p.).',
      M,
      SH - 58,
      SW - 2 * M,
      14,
      9,
      false,
      CINZA_TXT
    )

    s = this.slide(
      'Maiores altas e quedas',
      `Diferença de valor entre ${a} e ${b}` +
        (r.filtro === TODOS ? '' : ` (${r.filtro.toLowerCase()})`)
    )
    if (semB) {
      this.texto(
        s,
        `Sem dados de ${r.ant.rotulo} para comparar.`,
        M,
        220,
        SW - 2 * M,
        30,
        16,
        false,
        CINZA_TXT,
        'center'
      )
      return
    }
    const w = (SW - 2 * M - 30) / 2
    ;(['Clientes', 'Produtos'] as const).forEach((dim, j) => {
      const mv = r.variacoes(dim, 5)
      const l = M + j * (w + 30)
      this.texto(s, dim, l, 96, w, 18, 13, true, C.AZUL)
      if (!mv.linhas.length) {
        this.texto(s, 'Sem variações.', l, 200, w, 20, 12, false, CINZA_TXT)
        return
      }
      const nomes = mv.linhas
        .map((x) => String(x[1]))
        .map((x) => (x.length <= 30 ? x : x.slice(0, 28) + '…'))
      const dif = num(mv, 'Diferença')
      // cancelamentos: subir é ruim (vermelho), como na tela do app
      const bom = (v: number) => v > 0 !== (r.filtro === C.CANCELADO)
      this.grafico(s, nomes, { Diferença: dif }, l, 134, w, 340, {
        tipo: 'bar',
        coresPontos: dif.map((v) => (bom(v) ? C.VERDE : C.VERMELHO)),
      })
    })
  }

  // ------------------------------------------------------------ slides

  capa() {
    const r = this.rel
    const s = this.pptx.addSlide()
    this.retangulo(s, 0, 0, SW, 8, C.AZUL)
    this.logo(s, M, 60, 60)
    this.texto(s, 'Relatório de Vendas', M, 200, SW - 2 * M, 50, 40, true, C.AZUL)
    this.texto(
      s,
      r.p.rotulo + (r.filtro === TODOS ? '' : `  ·  Status: ${r.filtro}`),
      M,
      258,
      SW - 2 * M,
      30,
      22
    )
    if (r.compara)
      this.texto(
        s,
        `Comparando com: ${r.ant.rotulo}  (${r.modo.toLowerCase()})`,
        M,
        294,
        SW - 2 * M,
        20,
        13,
        false,
        CINZA_TXT
      )
    this.retangulo(s, 0, SH - 78, SW, 8, C.VERDE)
    this.retangulo(s, 0, SH - 70, SW, 70, C.AZUL)
    const ult = r.base.ultimaImportacao()
    const hoje = new Date()
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
    this.texto(
      s,
      'Processo de venda → Aprovado → Entregue → Faturado   ·   Gerado em ' +
        fmtData(hojeIso) +
        (ult ? ` · dados do Bling importados em ${fmtData(ult)}` : ''),
      M,
      SH - 45,
      SW - 2 * M,
      20,
      12,
      false,
      'FFFFFF'
    )
  }

  /** A seção entra no deck? (montador; sem escolha, todas) */
  inclui(id: string) {
    return !this.secoes || this.secoes.has(id)
  }

  deckCompleto() {
    const r = this.rel
    this.capa()
    let s: Slide
    if (this.inclui('resumo')) {
      s = this.resumo('Resumo do período')
      if (r.coberturaB === 'total')
        this.texto(
          s,
          'Faturamento = notas de venda (venda + entrega futura 5116, quando o material sai). Entregue = pedidos com nota de entrega, pela data da nota. Carteira = propostas em negociação no fim do período.',
          M,
          SH - 56,
          SW - 2 * M,
          14,
          9,
          false,
          CINZA_TXT
        )
    }
    if (r.compara && this.inclui('comparativo')) this.comparativo()

    if (this.inclui('evolucao')) this.evolucaoCompleto()
    if (this.inclui('funil')) this.funil()
    if (this.inclui('vendedores')) this.vendedoresCompleto()
    if (this.inclui('clientes')) {
      this.ranking('Clientes (faturamento)', r.clientes(), 'Cliente')
    }
    if (this.inclui('produtos')) {
      this.ranking(
        'Produtos (faturamento)',
        r.produtos(),
        'Produto',
        'Itens dos pedidos que já têm nota fiscal no período. Uma linha por produto e unidade (UN, m², PLT...).'
      )
    }
    if (this.inclui('provisao')) this.provisao()
    if (this.inclui('projecao')) this.projecao()
    if (this.inclui('aprovadas')) {
      s = this.slide('Vendas aprovadas no período')
      this.lista(s, r.lista(C.APROVADO), [70, 270, 170, 110, 85, 175])
    }
    if (this.inclui('cancelamentos')) this.cancelamentos()
    if (this.inclui('aguardandoNota')) {
      const ag = r.aguardandoNota()
      const total = num(ag, 'Valor').reduce((x, y) => x + y, 0)
      s = this.slide(
        'Pedidos aguardando nota fiscal',
        `${ag.linhas.length} pedidos feitos no período ainda sem nota: ${fmtMoeda(total)}. Entram em Entregue/Faturado quando a nota for emitida.`
      )
      this.lista(s, ag, [70, 330, 210, 120, 110], [], 96)
    }
    if (this.inclui('acompanhamento')) this.acompanhamento()
    if (this.inclui('financeiro')) this.financeiro()
  }

  evolucaoCompleto() {
    const r = this.rel
    const ev = r.evolucao()
    const cat = ev.colunas[0]
    const fat = num(ev, C.FATURADO),
      ent = num(ev, C.ENTREGUE),
      cats = col(ev, cat).map(String)
    const iMax = fat.length ? fat.indexOf(Math.max(...fat)) : -1
    const soma = (xs: number[]) => xs.reduce((x, y) => x + y, 0)
    const sub =
      `Faturado: ${fmtMoeda(soma(fat))}  ·  Entregue: ${fmtMoeda(soma(ent))}` +
      (iMax >= 0 ? `  ·  maior faturamento: ${cats[iMax]} (${fmtMoeda(fat[iMax])})` : '')
    const s = this.slide(`Faturamento x Entregue por ${cat.toLowerCase()}`, sub)
    this.grafico(
      s,
      cats,
      { 'Faturado (notas)': fat, 'Entregue (pedidos)': ent },
      M,
      110,
      SW - 2 * M,
      370,
      { cores: [C.AZUL, C.CINZA], legenda: true }
    )
  }

  funil() {
    const r = this.rel
    const fu = r.funil()
    const s = this.slide(
      'Funil de propostas',
      'Propostas emitidas no período e a situação em que estão hoje.'
    )
    this.grafico(s, col(fu, 'Etapa').map(String), { Qtd: num(fu, 'Qtd') }, M, 110, 440, 300, {
      tipo: 'bar',
      mil: false,
      coresPontos: [C.AZUL, C.CINZA, C.AZUL, C.CINZA, C.VERDE, C.VERMELHO],
    })
    this.tabela(s, fu, { Qtd: 'i', Valor: 'm', '% das emitidas': 'p' }, [170, 45, 125, 80], {
      l: 500,
      top: 120,
    })
  }

  vendedoresCompleto() {
    const r = this.rel
    const cols = [
      'Vendedor',
      'Faturado',
      'Notas',
      'Entregue',
      'Aprovado',
      'Propostas',
      'Canceladas',
    ]
    const ve = selecionar(r.vendedores(), cols.concat(r.compara ? ['Variação'] : []))
    const s = this.slide('Vendedores')
    this.tabela(
      s,
      ve,
      {
        Faturado: 'm',
        Entregue: 'm',
        Aprovado: 'm',
        Notas: 'i',
        Propostas: 'i',
        Canceladas: 'i',
        Variação: 'v',
      },
      r.compara ? [230, 110, 55, 110, 110, 75, 80, 80] : [260, 120, 60, 120, 120, 90, 110]
    )
    this.texto(
      s,
      'Faturado = notas do período · Entregue = pedidos atendidos · Aprovado = propostas aprovadas · ' +
        (r.compara ? `Variação = faturado vs ${r.nomeB}` : ''),
      M,
      SH - 58,
      SW - 2 * M,
      14,
      9,
      false,
      CINZA_TXT
    )
  }

  deckFoco() {
    const r = this.rel
    const st = r.filtro
    this.capa()
    if (this.inclui('resumo')) this.resumo(`Resumo: ${st}`)
    if (r.compara && this.inclui('comparativo')) this.comparativo()
    let s: Slide
    if (this.inclui('evolucao')) {
      const ev = r.evolucao()
      const cat = ev.colunas[0]
      const cats = col(ev, cat).map(String)
      if (st === C.PROCESSO) {
        s = this.slide(
          'Carteira em aberto por idade',
          'Propostas em negociação no fim do período, pelo tempo desde a emissão.'
        )
        this.grafico(s, cats, { Valor: num(ev, 'Valor') }, M, 110, SW - 2 * M, 340, {
          tipo: 'bar',
          cores: [C.AZUL],
        })
      } else {
        const vals = num(ev, st)
        s = this.slide(
          `${st} por ${cat.toLowerCase()}`,
          `Total: ${fmtMoeda(vals.reduce((a, b) => a + b, 0))}  ·  ${fmtNum(num(ev, 'Qtd').reduce((a, b) => a + b, 0))} registros`
        )
        this.grafico(s, cats, { [st]: vals }, M, 110, SW - 2 * M, 370, {
          cores: [st === C.CANCELADO ? C.VERMELHO : C.AZUL],
        })
      }
    }
    if (this.inclui('vendedores')) {
      s = this.slide('Vendedores')
      this.tabela(
        s,
        r.vendedores(),
        { Qtd: 'i', Valor: 'm', 'Valor anterior': 'm', Diferença: 'dm', Variação: 'v' },
        r.compara ? [280, 60, 150, 150, 140, 100] : [480, 120, 280]
      )
    }
    if (this.inclui('clientes')) {
      this.ranking('Clientes', r.clientes(), 'Cliente')
    }
    if (this.inclui('produtos')) {
      this.ranking(
        'Produtos',
        r.produtos(),
        'Produto',
        'Uma linha por produto e unidade (UN, m², PLT...).'
      )
    }
    if (st === C.FATURADO) {
      if (this.inclui('provisao')) this.provisao() // provisão é comparada com o faturamento
      if (this.inclui('projecao')) this.projecao()
    }
    if (st === C.ENTREGUE && this.inclui('acompanhamento')) this.acompanhamento()
    if (st === C.CANCELADO) {
      if (this.inclui('cancelamentos')) this.cancelamentos()
    } else if (this.inclui('detalhamento')) {
      s = this.slide('Detalhamento (maiores valores)')
      if (st === C.PROCESSO) this.lista(s, r.lista(), [65, 405, 150, 100, 80, 80])
      else this.lista(s, r.lista(), [70, 280, 170, 110, 85, 175])
    }
    if (this.inclui('financeiro')) this.financeiro()
  }

  /** Financeiro dos meses do período: por tipo de contato, por conta e a conciliação por cliente. */
  financeiro() {
    const r = this.rel
    if (!r.base.t.financeiro.length) return
    const f = calcularFinanceiro(r.base, r.p, null)
    const meses = f.a.meses.map(rotuloMes).join(', ')
    let s = this.slide(
      'Financeiro: recebido x pago',
      `${meses}  ·  recebido ${fmtMoeda(f.a.recebido)}  ·  pago ${fmtMoeda(f.a.pago)}  ·  saldo ${fmtMoeda(f.a.saldo)}`
    )
    this.tabela(s, f.porTipo, { Recebido: 'm', Pago: 'm' }, [190, 110, 110], { top: 100 })
    this.tabela(s, f.porConta, { Recebido: 'm', Pago: 'm', Saldo: 'm' }, [130, 100, 100, 100], {
      l: 480,
      top: 100,
    })
    s = this.slide(
      'Conciliação por cliente: recebido x faturado',
      'Faturado e recebido do mesmo mês não batem pelo prazo de pagamento: compare com os 2 meses antes.'
    )
    const c = selecionar(f.conciliacao, [
      'Cliente',
      'Recebido',
      'Faturado no período',
      'Faturado nos 2 meses antes',
      'Situação',
    ])
    this.tabela(
      s,
      c,
      { Recebido: 'm', 'Faturado no período': 'm', 'Faturado nos 2 meses antes': 'm' },
      [290, 120, 140, 160, 170],
      { top: 100 }
    )
  }

  cancelamentos() {
    const r = this.rel
    const can = r.lista(C.CANCELADO)
    const s = this.slide('Cancelamentos')
    if (!can.linhas.length) {
      this.texto(
        s,
        'Nenhuma proposta cancelada no período.',
        M,
        220,
        SW - 2 * M,
        30,
        18,
        false,
        C.VERDE,
        'center'
      )
      return
    }
    this.lista(s, can, [70, 440, 160, 120, 90], ['Status'])
  }

  /**
   * Provisão x realizado no período do relatório: um slide com os cartões e o gráfico por cliente
   * e outro com a tabela por cliente (maiores provisões primeiro).
   */
  provisao() {
    const r = this.rel
    const p = calcularProvisao(r.base, r.p, r.base.cobertura()[1])
    let s = this.slide('Provisão x realizado')
    if (!p.clientesComProvisao) {
      this.texto(
        s,
        'Nenhum cliente com provisão no período. A provisão mensal é lançada na aba Provisão do app.',
        M,
        220,
        SW - 2 * M,
        30,
        16,
        false,
        CINZA_TXT,
        'center'
      )
      return
    }
    const dif = p.realizado - p.provisionado
    const cartoes: [string, string, string, string][] = [
      [
        'Provisionado',
        fmtMoeda(p.provisionado),
        `${fmtNum(p.clientesComProvisao)} clientes · ${fmtNum(p.diasUteis)} dias úteis`,
        C.AZUL,
      ],
      ['Realizado', fmtMoeda(p.realizado), 'faturamento (notas) desses clientes', C.AZUL],
      [
        'Atingido',
        p.atingido === null ? '-' : fmtPct(p.atingido),
        `${dif >= 0 ? '+' : '-'}${fmtMoeda(Math.abs(dif))} da provisão`,
        p.atingido !== null && p.atingido >= 1 ? C.VERDE : C.VERMELHO,
      ],
      [
        'Sem provisão',
        fmtMoeda(p.realizadoSemProvisao),
        'faturamento de clientes sem provisão',
        C.AZUL,
      ],
    ]
    const gap = 12
    const w = (SW - 2 * M - gap * 3) / 4
    cartoes.forEach(([rot, val, det, cor], i) => {
      const l = M + i * (w + gap)
      this.retangulo(s, l, 84, w, 74, C.CINZA_CLARO)
      this.retangulo(s, l, 84, 5, 74, cor)
      this.texto(s, rot, l + 16, 92, w - 24, 14, 11, false, '5A5A5A')
      this.texto(s, val, l + 16, 108, w - 24, 26, val.length > 15 ? 17 : 20, true, cor)
      this.texto(s, det, l + 16, 138, w - 24, 14, 9, false, CINZA_TXT)
    })

    const jC = p.tabela.colunas.indexOf('Cliente')
    const jP = p.tabela.colunas.indexOf('Provisionado')
    const jR = p.tabela.colunas.indexOf('Realizado')
    const com = p.tabela.linhas
      .filter((l) => Number(l[jP] ?? 0) > 0)
      .sort((a, b) => Number(b[jP]) - Number(a[jP]))
    const top = com.slice(0, 10)
    this.texto(
      s,
      `Por cliente: realizado x provisão${com.length > top.length ? ` (${top.length} maiores provisões de ${com.length})` : ''}`,
      M,
      176,
      SW - 2 * M,
      16,
      12,
      true,
      C.AZUL
    )
    this.grafico(
      s,
      top.map((l) => caber(String(l[jC]), 230, 10)),
      {
        Realizado: top.map((l) => Number(l[jR] ?? 0)),
        Provisão: top.map((l) => Number(l[jP] ?? 0)),
      },
      M,
      214,
      SW - 2 * M,
      SH - 214 - 44,
      { tipo: 'bar', cores: [C.AZUL, C.CINZA], legenda: true }
    )

    s = this.slide('Provisão por cliente', r.p.rotulo)
    const tabela = {
      colunas: ['Cliente', 'Provisionado', 'Realizado', 'Diferença', '% atingido'],
      linhas: com.map((l) => {
        const prov = Number(l[jP] ?? 0)
        const real = Number(l[jR] ?? 0)
        return [l[jC], prov, real, real - prov, prov ? real / prov : null]
      }),
    }
    const { tabela: comClasse, cores } = this.comAbc(tabela)
    this.tabela(
      s,
      comClasse,
      { Provisionado: 'm', Realizado: 'm', Diferença: 'dm', '% atingido': 'p' },
      [330, 50, 130, 130, 130, 100],
      { top: 96, maxLinhas: 18, tam: 10, coresCelulas: cores }
    )
    if (com.length > 18)
      this.texto(
        s,
        `Mostrando as 18 maiores provisões de ${com.length} clientes.`,
        M,
        SH - 52,
        SW - 2 * M,
        14,
        9,
        false,
        CINZA_TXT
      )
  }

  /**
   * Acompanhamento de pedidos (posição no fim do período): pedidos em aberto com o % entregue e o
   * restante, maiores restantes primeiro. Sem pedidos em aberto, o slide não entra.
   */
  acompanhamento() {
    const r = this.rel
    const ac = calcularAcompanhamento(r.base, r.p.fim)
    const abertos = ac.pedidos.filter((p) => p.situacao !== 'Concluído')
    if (!abertos.length) return
    const t = ac.totais
    const s = this.slide(
      'Acompanhamento de pedidos',
      `${fmtNum(t.em_aberto)} pedidos em aberto em ${fmtData(ac.referencia)}: ${fmtMoeda(t.restante)} a entregar` +
        (t.pct_entregue === null
          ? ''
          : ` · ${fmtPct(t.pct_entregue)} do valor dos pedidos já entregue`)
    )
    const MAX = 16
    this.tabela(
      s,
      {
        colunas: ['Pedido', 'Cliente', 'Data', 'Valor', 'Entregue', '% entregue', 'Restante'],
        linhas: abertos.map((p) => [
          p.pedido,
          p.cliente,
          p.data ? fmtData(p.data) : '',
          p.valor,
          p.entregue,
          p.pct_entregue,
          p.restante,
        ]),
      },
      { Data: 'r', Valor: 'm', Entregue: 'm', '% entregue': 'p', Restante: 'm' },
      [60, 300, 80, 120, 120, 80, 120],
      { top: 96, maxLinhas: MAX, tam: 10 }
    )
    if (abertos.length > MAX)
      this.texto(
        s,
        `Mostrando os ${MAX} maiores restantes de ${abertos.length} pedidos em aberto (lista completa no Excel).`,
        M,
        SH - 52,
        SW - 2 * M,
        14,
        9,
        false,
        CINZA_TXT
      )
  }

  /**
   * Meta de vendas e projeção (mês atual e seguinte): metas coloridas em cima, clientes por rank
   * com o valor total do pedido e a projeção de cada mês, e os totais no último slide. Sem
   * projeção nem metas, o slide não entra.
   */
  projecao() {
    const p = this.proj
    if (!p || !temProjecao(p)) return
    // linhas renderizam com ~20pt: abaixo das metas cabem 15 linhas (clientes e, no último
    // slide, os 2 totais)
    const CABEM = 15
    const grupos: LinhaProjecao[][] = []
    let resto = p.linhas
    while (resto.length > CABEM - 2) {
      const n = Math.min(CABEM, resto.length - 1) // o último slide leva ao menos 1 cliente
      grupos.push(resto.slice(0, n))
      resto = resto.slice(n)
    }
    grupos.push(resto)
    const larg = [50, 390, 160, ...p.meses.map(() => 280 / p.meses.length)]
    const fonte = 10
    type Cel = PptxGenJS.TableCell
    const cel = (
      text: string,
      {
        alin = 'left',
        negrito = false,
        fundo = 'FFFFFF',
        cor = C.GRAFITE,
        tam = fonte,
      }: { alin?: Alin; negrito?: boolean; fundo?: string; cor?: string; tam?: number } = {}
    ): Cel => ({
      text,
      options: {
        fill: { color: fundo },
        color: cor,
        bold: negrito,
        fontFace: 'Arial',
        fontSize: tam,
        valign: 'middle',
        align: alin,
        margin: [1, 5, 1, 5],
        border: { type: 'solid', pt: 0.5, color: C.CINZA },
      },
    })
    const moeda = (v: number | null) => (v === null ? '' : v ? fmtMoeda(v, 0) : 'R$ -')
    const metas: Cel[][] = [
      [
        cel(''),
        cel('META DE VENDAS', { negrito: true, alin: 'center', tam: 11 }),
        cel(''),
        ...p.meses.map(() => cel('')),
      ],
      ...METAS_PROJECAO.map(([k, nome]) => {
        const fundo = CORES_PROJECAO[k]
        const cor = k === 'vender_mais' ? 'FFFFFF' : C.GRAFITE
        return [
          cel(''),
          cel(nome, { negrito: true, alin: 'center', fundo, cor }),
          cel('', { fundo, cor }),
          ...p.metas.map((m) => cel(moeda(m[k]), { negrito: true, alin: 'right', fundo, cor })),
        ]
      }),
      [
        cel('Rank', { negrito: true, alin: 'center', fundo: C.AZUL, cor: 'FFFFFF' }),
        cel('BLOCOS / PISOS INTERTRAVADOS', { negrito: true, fundo: C.AZUL, cor: 'FFFFFF' }),
        cel('VALOR TOTAL PEDIDO', { negrito: true, alin: 'right', fundo: C.AZUL, cor: 'FFFFFF' }),
        ...p.rotulos.map((r) =>
          cel(r, { negrito: true, alin: 'center', fundo: CORES_PROJECAO.mes, cor: 'FFFFFF' })
        ),
      ],
    ]
    const paginas = grupos.length
    for (let pg = 0; pg < paginas; pg++) {
      const s = this.slide(
        paginas > 1
          ? `Meta de vendas e projeção (${pg + 1}/${paginas})`
          : 'Meta de vendas e projeção',
        ''
      )
      const clientes = grupos[pg].map((l, i) => {
        const fundo = i % 2 ? C.CINZA_CLARO : 'FFFFFF'
        return [
          cel(String(l.rank), { alin: 'right', fundo }),
          cel(caber(l.nome, larg[1], fonte), { fundo }),
          cel(
            l.valor_total === null
              ? ''
              : fmtMoeda(l.valor_total, Number.isInteger(l.valor_total) ? 0 : 2),
            { alin: 'right', fundo }
          ),
          ...l.meses.map((v) => cel(moeda(v), { alin: 'right', fundo })),
        ]
      })
      const totais: Cel[][] =
        pg === paginas - 1
          ? [
              [
                cel(''),
                cel('VENDAS PROJETADAS', { negrito: true }),
                cel(''),
                ...p.projetadas.map((v) => cel(moeda(v), { negrito: true, alin: 'right' })),
              ],
              [
                cel(''),
                cel('VENDAS CONCRETIZADAS', { negrito: true }),
                cel(fmtMoeda(p.concretizadas, 0), { negrito: true, alin: 'right' }),
                ...p.meses.map(() => cel('')),
              ],
            ]
          : []
      s.addTable([...metas, ...clientes, ...totais], {
        x: pol(M),
        y: pol(78),
        w: pol(larg.reduce((a, b) => a + b, 0)),
        colW: larg.map(pol),
        rowH: pol(18),
        autoPage: false,
      })
    }
  }

  /**
   * Ranking completo (todos os clientes ou produtos do período), em quantos slides forem
   * precisos; com comparação, o valor de B, a diferença e a variação. `nota`: texto no rodapé de
   * cada slide.
   */
  ranking(titulo: string, t: Tabela, chave: 'Cliente' | 'Produto', nota?: string) {
    // clientes: coluna ABC (curva da base inteira) depois do nome
    const abc = chave === 'Cliente' ? this.comAbc(t) : null
    const base = abc?.tabela ?? t
    const fmts: Record<string, Fmt> = {
      Qtd: 'i',
      Quantidade: 'i',
      Valor: 'm',
      'Preço médio': 'm',
      'Valor anterior': 'm',
      Diferença: 'dm',
      Variação: 'v',
    }
    let cols: string[]
    let larg: number[]
    if (chave === 'Cliente') {
      cols = this.rel.compara
        ? ['Cliente', 'ABC', 'Cidade', 'Valor', 'Valor anterior', 'Diferença', 'Variação']
        : ['Cliente', 'ABC', 'Cidade', 'Qtd', 'Valor']
      larg = this.rel.compara ? [270, 45, 130, 120, 120, 120, 75] : [380, 50, 190, 70, 190]
    } else {
      cols = this.rel.compara
        ? [
            'Produto',
            'Un',
            'Quantidade',
            'Valor',
            'Preço médio',
            'Valor anterior',
            'Diferença',
            'Variação',
          ]
        : ['Produto', 'Un', 'Quantidade', 'Valor', 'Preço médio']
      larg = this.rel.compara ? [345, 35, 70, 95, 80, 95, 100, 60] : [420, 50, 120, 150, 140]
    }
    const tab = selecionar(base, cols)
    const POR_SLIDE = 18
    const paginas = Math.max(1, Math.ceil(tab.linhas.length / POR_SLIDE))
    for (let pg = 0; pg < paginas; pg++) {
      const o = pg * POR_SLIDE
      const s = this.slide(paginas > 1 ? `${titulo} (${pg + 1}/${paginas})` : titulo)
      const cores = abc
        ? Object.fromEntries(
            Object.entries(abc.cores)
              .map(([k, v]) => {
                const [i, c] = k.split('|')
                return [`${Number(i) - o}|${c}`, v] as const
              })
              .filter(([k]) => {
                const i = Number(k.split('|')[0])
                return i >= 0 && i < POR_SLIDE
              })
          )
        : undefined
      this.tabela(s, { colunas: cols, linhas: tab.linhas.slice(o, o + POR_SLIDE) }, fmts, larg, {
        tam: 10,
        maxLinhas: POR_SLIDE,
        coresCelulas: cores,
      })
      if (nota) this.texto(s, nota, M, SH - 58, SW - 2 * M, 14, 9, false, CINZA_TXT)
    }
  }

  lista(s: Slide, t: Tabela, larguras: number[], ocultar: string[] = [], top = 84, maxLinhas = 12) {
    const visivel = sem(t, ocultar)
    let larg = larguras.filter(Boolean).slice(0, visivel.colunas.length)
    while (larg.length < visivel.colunas.length) larg.push(90)
    // colunas sem nenhum valor nas linhas mostradas saem;
    // a largura delas vai para a coluna Cliente
    const mostradas = visivel.linhas.slice(0, maxLinhas)
    const usa = visivel.colunas.map((_, j) => mostradas.some((l) => l[j] !== null && l[j] !== ''))
    const sobra = larg.filter((_, j) => !usa[j]).reduce((a, b) => a + b, 0)
    const df = sem(
      visivel,
      visivel.colunas.filter((_, j) => !usa[j])
    )
    larg = larg.filter((_, j) => usa[j])
    const jCliente = df.colunas.indexOf('Cliente')
    if (sobra && jCliente >= 0) larg[jCliente] += sobra
    const fmts: Record<string, Fmt> = { Valor: 'm' }
    df.colunas.forEach((c, j) => {
      if (df.linhas.some((l) => typeof l[j] === 'string' && DATA.test(l[j] as string)))
        fmts[c] = 'd'
    })
    this.tabela(s, df, fmts, larg, { top, maxLinhas })
  }
}

/** `projecao`: quadro de metas e projeção (mês atual e seguinte); sem ele, o slide não entra. */
export async function gerarPpt(
  rel: Relatorio,
  projecao: ResultadoProjecao | null = null,
  /** Seções escolhidas no montador (vazio = todas). */
  secoes?: string[] | null
): Promise<Uint8Array> {
  const d = new Deck(rel, projecao, incluidas(secoes))
  if (rel.filtro === TODOS) d.deckCompleto()
  else d.deckFoco()
  const out = await d.pptx.write({ outputType: 'nodebuffer' })
  return ajustarPacote(out as Buffer, d.graficos)
}

/** Planilha embutida de um gráfico (A: categorias, B...: séries), como o PowerPoint cria. */
async function planilhaDoGrafico(g: DadosGrafico): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Sheet1')
  ws.addRow(['', ...g.series.map((x) => x.nome)])
  g.categorias.forEach((c, i) => ws.addRow([c, ...g.series.map((x) => x.valores[i] ?? null)]))
  return new Uint8Array(await wb.xlsx.writeBuffer())
}

/**
 * Ajustes no .pptx gerado pelo pptxgenjs:
 * - relações com caminho absoluto ('/ppt/charts/chart1.xml') viram relativas
 *   ('../charts/chart1.xml'), como no python-pptx: o Keynote não abre os gráficos com o
 *   caminho absoluto (o PowerPoint abre os dois);
 * - nos gráficos de linha (acumulado A x B), a 2ª série fica tracejada;
 * - a planilha embutida de cada gráfico é refeita com o exceljs: o Keynote descarta o
 *   gráfico inteiro quando não consegue ler a planilha gerada pelo pptxgenjs.
 */
async function ajustarPacote(pptx: Uint8Array, graficos: DadosGrafico[]): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(pptx)
  for (let i = 0; i < graficos.length; i++) {
    const rels = await zip.file(`ppt/charts/_rels/chart${i + 1}.xml.rels`)?.async('string')
    const alvo = rels && /Target="(?:\.\.\/|\/ppt\/)embeddings\/([^"]+)"/.exec(rels)?.[1]
    if (alvo) zip.file(`ppt/embeddings/${alvo}`, await planilhaDoGrafico(graficos[i]))
  }
  for (const nome of Object.keys(zip.files)) {
    const f = zip.file(nome)
    if (!f) continue
    if (nome.endsWith('.rels') && nome.startsWith('ppt/')) {
      const dir = path.posix.dirname(path.posix.dirname(nome)) // ppt/slides/_rels/x.rels -> ppt/slides
      const xml = await f.async('string')
      const novo = xml.replace(
        /Target="\/(ppt\/[^"]+)"/g,
        (_, alvo: string) => `Target="${path.posix.relative(dir, alvo)}"`
      )
      if (novo !== xml) zip.file(nome, novo)
    } else if (/^ppt\/charts\/chart\d+\.xml$/.test(nome)) {
      const xml = await f.async('string')
      if (!xml.includes('<c:lineChart>')) continue
      const series = xml.split('<c:ser>')
      if (series.length > 2) {
        series[2] = series[2].replace('<a:prstDash val="solid"/>', '<a:prstDash val="dash"/>')
        zip.file(nome, series.join('<c:ser>'))
      }
    }
  }
  return new Uint8Array(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
}

/** 'Relatorio_semana_2026-10-12_a_2026-10-16.pptx' (com o status quando focado). */
export function nomeArquivo(rel: Relatorio, ext = 'pptx') {
  const foco = rel.filtro === TODOS ? '' : norm(rel.filtro).replaceAll(' ', '-') + '_'
  return `Relatorio_${foco}${norm(rel.p.tipo).replaceAll(' ', '-')}_${rel.p.inicio}_a_${rel.p.fim}.${ext}`
}
