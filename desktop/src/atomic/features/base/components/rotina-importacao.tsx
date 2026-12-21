import type { FontePosicao, ResultadoPosicao } from '@server/api/api-tipos'
import { fmtData } from '@server/nucleo/utils'
import { CircleAlert, CircleCheck, ListChecks } from 'lucide-react'

import { Button } from '@/atomic/base-components/button'
import { FloatCard } from '@/atomic/base-components/float-card'
import { Popover, PopoverContent, PopoverTrigger } from '@/atomic/base-components/popover'

import { usePosicaoQuery } from '@/shared/posicao/hooks/use-posicao-query'

import { cn } from '@/lib/tailwind/utils'

import { ImportacaoDialog } from './importacao-dialog'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotuloMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`
const DIA_MS = 86_400_000
const isoDia = (d: Date) => d.toISOString().slice(0, 10)

/** Segunda-feira das últimas `n` semanas (a atual por último). */
function semanas(hoje: string, n = 6) {
  const d = new Date(`${hoje}T12:00:00Z`)
  const seg = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DIA_MS)
  return Array.from({ length: n }, (_, i) => {
    const ini = new Date(seg.getTime() - (n - 1 - i) * 7 * DIA_MS)
    return { ini: isoDia(ini), fim: isoDia(new Date(ini.getTime() + 6 * DIA_MS)) }
  })
}

/** Últimos `n` meses fechados (o anterior ao mês de hoje por último). */
function mesesFechados(hoje: string, n = 3) {
  let [a, m] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1]
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    if (m < 1) [a, m] = [a - 1, 12]
    out.unshift(`${a}-${String(m).padStart(2, '0')}`)
    m--
  }
  return out
}

function Marca({ ok, parcial }: { ok: boolean; parcial?: boolean }) {
  return ok ? (
    <CircleCheck className="size-3.5 text-cabral-verde" />
  ) : (
    <CircleAlert className={cn('size-3.5', parcial ? 'text-amber-500' : 'text-destructive')} />
  )
}

function Checklist({ p }: { p: ResultadoPosicao }) {
  const sem = semanas(p.hoje)
  const diarias = p.fontes.filter((f) => !f.mensal)
  const meses = mesesFechados(p.hoje)
  const fin = new Map(p.financeiroMeses.map((m) => [m.mes, m]))
  const th = 'px-1.5 py-1 text-[11px] font-medium text-muted-foreground'
  const td = 'px-1.5 py-1 text-center'
  return (
    <div className="space-y-3 text-xs">
      <div>
        <div className="mb-1 font-semibold">Semanal: orçamentos, vendas e notas</div>
        <table className="w-full">
          <thead>
            <tr>
              <th className={cn(th, 'text-left')}>Fonte</th>
              {sem.map((s) => (
                <th key={s.ini} className={th} title={`${fmtData(s.ini)} a ${fmtData(s.fim)}`}>
                  {s.ini.slice(8, 10)}/{s.ini.slice(5, 7)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {diarias.map((f: FontePosicao) => (
              <tr key={f.nome}>
                <td className="py-1 pr-2">{f.nome}</td>
                {sem.map((s) => {
                  const atual = s.fim >= p.hoje
                  const ok = !!f.ate && f.ate >= (atual ? s.ini : s.fim)
                  const parcial = !!f.ate && !ok && f.ate >= s.ini
                  return (
                    <td key={s.ini} className={td}>
                      <span className="inline-flex justify-center">
                        <Marca ok={ok} parcial={parcial} />
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <div className="mb-1 font-semibold">Mensal: financeiro e produtos × CFOP</div>
        <table className="w-full">
          <thead>
            <tr>
              <th className={cn(th, 'text-left')}>Relatório</th>
              {meses.map((m) => (
                <th key={m} className={th}>
                  {rotuloMes(m)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Recebimentos', 'recebimentos'],
                ['Pagamentos', 'pagamentos'],
                ['Por conta', 'contas'],
              ] as const
            ).map(([rot, k]) => (
              <tr key={k}>
                <td className="py-1 pr-2">{rot}</td>
                {meses.map((m) => (
                  <td key={m} className={td}>
                    <span className="inline-flex justify-center">
                      <Marca ok={!!fin.get(m)?.[k]} parcial={k === 'contas'} />
                    </span>
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className="py-1 pr-2">Produtos × CFOP (opcional)</td>
              {meses.map((m) => (
                <td key={m} className={td}>
                  <span className="inline-flex justify-center">
                    <Marca ok={p.produtosCfopMeses.includes(m)} parcial />
                  </span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-muted-foreground">
        Orçamentos, vendas e notas: exportar do Bling toda semana. Recebimentos e pagamentos: no
        início de cada mês, o mês anterior (por contato e por conta financeira) e, se quiser
        conferir o CFOP, o relatório de notas por produto do mês.
      </p>
    </div>
  )
}

/**
 * Rotina de importação: indicador no topo ("dados em dia" ou quantas fontes atrasadas) que abre
 * o checklist semanal (orçamentos, vendas, notas) e mensal (financeiro), com o botão Importar.
 * O app depende só desses exports: o checklist mostra o que falta inserir.
 */
export function RotinaImportacao() {
  const { data } = usePosicaoQuery()
  if (!data) return null
  const atrasadas = data.fontes.filter((f) => f.atrasada)
  return (
    <Popover>
      <FloatCard className="flex h-9 items-center px-1">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 gap-1.5 rounded-lg px-2.5 text-xs',
              atrasadas.length ? 'text-amber-700 dark:text-amber-400' : 'text-cabral-verde'
            )}
          >
            {atrasadas.length ? (
              <CircleAlert className="size-3.5" />
            ) : (
              <ListChecks className="size-3.5" />
            )}
            {atrasadas.length
              ? `${atrasadas.length} ${atrasadas.length === 1 ? 'fonte atrasada' : 'fontes atrasadas'}`
              : 'Dados em dia'}
          </Button>
        </PopoverTrigger>
      </FloatCard>
      <PopoverContent align="end" className="w-[460px] space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold">Rotina de importação</div>
          <ImportacaoDialog variante="outline" rotulo="Importar" />
        </div>
        <ul className="space-y-1 text-xs">
          {data.fontes.map((f) => (
            <li key={f.nome} className="flex items-center gap-2">
              <Marca ok={!f.atrasada} parcial />
              <span className="font-medium">{f.nome}</span>
              <span className="text-muted-foreground">
                {f.rotulo}
                {f.dias !== null && f.dias > 0 && ` · ${f.dias} dias atrás`}
              </span>
            </li>
          ))}
        </ul>
        <Checklist p={data} />
      </PopoverContent>
    </Popover>
  )
}
