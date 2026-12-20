/** Faturamento no relatório do período: quebra por tipo de operação e as notas fora do faturamento. */
import { desc, entre } from '../../motor/auxiliares'
import type { Relatorio, Tabela } from '../../motor/relatorio'
import { dia } from '../../nucleo/datas'
import { classificador, resumoOperacoes, ROTULO_CLASSE } from './classificacao'

const notasDoPeriodo = (rel: Relatorio) =>
  rel.base.notas.filter((n) => entre(dia(n.data), rel.p.inicio, rel.p.fim))

/** Notas do período por operação: classe, CFOP de referência, quantidade, valor e se conta. */
export function operacoes(rel: Relatorio): Tabela {
  return {
    colunas: ['Classe', 'Operação', 'CFOP', 'Notas', 'Valor', 'No faturamento'],
    linhas: resumoOperacoes(rel.base, notasDoPeriodo(rel)).map((r) => [
      ROTULO_CLASSE[r.classe],
      r.operacao,
      r.cfop,
      r.notas,
      r.valor,
      r.conta ? 'Sim' : 'Não',
    ]),
  }
}

/** Notas do período que não entram no faturamento (simples faturamento, remessas, devoluções...). */
export function foraDoFaturamento(rel: Relatorio): Tabela {
  const classe = classificador(rel.base)
  const fora = notasDoPeriodo(rel)
    .map((n) => ({ n, c: classe(n) }))
    .filter(({ c }) => c.classe !== 'venda' && c.classe !== 'entrega_futura')
  return {
    colunas: ['Nota', 'Cliente', 'Valor', 'Emissão', 'Classe', 'Operação'],
    linhas: desc(fora, ({ n }) => n.total_nota).map(({ n, c }) => [
      n.nf,
      n.cliente,
      n.total_nota,
      dia(n.data),
      ROTULO_CLASSE[c.classe],
      n.operacao,
    ]),
  }
}
