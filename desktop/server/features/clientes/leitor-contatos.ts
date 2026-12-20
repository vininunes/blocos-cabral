/** CSV de Contatos do Bling: cadastro dos clientes. */
import { ArquivoInvalido, tabelaCsv } from '../../nucleo/leitura'
import type { ContatoLido } from '../../nucleo/tipos'
import { limpo, norm, soDigitos } from '../../nucleo/utils'

/**
 * CSV de Contatos do Bling (Cadastros → Contatos → Exportar). As colunas são achadas pelos
 * nomes mais comuns do export (sem acento/maiúsculas); só nome ou CNPJ/CPF são obrigatórios.
 */
export const COLUNAS_CONTATOS: Record<keyof ContatoLido | 'numero' | 'celular', string[]> = {
  nome: ['nome', 'razao social', 'nome do contato', 'nome/razao social'],
  fantasia: ['fantasia', 'nome fantasia'],
  cnpj: ['cnpj / cpf', 'cpf/cnpj', 'cnpj/cpf', 'cpf / cnpj', 'cnpj', 'cpf', 'documento'],
  tipo_pessoa: ['tipo pessoa', 'tipo de pessoa', 'tipo'],
  cidade: ['cidade', 'municipio'],
  uf: ['uf', 'estado'],
  endereco: ['endereco', 'logradouro'],
  numero: ['numero'],
  bairro: ['bairro'],
  cep: ['cep'],
  telefone: ['telefone', 'fone'],
  celular: ['celular'],
  email: ['e-mail', 'email'],
  codigo_bling: ['codigo', 'codigo do contato', 'id'],
}

export function lerContatos(conteudo: Uint8Array): ContatoLido[] {
  const t = tabelaCsv(conteudo)
  const achar = (aliases: string[]) => {
    for (const a of aliases) {
      const j = t.colunas.findIndex((c) => norm(c) === a)
      if (j >= 0) return (l: string[]) => l[j] ?? ''
    }
    return () => ''
  }
  const c = Object.fromEntries(
    Object.entries(COLUNAS_CONTATOS).map(([k, a]) => [k, achar(a)])
  ) as Record<keyof typeof COLUNAS_CONTATOS, (l: string[]) => string>
  const temNome = COLUNAS_CONTATOS.nome.some((a) => t.colunas.some((x) => norm(x) === a))
  const temDoc = COLUNAS_CONTATOS.cnpj.some((a) => t.colunas.some((x) => norm(x) === a))
  if (!temNome && !temDoc) {
    const lista = t.colunas
      .slice(0, 12)
      .map((x) => `'${x}'`)
      .join(', ')
    throw new ArquivoInvalido(
      `Não parece o CSV de Contatos do Bling (sem colunas de nome ou CNPJ/CPF). Colunas: [${lista}]...`
    )
  }
  return t.linhas
    .map((l) => {
      const endereco = [limpo(c.endereco(l)), limpo(c.numero(l))].filter(Boolean).join(', ')
      return {
        nome: limpo(c.nome(l)),
        fantasia: limpo(c.fantasia(l)),
        cnpj: soDigitos(c.cnpj(l)),
        tipo_pessoa: limpo(c.tipo_pessoa(l)),
        cidade: limpo(c.cidade(l)),
        uf: limpo(c.uf(l)).toUpperCase(),
        endereco,
        bairro: limpo(c.bairro(l)),
        cep: soDigitos(c.cep(l)),
        telefone: limpo(c.telefone(l)) || limpo(c.celular(l)),
        email: limpo(c.email(l)),
        codigo_bling: limpo(c.codigo_bling(l)),
      }
    })
    .filter((x) => x.nome || x.cnpj)
}
