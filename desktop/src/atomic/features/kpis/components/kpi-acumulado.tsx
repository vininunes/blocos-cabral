import { useMemo, useState } from 'react'

import type { RespostaRelatorio, Tabela } from '@server/relatorio/api-tipos'
import { fmtMoeda, fmtNum, fmtPct } from '@server/relatorio/utils'

import {
  GraficoAcumulado,
  type PontoAcumulado,
} from '@/shared/graficos/components/grafico-acumulado'
import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'
import { Segmentos } from '@/shared/graficos/components/segmentos'
import { coluna } from '@/shared/tabela/helpers/coluna'

const eixoMil = (v: number) => `R$ ${fmtNum(v / 1000)} mil`

/** Frase do acumulado: 'Acumulado até o dia 16: R$ x em Out/26 contra R$ y em Set/26 (+5%).' */
function frase(t: Tabela, rel: RespostaRelatorio, carteira: boolean) {
  const a = coluna(t, rel.nomeA),
    b = coluna(t, rel.nomeB),
    rot = coluna(t, 'Rótulo')
  const ult = a.findLastIndex((v) => v !== null)
  if (ult < 0) return null
  const va = a[ult] as number,
    vb = b[ult] as number | null
  const dia = String(rot[ult])
  const numero = /^\d+$/.test(dia)
  const quando = carteira
    ? numero
      ? `no dia ${dia}`
      : `na ${dia.toLowerCase()}`
    : numero
      ? `até o dia ${dia}`
      : `até ${dia.toLowerCase()}`
  let s = `${carteira ? 'Carteira' : 'Acumulado'} ${quando}: ${fmtMoeda(va)} em ${rel.nomeA}`
  if (rel.coberturaB !== 'nenhuma' && vb !== null) {
    s += ` contra ${fmtMoeda(vb)} em ${rel.nomeB}`
    if (vb) s += ` (${fmtPct(va / vb - 1, 1, true)})`
  }
  return s + '.'
}

/** Acumulado dia a dia A x B (ou carteira em aberto), com a frase do acumulado no rodapé. */
export function KpiAcumulado({ rel }: { rel: RespostaRelatorio }) {
  const series = Object.keys(rel.acumulado)
  const [serie, setSerie] = useState(series[0])
  const atual = rel.acumulado[serie] ? serie : series[0]
  const t = rel.acumulado[atual]
  const { pontos, dias } = useMemo(() => {
    const dias = coluna(t, 'Rótulo').map(String)
    const pontos: PontoAcumulado[] = []
    t.linhas.forEach((l, i) => {
      for (const nome of [rel.nomeA, rel.nomeB]) {
        const v = l[t.colunas.indexOf(nome)]
        if (typeof v === 'number')
          pontos.push({ dia: i + 1, rotulo: dias[i], periodo: nome, valor: v })
      }
    })
    return { pontos, dias }
  }, [t, rel.nomeA, rel.nomeB])
  const carteira = atual === 'Em processo'
  return (
    <GraficoMoldura
      altura={300}
      titulo={`${carteira ? 'Carteira em aberto dia a dia' : 'Acumulado dia a dia'}: ${rel.nomeA} x ${rel.nomeB}`}
      acoes={series.length > 1 && <Segmentos valor={atual} opcoes={series} onChange={setSerie} />}
      rodape={frase(t, rel, carteira)}
    >
      <GraficoAcumulado
        pontos={pontos}
        dias={dias}
        nomeA={rel.nomeA}
        nomeB={rel.nomeB}
        formatar={fmtMoeda}
        formatarEixo={eixoMil}
      />
    </GraficoMoldura>
  )
}
