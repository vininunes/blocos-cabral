import { TabelaBancoAba } from '@/shared/tabela/components/tabela-banco-aba'

/** Admin: tabela Pedidos (CSV de vendas do Bling, um registro por item). */
export function PedidosAdmin() {
  return (
    <TabelaBancoAba
      tabela="pedidos"
      nome="Pedidos"
      ajuda="Pedidos atendidos (CSV de vendas do Bling), um registro por item."
    />
  )
}
