import { useMemo, useState } from 'react'

import type { Obra, SituacaoObra } from '@server/api/api-tipos'
import { fmtData, fmtMoeda, fmtNum, fmtPct } from '@server/nucleo/utils'
import { HardHat } from 'lucide-react'

import { Loading } from '@/atomic/base-components/loading'

import { DetailsEmptyState } from '@/atomic/components/empty-state/details-empty-state'
import { PageActionSearch } from '@/atomic/components/page-actions/page-action-search'
import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { cn } from '@/lib/tailwind/utils'

import { terminoDe } from '../helpers/obra'
import { useObrasQuery } from '../hooks/queries/use-obras-queries'
import { EditarDatasObra } from './datas-obra'

type Filtro = 'todas' | SituacaoObra
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'Em andamento', label: 'Em andamento' },
  { value: 'Em atraso', label: 'Em atraso' },
  { value: 'Terminada', label: 'Terminadas' },
]

const COR: Record<SituacaoObra, string> = {
  'Em andamento': 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'Em atraso': 'bg-destructive/15 text-destructive',
  Terminada: 'bg-cabral-verde/15 text-cabral-verde',
}

const th = 'px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-muted-foreground'
const td = 'px-3 py-1.5 text-sm whitespace-nowrap'
const num = 'text-right tabular-nums'

/** Dias corridos de `de` até `ate` ('AAAA-MM-DD'). */
const dias = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000)

/** Data da obra: texto (— vazia); `*` quando definida pela equipe, com a origem no hover. */
function DataObra({
  valor,
  editada,
  dica,
}: {
  valor: string | null
  editada: boolean
  dica: string
}) {
  if (!valor) return <span className="text-muted-foreground">—</span>
  return (
    <span
      className={cn('tabular-nums', editada && 'font-medium text-primary dark:text-foreground')}
      title={dica}
    >
      {fmtData(valor)}
      {editada && <span className="ml-0.5 align-super text-[10px]">*</span>}
    </span>
  )
}

/** Prazo: dias entre o início e o término (em aberto e passada a data: em atraso). */
function Prazo({ o }: { o: Obra }) {
  const fim = terminoDe(o)
  if (!fim) return <span className="text-muted-foreground">—</span>
  const atraso = o.situacao === 'Em atraso' && o.dias_previsao !== null ? -o.dias_previsao : 0
  return (
    <span
      className={cn('tabular-nums', atraso > 0 && 'font-semibold text-destructive')}
      title={
        atraso > 0
          ? `${fmtNum(atraso)} dias de atraso`
          : o.situacao !== 'Terminada' && o.dias_previsao !== null
            ? o.dias_previsao === 0
              ? 'termina hoje'
              : `faltam ${fmtNum(o.dias_previsao)} dias`
            : undefined
      }
    >
      {fmtNum(dias(o.inicio, fim))} dias
    </span>
  )
}

/**
 * Obras = contratos de entrega futura (simples faturamento 5922 baixado pelas remessas 5116),
 * ativas no período escolhido, com a previsão de término definida pela equipe.
 */
export function Obras({ de, ate }: { de: string; ate: string }) {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [busca, setBusca] = useState('')
  const { data, isPending, isFetching } = useObrasQuery(de, ate)

  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return (data?.obras ?? []).filter(
      (o) =>
        (filtro === 'todas' || o.situacao === filtro) && (!b || o.cliente.toLowerCase().includes(b))
    )
  }, [data, filtro, busca])

  const contagem = (f: Filtro) =>
    (data?.obras ?? []).filter((o) => f === 'todas' || o.situacao === f).length
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <PageActionTabs
          tabs={FILTROS.map((f) => ({
            value: f.value,
            label: `${f.label} (${contagem(f.value)})`,
          }))}
          value={filtro}
          onValueChange={(v) => setFiltro(v as Filtro)}
        />
        <PageActionSearch
          value={busca}
          onChange={setBusca}
          placeholder="Buscar cliente"
          className="w-60"
        />
      </div>

      {isPending ? (
        <Loading text="" className="h-32" />
      ) : !data?.obras.length ? (
        <DetailsEmptyState
          className="h-auto py-6"
          icon={<HardHat />}
          title="Nenhuma obra ativa no período"
          description="Obras são os contratos de entrega futura: começam no simples faturamento (5922) e terminam quando as remessas (5116) zeram o saldo."
        />
      ) : (
        <>
          <div
            className={cn(
              'overflow-x-auto rounded-lg border bg-card transition-opacity',
              isFetching && 'opacity-60'
            )}
          >
            {/* sem quebra de linha: a tabela rola na horizontal */}
            <table className="w-full min-w-max border-collapse">
              <thead>
                <tr className="bg-muted/50">
                  <th className={th}>Situação</th>
                  <th className={th}>Cliente</th>
                  <th className={th}>Início</th>
                  <th className={th}>Término</th>
                  <th className={cn(th, 'text-right')}>Prazo</th>
                  <th className={cn(th, 'text-right')}>Contratado (5922)</th>
                  <th className={cn(th, 'text-right')}>Entregue (5116)</th>
                  <th className={cn(th, 'text-right')}>Saldo a entregar</th>
                  <th className={cn(th, 'text-right')}>% entregue</th>
                  <th className={th}>Última remessa</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((o) => (
                  <tr key={o.chave} className="group border-t hover:bg-muted/30">
                    <td className={td}>
                      <span
                        className={cn('rounded px-1.5 py-0.5 text-xs font-medium', COR[o.situacao])}
                      >
                        {o.situacao}
                      </span>
                    </td>
                    <td className={cn(td, 'font-medium')}>{o.cliente}</td>
                    <td className={td}>
                      <DataObra
                        valor={o.inicio}
                        editada={o.inicio_editado}
                        dica={
                          o.inicio_editado
                            ? `Definido pela equipe · pelas notas: ${fmtData(o.inicio_auto)}`
                            : '1º simples faturamento (5922)'
                        }
                      />
                    </td>
                    <td className={cn(td, 'py-0.5')}>
                      <div className="flex items-center gap-1">
                        <DataObra
                          valor={terminoDe(o)}
                          editada={!!o.previsao}
                          dica={
                            o.previsao
                              ? `Definido pela equipe${o.termino ? ` · saldo zerou em ${fmtData(o.termino)}` : ''}`
                              : 'Dia em que as remessas (5116) zeraram o saldo'
                          }
                        />
                        <EditarDatasObra obra={o} />
                      </div>
                    </td>
                    <td className={cn(td, num)}>
                      <Prazo o={o} />
                    </td>
                    <td className={cn(td, num)}>{fmtMoeda(o.contratado)}</td>
                    <td className={cn(td, num)}>{fmtMoeda(o.entregue)}</td>
                    <td className={cn(td, num, 'font-semibold')}>{fmtMoeda(o.saldo)}</td>
                    <td className={cn(td, num)}>{fmtPct(o.pct_entregue, 0)}</td>
                    <td className={td}>{o.ultima_remessa ? fmtData(o.ultima_remessa) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t font-semibold">
                <tr>
                  <td className={td} colSpan={2}>
                    {fmtNum(data.totais.obras)} obras no período
                  </td>
                  <td className={td} colSpan={3} />
                  <td className={cn(td, num)}>{fmtMoeda(data.totais.contratado)}</td>
                  <td className={cn(td, num)}>{fmtMoeda(data.totais.entregue)}</td>
                  <td className={cn(td, num)}>{fmtMoeda(data.totais.saldo)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Obras ativas no período: começaram até o fim dele e não terminaram antes do início.
            Começa no 1º simples faturamento (5922) do cliente e termina quando as remessas (5116)
            zeram o saldo. Início e término podem ser trocados pela equipe (lápis ao passar o
            mouse); o prazo são os dias entre os dois. Passado o término com saldo a entregar, a
            obra fica em atraso. Posição em {fmtData(data.referencia)}.
          </p>
        </>
      )}
    </div>
  )
}
