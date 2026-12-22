import { useEffect, useRef, useState } from 'react'

import { fmtData } from '@server/nucleo/utils'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/atomic/base-components/button'
import { FloatCard } from '@/atomic/base-components/float-card'
import Tooltip from '@/atomic/base-components/tooltip'
import { TooltipBase, TooltipContent, TooltipTrigger } from '@/atomic/base-components/tooltip-base'

import { PERSONALIZADO, SelectComIntervalo } from '@/shared/periodo/components/select-com-intervalo'

import { cn } from '@/lib/tailwind/utils'

import {
  diasDoPeriodo,
  navegar,
  navegavel,
  rotuloPeriodo,
  TIPOS_PERIODO,
  type EstadoPeriodo,
  type TipoPeriodoAcomp,
} from '../helpers/periodo'

/**
 * Período das abas do acompanhamento, no estilo do relatório: tipo de período (Mês, Trimestre,
 * Ano, Personalizado com a bandeja de início e fim, Todo o período) e o navegador ‹ › com o
 * período em destaque. A cada troca, um tooltip confirma o período aplicado.
 */
export function PeriodoAcompanhamento({
  estado,
  onChange,
  referencia,
  carregando,
}: {
  estado: EstadoPeriodo
  onChange: (e: EstadoPeriodo) => void
  /** Último dia com dados. */
  referencia: string
  carregando?: boolean
}) {
  const dias = diasDoPeriodo(estado, referencia)
  const [aviso, setAviso] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const primeira = useRef(true)

  // confirma a troca de período (não na abertura da tela)
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false
      return
    }
    setAviso(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAviso(false), 1800)
  }, [dias.de, dias.ate])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const setas = navegavel(estado)
  // não navega para um período que começa depois do último dia com dados
  const proximoDepois = setas && diasDoPeriodo(navegar(estado, 1), referencia).de > referencia

  return (
    <div className="flex items-center gap-2">
      <FloatCard className="flex h-9 items-center">
        <SelectComIntervalo
          className="w-40"
          valor={estado.tipo}
          opcoes={TIPOS_PERIODO.map((x) => ({ value: x, name: x }))}
          onEscolher={(v) => onChange({ ...estado, tipo: v as TipoPeriodoAcomp })}
          intervalo={dias}
          onIntervalo={(de, ate) => onChange({ ...estado, tipo: PERSONALIZADO, de, ate })}
          titulo="Período personalizado"
        />
      </FloatCard>
      <TooltipBase open={aviso}>
        <TooltipTrigger asChild>
          <FloatCard className="flex h-9 min-w-72 items-center gap-1 px-0.5">
            <Tooltip text="Período anterior">
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                disabled={!setas}
                onClick={() => onChange(navegar(estado, -1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
            </Tooltip>
            <div
              className={cn(
                'flex min-w-0 flex-1 items-baseline justify-center gap-2 whitespace-nowrap transition-opacity',
                carregando && 'opacity-60'
              )}
              title={`Posição em ${fmtData(referencia)}`}
            >
              <span className="truncate text-sm font-bold text-primary dark:text-foreground">
                {rotuloPeriodo(estado, dias)}
              </span>
              {estado.tipo !== PERSONALIZADO && (
                <span className="text-[11px] text-muted-foreground">
                  {fmtData(dias.de)} a {fmtData(dias.ate)}
                </span>
              )}
            </div>
            <Tooltip text="Próximo período">
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                disabled={!setas || proximoDepois}
                onClick={() => onChange(navegar(estado, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </Tooltip>
          </FloatCard>
        </TooltipTrigger>
        <TooltipContent sideOffset={6}>
          <p className="text-[10px]">Período atualizado</p>
        </TooltipContent>
      </TooltipBase>
    </div>
  )
}
