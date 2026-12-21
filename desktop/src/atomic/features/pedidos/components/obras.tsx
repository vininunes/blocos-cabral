import { useEffect, useMemo, useState } from 'react'

import type { Obra, SituacaoObra } from '@server/api/api-tipos'
import { fmtData, fmtMoeda, fmtNum, fmtPct } from '@server/nucleo/utils'
import { HardHat } from 'lucide-react'

import { Button } from '@/atomic/base-components/button'
import { InputText } from '@/atomic/base-components/input-text'
import { Loading } from '@/atomic/base-components/loading'

import { DetailsEmptyState } from '@/atomic/components/empty-state/details-empty-state'
import { PageActionSearch } from '@/atomic/components/page-actions/page-action-search'
import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { cn } from '@/lib/tailwind/utils'

import { useObrasQuery, useSalvarPrevisaoObraMutation } from '../hooks/queries/use-obras-queries'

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

const th = 'px-3 py-2 text-left text-xs font-semibold text-muted-foreground'
const td = 'px-3 py-1.5 text-sm'
const num = 'text-right tabular-nums'

const iso = (d: Date) => d.toISOString().slice(0, 10)
const inicioDoAno = () => `${new Date().getFullYear()}-01-01`

/** Previsão de término: data editável (grava ao mudar; vazia apaga). */
function Previsao({ obra }: { obra: Obra }) {
  const salvar = useSalvarPrevisaoObraMutation()
  const [valor, setValor] = useState(obra.previsao ?? '')
  useEffect(() => setValor(obra.previsao ?? ''), [obra.previsao])
  const gravar = (data: string) => {
    if (data === (obra.previsao ?? '')) return
    salvar.mutate({ chave: obra.chave, cliente: obra.cliente, data: data || null })
  }
  return (
    <InputText
      type="date"
      className="h-7 w-36 text-xs"
      value={valor}
      disabled={salvar.isPending}
      onChange={(e) => setValor(e.target.value)}
      onBlur={() => gravar(valor)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

function Dias({ o }: { o: Obra }) {
  if (o.situacao === 'Terminada' || o.dias_previsao === null)
    return <span className="text-muted-foreground">—</span>
  const d = o.dias_previsao
  return (
    <span className={cn(d < 0 && 'font-semibold text-destructive')}>
      {d < 0 ? `${fmtNum(-d)} dias atrasada` : d === 0 ? 'hoje' : `faltam ${fmtNum(d)} dias`}
    </span>
  )
}

/**
 * Obras = contratos de entrega futura (simples faturamento 5922 baixado pelas remessas 5116),
 * ativas no período escolhido, com a previsão de término definida pela equipe.
 */
export function Obras() {
  const [de, setDe] = useState(inicioDoAno)
  const [ate, setAte] = useState(() => iso(new Date()))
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
  const atalho = (meses: number | null) => {
    const fim = data?.referencia ?? iso(new Date())
    setAte(fim)
    if (meses === null) setDe('2000-01-01')
    else {
      const d = new Date(`${fim}T12:00:00Z`)
      d.setUTCMonth(d.getUTCMonth() - meses)
      setDe(iso(d))
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Período</span>
          <InputText
            type="date"
            className="h-8 w-36 text-xs"
            value={de}
            max={ate}
            onChange={(e) => e.target.value && setDe(e.target.value)}
          />
          <span className="text-muted-foreground">a</span>
          <InputText
            type="date"
            className="h-8 w-36 text-xs"
            value={ate}
            min={de}
            onChange={(e) => e.target.value && setAte(e.target.value)}
          />
        </div>
        <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => atalho(3)}>
          3 meses
        </Button>
        <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => atalho(12)}>
          12 meses
        </Button>
        <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => atalho(null)}>
          Tudo
        </Button>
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
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-muted/50">
                  <th className={th}>Cliente</th>
                  <th className={th}>Início</th>
                  <th className={cn(th, 'text-right')}>Contratado (5922)</th>
                  <th className={cn(th, 'text-right')}>Entregue (5116)</th>
                  <th className={cn(th, 'text-right')}>Saldo a entregar</th>
                  <th className={cn(th, 'text-right')}>% entregue</th>
                  <th className={th}>Última remessa</th>
                  <th className={th}>Término</th>
                  <th className={th}>Previsão de término</th>
                  <th className={th}>Prazo</th>
                  <th className={th}>Situação</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((o) => (
                  <tr key={o.chave} className="border-t hover:bg-muted/30">
                    <td className={cn(td, 'font-medium')}>{o.cliente}</td>
                    <td className={td}>{fmtData(o.inicio)}</td>
                    <td className={cn(td, num)}>{fmtMoeda(o.contratado)}</td>
                    <td className={cn(td, num)}>{fmtMoeda(o.entregue)}</td>
                    <td className={cn(td, num, 'font-semibold')}>{fmtMoeda(o.saldo)}</td>
                    <td className={cn(td, num)}>{fmtPct(o.pct_entregue, 0)}</td>
                    <td className={td}>{o.ultima_remessa ? fmtData(o.ultima_remessa) : '—'}</td>
                    <td className={td}>{o.termino ? fmtData(o.termino) : '—'}</td>
                    <td className={cn(td, 'py-1')}>
                      <Previsao obra={o} />
                    </td>
                    <td className={cn(td, 'text-xs')}>
                      <Dias o={o} />
                    </td>
                    <td className={td}>
                      <span
                        className={cn('rounded px-1.5 py-0.5 text-xs font-medium', COR[o.situacao])}
                      >
                        {o.situacao}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t font-semibold">
                <tr>
                  <td className={td}>{fmtNum(data.totais.obras)} obras no período</td>
                  <td className={td} />
                  <td className={cn(td, num)}>{fmtMoeda(data.totais.contratado)}</td>
                  <td className={cn(td, num)}>{fmtMoeda(data.totais.entregue)}</td>
                  <td className={cn(td, num)}>{fmtMoeda(data.totais.saldo)}</td>
                  <td colSpan={6} />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Obras ativas no período: começaram até o fim dele e não terminaram antes do início.
            Começa no 1º simples faturamento (5922) do cliente e termina quando as remessas (5116)
            zeram o saldo. A previsão de término é da equipe: passada a data com saldo a entregar, a
            obra fica em atraso. Posição em {fmtData(data.referencia)}.
          </p>
        </>
      )}
    </div>
  )
}
