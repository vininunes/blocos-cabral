import { TabelaBancoAba } from '@/shared/tabela/components/tabela-banco-aba'

/** Admin: recebimentos e pagamentos importados (total do mês por contato ou por conta). */
export function FinanceiroAdmin() {
  return (
    <TabelaBancoAba
      tabela="financeiro"
      nome="Financeiro"
      ajuda="Relatórios de Recebimentos e de Pagamentos do Bling (PDF): o total do mês por contato e por conta financeira. Um relatório novo do mesmo mês substitui o anterior; no mês com o relatório detalhado, os totais saem dos lançamentos."
    />
  )
}

/** Admin: lançamentos dos relatórios financeiros detalhados (um por recebimento/pagamento). */
export function FinanceiroDetalheAdmin() {
  return (
    <TabelaBancoAba
      tabela="financeiroDetalhe"
      nome="Financeiro detalhado"
      ajuda="Relatórios de Recebimentos e de Pagamentos detalhados do Bling (PDF): um lançamento por linha, com data, categoria, conta, documento e origem (NF). O detalhado de um mês substitui os resumos desse mês."
    />
  )
}
