import type { Tabela } from '@server/api/api-tipos'

/** Valores de uma coluna da tabela, pelo nome. */
export const coluna = (t: Tabela, nome: string) => t.linhas.map((l) => l[t.colunas.indexOf(nome)])
