# Relatório Blocos Cabral (app desktop)

App instalável (Electron) do Relatório de Operações da Blocos Cabral: React + design system
próprio (`vendor/design-system`), arquitetura de features/modules, gráficos com Observable
Plot, API local em Node e instaladores para macOS e Windows. Substitui o antigo painel em
Python/Streamlit, que foi removido do repositório.

## Uso

1. **Banco de dados** (navegação no header): barra com o período que cada fonte tem dados (e o
   período comum, usado no relatório) e as tabelas da base — Propostas, Itens das propostas,
   Pedidos, Notas, Clientes e Arquivos importados. Cada tabela importa o seu arquivo do Bling
   (orçamentos CSV, vendas CSV, PDF de notas, contatos CSV); em Arquivos importados dá para
   importar qualquer um e **desfazer** uma importação. Arquivos repetidos
   são reconhecidos pelo conteúdo.
   - **Clientes**: um por CNPJ/CPF (sem documento, pelo nome), montados dos dados e completados
     pelo CSV de Contatos do Bling. A equipe preenche grupo econômico, segmento, situação e
     observações. Classe **Curva ABC** por grupo econômico: A até 80% do
     faturamento, B até 95%, C o resto; tendência (90 dias x 90 anteriores) e potencial
     (propostas em aberto + pedidos aguardando nota).
2. Escolher tipo de período, status e **Comparar com**; as setas ‹ › andam de período.
3. Abas: Indicadores, Visão geral, Pedidos, Acompanhamento, Vendedores, Clientes, Produtos,
   Provisão e Detalhamento.
4. **Exportar**: PowerPoint e Excel do relatório na tela e a base completa em .xlsx — ficam
   em `saida/` (o aviso tem **Abrir** e **Mostrar na pasta**).

```
desktop/
├── vendor/design-system/ # design system: base-components/components/lib/hooks (aliases @/...)
├── src/atomic/features/  # features de domínio (ver abaixo)
├── src/atomic/modules/   # telas que compõem as features: relatorio/, acompanhamento/ e admin/
├── src/shared/           # gráficos, tabelas, ranking, consulta/período do relatório, saida/
├── src/app/layout/       # casca do app: header, navegação entre telas, janela
├── src/styles/           # tokens do design system com as cores da Cabral
├── server/               # API local + motor do relatório (leitores, base, métricas, PPT, Excel)
├── electron/main.ts      # janela + servidor interno em 127.0.0.1 (token de sessão)
├── tests/                # vitest (os testes com dados reais rodam quando entrada/ existe)
└── electron-builder.yml  # dmg/zip (macOS) e NSIS (Windows)
```

### Features e módulos

Mesmo modelo das fichas do T2S: **feature** é uma unidade de negócio, autocontida em
`src/atomic/features/<nome>` (api, components, hooks, helpers, `admin/` com as páginas do
Admin), e aparece em mais de um módulo; **módulo** é a tela que compõe as features.

| Feature | O que tem |
|---|---|
| `kpis` | aba KPIs: cartões, acumulado A x B e evolução do status (carteira em processo até R$ 1 mi; acima disso, "Orçamentos grandes em aberto") |
| `propostas` | carteira por idade, tabelas Propostas e Itens (Admin); funil no PowerPoint/Excel |
| `pedidos` | aba Pedidos, a entregar (acompanhamento: o simples faturamento 5922 não é entrega; as remessas 5116 dão baixa no contrato), tabela Pedidos (Admin) |
| `faturamento` | classificação das notas (CFOP), tabelas Notas e Operações (Admin); Faturado x Entregue no PowerPoint/Excel |
| `clientes` | ranking, cadastro e classe ABC (Admin) |
| `vendedores` | ranking |
| `provisao` | provisão x realizado, lançamento, meta e projeção |
| `produtos` | ranking de produtos; notas por produto × CFOP (.xls do Bling, período informado na importação): tabela e conferência da classificação das notas (Admin), abas Produtos por CFOP e Conferência CFOP no Excel |
| `financeiro` | recebimentos e pagamentos do mês (PDFs do Bling), por conta e por tipo de contato, conciliação recebido x faturado, contatos financeiros (Admin) |
| `base` | importação em lote, cobertura, arquivos importados e desfazer |

Telas: **Relatório** (como fomos no período: barra de período, comparação A x B, abas por
feature), **Acompanhamento** (como estamos agora: posição no último dia com dados, "dados até" por
fonte com alerta de atraso, a entregar, meta e projeção, carteira em aberto, financeiro do último
mês) e **Admin** (Banco de dados, aberto para todos, sem código). Importe pelo botão
**Importar** do topo; a provisão dos clientes é lançada em **Relatório → Provisão → Lançar
provisão** (ou no quadro da Projeção, que também edita metas e valor total). Os relatórios
financeiros podem ser os resumos mensais ou os **detalhados** (um lançamento por linha, com
categoria e origem NF): o detalhado de um mês substitui os resumos e liga os recebimentos às
notas (conciliação por nota e prazo médio de recebimento). O
indicador **Rotina de importação** ao lado mostra o checklist semanal (orçamentos, vendas, notas)
e mensal (financeiro). **Exportar → Backup completo (.zip)** leva base e arquivos importados para
outro computador; **Admin → Restaurar backup** traz de volta.

O período não é feature: a barra fica no módulo `relatorio` e o estado em `src/shared/relatorio`.
Uma feature não importa um módulo nem a casca; entre features, só dependências de domínio
(ex.: `provisao` usa o selo ABC de `clientes`).

## Desenvolvimento

```bash
yarn install
yarn dev            # navegador em http://localhost:3200 (dados em ../entrada, ../dados, ../saida)
yarn electron:dev   # o mesmo dentro do Electron, com hot reload
yarn typecheck && yarn lint && yarn test
```

### Motor do relatório e testes

O motor fica em `server/`, com as mesmas features da interface:

| Pasta | O que tem |
|---|---|
| `server/nucleo/` | config, datas, dias úteis, período, tipos, utils e leitura comum de CSV/PDF |
| `server/features/<feature>/` | leitor do arquivo do Bling e cálculos da feature (ex.: `pedidos/leitor-vendas.ts`, `pedidos/relatorio-pedidos.ts`, `pedidos/acompanhamento.ts`) |
| `server/features/base/` | `base.json`, importação, ligações e tipo do arquivo pelo conteúdo |
| `server/motor/relatorio.ts` | `Relatorio`: recorte do período, comparação A x B e conjuntos por status; delega os cálculos às features |
| `server/exportacao/` | PowerPoint e Excel |
| `server/api/` | serviço e contrato da API (`api-tipos.ts`, importado pela interface como `@server/api/api-tipos`) |

A base fica em `dados/base.json`. Os testes conferem os números de duas formas:

- `tests/relatorio.test.ts`: valores conferidos com o Bling (exports reais de outubro/2026 em `../entrada`).
- `tests/exportacao.test.ts`: PowerPoint, Excel e base exportada (todos os status, sem
  dados de B, sem comparação).
- `tests/banco.test.ts`: tabela Clientes, curva ABC, grupo econômico, CSV de contatos e
  desfazer importação (a base fica igual à de nunca ter importado o arquivo).
- `tests/leitor-notas.test.ts`: cabeçalho e rodapé de página do PDF de notas (operação e
  linhas cortadas na troca de página).
- `tests/paridade.test.ts`: compara com um gabarito congelado (`tests/golden/*.json`): as
  tabelas da base e 192 relatórios (7 períodos × 4 modos de comparação × 6 status, mais a
  base com todos os exports). Se uma regra mudar de propósito, o gabarito precisa ser
  atualizado junto. O que saiu do app depois do gabarito (Feedback/motivos e a análise por
  cidade) é ignorado na comparação.

Empates em rankings são desempatados pelo nome.

PowerPoint (`server/exportacao/ppt.ts`, pptxgenjs): o arquivo gerado passa por `ajustarPacote`
— a planilha embutida de cada gráfico é refeita com o exceljs (o Keynote descarta o gráfico
com a do pptxgenjs), relações viram relativas e a série B do acumulado fica tracejada. Logo e
rodapé ficam no slide mestre. Para conferir os slides: exporte pelo Keynote ou salve como PDF
no PowerPoint.

Design system: os componentes ficam em `vendor/design-system` e são importados pelos aliases
`@/atomic/base-components`, `@/atomic/components`, `@/lib`, `@/hooks` (ver `vite.config.ts` e
`tsconfig.app.json`); o lint e o prettier não mexem nessa pasta.

## Instaladores

```bash
yarn dist:mac       # Relatorio Blocos Cabral-<versão>-arm64.dmg (Apple Silicon)
yarn dist:win       # Relatorio Blocos Cabral Setup <versão>.exe (gerado no Mac, sem wine)
yarn pack           # só o app descompactado, para testar
```

- Os instaladores saem em `~/Library/Caches/relatorio-blocos-cabral/release`, fora do projeto:
  dentro de uma pasta sincronizada pelo iCloud (como o Desktop), o `codesign` falha com
  "resource fork, Finder information, or similar detritus not allowed".
- Dados do app instalado: `Documentos/Relatorio Blocos Cabral/` (`entrada/`, `dados/`, `saida/`);
  o menu **Dados** abre as pastas. Atualizar o app (instalar uma versão nova por cima) não
  mexe nos dados. Para mudar a versão: `version` no `package.json`.
- Sem certificado: o app do Mac recebe assinatura ad-hoc (`identity: "-"`). Sem ela, o macOS
  diz que o app está "danificado". No primeiro uso, é preciso ir em Ajustes do Sistema →
  Privacidade e Segurança → Abrir Mesmo Assim. O `.exe` sai sem assinatura, e o SmartScreen
  pede "Mais informações → Executar assim mesmo".
- `toolsets.nsis: 1.2.1` no `electron-builder.yml` é necessário para gerar o `.exe` num Mac
  Apple Silicon (o makensis legado só existe em x86).

Teste sem interação (sobe o app, consulta a API e encerra):

```bash
# RELATORIO_SMOKE_IMPORT=1 também importa a pasta entrada/ e gera PPT, Excel e base
# (feche o app aberto antes: só roda uma instância por vez)
RELATORIO_SMOKE_TEST=1 RELATORIO_SMOKE_SHOT=/tmp/tela.png RELATORIO_DATA_DIR=/tmp/dados \
  "$HOME/Library/Caches/relatorio-blocos-cabral/release/mac-arm64/Relatorio Blocos Cabral.app/Contents/MacOS/Relatorio Blocos Cabral"
```
