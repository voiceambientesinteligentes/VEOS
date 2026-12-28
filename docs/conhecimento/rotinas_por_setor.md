---
type: Conhecimento da VOICE
title: "Rotinas por setor"
description: "Rotinas de cada setor: gatilho, passos e estado (25/12/2026)."
tags: [rotinas, setores]
---

# Rotinas por setor tiradas das outras IAs (25/12/2026)

Todas são **rascunho para o dono**: a rotina prepara e recomenda; pagar, aceitar orçamento, contrato, exceção de margem, mudança sensível no CRM e mensagem a terceiros ficam com o Fernando. Estado: **PLAYBOOK** = já virou `veos_playbook` (dado, sem agente ligado); **EXISTE** = o VEOS já faz; **CRIAR** = próxima a implementar; **ESPERA** = depende de decisão dele (ver `ias_consolidado.md`, seção 7).

## Direção
| Rotina | Gatilho | Passos | Estado |
|---|---|---|---|
| Briefing semanal de decisões | segunda ou "o que preciso decidir?" | caixa 13 semanas, vencidos, funil, margem das propostas abertas, projetos em risco, no máx. 5 decisões com evidência | PLAYBOOK `briefing_de_decisoes` (usa `veos_fechamento`) |
| Parecer de exceção de margem | proposta com margem < 30% | recalcular sobre o líquido pós-desconto, RT, frete, imposto com/sem nota; propor contrapartida; decisão é dele | PLAYBOOK `excecao_de_margem` |
| Confrontador | ele propõe algo que fere margem/posicionamento | contra-argumento curto com dado | regra no playbook acima |
| Checagem mensal de metas | mensal | faturamento × meta, com periodicidade explícita | ESPERA (meta ainda não estabelecida) |

## Vendas
| Rotina | Gatilho | Passos | Estado |
|---|---|---|---|
| Prospecção de arquitetos em cascata | "ache escritórios em X" | histórico → e-mail → 5 dias úteis → DM com o texto na DM → WhatsApp só com relação | EXISTE (`prospeccao_arquiteto`, cadências) |
| Qualificação de lead por trilha | lead novo | origem, arquiteto indicador, trilha (Particular/Turn Key/Próprio), fase da obra, ticket ≥ 15 mil, pedir planta | EXISTE (`atendimento_lead`); trilha entra nas perguntas |
| Orçamento a partir da planta com quantitativo | planta recebida | inventariar pranchas/revisão → sistemas e ambientes → contar pontos, dispositivos e canais separados → cruzar disciplinas e listar divergências → só então preço | PLAYBOOK `orcamento_da_planta` (passos reforçados) |
| Proposta editorial em 2 camadas | planta + briefing | capa, A Experiência, pacotes com resumo quantitativo, investimento, condições; memorial só se pedir; conferir soma e parcelas | PLAYBOOK `proposta_comercial` |
| Negociação ao vivo | reunião com cliente | custo real, desconto, imposto com/sem nota, margem 40/30/25, ticket ≥ 15 mil | PLAYBOOK `excecao_de_margem` |
| Follow-up com condição datada | 3 dias antes da validade | alertar, nunca usar oferta vencida | EXISTE (`follow_up_orcamento`) + regra de validade |
| Régua do cliente que some (3 passos) e cobrança elegante | 48h sem resposta / parcela vencida | ver `ias_consolidado.md` seção 3 | PLAYBOOK `cobranca_elegante` |
| Registro de indicação | antes de negociar | registrar quem indicou; crédito formalizado | RT 10% a princípio, editável |

## Marketing
| Rotina | Gatilho | Passos | Estado |
|---|---|---|---|
| Reativação de arquitetos antigos | inativo ≥ 40 dias | interagir com projeto recente → caso afim → DM curta; 3 mensagens (abertura, 5 dias, encerramento) | EXISTE (`reativacao_inativo`) |
| Calendário editorial | semanal | 5 formatos; 3 de valor : 1 de relacionamento; impulsionar só o que performou em 48–72h | PLAYBOOK `calendario_editorial` |
| Encontro com arquiteto (VOICE Experience, 40–60 min) | convite aceito | ouvir 5 / ficha 10 / planta 10 / aplicação 10 / decisão-responsável-prazo 5; checklist D-10 a 30d; classificar A/B/C | PLAYBOOK `encontro_com_arquiteto` |
| Regra de conteúdo | sempre | sem imagem de obra/cliente sem autorização; "Imagem conceitual" | regra em `marca_voice` |

## Operações
| Rotina | Gatilho | Passos | Estado |
|---|---|---|---|
| Vistoria de recebimento da obra | antes de automatizar | infra elétrica, conectividade, acabamentos, documentação (Anexo I do contrato) | PLAYBOOK `passagem_para_execucao` |
| Gates do projeto | venda fechada | oportunidade → solução viável → venda aprovada → compras (contrato + entrada) → instalação (obra pronta) → comissionamento → entrega; não comprar equipamento relevante sem contrato e entrada | PLAYBOOK `passagem_para_execucao` |
| Visita técnica e checklist de 14 itens com arquiteto | visita | decisão/responsável/prazo por item | EXISTE (`visita_tecnica`); lista de 14 itens a anexar |
| Mudança de escopo | cliente pede algo novo | registrar, impacto em prazo/custo/margem, aprovação, ordem de mudança (+15% mínimo) | PLAYBOOK `passagem_para_execucao` |
| Cronograma-modelo (70 tarefas, 10 fases) | projeto aberto | 00 Gestão … 09 Pós-entrega | PLAYBOOK `cronograma_modelo` |
| Escopo ao eletricista parceiro | obra | o que é dele × o que a VOICE fornece; pedir mão de obra, material, prazo, garantia | PLAYBOOK `escopo_eletricista` |

## Finanças
| Rotina | Gatilho | Passos | Estado |
|---|---|---|---|
| Fechamento diário/semanal | diário/semana | saldo × projetado, recebimentos atrasados, pagamentos da semana | EXISTE (`fechamento`, `veos_fechamento`) |
| Briefing financeiro com rótulos de cobertura | pedido | rótulo "BASE NÃO VALIDADA" enquanto ele disser que os lançamentos não estão corretos; ausente ≠ zero; saldo contábil ≠ bancário | regra em `fechamento` |
| Fluxo de 13 semanas | semanal | confirmado / provável / contratado não faturado / oportunidade | EXISTE (previsão de caixa) |
| Fechamento mensal por projeto | mensal | orçado × realizado, causa do desvio | PLAYBOOK `fechamento_mensal_projeto` |
| Ficha de custo por obra | projeto | materiais, serviços, impostos, RT, frete | PLAYBOOK `ficha_de_custo_obra` |
| Contas a pagar do e-mail | e-mails | candidatos a conta | EXISTE (`conta_a_pagar_do_email`) |
| Política financeira (entrada cobre compra etc.) | — | — | ESPERA (políticas não aprovadas) |

## Pessoas
Quase nada no material. Rotinas possíveis, sem decisão dele: trilha de integração do técnico (funções, leitura de projeto, padrão de atendimento, autonomia, avaliação) e mapa "quem faz o quê / substituto". Estado: ESPERA.

## Pós-venda
| Rotina | Gatilho | Passos | Estado |
|---|---|---|---|
| Entrega e pós-obra | instalação aceita | acessos, vídeo de uso, manual de comandos de voz (QR, PDF atualizável), grupo de WhatsApp, visita de retorno | EXISTE (`entrega_e_pos_venda`, guia do morador) |
| Revisão 30–60 dias e manutenção preventiva | prazo após entrega | contato, revisão, convite | CRIAR (cadência `pos_venda` já existe) |
| Garantia | chamado | visita em até 48h de agendamento prévio; fora da garantia, tabela vigente | garantia 12 meses a princípio |
| Chamados e SLA | chamado | canal → registro → nível → resolução → recorrência | ESPERA (SLA não definido) |

## Secretaria
| Rotina | Estado |
|---|---|
| Agenda e confirmação de visitas | EXISTE (`veos_agendar_visita`) |
| Mensagens de cliente/arquiteto: só preparar, envio só com aprovação, nunca "enviado" sem confirmação | EXISTE (regra do sistema) |
| Importar clientes do CRM (39 pendentes), deduplicar, confirmar origem/parceiro | outra sessão importou do Zoho em 25/12; conferir o que falta |
| Pedido de planta baixa (3 versões: direto, indicado, curta) e boas-vindas | CRIAR (modelos de mensagem) |

## Tecnologia
| Rotina | Estado |
|---|---|
| Diagnóstico Zigbee/Home Assistant (alimentação → coordenador → LAN/MQTT → backup → reemparelhar) | PLAYBOOK `diagnostico_zigbee` |
| Atualização de hub em cliente: backup do Z2M → atualizar → conferir dispositivos → só então Alexa | PLAYBOOK `diagnostico_zigbee` |
| Backup da Alexa e par com a central | EXISTE (`backup_alexa`) |
| Homologar dispositivo novo antes de orçar | regra em `diagnostico_zigbee`; fila de função nova |
| Monitor de integrações (tokens, e-mail, Gmail) | CRIAR |
| Antiloop de interruptores e persianas | CRIAR (itens do protocolo de campo) |

## Limiares de alerta herdados do painel legado do Manus (não aprovados, ponto de partida)
Fatura vencida somando > R$ 10 mil (crítico); estimativa "enviada" parada > 7 dias; deal sem alteração > 7 dias; deal com fechamento em 0–7 dias; lead sem contato > 3 dias (crítico > 5); projeto sem atualização > 14 dias. Follow-up em 48h, ligar após 7 dias sem resposta, requalificar/arquivar após 14 dias. Já cobertos em parte pelas cadências de `comercial.js`; comparar antes de duplicar.


**25/12/2026:** as rotinas marcadas CRIAR viraram playbooks (calendario_editorial, encontro_com_arquiteto, cronograma_modelo, escopo_eletricista, fechamento_mensal_projeto, ficha_de_custo_obra, integracao_do_tecnico). Seguem como rascunho para o dono; "Checagem mensal de metas" e a política financeira continuam em ESPERA.
