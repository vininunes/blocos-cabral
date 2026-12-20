import { TabelaBancoAba } from '@/shared/tabela/components/tabela-banco-aba'

/** Admin: tabela Notas fiscais (PDF "Notas Fiscais por Operação" do Bling). */
export function NotasAdmin() {
  return (
    <TabelaBancoAba
      tabela="notas"
      nome="Notas fiscais"
      ajuda='Relatório "Notas Fiscais por Operação" do Bling (PDF).'
    />
  )
}
