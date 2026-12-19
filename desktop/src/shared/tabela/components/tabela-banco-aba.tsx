import type { TabelaBanco } from '@server/relatorio/api-tipos'

import { Loading } from '@/atomic/base-components/loading'

import { useTabelaBancoQuery } from '../hooks/queries/use-tabela-queries'
import { TabelaDaBase } from './tabela-banco'

/**
 * Uma tabela da base no Admin, com busca e exportação. `ajuda` diz de onde ela vem (a
 * importação fica em Arquivos importados) e `nome` é o nome do .xlsx exportado.
 */
export function TabelaBancoAba({
  tabela,
  nome,
  ajuda,
}: {
  tabela: Exclude<TabelaBanco, 'arquivos'>
  nome: string
  ajuda: string
}) {
  const { data, isPending } = useTabelaBancoQuery(tabela)
  if (isPending || !data) return <Loading text="" className="h-48" />
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="shrink-0 text-xs text-muted-foreground">
        {ajuda} Para importar, use a aba Arquivos importados.
      </p>
      <TabelaDaBase conteudo={data} exportarComo={nome} />
    </div>
  )
}
