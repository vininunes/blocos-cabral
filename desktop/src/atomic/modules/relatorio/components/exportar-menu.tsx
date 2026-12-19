import { useState } from 'react'

import { useAtomValue } from 'jotai'
import {
  Archive,
  Briefcase,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Presentation,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/atomic/base-components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/atomic/base-components/dropdown-menu'
import { FloatCard } from '@/atomic/base-components/float-card'

import { relatorioConsultaAtom } from '@/shared/relatorio/store/periodo-state'
import { abrirArquivo, type TipoExportacao } from '@/shared/saida/api/http-saida'
import { useExportarMutation } from '@/shared/saida/hooks/queries/use-saida-queries'

import { MontadorDialog } from './montador-dialog'

const ROTULO: Record<TipoExportacao, string> = {
  ppt: 'PowerPoint gerado',
  excel: 'Excel gerado',
  carteira: 'Carteira em processo exportada',
  base: 'Base exportada',
  backup: 'Backup gerado',
}

/**
 * Exportar: PowerPoint e Excel do relatório na tela (período, comparação e status), a carteira
 * em processo no fim do período (clientes e propostas, até 90 dias) e a base inteira em .xlsx. Os arquivos ficam em saida/; o aviso permite abrir ou mostrar na pasta.
 */
export function RelatorioExportacaoMenu() {
  const consulta = useAtomValue(relatorioConsultaAtom)
  const exportar = useExportarMutation()

  const [montador, setMontador] = useState<'ppt' | 'excel' | null>(null)
  const gerar = (tipo: TipoExportacao, secoes?: string[]) =>
    exportar.mutate(
      { tipo, consulta: tipo === 'base' || tipo === 'backup' ? null : consulta, secoes },
      {
        onSuccess: ({ nome }) =>
          toast.success(ROTULO[tipo], {
            description: `${nome} · salvo na pasta saida/`,
            duration: 12_000,
            action: { label: 'Abrir', onClick: () => void abrirArquivo(nome) },
            cancel: { label: 'Mostrar na pasta', onClick: () => void abrirArquivo(nome, true) },
          }),
      }
    )

  return (
    <>
      <DropdownMenu>
        {/* mesmo float card e botão das abas (PageActionTabs / page actions) */}
        <FloatCard className="flex h-9 items-center px-1">
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 rounded-lg px-2.5 text-xs"
              disabled={exportar.isPending}
            >
              {exportar.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              {exportar.isPending ? 'Gerando…' : 'Exportar'}
            </Button>
          </DropdownMenuTrigger>
        </FloatCard>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Relatório (período e filtros atuais)
          </DropdownMenuLabel>
          <DropdownMenuItem disabled={!consulta} onSelect={() => setMontador('ppt')}>
            <Presentation className="size-4" /> PowerPoint (.pptx)…
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!consulta} onSelect={() => setMontador('excel')}>
            <FileSpreadsheet className="size-4" /> Excel (.xlsx)…
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!consulta} onSelect={() => gerar('carteira')}>
            <Briefcase className="size-4" /> Carteira em processo (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => gerar('base')}>
            <Database className="size-4" /> Base completa (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => gerar('backup')}>
            <Archive className="size-4" /> Backup completo (.zip)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <MontadorDialog
        tipo={montador ?? 'ppt'}
        consulta={consulta}
        aberto={montador !== null}
        onOpenChange={(v) => !v && setMontador(null)}
        onGerar={(secoes) => {
          gerar(montador!, secoes)
          setMontador(null)
        }}
      />
    </>
  )
}
