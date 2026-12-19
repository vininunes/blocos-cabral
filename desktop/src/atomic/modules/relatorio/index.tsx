import { useAtom } from 'jotai'
import { Database, FileSpreadsheet } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/atomic/base-components/button'
import { Loading } from '@/atomic/base-components/loading'

import { DetailsEmptyState } from '@/atomic/components/empty-state/details-empty-state'
import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { RankingClientes } from '@/atomic/features/clientes/components/ranking-clientes'
import { AvisoOperacoesSemClasse } from '@/atomic/features/faturamento/components/aviso-operacoes-sem-classe'
import { FinanceiroAba } from '@/atomic/features/financeiro/components/financeiro-aba'
import { KpisCartoes } from '@/atomic/features/kpis/components/kpis-cartoes'
import { AcompanhamentoPedidos } from '@/atomic/features/pedidos/components/acompanhamento'
import { PedidosLista } from '@/atomic/features/pedidos/components/pedidos-lista'
import { RankingProdutos } from '@/atomic/features/produtos/components/ranking-produtos'
import { ProvisaoAba } from '@/atomic/features/provisao/components/provisao'
import { RankingVendedores } from '@/atomic/features/vendedores/components/ranking-vendedores'

import {
  useEstadoBaseQuery,
  useRelatorioQuery,
} from '@/shared/relatorio/hooks/queries/use-relatorio-queries'

import { RelatorioDetalhamento } from './components/aba-detalhamento'
import { RelatorioVisaoGeral } from './components/aba-visao-geral'
import { RelatorioCoberturaAviso } from './components/barra-periodo/relatorio-cobertura-aviso'
import {
  RelatorioFiltrosAcoes,
  RelatorioFiltroStatus,
  RelatorioTipoPeriodo,
} from './components/barra-periodo/relatorio-filtros-barra'
import { RelatorioPeriodoFaixa } from './components/barra-periodo/relatorio-periodo-faixa'
import { RELATORIO_TABS, type RelatorioTab } from './constants/relatorio-tabs'
import { relatorioTabAtom } from './store/relatorio-state'

function Conteudo() {
  const { t } = useTranslation()
  const [tab, setTab] = useAtom(relatorioTabAtom)
  const { data: rel, isFetching, isPending } = useRelatorioQuery()
  const { data: estado } = useEstadoBaseQuery()

  if (isPending || !rel) return <Loading text="Calculando o relatório…" className="h-64" />
  return (
    <div className="flex h-full flex-col">
      {/* abas e filtros fixos no topo; só o conteúdo da aba rola */}
      <div className="shrink-0 space-y-2 border-b border-border px-4 pt-3 pb-3">
        {/* abas à esquerda e os filtros (page actions em float card) à direita */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PageActionTabs
            tabs={RELATORIO_TABS.map(({ value, icon: Icon }) => ({
              value,
              label: t(`relatorio.abas.${value}`),
              icon: <Icon className="size-3.5" />,
            }))}
            value={tab}
            onValueChange={(value) => setTab(value as RelatorioTab)}
          />
          <RelatorioFiltrosAcoes periodoB={rel.b} semComparacao={rel.a.tipo === 'Todo o período'} />
        </div>
        <div className="flex flex-wrap items-stretch gap-2">
          <RelatorioFiltroStatus />
          <RelatorioTipoPeriodo periodoA={rel.a} />
          <RelatorioPeriodoFaixa rel={rel} carregando={isFetching} />
        </div>
        <RelatorioCoberturaAviso rel={rel} />
        <AvisoOperacoesSemClasse operacoes={estado?.operacoesSemClasse ?? []} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
        {tab === 'indicadores' && <KpisCartoes rel={rel} />}
        {tab === 'visao-geral' && <RelatorioVisaoGeral rel={rel} />}
        {tab === 'pedidos' && <PedidosLista rel={rel} />}
        {tab === 'acompanhamento' && <AcompanhamentoPedidos rel={rel} />}
        {tab === 'vendedores' && <RankingVendedores rel={rel} />}
        {tab === 'clientes' && <RankingClientes rel={rel} />}
        {tab === 'produtos' && <RankingProdutos rel={rel} />}
        {tab === 'provisao' && <ProvisaoAba rel={rel} />}
        {tab === 'financeiro' && <FinanceiroAba rel={rel} />}
        {tab === 'detalhamento' && <RelatorioDetalhamento rel={rel} />}
      </div>
    </div>
  )
}

/** Relatório de Operações: barra de período, abas e o conteúdo da aba aberta. */
export function Relatorio({ onIrAdmin }: { onIrAdmin: () => void }) {
  const { t } = useTranslation()
  const { data: estado } = useEstadoBaseQuery()
  if (!estado) return <Loading text="" className="h-64" />
  if (estado.vazia)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <DetailsEmptyState
          className="h-auto"
          icon={<FileSpreadsheet />}
          title={t('relatorio.vazio.titulo')}
          description={t('relatorio.vazio.descricao')}
        />
        <Button onClick={onIrAdmin}>
          <Database className="size-4" /> {t('relatorio.vazio.irBanco')}
        </Button>
      </div>
    )
  return <Conteudo />
}
