# Relatório de Operações — Blocos Cabral

O relatório agora é um **app instalável (Electron)** em [`desktop/`](desktop/README.md):
design system próprio, instaladores para Windows e macOS, base em JSON, PowerPoint e Excel.

Fluxo: **Processo de venda → Aprovado → Entregue (pedido) → Faturado (nota fiscal)**, ou **Cancelado**.
Faturamento = notas de **venda** pela data de emissão: Venda (5101/5102/6101) + Venda de entrega
futura (5116, quando o material sai). Ficam fora o simples faturamento (5922, que vira o saldo a
entregar), as remessas e as devoluções; a classe de cada operação fica em Banco de dados →
Operações das notas. O total de todas as notas (igual ao "Evolução do Faturamento" do Bling)
aparece como **Total das notas (Bling)**, para conferência.

## Instalar

Baixe o instalador na página de [Releases](https://github.com/vininunes/blocos-cabral/releases):

| Sistema | Arquivo |
|---|---|
| Windows | `Relatorio-Blocos-Cabral-<versão>-windows-setup.exe` |
| macOS (Apple Silicon) | `Relatorio-Blocos-Cabral-<versão>-mac-apple-silicon.dmg` |

Sem assinatura de código: no Windows, o SmartScreen pede **Mais informações → Executar assim
mesmo**; no macOS, no primeiro uso, **Ajustes do Sistema → Privacidade e Segurança → Abrir Mesmo Assim**.

## Arquivos do Bling
| Arquivo | Onde exportar | Nome |
|---|---|---|
| Orçamentos | Vendas → Propostas comerciais → Exportar CSV | `orcamentos_*.csv` |
| Vendas | Vendas → Pedidos (situação Atendido) → Exportar CSV | `vendas_*.csv` |
| Notas fiscais | Relatórios → Notas Fiscais por Operação → PDF | `*.pdf` |
| Recebimentos e Pagamentos | Finanças → Relatórios → Recebimentos / Pagamentos → mês → PDF (por contato e por conta financeira) | `*.pdf` (o mês vem do relatório) |
