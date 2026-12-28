---
type: Conhecimento da VOICE
title: "Conhecimento das outras IAs"
description: "O que ChatGPT, Claude e Manus sabiam da VOICE, sem dado pessoal (25/12/2026)."
tags: [negocio]
---

# Conhecimento consolidado das outras IAs (ChatGPT, Claude, Manus) — 25/12/2026

Fonte: exportações que o Fernando baixou em 25/12/2026 (ChatGPT pessoal, Claude empresa, Manus VOICE) e seus anexos. Os resumos brutos de cada IA ficaram fora do repositório (têm nome de cliente e valores). Aqui só entra o que é útil e sem dado pessoal. Legenda: **FIRME** = dito pelo Fernando ou fato de documento real; **NÃO VALIDADO** = veio de IA ou de rascunho, usar com aviso; **ABERTO** = contradição ou decisão que só o Fernando resolve.

## 1. O negócio
- **FIRME** Cliente principal = arquiteto/designer; o arquiteto é o canal nº 1 (Studio We Arch o mais recorrente). Publicidade paga nunca trouxe obra de alto padrão.
- **FIRME** Argumento com arquiteto: suporte ao projeto e apoio ao escritório, nunca "fios escondidos". Com o cliente final: vivência e função, não marca nem característica técnica.
- **FIRME** Não vendem/não fazem: alvenaria, hidráulica e rede elétrica predial (a elétrica precisa estar pronta, NBR 5410 / NBR 14136). Automação Wi-Fi não entra (reels).
- **FIRME** Marcas confirmadas por compra/teste/cotação: UniFi, TP-Link, Furukawa, JBL, Arylic, Intelbras, SMLIGHT SMHUB, Moes e Alexa. Control4, Crestron, Lutron, solar e carregador de carro elétrico aparecem só em texto de IA: **NÃO citar**.
- **FIRME** Três trilhas com arquiteto: Particular (a VOICE paga a RT), Turn Key (TK01 infraestrutura, TK02 + rede/Wi-Fi, TK03 + automação básica sem fio e voz; sem RT) e Próprio (projetos do grupo). O próprio texto diz "não é regra comercial definitiva"; não há contrato formal de parceria.
- **FIRME** Gargalo: ler planta e fazer quantitativo atrasa o orçamento (meta: 1 a 2 dias).

## 2. Preço, margem e contrato
- **FIRME (Manus, 21/06/2026)** Margem padrão 40%; alerta amarelo < 30%, crítico < 25% (os 60% antigos caíram). Preço por markup = 1/(1 − margem). Ticket mínimo R$ 15.000.
- **FIRME** Estimativa do Zoho Books = preço final de venda; custo real = `purchase_rate` dos itens; desconto e custos adicionais (RT, comissão, frete) valem em % ou R$, e o % incide sobre o líquido depois do desconto.
- **FIRME** Nunca usar omissão de nota fiscal como desconto. Comparar sempre "com nota" e "sem nota".
- **NÃO VALIDADO** Mão de obra (instalação R$ 330/h, configuração R$ 380–385/h, deslocamento R$ 8,50/km; hora técnica R$ 150 em outro documento), overhead de 20%, alíquotas do Simples: vieram de IA/propostas e o contador não validou. RT: sem percentual fixo (7% e 8/10/12% são sugestão).
- **FIRME (contrato V2 / jurídico 2025)** Escopo extra: mínimo +15% sobre os itens adicionados; pagamento em 2 parcelas; multa de 20% na rescisão; obra 100% pronta e energia/internet 20 dias antes da instalação.
- **DECIDIDO (Fernando, 25/12/2026)** Garantia: **12 meses a princípio** (o contrato V2 diz 2 anos; ajustar por proposta). **RT padrão: 10% a princípio**, com campo editável (Formulário do CFO → Canais e RT). **ABERTO** Qual contrato vale (V2 de 26/12/2025, contrato jurídico 2025 ou modelo 2026), elétrica incluída ou excluída, EIRELI ou LTDA, validade e prazo padrão das propostas (estão "[a definir]").
- **ABERTO** Divergência de margem: o comparativo EST-000991 mostra 37,7% de margem real contra 70,7% no painel (há sessão separada tratando disso).

## 3. Terminologia e regras de comunicação (aprovadas)
- Na proposta ao cliente: "Identificação, verificação e validação funcional da rede cabeada" (nunca "certificação"). Sem marcas, modelos ou protocolos no texto ao cliente.
- Proposta em **duas camadas**: (1) capa, A Experiência VOICE, pacotes por experiência com o resumo quantitativo logo abaixo, investimento e condições, próximos passos; (2) memorial técnico só se o cliente pedir.
- Nunca enviar mensagem a cliente/arquiteto sem OK. Nunca dizer "enviado"/"pronto" sem confirmação real (HTTP 200 não prova entrega: a maior frustração dele).
- Imagem gerada por IA leva a legenda "Imagem conceitual". Nunca publicar imagem de obra ou cliente sem autorização.
- Oferta com validade vencida não vale: marcar data e alertar 3 dias antes.
- "Cliente que some": 3 passos (duas datas fechadas → após 48h aviso elegante → despedida amigável). Cobrança elegante em faixas de atraso; proibido o tom "fica faltando apenas...".

## 4. Técnica
- **DECIDIDO (Fernando, 25/12/2026)** Plataforma: a VOICE usa TODAS conforme a casa (Home Assistant, SMHUB + Zigbee2MQTT, Zigbee, Alexa) e vai criar uma plataforma própria. Cada cliente/instalação registra a automação feita e a ferramenta usada (campos "Ferramenta usada" e "Automação feita nesta casa" na ficha da instalação).
- **FIRME** Regra operacional: backup do Zigbee2MQTT antes de atualizar o SMHUB (o firmware 1.0.2 perdeu pareamentos). Diagnóstico Zigbee: alimentação → coordenador → LAN/MQTT/Z2M → backup antes de reemparelhar. Não reemparelhar nem sobrescrever base antes de backup e validação.
- **FIRME** Rede cabeada para TV/central; Wi-Fi só para celular, tablet e automação sem fio (reel DYhk7rSBHD6).
- Antiloop para interruptores em paralelo virtual (definir master, estados explícitos); persianas com covers dedicados, intertravamento e auto-off; homologar dispositivo novo antes de orçar.

## 5. Como o Fernando pede e quer a resposta
Curto, direto, às vezes urgente e em caixa alta. Não parar, não repetir pergunta nem pedir o que já informou. Nomes iguais aos da tela, evidência e artefato pronto. Confronto em vez de bajulação. Um passo por vez em tarefa técnica. Texto em Markdown para copiar. Contato externo só depois da aprovação dele. Odeia "enviado/pronto" quando não é verdade.

## 6. Não integrar às cegas (especulativo ou de fora da VOICE)
Metas e KPIs do organograma (R$ 150 mil/mês, markup 3x), comissão de 8/10/12%, "showroom no Casa Hall", guia de Instagram com benchmarks sem fonte, relatório de oportunidades 2027, catálogo de marcas do credenciamento v3, nomes de "funcionários virtuais" de 21/01/2026 (organograma humano estimado por IA), e tudo que não é VOICE (telemarketing, Clínica Especitá, aluguel e imobiliário). Pareceres jurídicos das IAs são rascunho: várias súmulas citadas são de contrato bancário, de saúde ou de imóvel, e a ementa atribuída à Súmula 618 não confere.

## 7. Pendências que só o Fernando resolve
1. Qual contrato vale (V2, jurídico 2025 ou modelo 2026). Garantia e RT já decididas (12 meses e 10%, ajustáveis).
2. Teto de desconto; prazo e validade padrão de proposta.
4. Lista oficial do que a VOICE **não** vende.
5. Regime de impostos para 2027 e as alíquotas validadas pelo contador.
6. Os 39 clientes do CRM ainda não importados (outra sessão importou clientes do Zoho em 25/12; conferir).
7. Quais projetos podem ser citados em e-mail (Boreal Towers, Yachthouse, One Tower) com crédito ao escritório.
8. Nome do protocolo sem fio que a VOICE usa.
9. Pós-obra: quinzenal por 2 meses ou 2 visitas de ajuste.
10. Meta de faturamento: ainda não estabelecida (decisão dele em 25/12/2026); não cobrar nem alertar por meta.

## 8. Segurança
- O artefato "EST-000991 lado a lado" está público de propósito, à espera da conferência do Fernando; não avisar mais sobre isso.
- Os índices citam notas fiscais, certidões, contratos, backups e logs de HA nos arquivos originais: ficam fora do repositório.


## Atualização 25/12/2026 — o que a entrevista guiada (98 respostas) já respondeu
As 98 respostas completas ficam no banco do VEOS (tabela de entrevista). Decisões do dono que fecham pontos que estavam em aberto:
- Teto de desconto: vendedor até 10%; acima disso só o dono. Margem ideal 35%, piso 20%. Projeto de no mínimo R$ 5.000.
- Proposta: validade de 7 a 15 dias; entrada de 40 a 50% e saldo em até 10 parcelas de boleto (nenhuma abaixo de R$ 1.500); 15 parcelas só como carta na manga.
- Regime: continua no Simples Nacional em 2027 (não há exclusão); pesquisar o impacto da reforma tributária com a contabilidade.
- Pós-obra: três visitas de suporte; primeira resposta em até 2 horas e visita em até 48 horas; contrato mensal de suporte ainda sem serviços nem preço.
- Zoho (CRM, Books, Projects) e grupos de WhatsApp por obra saem de uso depois que o VEOS for testado e aprovado.
- Continuam sem resposta: margem de lucro desejada, tarifa de boleto/cartão, alíquotas efetivas e faturamento dos 12 meses (RBT12), despesas fixas e vencimentos, serviços do plano de suporte.
