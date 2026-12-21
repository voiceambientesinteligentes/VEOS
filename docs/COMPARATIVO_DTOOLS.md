# Comparativo VEOS × D-Tools Cloud (21/12/2026)

D-Tools Cloud é o software de gestão mais usado por integradores de automação residencial/AV (propostas, projetos,
compras, estoque, serviço em campo). Fontes: páginas e materiais do próprio fabricante (d-tools.com), CEPro, AVNetwork,
TWICE. São afirmações de marketing, não teste independente. O lado VEOS foi lido do código (rotas, telas, tabelas);
**não foi testado ao vivo nesta rodada**.

| Área | D-Tools Cloud | VEOS hoje | Situação |
|---|---|---|---|
| CRM / funil | oportunidades, contatos | clientes, funil, prospecção, cadência, captação do arquiteto | VEOS cobre (e vai além: arquiteto como cliente principal) |
| Orçamento / proposta | cotação visual, proposta multimídia | orçamento por ambiente/produto, margem e alçada ao vivo, proposta em PDF, versões | cobre |
| Assinatura online da proposta | e-assinatura de proposta, contrato e aditivo | aceite com termo para imprimir; sem assinatura online | **FALTA** |
| Aditivos (change orders) | criar, aprovar e acompanhar aditivos | não encontrei | **FALTA** |
| Portal do cliente | publica proposta/contrato; cliente vê e comenta | link de aceite; sem portal com status da obra | **FALTA (parcial)** |
| Pedido → estoque → parcelas | sim | pedido, reservas, parcelas, nota fiscal, recebimento | cobre |
| Compras / pedido ao fornecedor | OC por projeto ou catálogo | compras, fornecedores, contas a pagar, faltas | cobre |
| Estoque | saldo, alocação por projeto, número de série | saldo, reservas, custo médio, estoque estratégico; sem série por unidade | **FALTA (série/garantia por item)** |
| Projeto / obra | cronograma, tarefas | obra ligada ao Zoho Projects (checklist, horas, aceite, garantia) | cobre, depende do Zoho |
| Horas | ponto por técnico no celular, previsto × real | horas por pedido (`pedido_horas`) lançadas na tela | parcial: sem ponto no celular |
| Despacho / agenda de técnico | agenda de técnicos no celular | agenda e eventos (Google); sem escala de técnico por chamado | **FALTA** |
| Suporte pós-venda | ordens de serviço, planos de serviço | contratos de suporte e cobrança recorrente; sem chamado/ordem de serviço | **FALTA (chamados)** |
| Financeiro | integra QuickBooks/Xero | caixa, extrato, DRE, fluxo 13 semanas, indicadores, RT/comissão (mais forte que o D-Tools) | VEOS à frente |
| IA / diretores | não tem | diretores por setor, IA que executa, MCP, Biblioteca de decisões | VEOS à frente |
| Celular | app nativo com modo offline | PWA instalável, aviso push; sem modo offline | parcial |

## O que falta para "estrutura finalizada" (ordem sugerida, 2 dias)
1. **Chamados de suporte / ordem de serviço**: abrir chamado (cliente, contrato, problema), agendar técnico, registrar solução, horas e peças, fechar; alimenta cobrança do contrato.
2. **Aditivos do pedido**: aditivo ligado ao pedido aceito, com valor, aprovação do cliente e efeito nas parcelas.
3. **Aceite/assinatura online**: link público para o cliente aprovar proposta e aditivo (nome, data, IP, aceite do texto aprovado pelo jurídico).
4. **Série e garantia por item**: número de série na saída do estoque/entrega, ligado ao termo de garantia.
5. **Agenda do técnico**: escala por chamado/obra (usa `compromissos`), visível no celular.
6. **Ponto de horas no celular**: iniciar/parar por obra ou chamado.
7. **Fechamento técnico (P13/P14)**: restauração de backup demonstrada e homologação com login real.

Fora do escopo de 2 dias: modo offline, desenho visual de ambientes (planta), NF-e emitida pelo próprio sistema,
Instagram/WhatsApp oficial, desligar o Zoho.
