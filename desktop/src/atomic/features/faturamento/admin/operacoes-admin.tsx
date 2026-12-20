import type { ClasseOperacao, ResumoOperacao } from '@server/api/api-tipos'
import { fmtData, fmtMoeda, fmtNum } from '@server/nucleo/utils'

import { Loading } from '@/atomic/base-components/loading'
import { Select } from '@/atomic/base-components/select'
import {
  TableBase,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/atomic/base-components/table-base'

import { cn } from '@/lib/tailwind/utils'

import {
  useOperacoesQuery,
  useSalvarRegraOperacaoMutation,
} from '../hooks/queries/use-operacoes-queries'

const CLASSES: { value: ClasseOperacao; name: string }[] = [
  { value: 'venda', name: 'Venda' },
  { value: 'entrega_futura', name: 'Venda – entrega futura (5116)' },
  { value: 'simples_faturamento', name: 'Simples faturamento (5922)' },
  { value: 'outras_saidas', name: 'Outras saídas' },
  { value: 'devolucao', name: 'Devolução' },
]
const PADRAO = '__padrao'

function LinhaOperacao({ r }: { r: ResumoOperacao }) {
  const salvar = useSalvarRegraOperacaoMutation()
  const semClasse = r.classe === 'sem_classe'
  return (
    <TableRow className={cn(semClasse && 'bg-amber-500/10')}>
      <TableCell className="max-w-[360px] whitespace-normal">{r.operacao}</TableCell>
      <TableCell>{r.cfop || '—'}</TableCell>
      <TableCell className="text-right">{fmtNum(r.notas)}</TableCell>
      <TableCell className="text-right">{fmtMoeda(r.valor)}</TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {r.inicio ? `${fmtData(r.inicio)} a ${fmtData(r.fim)}` : '—'}
      </TableCell>
      <TableCell className="min-w-[250px]">
        <Select
          items={[
            [{ value: PADRAO, name: 'Classificação padrão' }],
            CLASSES.map((c) => ({ value: c.value, name: c.name })),
          ]}
          separator
          disabled={salvar.isPending}
          placeholder="Sem classe"
          value={r.origem === 'equipe' ? r.classe : semClasse ? undefined : r.classe}
          onValueChange={(v) =>
            salvar.mutate({
              operacao: r.operacao,
              classe: v === PADRAO ? null : (v as ClasseOperacao),
            })
          }
        />
      </TableCell>
      <TableCell className="text-muted-foreground">{r.origem}</TableCell>
      <TableCell
        className={cn('font-medium', r.conta ? 'text-cabral-verde' : 'text-muted-foreground')}
      >
        {r.conta ? 'Sim' : 'Não'}
      </TableCell>
    </TableRow>
  )
}

/**
 * Admin: as operações (natureza da operação) das notas, com a classe de cada uma. Faturamento =
 * Venda + Venda de entrega futura (5116). A equipe pode trocar a classe de uma operação;
 * "Classificação padrão" volta para a regra do app.
 */
export function OperacoesAdmin() {
  const { data, isPending } = useOperacoesQuery()
  if (isPending || !data) return <Loading text="" className="h-48" />
  const total = data.reduce((s, r) => s + r.valor, 0)
  const faturado = data.filter((r) => r.conta).reduce((s, r) => s + r.valor, 0)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
      <p className="shrink-0 text-xs text-muted-foreground">
        Cada nota entra no faturamento pela natureza da operação (o PDF do Bling não traz o CFOP; o
        código é de referência). Faturamento = Venda + Venda de entrega futura (5116):{' '}
        {fmtMoeda(faturado)} de {fmtMoeda(total)} em notas na base. Operação sem classe fica fora
        até ser classificada.
      </p>
      <TableBase>
        <TableHeader>
          <TableRow>
            <TableHead>Operação</TableHead>
            <TableHead>CFOP (ref.)</TableHead>
            <TableHead className="text-right">Notas</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead>Período</TableHead>
            <TableHead>Classe</TableHead>
            <TableHead>Origem</TableHead>
            <TableHead>No faturamento</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((r) => (
            <LinhaOperacao key={r.operacao} r={r} />
          ))}
        </TableBody>
      </TableBase>
    </div>
  )
}
