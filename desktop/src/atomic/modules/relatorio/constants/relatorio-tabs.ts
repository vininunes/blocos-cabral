import {
  Building2,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  Package,
  TableProperties,
  Target,
  Truck,
  UserRound,
  Wallet,
} from 'lucide-react'

/** Abas do relatório: os indicadores (cartões) primeiro, depois as demais. */
export const RELATORIO_TABS = [
  { value: 'indicadores', icon: Gauge },
  { value: 'visao-geral', icon: LayoutDashboard },
  { value: 'pedidos', icon: ClipboardList },
  { value: 'acompanhamento', icon: Truck },
  { value: 'vendedores', icon: UserRound },
  { value: 'clientes', icon: Building2 },
  { value: 'produtos', icon: Package },
  { value: 'provisao', icon: Target },
  { value: 'financeiro', icon: Wallet },
  { value: 'detalhamento', icon: TableProperties },
] as const

export type RelatorioTab = (typeof RELATORIO_TABS)[number]['value']
