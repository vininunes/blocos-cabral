import { TabelaBancoAba } from '@/shared/tabela/components/tabela-banco-aba'

/** Admin: tabela Propostas (CSV de orçamentos do Bling). */
export function PropostasAdmin() {
  return (
    <TabelaBancoAba
      tabela="propostas"
      nome="Propostas"
      ajuda="Propostas e seus itens vêm do CSV de orçamentos do Bling."
    />
  )
}

/** Admin: itens das propostas (vêm junto com as propostas). */
export function ItensPropostasAdmin() {
  return (
    <TabelaBancoAba
      tabela="itensPropostas"
      nome="Itens das propostas"
      ajuda="Os itens vêm junto com as propostas, do CSV de orçamentos."
    />
  )
}
