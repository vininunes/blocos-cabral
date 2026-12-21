import { useMemo, useState } from 'react'

import type { KpiJson, RespostaRelatorio, ResultadoFinanceiro, Tabela } from '@server/api/api-tipos'
import { Info, Wallet } from 'lucide-react'

import { DetailsEmptyState } from '@/atomic/components/empty-state/details-empty-state'
import { PageActionSearch } from '@/atomic/components/page-actions/page-action-search'

import { KpiDestaque } from '@/atomic/features/kpis/components/kpi-destaque'

import { RelatorioTabela } from '@/shared/tabela/components/relatorio-tabela'
import { filtrarTabela } from '@/shared/tabela/helpers/filtrar-tabela'

import { cn } from '@/lib/tailwind/utils'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotuloMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`

/** Cartão no formato dos KPIs (A x B) a partir de dois valores. */
function kpi(
  nome: string,
  atual: number,
  anterior: number | null,
  inverso = false,
  formato: KpiJson['formato'] = 'moeda'
): KpiJson {
  const delta = anterior === null ? null : atual - anterior
  return {
    nome,
    atual,
    anterior,
    formato,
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

/** Tabela com busca. */
function ComBusca({
  titulo,
  nota,
  t,
  placeholder,
  alturaMax = 420,
}: {
  titulo: string
  nota?: string
  t: Tabela
  placeholder: string
  alturaMax?: number
}) {
  const [busca, setBusca] = useState('')
  const filtrada = useMemo(() => filtrarTabela(t, busca), [t, busca])
  return (
    <Secao titulo={titulo} nota={nota}>
      <PageActionSearch
        value={busca}
        onChange={setBusca}
        placeholder={placeholder}
        className="w-72"
      />
      <RelatorioTabela tabela={filtrada} alturaMax={alturaMax} />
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
        description="Importe os relatórios de Recebimentos e de Pagamentos do Bling (PDF, um por mês, resumido ou detalhado) pelo botão Importar do topo."
      />
    )
  const b = rel.compara ? f.b : null
  const cartoes = [
    kpi('Recebido', f.a.recebido, b?.recebido ?? null),
    kpi('Pago', f.a.pago, b?.pago ?? null, true),
    kpi('Saldo (recebido − pago)', f.a.saldo, b?.saldo ?? null),
    ...(f.a.prazoMedio !== null
      ? [
          kpi(
            'Prazo médio de recebimento',
            Math.round(f.a.prazoMedio),
            b?.prazoMedio != null ? Math.round(b.prazoMedio) : null,
            true,
            'dias'
          ),
        ]
      : []),
  ]
  const temDetalhe = f.lancamentos.linhas.length > 0
  const mesesDet = (ms: string[]) => (ms.length ? ms.map(rotuloMes).join(', ') : 'nenhum mês')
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
      <div
        className={cn(
          'grid grid-cols-1 gap-3',
          cartoes.length > 3 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3'
        )}
      >
        {cartoes.map((k) => (
          <KpiDestaque key={k.nome} k={k} rel={relCartao} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Secao
          titulo="Por tipo de contato"
          nota="O tipo vem do nome do contato e pode ser corrigido em Admin → Contatos financeiros. Bancos ficam separados até a confirmação de que são antecipação de recebíveis ou empréstimo."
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
      {temDetalhe && (
        <Secao
          titulo="Por categoria (Bling)"
          nota={`Categorias do relatório detalhado. Recebimentos detalhados: ${mesesDet(f.detalhado.recebimentos)}; pagamentos detalhados: ${mesesDet(f.detalhado.pagamentos)}.`}
        >
          <RelatorioTabela tabela={f.porCategoria} alturaMax={420} />
        </Secao>
      )}
      <ComBusca
        titulo="Conciliação por cliente: recebido x faturado"
        nota="Faturado e recebido do mesmo mês não batem por causa do prazo de pagamento: compare o recebido com o faturado do período e dos 2 meses antes. Adiantamento de entrega futura: o cliente pagou o simples faturamento (5922) e o material ainda não saiu (o faturamento conta nas remessas 5116). A conciliação é por cliente e por mês, pelo nome; com o relatório detalhado, a conciliação por nota fica abaixo."
        t={f.conciliacao}
        placeholder="Buscar cliente ou situação"
      />
      {f.porNota.linhas.length > 0 && (
        <>
          <ComBusca
            titulo="Conciliação por nota: recebimentos ligados às notas"
            nota="Recebimentos do relatório detalhado cuja origem é uma nota da base (ex.: NF 031083). Recebido soma todos os meses detalhados importados; prazo = dias da emissão da nota ao último recebimento."
            t={f.porNota}
            placeholder="Buscar nota, cliente ou situação"
          />
          <ComBusca
            titulo="Prazo de recebimento por cliente"
            nota="Prazo médio = dias da emissão da nota ao recebimento, ponderado pelo valor. Recebido sem nota: recebimentos sem NF na origem ou com uma nota que não está na base."
            t={f.prazoClientes}
            placeholder="Buscar cliente"
          />
        </>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Secao titulo="Maiores pagadores">
          <RelatorioTabela tabela={f.pagadores} />
        </Secao>
        <Secao titulo="Maiores fornecedores (pagamentos)">
          <RelatorioTabela tabela={f.fornecedores} />
        </Secao>
      </div>
      {temDetalhe && (
        <ComBusca
          titulo="Lançamentos (relatório detalhado)"
          t={f.lancamentos}
          placeholder="Buscar contato, categoria, conta, documento ou NF"
          alturaMax={520}
        />
      )}
    </div>
  )
}
