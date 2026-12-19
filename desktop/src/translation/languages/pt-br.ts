import { relatorioImportacaoTextsPTBR } from '@/atomic/features/base/translation/importacao-texts'

import { relatorioTextsPTBR } from '@/atomic/modules/relatorio/translation/relatorio-texts'

import { relatorioFiltrosTextsPTBR } from '@/shared/relatorio/translation/periodo-texts'

import { appTextsPTBR } from '@/app/layout/translation/app-texts'

export const portuguese = {
  translation: {
    // textos usados pelos componentes do design system
    'date-picker-hint': 'dd/mm/aaaa',
    ...appTextsPTBR,
    ...relatorioTextsPTBR,
    ...relatorioFiltrosTextsPTBR,
    ...relatorioImportacaoTextsPTBR,
  },
}
