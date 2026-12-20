import { useMemo, useState } from 'react'

import type { KpiJson, RespostaRelatorio, ResultadoFinanceiro, Tabela } from '@server/api/api-tipos'
import { Info, Wallet } from 'lucide-react'

import { DetailsEmptyState } from '@/atomic/components/empty-state/details-empty-state'
import { PageActionSearch } from '@/atomic/components/page-actions/page-action-search'

import { KpiDestaque } from '@/atomic/features/kpis/components/kpi-destaque'

import { RelatorioTabela } from '@/shared/tabela/components/relatorio-tabela'
import { filtrarTabela } from '@/shared/tabela/helpers/filtrar-tabela'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotuloMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`

/** Cartão no formato dos KPIs (A x B) a partir de dois valores. */
function kpi(nome: string, atual: number, anterior: number | null, inverso = false): KpiJson {
  const delta = anterior === null ? null : atual - anterior
  return {
    nome,
    atual,
    anterior,
    formato: 'moeda',
    inverso,
    delta,
    variacao: anterior ? atual / anterior - 1 : null,
    melhorou: delta ? delta > 0 !== inverso : null,
  }
}

function Secao({
  titulo,
  nota,
  children,
}: {
  titulo: string
  nota?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{titulo}</h3>
      {children}
      {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
    </section>
  )
}

function Conciliacao({ t }: { t: Tabela }) {
  const [busca, setBusca] = useState('')
  const filtrada = useMemo(() => filtrarTabela(t, busca), [t, busca])
  return (
    <Secao
      titulo="Conciliação por cliente: recebido x faturado"
      nota="Faturado e recebido do mesmo mês não batem por causa do prazo de pagamento: compare o recebido com o faturado do período e dos 2 meses antes. Adiantamento de entrega futura: o cliente pagou o simples faturamento (5922) e o material ainda não saiu (o faturamento conta nas remessas 5116). O relatório do Bling não diz qual nota foi paga: a conciliação é por cliente e por mês, pelo nome."
    >
      <PageActionSearch
        value={busca}
        onChange={setBusca}
        placeholder="Buscar cliente ou situação"
        className="w-72"
      />
      <RelatorioTabela tabela={filtrada} alturaMax={420} />
    </Secao>
  )
}

/**
 * Financeiro: recebimentos e pagamentos dos meses do período (relatórios mensais do Bling),
 * por tipo de contato e por conta, maiores pagadores e fornecedores, e a conciliação do
 * recebido com o faturamento.
 */
export function FinanceiroAba({ rel }: { rel: RespostaRelatorio }) {
  const f: ResultadoFinanceiro | null = rel.financeiro
  if (!f)
    return (
      <DetailsEmptyState
        className="h-64"
        icon={<Wallet />}
        title="Nenhum relatório financeiro importado"
        description="Importe os relatórios de Recebimentos e de Pagamentos do Bling (PDF, um por mês) em Banco de dados → Arquivos importados."
      />
    )
  const b = rel.compara ? f.b : null
  const cartoes = [
    kpi('Recebido', f.a.recebido, b?.recebido ?? null),
    kpi('Pago', f.a.pago, b?.pago ?? null, true),
    kpi('Saldo (recebido − pago)', f.a.saldo, b?.saldo ?? null),
  ]
  const relCartao = {
    ...rel,
    nomeA: f.a.meses.map(rotuloMes).join(', '),
    nomeB: b ? b.meses.map(rotuloMes).join(', ') : rel.nomeB,
  }
  return (
    <div className="space-y-6">
      {(f.aviso || f.a.faltando.length > 0) && (
        <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
          <Info className="size-4 shrink-0 text-amber-600" />
          <span>
            {f.aviso}
            {f.a.faltando.length > 0 &&
              ` Falta o relatório de recebimentos ou de pagamentos de: ${f.a.faltando.map(rotuloMes).join(', ')}.`}
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {cartoes.map((k) => (
          <KpiDestaque key={k.nome} k={k} rel={relCartao} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Secao
          titulo="Por tipo de contato"
          nota="O tipo vem do nome (o relatório do Bling não traz categoria) e pode ser corrigido em Banco de dados → Contatos financeiros. Bancos ficam separados até a confirmação de que são antecipação de recebíveis ou empréstimo."
        >
          <RelatorioTabela tabela={f.porTipo} />
        </Secao>
        <Secao
          titulo="Por conta financeira"
          nota="Vazio quando o relatório por conta daquele lado (recebimentos ou pagamentos) não foi importado."
        >
          <RelatorioTabela tabela={f.porConta} />
        </Secao>
      </div>
      <Secao
        titulo="Mês a mês: recebido x faturamento"
        nota="O recebido de clientes de um mês costuma pagar o faturamento dos meses anteriores (prazo de pagamento)."
      >
        <RelatorioTabela tabela={f.mensal} />
      </Secao>
      <Conciliacao t={f.conciliacao} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Secao titulo="Maiores pagadores">
          <RelatorioTabela tabela={f.pagadores} />
        </Secao>
        <Secao titulo="Maiores fornecedores (pagamentos)">
          <RelatorioTabela tabela={f.fornecedores} />
        </Secao>
      </div>
    </div>
  )
}
