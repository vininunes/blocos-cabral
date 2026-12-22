import { Loading } from '@/atomic/base-components/loading'

import { cn } from '@/lib/tailwind/utils'

import { useAEntregarQuery } from '../hooks/queries/use-obras-queries'
import { AcompanhamentoPedidos } from './acompanhamento'

/** Pedidos a entregar ativos no período: feitos até o fim dele e não concluídos antes do início. */
export function AEntregar({ de, ate }: { de: string; ate: string }) {
  const { data, isPending, isFetching } = useAEntregarQuery(de, ate)
  if (isPending || !data) return <Loading text="" className="h-32" />
  return (
    <div className={cn('transition-opacity', isFetching && 'opacity-60')}>
      <AcompanhamentoPedidos ac={data} />
    </div>
  )
}
