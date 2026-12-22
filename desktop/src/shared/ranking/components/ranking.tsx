import { useMemo, useState } from 'react'

import type { RespostaRelatorio, Tabela } from '@server/api/api-tipos'
import { fmtMoeda, fmtMoedaCurta } from '@server/nucleo/utils'
import { BarChart3, Table2 } from 'lucide-react'

import { PageActionSearch } from '@/atomic/components/page-actions/page-action-search'
import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'
import { GraficoRanking, type ItemRanking } from '@/shared/graficos/components/grafico-ranking'
import { COR } from '@/shared/graficos/constants/grafico'
import { RelatorioTabela } from '@/shared/tabela/components/relatorio-tabela'
import { filtrarTabela } from '@/shared/tabela/helpers/filtrar-tabela'

export type Ranking = 'vendedores' | 'clientes' | 'produtos'
type Vista = 'tabela' | 'grafico'
const MAX_GRAFICO = 20

/** O que a busca encontra em cada ranking. */
const BUSCA: Record<Ranking, string> = {
  vendedores: 'Buscar vendedor',
  clientes: 'Buscar cliente ou cidade',
  produtos: 'Buscar produto',
}

const TITULO: Record<Ranking, string> = {
  vendedores: 'vendedores',
  clientes: 'clientes',
  produtos: 'produtos',
}

/** Itens do gráfico: os primeiros do ranking (coluna de valor de A e a de B, renomeada). */
function itensGrafico(t: Tabela, colValor: string): ItemRanking[] {
  const jA = t.colunas.indexOf(colValor)
  const jB = t.colunas.findIndex((c) => c.startsWith(`${colValor} (`))
  // produtos: uma linha por produto e unidade, a unidade vai no rótulo
  const jUn = t.colunas.indexOf('Un')
  return t.linhas.slice(0, MAX_GRAFICO).map((l) => ({
    rotulo: jUn >= 0 && l[jUn] ? `${l[0]} (${l[jUn]})` : String(l[0]),
    valor: Number(l[jA] ?? 0),
    anterior: jB >= 0 ? Number(l[jB] ?? 0) : null,
  }))
}

/** Vendedores, Clientes e Produtos: Tabela | Gráfico. */
export function RankingPeriodo({ rel, ranking }: { rel: RespostaRelatorio; ranking: Ranking }) {
  const [vista, setVista] = useState<Vista>('tabela')
  const [busca, setBusca] = useState('')
  const t: Tabela = rel[ranking]
  const tFiltrada = useMemo(() => filtrarTabela(t, busca), [t, busca])
  const colValor = ranking === 'vendedores' && rel.filtro === 'Todos' ? 'Faturado' : 'Valor'
  const abas = [
    { value: 'tabela', label: 'Tabela', icon: <Table2 className="size-3.5" /> },
    { value: 'grafico', label: 'Gráfico', icon: <BarChart3 className="size-3.5" /> },
  ]
  const itens = itensGrafico(t, colValor)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <PageActionTabs tabs={abas} value={vista} onValueChange={(v) => setVista(v as Vista)} />
        {vista !== 'grafico' && (
          <PageActionSearch
            value={busca}
            onChange={setBusca}
            placeholder={BUSCA[ranking]}
            className="w-72"
          />
        )}
      </div>
      {vista === 'tabela' && (
        <RelatorioTabela
          tabela={tFiltrada}
          preencher
          vazio={busca ? 'Nada encontrado para a busca.' : undefined}
        />
      )}
      {vista === 'grafico' && (
        <GraficoMoldura
          titulo={`${itens.length < t.linhas.length ? `${itens.length} maiores ` : ''}${TITULO[ranking]} · ${colValor.toLowerCase()} (${rel.filtro === 'Todos' ? 'faturamento' : rel.filtro.toLowerCase()})`}
        >
          {itens.length ? (
            <GraficoRanking
              itens={itens}
              nomeA="Período todo"
              nomeB={null}
              formatar={fmtMoeda}
              formatarCurto={fmtMoedaCurta}
              cor={COR.azul}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Sem dados no período.
            </div>
          )}
        </GraficoMoldura>
      )}
    </div>
  )
}
