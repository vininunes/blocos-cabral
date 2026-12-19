/** Classificação das operações das notas: faturamento = venda + entrega futura (CFOP 5116). */
import { describe, expect, it } from 'vitest'

import { Base } from '../server/features/base/base'
import {
  classePadrao,
  classificar,
  notasFaturadas,
  operacoesSemClasse,
} from '../server/features/faturamento/classificacao'
import type { Nota } from '../server/nucleo/tipos'

const OPERACOES: [string, string, string][] = [
  ['VENDA DE MERCADORIAS', 'venda', '5101'],
  ['Venda de mercadorias para outros Estados', 'venda', '6101'],
  ['VENDA DE MERCADORIAS PARA OUTRO ESTADO', 'venda', '6101'],
  ['VENDA DE MERCADORIAS REIDI', 'venda', '5101'],
  ['REVENDA DE MERCADORIAS', 'venda', '5102'],
  ['VENDA DE PROD. DO ESTAB. ORIGINADA ENCOMENDA P/ ENT. FUTURA', 'entrega_futura', '5116'],
  ['SIMPLES FATURAMENTO DE UMA VENDA PARA ENTREGA FUTURA', 'simples_faturamento', '5922'],
  ['REMESSA EM BONIFICAÇÃO', 'outras_saidas', '5910'],
  ['REMESSA DE MERC. OU BEM PARA CONSERTO', 'outras_saidas', '5915'],
  ['RETORNO DE COMODATO', 'outras_saidas', '5909'],
  ['REMESSA AMOSTRA GRATIS PROD SUPERIOR A 20%', 'outras_saidas', '5911'],
  ['REMESSA P. EMPRESTIMO AO TERMINO DO SERV. RETORNA BEM ATIVO', 'outras_saidas', '5949'],
  ['REMESSA PARA TROCA DE MATERIAL', 'outras_saidas', '5949'],
  ['REMESSA EM GARANTIA', 'outras_saidas', '5949'],
  ['OUTRAS SAIDAS - RETIRADA DE MATERIAL PROPRIO', 'outras_saidas', '5949'],
  ['VENDA DE BEM DO ATIVO IMOBILIZADO', 'outras_saidas', '5551'],
  ['DEVOLUCAO DE COMPRA PARA INDUSTRIALIZACAO', 'devolucao', '5201/5202'],
  ['DEVOLUÇAO DE COMPRA DE MERCADORIA', 'devolucao', '5201/5202'],
]

const nota = (nf: string, operacao: string, total: number): Nota => ({
  nf,
  data: '2026-10-15',
  cliente: 'X',
  uf: 'SP',
  operacao,
  vlr_produtos: total,
  frete: 0,
  desconto: 0,
  seguro: 0,
  outras: 0,
  total_faturado: total,
  total_nota: total,
  pedido: '',
  vendedor: '',
  cidade: '',
  cnpj: '',
  arquivo: 'x.pdf',
})

describe('classificação das operações', () => {
  it.each(OPERACOES)('%s → %s (%s)', (op, classe, cfop) => {
    expect(classePadrao(op)).toEqual({ classe, cfop })
  })

  it('operação desconhecida fica sem classe; a regra da equipe vale sobre a padrão', () => {
    expect(classificar('TRANSFERÊNCIA ENTRE FILIAIS', []).classe).toBe('sem_classe')
    const regras = [
      { operacao: 'remessa em garantia', classe: 'venda' as const, atualizado_em: '' },
    ]
    expect(classificar('REMESSA EM GARANTIA', regras)).toMatchObject({
      classe: 'venda',
      origem: 'equipe',
    })
  })

  it('faturamento = venda + 5116; sem classe fica fora e aparece no aviso', () => {
    const b = new Base()
    b.t.notas = [
      nota('1', 'VENDA DE MERCADORIAS', 100),
      nota('2', 'VENDA DE PROD. DO ESTAB. ORIGINADA ENCOMENDA P/ ENT. FUTURA', 40),
      nota('3', 'SIMPLES FATURAMENTO DE UMA VENDA PARA ENTREGA FUTURA', 500),
      nota('4', 'REMESSA EM BONIFICAÇÃO', 7),
      nota('5', 'TRANSFERÊNCIA ENTRE FILIAIS', 9),
    ]
    expect(notasFaturadas(b).map((n) => n.nf)).toEqual(['1', '2'])
    expect(operacoesSemClasse(b)).toEqual(['TRANSFERÊNCIA ENTRE FILIAIS'])
    b.salvarRegraOperacao('TRANSFERÊNCIA ENTRE FILIAIS', 'outras_saidas')
    expect(operacoesSemClasse(b)).toEqual([])
    b.salvarRegraOperacao('REMESSA EM BONIFICAÇÃO', 'venda')
    expect(notasFaturadas(b).map((n) => n.nf)).toEqual(['1', '2', '4'])
    b.salvarRegraOperacao('REMESSA EM BONIFICAÇÃO', null) // volta para a padrão
    expect(notasFaturadas(b).map((n) => n.nf)).toEqual(['1', '2'])
  })
})
