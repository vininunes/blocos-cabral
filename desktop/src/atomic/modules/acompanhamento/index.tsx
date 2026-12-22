import { useState } from 'react'

import type { FontePosicao, ResultadoPosicao } from '@server/api/api-tipos'
import { fmtData, fmtMoeda, fmtNum } from '@server/nucleo/utils'
import { CalendarClock, CircleAlert, CircleCheck, HardHat, Target, Truck } from 'lucide-react'

import { Loading } from '@/atomic/base-components/loading'

import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { AEntregar } from '@/atomic/features/pedidos/components/a-entregar'
import { Obras } from '@/atomic/features/pedidos/components/obras'
import { PeriodoAcompanhamento } from '@/atomic/features/pedidos/components/periodo-acompanhamento'
import { CarteiraPorIdade } from '@/atomic/features/propostas/components/carteira-por-idade'
import { Projecao } from '@/atomic/features/provisao/components/projecao'

import { diasDoPeriodo, type EstadoPeriodo } from '@/atomic/features/pedidos/helpers/periodo'

import { usePosicaoQuery } from '@/shared/posicao/hooks/use-posicao-query'

import { cn } from '@/lib/tailwind/utils'

/** Até quando cada fonte tem dados; atrasada = mais de 7 dias (ou o último mês fechado faltando). */
function DadosAte({ fontes, hoje }: { fontes: FontePosicao[]; hoje: string }) {
  const atrasadas = fontes.filter((f) => f.atrasada)
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-xs',
        atrasadas.length
          ? 'border-amber-500/40 bg-amber-500/10'
          : 'border-cabral-verde/30 bg-cabral-verde/5'
      )}
    >
      <CalendarClock className="size-4 shrink-0" />
      <span className="font-medium">Dados até</span>
      {fontes.map((f) => (
        <span
          key={f.nome}
          className={cn(
            'flex items-center gap-1 rounded-full border bg-background px-2 py-0.5',
            f.atrasada && 'border-amber-500/60'
          )}
          title={f.dias !== null ? `${fmtNum(f.dias)} dias atrás` : undefined}
        >
          {f.atrasada ? (
            <CircleAlert className="size-3.5 text-amber-600" />
          ) : (
            <CircleCheck className="size-3.5 text-cabral-verde" />
          )}
          {f.nome} {f.rotulo}
          {f.dias !== null && f.dias > 0 && ` (${fmtNum(f.dias)} d)`}
        </span>
      ))}
      <span className="text-muted-foreground">
        hoje é {fmtData(hoje)}
        {atrasadas.length > 0 &&
          ` · importe ${atrasadas.map((f) => f.nome.toLowerCase()).join(', ')} para atualizar a posição`}
      </span>
    </div>
  )
}

function Cartao({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-4 shadow-xs">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {titulo}
      </div>
      <div className="text-2xl font-bold tabular-nums text-primary dark:text-foreground">
        {valor}
      </div>
      {detalhe && <div className="text-xs text-muted-foreground">{detalhe}</div>}
    </div>
  )
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="border-b-2 border-primary pb-1 text-xs font-bold uppercase tracking-wider text-primary dark:border-foreground dark:text-foreground">
        {titulo}
      </h2>
      {children}
    </section>
  )
}

type Aba = 'futura' | 'entregar' | 'metas'
const ABAS = [
  { value: 'futura', label: 'Entregas planejadas', icon: <HardHat className="size-3.5" /> },
  { value: 'entregar', label: 'A entregar', icon: <Truck className="size-3.5" /> },
  { value: 'metas', label: 'Metas', icon: <Target className="size-3.5" /> },
]

/**
 * Entregas planejadas (obras: contrato 5922 baixado pelas remessas 5116, por cliente) e A entregar
 * (pedidos de proposta aprovada, por item) ficam em abas separadas: medem coisas diferentes e
 * uma venda de entrega futura pode aparecer nas duas. O período vale para as duas.
 */
function Abas({ referencia }: { referencia: string }) {
  const [aba, setAba] = useState<Aba>('futura')
  // padrão: o ano do último dia com dados
  const [estado, setEstado] = useState<EstadoPeriodo>({ tipo: 'Ano', ancora: referencia })
  const { de, ate } = diasDoPeriodo(estado, referencia)
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <PageActionTabs tabs={ABAS} value={aba} onValueChange={(v) => setAba(v as Aba)} />
        {aba !== 'metas' && (
          <PeriodoAcompanhamento estado={estado} onChange={setEstado} referencia={referencia} />
        )}
      </div>
      {aba === 'futura' && <Obras de={de} ate={ate} />}
      {aba === 'entregar' && <AEntregar de={de} ate={ate} />}
      {aba === 'metas' && <Projecao />}
    </section>
  )
}

function Conteudo({ p }: { p: ResultadoPosicao }) {
  const f = p.financeiroMes
  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-6 p-4">
      <DadosAte fontes={p.fontes} hoje={p.hoje} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Cartao
          titulo="Carteira em processo"
          valor={fmtMoeda(p.carteiraTotal?.valor ?? 0)}
          detalhe={
            p.carteiraTotal
              ? `${fmtNum(p.carteiraTotal.qtd)} propostas com até 90 dias` +
                (p.carteiraTotal.grandesQtd
                  ? ` · fora ${fmtNum(p.carteiraTotal.grandesQtd)} orçamentos grandes (${fmtMoeda(p.carteiraTotal.grandesValor)})`
                  : '')
              : undefined
          }
        />
        <Cartao
          titulo={f ? `Recebido em ${f.rotulo}` : 'Recebido no mês'}
          valor={f ? fmtMoeda(f.recebido) : '—'}
          detalhe={
            f ? `pago ${fmtMoeda(f.pago)} · saldo ${fmtMoeda(f.saldo)}` : 'sem relatório financeiro'
          }
        />
        <Cartao
          titulo="Posição em"
          valor={p.referencia ? fmtData(p.referencia) : '—'}
          detalhe="último dia que propostas, pedidos e notas cobrem"
        />
      </div>
      <Abas referencia={p.referencia ?? p.hoje} />
      {p.carteira && (
        <Secao titulo="Carteira em aberto">
          <CarteiraPorIdade evolucao={p.carteira} />
        </Secao>
      )}
    </div>
  )
}

/**
 * Acompanhamento: como estamos agora — sem período e sem comparação. A posição é a do último
 * dia com dados (tudo vem dos exports do Bling): a entregar (pedidos em aberto e entrega
 * futura), meta e projeção, carteira em aberto e o financeiro do último mês importado.
 */
export function Acompanhamento() {
  const { data, isPending } = usePosicaoQuery()
  if (isPending || !data) return <Loading text="" className="h-64" />
  return <Conteudo p={data} />
}
