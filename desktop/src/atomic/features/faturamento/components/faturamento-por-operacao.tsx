import type { Tabela } from '@server/api/api-tipos'

import { RelatorioTabela } from '@/shared/tabela/components/relatorio-tabela'

/**
 * Notas do período por tipo de operação: o que entra no faturamento (venda e entrega futura
 * 5116) e o que fica fora (simples faturamento 5922, remessas, devoluções).
 */
export function FaturamentoPorOperacao({ operacoes }: { operacoes: Tabela }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Notas do período por tipo de operação</h3>
      <RelatorioTabela tabela={operacoes} />
      <p className="text-xs text-muted-foreground">
        Faturamento = Venda + Venda de entrega futura (5116). O simples faturamento (5922) vira o
        saldo a entregar; remessas e devoluções ficam fora. A classe de cada operação fica em Banco
        de dados → Operações.
      </p>
    </div>
  )
}
