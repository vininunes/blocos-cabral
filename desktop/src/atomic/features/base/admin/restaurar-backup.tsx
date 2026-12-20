import { useRef, useState } from 'react'

import { ArchiveRestore } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/atomic/base-components/button'
import { ConfirmationDialog } from '@/atomic/base-components/confirmation-dialog'

import { arquivoBase64 } from '../helpers/base64'
import { useRestaurarBackupMutation } from '../hooks/queries/use-base-queries'

/**
 * Restaurar backup (Admin): troca a base pela do .zip gerado em Exportar → Backup completo. A
 * base atual fica guardada em dados/ (base.antes-restaurar-<data>.json).
 */
export function RestaurarBackup() {
  const entrada = useRef<HTMLInputElement>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const restaurar = useRestaurarBackupMutation()
  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          setArquivo(e.target.files?.[0] ?? null)
          e.target.value = ''
        }}
      />
      <Button
        variant="outline"
        className="h-8"
        disabled={restaurar.isPending}
        onClick={() => entrada.current?.click()}
      >
        <ArchiveRestore className="size-4" />
        {restaurar.isPending ? 'Restaurando…' : 'Restaurar backup'}
      </Button>
      <ConfirmationDialog
        open={arquivo !== null}
        onOpenChange={(v) => !v && setArquivo(null)}
        variant="warning"
        title="Restaurar este backup?"
        description={`A base atual (propostas, pedidos, notas, financeiro, clientes, provisões e metas) será trocada pela de "${arquivo?.name}". A base atual fica guardada na pasta de dados.`}
        confirmLabel="Restaurar"
        onConfirm={async () => {
          const f = arquivo!
          setArquivo(null)
          restaurar.mutate(await arquivoBase64(f), {
            onSuccess: (r) =>
              toast.success('Backup restaurado', {
                description: `${r.propostas} propostas, ${r.pedidos} pedidos e ${r.notas} notas; ${r.arquivos} arquivos trazidos para entrada/.`,
              }),
          })
        }}
      />
    </>
  )
}
