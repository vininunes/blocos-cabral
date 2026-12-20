import { useEffect, useMemo, useState } from 'react'

import type { ConsultaRelatorio } from '@server/api/api-tipos'

import { Button } from '@/atomic/base-components/button'
import { Checkbox } from '@/atomic/base-components/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/atomic/base-components/dialog'

import { useMontadorQuery } from '@/shared/saida/hooks/queries/use-saida-queries'

const CHAVE = (tipo: string) => `montador:${tipo}`

/** Última escolha do montador (só conveniência: sem armazenamento, começa com tudo). */
function lerEscolha(tipo: string): string[] | null {
  try {
    const v = localStorage.getItem(CHAVE(tipo))
    return v ? (JSON.parse(v) as string[]) : null
  } catch {
    return null
  }
}
function gravarEscolha(tipo: string, ids: string[]) {
  try {
    localStorage.setItem(CHAVE(tipo), JSON.stringify(ids))
  } catch {
    /* sem armazenamento: tudo bem */
  }
}

/**
 * Montador da exportação: as seções que existem no relatório na tela (completo ou focado num
 * status), com modelos prontos; o usuário marca o que entra no PowerPoint ou no Excel.
 */
export function MontadorDialog({
  tipo,
  consulta,
  aberto,
  onOpenChange,
  onGerar,
}: {
  tipo: 'ppt' | 'excel'
  consulta: ConsultaRelatorio | null
  aberto: boolean
  onOpenChange: (v: boolean) => void
  onGerar: (secoes: string[]) => void
}) {
  const { data } = useMontadorQuery()
  const filtro = consulta?.filtro ?? 'Todos'
  const disponiveis = useMemo(
    () => (data?.secoes ?? []).filter((s) => s.filtros.includes(filtro)),
    [data, filtro]
  )
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!aberto || !data) return
    const salvas = lerEscolha(tipo)
    setMarcadas(new Set(salvas ?? data.secoes.map((s) => s.id)))
  }, [aberto, data, tipo])

  const escolhidas = disponiveis.filter((s) => marcadas.has(s.id)).map((s) => s.id)
  const alternar = (id: string, v: boolean) =>
    setMarcadas((m) => {
      const n = new Set(m)
      if (v) n.add(id)
      else n.delete(id)
      return n
    })

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tipo === 'ppt' ? 'Montar o PowerPoint' : 'Montar o Excel'}</DialogTitle>
          <DialogDescription>
            Marque as seções que entram no arquivo (relatório{' '}
            {filtro === 'Todos' ? 'completo' : `focado em ${filtro}`}, período e comparação da
            tela).
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {(data?.modelos ?? []).map((m) => (
            <Button
              key={m.id}
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setMarcadas(new Set(m.secoes))}
            >
              {m.titulo}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => setMarcadas(new Set())}
          >
            Limpar
          </Button>
        </div>
        <div className="grid max-h-[50vh] grid-cols-1 gap-1 overflow-auto sm:grid-cols-2">
          {disponiveis.map((s) => (
            <Checkbox
              key={s.id}
              id={`secao-${s.id}`}
              label={s.titulo}
              checked={marcadas.has(s.id)}
              onCheckedChange={(v) => alternar(s.id, v)}
              className="rounded-md p-2 hover:bg-muted/50"
            />
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!escolhidas.length}
            onClick={() => {
              gravarEscolha(tipo, [...marcadas])
              onGerar(escolhidas)
            }}
          >
            Gerar ({escolhidas.length} {escolhidas.length === 1 ? 'seção' : 'seções'})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
