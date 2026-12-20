import { TabelaBancoAba } from '@/shared/tabela/components/tabela-banco-aba'

/** Admin: recebimentos e pagamentos importados (total do mês por contato ou por conta). */
export function FinanceiroAdmin() {
  return (
    <TabelaBancoAba
      tabela="financeiro"
      nome="Financeiro"
      ajuda="Relatórios de Recebimentos e de Pagamentos do Bling (PDF): o total do mês por contato e por conta financeira. Um relatório novo do mesmo mês substitui o anterior."
    />
  )
}
