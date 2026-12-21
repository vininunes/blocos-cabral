import { useState } from 'react'

import type { TabelaBanco } from '@server/api/api-tipos'
import { fmtNum } from '@server/nucleo/utils'
import {
  Barcode,
  Building2,
  ClipboardList,
  Database,
  FileStack,
  FileText,
  ListOrdered,
  ListTree,
  Receipt,
  Tags,
  Target,
  Users,
  Wallet,
} from 'lucide-react'

import { Loading } from '@/atomic/base-components/loading'

import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { ProvisaoClientes } from '@/atomic/features/provisao/components/provisao-clientes'

import { useEstadoBancoQuery } from '@/atomic/features/base/hooks/queries/use-base-queries'

import { ArquivosImportados } from '@/atomic/features/base/admin/arquivos-importados'
import { CoberturaBase } from '@/atomic/features/base/admin/cobertura'
import { RestaurarBackup } from '@/atomic/features/base/admin/restaurar-backup'
import { ClientesAdmin } from '@/atomic/features/clientes/admin/clientes-admin'
import { NotasAdmin } from '@/atomic/features/faturamento/admin/notas-admin'
import { OperacoesAdmin } from '@/atomic/features/faturamento/admin/operacoes-admin'
import { ContatosFinanceirosAdmin } from '@/atomic/features/financeiro/admin/contatos-financeiros-admin'
import {
  FinanceiroAdmin,
  FinanceiroDetalheAdmin,
} from '@/atomic/features/financeiro/admin/financeiro-admin'
import { PedidosAdmin } from '@/atomic/features/pedidos/admin/pedidos-admin'
import { ProdutosCfopAdmin } from '@/atomic/features/produtos/admin/produtos-cfop-admin'
import {
  ItensPropostasAdmin,
  PropostasAdmin,
} from '@/atomic/features/propostas/admin/propostas-admin'

type Aba = TabelaBanco | 'clientes' | 'provisao' | 'operacoes' | 'contatosFinanceiros'
const ICONES: Record<Aba, typeof Database> = {
  propostas: FileText,
  itensPropostas: ListTree,
  pedidos: ClipboardList,
  notas: Receipt,
  operacoes: Tags,
  financeiro: Wallet,
  financeiroDetalhe: ListOrdered,
  produtosCfop: Barcode,
  contatosFinanceiros: Users,
  clientes: Building2,
  provisao: Target,
  arquivos: FileStack,
}
const ORDEM: Aba[] = [
  'propostas',
  'itensPropostas',
  'pedidos',
  'notas',
  'operacoes',
  'financeiro',
  'financeiroDetalhe',
  'contatosFinanceiros',
  'produtosCfop',
  'clientes',
  'provisao',
  'arquivos',
]

/**
 * Admin (Banco de dados): período com dados de cada fonte e as páginas de cada feature —
 * tabelas de propostas, pedidos, notas e clientes, e os arquivos importados (base).
 */
export function Admin() {
  const { data: estado } = useEstadoBancoQuery()
  const [aba, setAba] = useState<Aba>('propostas')
  if (!estado) return <Loading text="" className="h-64" />
  const linhas = Object.fromEntries(estado.tabelas.map((t) => [t.tabela, t]))

  return (
    // ocupa a janela inteira: cobertura e abas fixas, a tabela estica e rola por dentro
    <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-4 p-4">
      <div className="flex shrink-0 items-center justify-end gap-2">
        <RestaurarBackup />
      </div>
      <CoberturaBase estado={estado} />
      <div className="flex shrink-0 overflow-x-auto">
        <PageActionTabs
          tabs={ORDEM.map((t) => {
            const Icone = ICONES[t]
            return {
              value: t,
              label:
                t === 'operacoes'
                  ? 'Operações das notas'
                  : t === 'contatosFinanceiros'
                    ? 'Contatos financeiros'
                    : t === 'provisao'
                      ? 'Provisão'
                      : `${linhas[t]?.nome ?? t} (${fmtNum(linhas[t]?.linhas ?? 0)})`,
              icon: <Icone className="size-3.5" />,
            }
          })}
          value={aba}
          onValueChange={(v) => setAba(v as Aba)}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {aba === 'propostas' && <PropostasAdmin />}
        {aba === 'itensPropostas' && <ItensPropostasAdmin />}
        {aba === 'pedidos' && <PedidosAdmin />}
        {aba === 'notas' && <NotasAdmin />}
        {aba === 'operacoes' && <OperacoesAdmin />}
        {aba === 'financeiro' && <FinanceiroAdmin />}
        {aba === 'financeiroDetalhe' && <FinanceiroDetalheAdmin />}
        {aba === 'contatosFinanceiros' && <ContatosFinanceirosAdmin />}
        {aba === 'produtosCfop' && <ProdutosCfopAdmin />}
        {aba === 'clientes' && <ClientesAdmin />}
        {aba === 'provisao' && <ProvisaoClientes />}
        {aba === 'arquivos' && <ArquivosImportados />}
      </div>
    </div>
  )
}
