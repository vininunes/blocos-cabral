import { useEffect, useRef, useState } from 'react'

import type { Obra } from '@server/api/api-tipos'
import { fmtData } from '@server/nucleo/utils'
import { CalendarRange, Check, Pencil } from 'lucide-react'

import { Box, BoxElementHandler } from '@/atomic/base-components/box'
import { Button } from '@/atomic/base-components/button'
import { DatePicker } from '@/atomic/base-components/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/atomic/base-components/dialog'
import { TooltipBase, TooltipContent, TooltipTrigger } from '@/atomic/base-components/tooltip-base'

import { dateParaDia, diaParaDate } from '@/shared/relatorio/helpers/datas'

import { cn } from '@/lib/tailwind/utils'

import { useSalvarPrevisaoObraMutation } from '../hooks/queries/use-obras-queries'

/**
 * Botão de editar da obra (aparece ao passar o mouse na linha): abre um dialog com o início e
 * o fim. Vazio volta para a data das notas (início: 1º simples faturamento; fim: quando o saldo
 * zerar). Salvar grava só o que mudou e um tooltip confirma.
 */
export function EditarDatasObra({ obra }: { obra: Obra }) {
  const salvar = useSalvarPrevisaoObraMutation()
  const [aberto, setAberto] = useState(false)
  const [inicio, setInicio] = useState<string | null>(null)
  const [fim, setFim] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const abrir = (v: boolean) => {
    if (v) {
      // o formulário parte das datas definidas pela equipe (vazio = a das notas)
      setInicio(obra.inicio_editado ? obra.inicio : null)
      setFim(obra.previsao)
      setErro(null)
    }
    setAberto(v)
  }

  const inicioVale = inicio ?? obra.inicio_auto
  const invalido = !!fim && fim < inicioVale

  const gravar = async () => {
    const ch = { chave: obra.chave, cliente: obra.cliente }
    try {
      if (inicio !== (obra.inicio_editado ? obra.inicio : null))
        await salvar.mutateAsync({ ...ch, data: inicio, campo: 'inicio' })
      if (fim !== obra.previsao) await salvar.mutateAsync({ ...ch, data: fim, campo: 'previsao' })
      setAberto(false)
      setAviso(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setAviso(false), 1800)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar')
    }
  }

  const campo = (
    titulo: string,
    valor: string | null,
    set: (v: string | null) => void,
    padrao: string
  ) => (
    <BoxElementHandler
      title={titulo}
      description={padrao}
      handler={
        <div className="flex items-center gap-1">
          <DatePicker
            fixedWeeks
            // sem hora: com timeOutside o calendário fecha ao escolher o dia
            timeOutside
            format="DD/MM/YYYY"
            className="min-w-0 justify-end"
            buttonClassName="w-40"
            value={diaParaDate(valor)}
            onChange={(d) => set(dateParaDia(d))}
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={!valor}
            onClick={() => set(null)}
          >
            Limpar
          </Button>
        </div>
      }
    />
  )

  return (
    <>
      <TooltipBase open={aviso}>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            title="Editar início e fim"
            className={cn(
              'size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100',
              (aberto || aviso) && 'opacity-100'
            )}
            onClick={() => abrir(true)}
          >
            <Pencil className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent sideOffset={6}>
          <p className="text-[10px]">Datas salvas</p>
        </TooltipContent>
      </TooltipBase>
      <Dialog open={aberto} onOpenChange={abrir}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarRange className="size-4" />
              Início e fim da obra
            </DialogTitle>
            <DialogDescription>{obra.cliente}</DialogDescription>
          </DialogHeader>
          <Box
            elements={[
              {
                key: 'inicio',
                element: campo(
                  'Início',
                  inicio,
                  setInicio,
                  `Vazio: 1º simples faturamento (${fmtData(obra.inicio_auto)})`
                ),
              },
              {
                key: 'fim',
                element: campo(
                  'Fim',
                  fim,
                  setFim,
                  obra.termino
                    ? `Vazio: quando o saldo zerou (${fmtData(obra.termino)})`
                    : 'Vazio: quando as remessas zerarem o saldo'
                ),
              },
            ]}
          />
          {(invalido || erro) && (
            <p className="text-xs text-destructive">
              {erro ?? 'O fim não pode ser antes do início.'}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => abrir(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void gravar()} disabled={invalido || salvar.isPending}>
              <Check />
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
