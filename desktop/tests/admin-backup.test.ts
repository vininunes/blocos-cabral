/** Modo admin (código) e backup: exportar e restaurar em outra pasta de dados. */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { criarServico } from '../server/api/servico'
import { guardarEmEntrada } from '../server/features/base/base'
import { codigoAdminConfere } from '../server/nucleo/admin'
import { arquivos } from './comum'

const pastasNovas = () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'))
  return {
    entrada: path.join(raiz, 'entrada'),
    dados: path.join(raiz, 'dados'),
    saida: path.join(raiz, 'saida'),
  }
}

describe('modo admin', () => {
  it('recusa código vazio ou errado (o código certo não fica no repositório)', () => {
    for (const c of ['', 'admin', 'Admin@000000', undefined, 123])
      expect(codigoAdminConfere(c)).toBe(false)
  })
})

describe('backup', () => {
  it('leva base e arquivos importados para outro computador', async () => {
    const a = pastasNovas()
    const s = criarServico(a)
    for (const x of arquivos()) guardarEmEntrada(a.entrada, x.nome, x.conteudo)
    await s.base.importarPasta(a.entrada)
    s.base.salvarRegraOperacao('REMESSA EM GARANTIA', 'venda')
    s.base.salvar()
    const { caminho } = await s.exportarBackup()

    const b = pastasNovas()
    const s2 = criarServico(b)
    expect(s2.base.notas.length).toBe(0)
    const r = await s2.restaurarBackup(fs.readFileSync(caminho).toString('base64'))
    expect(r).toMatchObject({ notas: s.base.notas.length, arquivos: 3 })
    expect(s2.base.t.regrasOperacao.map((x) => x.classe)).toEqual(['venda'])
    expect(fs.readdirSync(b.entrada).sort()).toEqual(fs.readdirSync(a.entrada).sort())
    // a base anterior fica guardada
    expect(fs.readdirSync(b.dados).some((n) => n.startsWith('base.antes-restaurar-'))).toBe(false) // não havia base
    await expect(s2.restaurarBackup(Buffer.from('não é zip').toString('base64'))).rejects.toThrow(
      'backup'
    )
  })
})
