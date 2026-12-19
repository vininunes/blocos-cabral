/** orcamentos_*.csv do Bling: propostas comerciais (processo de venda) e seus itens. */
import { agora, dia, type Data } from '../../nucleo/datas'
import { coluna, tabelaCsv, vendedor } from '../../nucleo/leitura'
import type { ItemProposta, PropostaLida } from '../../nucleo/tipos'
import {
  dataBr,
  dataDoNomeArquivo,
  limpo,
  normalizarUnidade,
  numBr,
  soDigitos,
} from '../../nucleo/utils'

export function lerOrcamentos(
  conteudo: Uint8Array,
  nome: string
): { propostas: PropostaLida[]; itens: ItemProposta[] } {
  const t = tabelaCsv(conteudo)
  const opc = [
    'municipio',
    'estado',
    'ultima ocorrencia',
    'frete',
    'desconto proposta',
    'descricao',
    'codigo do produto',
    'unidade',
    'quantidade',
    'preco unitario',
  ]
  const obr = [
    'numero da proposta',
    'data',
    'nome do contato',
    'cpf/cnpj',
    'situacao',
    'preco total',
    'vendedor',
  ]
  const c = Object.fromEntries([
    ...obr.map((k) => [k, coluna(t, k, true)] as const),
    ...opc.map((k) => [k, coluna(t, k, false)] as const),
  ])
  const itens: ItemProposta[] = t.linhas
    .map((l) => ({
      proposta: c['numero da proposta'](l).trim(),
      produto: limpo(c['descricao'](l)),
      codigo: limpo(c['codigo do produto'](l)),
      un: normalizarUnidade(c['unidade'](l)),
      qtd: numBr(c['quantidade'](l)),
      vlr_unit: numBr(c['preco unitario'](l)),
      vlr_total: numBr(c['preco total'](l)),
    }))
    .filter((r) => r.proposta !== '')

  // groupby('proposta', sort=False).first(): 1ª linha de cada proposta, mas cada coluna
  // de data pega o primeiro valor não vazio
  const props = new Map<string, Omit<PropostaLida, 'valor' | 'snapshot'> & { extra: number }>()
  for (const l of t.linhas) {
    const proposta = c['numero da proposta'](l).trim()
    if (!proposta) continue
    const data = dia(dataBr(c['data'](l)))
    const ult = dataBr(c['ultima ocorrencia'](l))
    const atual = props.get(proposta)
    if (atual) {
      atual.data ??= data
      atual.ult_ocorrencia ??= ult
      continue
    }
    props.set(proposta, {
      proposta,
      data,
      cliente: limpo(c['nome do contato'](l)),
      cnpj: soDigitos(c['cpf/cnpj'](l)),
      cidade: limpo(c['municipio'](l)),
      uf: limpo(c['estado'](l)).toUpperCase(),
      vendedor: vendedor(c['vendedor'](l)),
      situacao_bling: limpo(c['situacao'](l)),
      ult_ocorrencia: ult,
      extra: numBr(c['frete'](l)) - numBr(c['desconto proposta'](l)),
    })
  }
  const soma = new Map<string, number>()
  for (const it of itens) soma.set(it.proposta, (soma.get(it.proposta) ?? 0) + it.vlr_total)
  const snapshot: Data = dataDoNomeArquivo(nome) ?? agora()
  const propostas = [...props.values()].map(({ extra, ...p }) => ({
    ...p,
    valor: (soma.get(p.proposta) ?? 0) + extra,
    snapshot,
  }))
  return { propostas, itens }
}
