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
  ListTree,
  Lock,
  LogOut,
  Receipt,
  Tags,
  Target,
  Users,
  Wallet,
} from 'lucide-react'

import { Button } from '@/atomic/base-components/button'
import { InputText } from '@/atomic/base-components/input-text'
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
import { FinanceiroAdmin } from '@/atomic/features/financeiro/admin/financeiro-admin'
import { PedidosAdmin } from '@/atomic/features/pedidos/admin/pedidos-admin'
import { ProdutosCfopAdmin } from '@/atomic/features/produtos/admin/produtos-cfop-admin'
import {
  ItensPropostasAdmin,
  PropostasAdmin,
} from '@/atomic/features/propostas/admin/propostas-admin'

import {
  useAdmin,
  useEntrarAdminMutation,
  useSairAdminMutation,
} from '@/shared/admin/hooks/use-admin'

type Aba = TabelaBanco | 'clientes' | 'provisao' | 'operacoes' | 'contatosFinanceiros'
const ICONES: Record<Aba, typeof Database> = {
  propostas: FileText,
  itensPropostas: ListTree,
  pedidos: ClipboardList,
  notas: Receipt,
  operacoes: Tags,
  financeiro: Wallet,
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
  'contatosFinanceiros',
  'produtosCfop',
  'clientes',
  'provisao',
  'arquivos',
]

/** Pede o código de admin; certo, libera a tela até fechar o app (ou "Sair do admin"). */
function EntrarAdmin() {
  const [codigo, setCodigo] = useState('')
  const entrar = useEntrarAdminMutation()
  const enviar = () => codigo && entrar.mutate(codigo, { onSettled: () => setCodigo('') })
  return (
    <div className="flex h-full items-center justify-center p-4">
      <form
        className="flex w-80 flex-col gap-3 rounded-lg border bg-card p-6 shadow-xs"
        onSubmit={(e) => {
          e.preventDefault()
          enviar()
        }}
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Lock className="size-4" /> Admin
        </div>
        <p className="text-xs text-muted-foreground">
          Tabelas da base, classificações, clientes, provisão, desfazer importação e restaurar
          backup. Para importar arquivos, use o botão Importar no topo.
        </p>
        <InputText
          type="password"
          autoFocus
          placeholder="Código de admin"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
        {entrar.isError && <p className="text-xs text-destructive">Código incorreto.</p>}
        <Button type="submit" disabled={!codigo || entrar.isPending}>
          Entrar
        </Button>
      </form>
    </div>
  )
}

/**
 * Admin (Banco de dados): período com dados de cada fonte e as páginas de cada feature —
 * tabelas de propostas, pedidos, notas e clientes, e os arquivos importados (base).
 */
export function Admin() {
  const admin = useAdmin()
  return admin ? <AdminLiberado /> : <EntrarAdmin />
}

function AdminLiberado() {
  const { data: estado } = useEstadoBancoQuery()
  const sair = useSairAdminMutation()
  const [aba, setAba] = useState<Aba>('propostas')
  if (!estado) return <Loading text="" className="h-64" />
  const linhas = Object.fromEntries(estado.tabelas.map((t) => [t.tabela, t]))

  return (
    // ocupa a janela inteira: cobertura e abas fixas, a tabela estica e rola por dentro
    <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-4 p-4">
      <div className="flex shrink-0 items-center justify-end gap-2">
        <RestaurarBackup />
        <Button variant="ghost" className="h-8" onClick={() => sair.mutate()}>
          <LogOut className="size-4" /> Sair do admin
        </Button>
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
        {aba === 'contatosFinanceiros' && <ContatosFinanceirosAdmin />}
        {aba === 'produtosCfop' && <ProdutosCfopAdmin />}
        {aba === 'clientes' && <ClientesAdmin />}
        {aba === 'provisao' && <ProvisaoClientes />}
        {aba === 'arquivos' && <ArquivosImportados />}
      </div>
    </div>
  )
}
