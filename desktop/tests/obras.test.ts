/** Obras (contratos de entrega futura): início, saldo, término, período e previsão. */
import { describe, expect, it } from 'vitest'

import { Base } from '../server/features/base/base'
import { calcularObras, salvarPrevisaoObra } from '../server/features/pedidos/obras'
import type { Nota } from '../server/nucleo/tipos'

const SF = 'SIMPLES FATURAMENTO DE VENDA PARA ENTREGA FUTURA'
const REM = 'VENDA ORIGINADA ENCOMENDA P/ ENT. FUTURA'
let seq = 1
const nota = (cliente: string, operacao: string, data: string, total: number): Nota => ({
  nf: String(seq++).padStart(6, '0'),
  data: `${data} 00:00:00`,
  cliente,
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
  arquivo: 'x',
})

function base() {
  const b = new Base()
  b.t.notas = [
    // A: contrato em jan, entregue por inteiro em mar
    nota('OBRA A LTDA', SF, '2026-01-10', 1000),
    nota('OBRA A LTDA', REM, '2026-02-01', 600),
    nota('OBRA A LTDA', REM, '2026-03-05', 400),
    // B: contrato em fev, metade entregue
    nota('OBRA B', SF, '2026-02-15', 2000),
    nota('OBRA B', REM, '2026-04-01', 1000),
    // C: contrato e término em 2025
    nota('OBRA C', SF, '2025-05-01', 500),
    nota('OBRA C', REM, '2025-06-01', 500),
    // D: começa depois do período
    nota('OBRA D', SF, '2026-06-01', 300),
  ]
  return b
}

describe('obras (entrega futura)', () => {
  it('saldo, término e só as ativas no período', () => {
    const r = calcularObras(base(), '2026-03-10', '2026-05-31', '2026-06-30')
    expect(r.obras.map((o) => o.cliente)).toEqual(['OBRA B'])
    const r2 = calcularObras(base(), '2026-01-01', '2026-05-31', '2026-06-30')
    expect(r2.obras.map((o) => [o.cliente, o.saldo, o.termino, o.situacao])).toEqual([
      ['OBRA B', 1000, null, 'Em andamento'],
      ['OBRA A LTDA', 0, '2026-03-05', 'Terminada'],
    ])
    expect(r2.totais).toEqual({ obras: 2, contratado: 3000, entregue: 2000, saldo: 1000 })
  })

  it('posição: remessas depois da referência não contam', () => {
    const r = calcularObras(base(), '2026-01-01', '2026-02-28', '2026-02-20')
    const a = r.obras.find((o) => o.cliente === 'OBRA A LTDA')!
    expect([a.entregue, a.saldo, a.situacao]).toEqual([600, 400, 'Em andamento'])
  })

  it('previsão de término: dias até a data e em atraso quando passa com saldo', () => {
    const b = base()
    const b0 = calcularObras(b, '2026-01-01', '2026-12-31', '2026-06-30').obras
    const obraB = b0.find((o) => o.cliente === 'OBRA B')!
    salvarPrevisaoObra(b, { chave: obraB.chave, cliente: obraB.cliente, data: '2026-06-20' })
    let o = calcularObras(b, '2026-01-01', '2026-12-31', '2026-06-30').obras.find(
      (x) => x.chave === obraB.chave
    )!
    expect([o.previsao, o.dias_previsao, o.situacao]).toEqual(['2026-06-20', -10, 'Em atraso'])
    salvarPrevisaoObra(b, { chave: obraB.chave, cliente: obraB.cliente, data: null })
    o = calcularObras(b, '2026-01-01', '2026-12-31', '2026-06-30').obras.find(
      (x) => x.chave === obraB.chave
    )!
    expect([o.previsao, o.situacao]).toEqual([null, 'Em andamento'])
    expect(() => salvarPrevisaoObra(b, { chave: 'x', cliente: 'x', data: '20/06/2026' })).toThrow()
  })
})
