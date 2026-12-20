/**
 * Código de admin: libera a tela Admin (Banco de dados) e as gravações da equipe (classificação,
 * contatos, clientes, provisão, metas, desfazer importação, restaurar backup). É uma trava de
 * uso, não segurança forte: a base fica num arquivo do computador. O código não fica no fonte,
 * só o SHA-256 dele; para trocar, gere o hash do código novo e substitua abaixo:
 *   node -e "console.log(require('crypto').createHash('sha256').update('NOVO').digest('hex'))"
 */
import { createHash, timingSafeEqual } from 'node:crypto'

const HASH_CODIGO_ADMIN = '07d7f5aace9bec13d235f0c2a5478eb30a84cb792a5e1b2e9488132e03e3d286'

export function codigoAdminConfere(codigo: unknown): boolean {
  if (typeof codigo !== 'string' || !codigo) return false
  const h = createHash('sha256').update(codigo).digest()
  return timingSafeEqual(h, Buffer.from(HASH_CODIGO_ADMIN, 'hex'))
}
