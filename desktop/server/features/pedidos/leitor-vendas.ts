/** vendas_*.csv do Bling: itens de pedidos Atendidos (entregues). */
import { dia } from '../../nucleo/datas'
import { coluna, tabelaCsv, vendedor } from '../../nucleo/leitura'
import type { ItemPedido } from '../../nucleo/tipos'
import { dataBr, limpo, normalizarUnidade, numBr, soDigitos } from '../../nucleo/utils'

export function lerVendas(conteudo: Uint8Array, nome: string): ItemPedido[] {
  const t = tabelaCsv(conteudo)
  const opc = new Set(['valor frete pedido', 'valor desconto pedido', 'forma pagamento'])
  const nomes = [
    'numero pedido',
    'nome comprador',
    'data',
    'cpf/cnpj comprador',
    'cidade comprador',
    'uf comprador',
    'produto',
    'sku',
    'un',
    'quantidade',
    'valor unitario',
    'valor total',
    'total pedido',
    'valor frete pedido',
    'valor desconto pedido',
    'vendedor',
    'forma pagamento',
  ]
  const c = Object.fromEntries(nomes.map((k) => [k, coluna(t, k, !opc.has(k))]))
  return t.linhas
    .map((l) => ({
      pedido: c['numero pedido'](l).trim(),
      data: dia(dataBr(c['data'](l))),
      cliente: limpo(c['nome comprador'](l)),
      cnpj: soDigitos(c['cpf/cnpj comprador'](l)),
      cidade: limpo(c['cidade comprador'](l)),
      uf: limpo(c['uf comprador'](l)).toUpperCase(),
      produto: limpo(c['produto'](l)),
      sku: limpo(c['sku'](l)),
      un: normalizarUnidade(c['un'](l)),
      qtd: numBr(c['quantidade'](l)),
      vlr_unit: numBr(c['valor unitario'](l)),
      vlr_item: numBr(c['valor total'](l)),
      total_pedido: numBr(c['total pedido'](l)),
      frete: numBr(c['valor frete pedido'](l)),
      desconto: numBr(c['valor desconto pedido'](l)),
      vendedor: vendedor(c['vendedor'](l)),
      pagamento: limpo(c['forma pagamento'](l)),
      arquivo: nome,
    }))
    .filter((r) => r.pedido !== '')
}

/** Propostas (1 linha por proposta, valor = soma dos itens + frete - desconto) e itens. */
