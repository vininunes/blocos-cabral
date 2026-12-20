import { useAtom } from 'jotai'
import { BarChart3, Lock, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FloatCard } from '@/atomic/base-components/float-card'

import { PageActionTabs } from '@/atomic/components/page-actions/page-action-tabs'

import { ImportacaoDialog } from '@/atomic/features/base/components/importacao-dialog'
import { RotinaImportacao } from '@/atomic/features/base/components/rotina-importacao'

import { Acompanhamento } from '@/atomic/modules/acompanhamento'
import { Admin } from '@/atomic/modules/admin'
import { Relatorio } from '@/atomic/modules/relatorio'
import { RelatorioExportacaoMenu } from '@/atomic/modules/relatorio/components/exportar-menu'
import { useAncoraInicial } from '@/atomic/modules/relatorio/hooks/use-ancora-inicial'

import { DESKTOP_PLATFORM } from '@/config/desktop'

import { telaAtom, type Tela } from '../store/tela-state'
import { AppHeader } from './app-header'

/** Casca do app: header com a navegação entre as telas (Relatório | Admin) e a tela aberta. */
export function AppLayout() {
  const { t } = useTranslation()
  const estado = useAncoraInicial()
  const [tela, setTela] = useAtom(telaAtom)
  const acoes = (
    <>
      <RotinaImportacao />
      <FloatCard className="flex h-9 items-center px-1">
        <ImportacaoDialog variante="ghost" rotulo="Importar" />
      </FloatCard>
      {estado && !estado.vazia && <RelatorioExportacaoMenu />}
    </>
  )
  const abasTela = (
    <PageActionTabs
      tabs={[
        {
          value: 'relatorio',
          label: t('app.telas.relatorio'),
          icon: <BarChart3 className="size-3.5" />,
        },
        {
          value: 'acompanhamento',
          label: t('app.telas.acompanhamento'),
          icon: <Truck className="size-3.5" />,
        },
        {
          value: 'banco',
          label: t('app.telas.banco'),
          icon: <Lock className="size-3.5" />,
        },
      ]}
      value={tela}
      onValueChange={(v) => setTela(v as Tela)}
    />
  )

  return (
    <div className="flex h-full flex-col">
      {/* macOS (botões da janela à esquerda): Exportar e abas à direita. Windows/navegador
          (botões da janela à direita): abas à esquerda, Exportar à direita. */}
      <AppHeader
        left={DESKTOP_PLATFORM === 'darwin' ? undefined : abasTela}
        right={
          DESKTOP_PLATFORM === 'darwin' ? (
            <>
              {acoes}
              {abasTela}
            </>
          ) : (
            acoes
          )
        }
      />
      <div className={`min-h-0 flex-1 ${tela === 'banco' ? 'overflow-hidden' : 'overflow-auto'}`}>
        {tela === 'banco' ? (
          <Admin />
        ) : tela === 'acompanhamento' ? (
          <Acompanhamento />
        ) : (
          <Relatorio />
        )}
      </div>
    </div>
  )
}
