---
type: Referência
title: "Comparativo com sistemas de gestão"
description: "O que o VEOS tem e o que falta diante de sistemas de gestão de empresa (21/12/2026)."
tags: [gestao, comparativo]
---

# Comparativo do VEOS com sistemas de gestão de empresa (21/12/2026)

Correção de rumo (Fernando, 21/12): o VEOS não é software de automação; é a **gestão da empresa**, com um diretor-agente
por setor. Por isso a primeira comparação (D-Tools, software de integrador) foi trocada por sistemas de gestão. Os
chamados de suporte e a operação técnica entram, mas como setores do VEOS, ligados ao resto.

## Quem é o mais próximo
| Sistema | Por que compara | Agentes de IA por área |
|---|---|---|
| **Zoho One** (mais próximo) | "sistema operacional da empresa": 50+ apps (CRM, Books, Desk, People, Projects, Sign, Campaigns, Analytics); o VEOS nasceu em cima do Zoho e tem a meta de independência dele | Zia Agents e perfis por função (anunciado em 2026, vendor) |
| **Odoo** | ERP modular (CRM, Vendas, Estoque, Contabilidade, Projeto, Helpdesk, RH, Planejamento) | app de agentes com ações dentro do Odoo (vendor) |
| **G4 OS** | sistema operacional de gestão com IA e "skills" por área; foi a referência das rotinas agendadas | não achei lista oficial de agentes/preço |

Fontes: zoho.com/one, odoo.com (páginas do fabricante), relato do G4 OS no TabNews. São afirmações de marketing; a lista
de apps do Zoho One e os preços devem ser conferidos nos sites. O lado VEOS foi lido do código, **não testado ao vivo**.

## VEOS × Zoho One/Odoo, por setor
| Setor (diretor) | Zoho One / Odoo têm | VEOS hoje | Situação |
|---|---|---|---|
| Comercial (CSO) | CRM, funil, cotação, campanhas | clientes, funil, prospecção, cadência, orçamento com alçada, proposta PDF | cobre |
| Financeiro (CFO) | Books/Contabilidade, NF, conciliação | caixa, extrato, DRE, fluxo 13 sem., indicadores, RT/comissão, contas a pagar/receber | à frente; falta emitir NF-e e exportar para o contador |
| Operação (COO) | Estoque, Compras, Projetos, Planejamento | estoque, compras, fornecedores, pedidos, obra, horas | cobre; falta agenda do técnico e série/garantia por item |
| Marketing (CMO) | Campaigns, Social, Forms | calendário Instagram, modelos de e-mail e WhatsApp | parcial: sem lista/newsletter com LGPD, sem formulário de captação e sem métricas de campanha |
| Pós-venda (CXO) | Desk (tickets, SLA, base de conhecimento, pesquisa) | contratos de suporte e cobrança recorrente | **FALTA**: chamados, SLA, base de conhecimento, pesquisa de satisfação (NPS) |
| Pessoas (CHRO) | People/Recruit (ponto, férias, avaliação, admissão) | organograma, cargos e rotinas, usuários e acessos | **FALTA**: cadastro de colaboradores, férias/ponto, avaliação, admissão/desligamento |
| Tecnologia (CIO) | Admin, auditoria | usuários, MFA, LGPD, saúde, backup, exportar | cobre; falta restauração de backup demonstrada |
| Secretaria/Jurídico (SEC) | Sign, WorkDrive, Contratos | Biblioteca de decisões, anexos do pedido, termo de aceite impresso | **FALTA**: assinatura online, modelos de contrato, ata de reunião |
| Estratégia (CEO) | Analytics, metas | painel do dono, plano, metas, Conselho, diretores com IA | à frente; falta acompanhar meta toda semana (check-in) |
| Transversal | Flow/Blueprint (automação), comentários, menções, Cliq | vigia com regras fixas, radar, tarefas, push | **FALTA**: rotinas que os diretores executam sozinhos em horário marcado; comentários/menções nos registros |

## Funcionalidades a incluir nesta última revisão (ordem)
1. **Chamados e ordem de serviço (CXO/COO)**: abrir, agendar técnico, registrar solução/horas/peças, SLA, fechar, pesquisa de satisfação; ligados ao cliente, contrato e pedido.
2. **Aditivos + assinatura/aceite online (SEC/CSO)**: link público para o cliente aprovar proposta e aditivo; guarda nome, data, IP e o texto aprovado.
3. **Pessoas (CHRO)**: cadastro de colaboradores, férias/ausências, ponto/horas, avaliação, checklist de admissão.
4. **Rotinas dos diretores (todos)**: "toda segunda 8h o CSO prepara…", sempre com confirmação do envio; resumo diário.
5. **Metas com check-in semanal (CEO)**: cada diretor atualiza a meta do setor e o painel do dono mostra atraso.
6. **Reuniões e atas (SEC)**: ata com decisões e tarefas que vão para a Biblioteca e o Radar.
7. **Comentários e menções (transversal)** em cliente, pedido, chamado e tarefa.
8. **Série/garantia por item e agenda do técnico (COO)**.
9. **Marketing (CMO)**: lista de contatos com consentimento (LGPD), formulário de captação, métricas.
10. **Fechamento técnico (CIO)**: restauração de backup demonstrada e homologação com login real.

Fora dos 2 dias: modo offline, NF-e emitida pelo sistema, Instagram/WhatsApp oficial, desligar o Zoho.
