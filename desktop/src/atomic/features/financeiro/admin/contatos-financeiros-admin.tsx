import { useMemo, useState } from 'react'

import type { ResumoContato, TipoContatoFinanceiro } from '@server/api/api-tipos'
import { fmtMoeda, norm } from '@server/nucleo/utils'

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

import { PageActionSearch } from '@/atomic/components/page-actions/page-action-search'

import { cn } from '@/lib/tailwind/utils'

import {
  useContatosFinanceirosQuery,
  useSalvarContatoFinanceiroMutation,
} from '../hooks/queries/use-financeiro-queries'

const TIPOS: { value: TipoContatoFinanceiro; name: string }[] = [
  { value: 'cliente', name: 'Cliente' },
  { value: 'banco', name: 'Banco' },
  { value: 'transferencia', name: 'Transferência entre contas' },
  { value: 'fornecedor', name: 'Fornecedor' },
  { value: 'pessoal', name: 'Pessoal (folha, pró-labore)' },
  { value: 'impostos', name: 'Impostos e taxas' },
  { value: 'outro', name: 'Outro' },
  { value: 'nao_identificado', name: 'Não identificado' },
]
const SUGESTAO = '__sugestao'
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotuloMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`

function Linha({ c }: { c: ResumoContato }) {
  const salvar = useSalvarContatoFinanceiroMutation()
  return (
    <TableRow className={cn(c.tipo === 'nao_identificado' && 'bg-amber-500/10')}>
      <TableCell className="max-w-[360px] whitespace-normal">{c.nome}</TableCell>
      <TableCell className="text-right">{c.recebido ? fmtMoeda(c.recebido) : ''}</TableCell>
      <TableCell className="text-right">{c.pago ? fmtMoeda(c.pago) : ''}</TableCell>
      <TableCell className="text-muted-foreground">{c.meses.map(rotuloMes).join(', ')}</TableCell>
      <TableCell className="min-w-[240px]">
        <Select
          items={[[{ value: SUGESTAO, name: 'Sugestão do app' }], TIPOS]}
          separator
          disabled={salvar.isPending}
          value={c.tipo}
          onValueChange={(v) =>
            salvar.mutate({
              nome: c.nome,
              tipo: v === SUGESTAO ? null : (v as TipoContatoFinanceiro),
            })
          }
        />
      </TableCell>
      <TableCell className="text-muted-foreground">{c.origem}</TableCell>
    </TableRow>
  )
}

/**
 * Admin: contatos dos relatórios financeiros com o tipo (cliente, banco, fornecedor...). O app
 * sugere pelo nome; a equipe corrige. O tipo separa, nas entradas e saídas, o operacional
 * (clientes, fornecedores) do financeiro (bancos, transferências).
 */
export function ContatosFinanceirosAdmin() {
  const { data, isPending } = useContatosFinanceirosQuery()
  const [busca, setBusca] = useState('')
  const lista = useMemo(
    () =>
      (data ?? []).filter(
        (c) =>
          !busca ||
          norm(`${c.nome} ${TIPOS.find((t) => t.value === c.tipo)?.name}`).includes(norm(busca))
      ),
    [data, busca]
  )
  if (isPending || !data) return <Loading text="" className="h-48" />
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <PageActionSearch
          value={busca}
          onChange={setBusca}
          placeholder="Buscar contato ou tipo"
          className="w-72"
        />
        <p className="text-xs text-muted-foreground">
          Sugestão: nome de banco → Banco; recebimento de um nome que aparece nas notas, pedidos ou
          propostas → Cliente; outros recebimentos → Não identificado; guias (DARF, DARE...) →
          Impostos; outros pagamentos → Fornecedor.
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <TableBase>
          <TableHeader>
            <TableRow>
              <TableHead>Contato</TableHead>
              <TableHead className="text-right">Recebido</TableHead>
              <TableHead className="text-right">Pago</TableHead>
              <TableHead>Meses</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Origem</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lista.map((c) => (
              <Linha key={c.nome} c={c} />
            ))}
          </TableBody>
        </TableBase>
      </div>
    </div>
  )
}
