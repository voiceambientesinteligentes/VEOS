---
type: Especificação
title: "Fila de retomada da seção 5"
description: "Eventos reservados e riscos dos fluxos adiados."
tags: [adiado]
---

# Fila de retomada da seção 5 (eventos reservados e riscos registrados)

Data: 21/12/2026. Natureza: LISTA RESERVADA. Nada foi implementado, instalado ou ativado. Nenhum gatilho foi criado, nenhum fluxo existente foi alterado e nenhuma mensagem foi disparada.

## Aviso principal

A seção 5 da auditoria de 21/12/2026 (5.1 a 5.9) está ADIADA por decisão de Fernando. O adiamento NÃO valida os fluxos de produtos, clientes e parceiros, prospecção, orçamentos, aprovação comercial, pedidos, contratos, compras, estoque, obras, campo, financeiro operacional, pós-venda, suporte e urgências. Esses fluxos continuam com os riscos listados abaixo e NÃO devem ser tratados como prontos para uso real por causa deste adiamento. Só Fernando pode reabrir a seção 5; prazo, instrução antiga ou inferência não reabrem.

## 1. Seis gatilhos de negócio que já existem (preservar, não ampliar)

Registrados no comando como fluxos congelados, a conferir no código na retomada (não reconferidos aqui): `orcamento.criado` (CFO, CSO, COO), `pedido.criado` (CFO, COO, SEC, CXO, CHRO; CEO a partir de R$ 100 mil), `compra.criada` (CFO, COO), `cliente.criado` (CSO, CMO, SEC), `contrato_suporte.criado` (CXO, CFO), `email.problema` (CMO, CIO).

## 2. Eventos reservados (item I3 do comando)

Para cada evento: estado ADIADO-SEÇÃO-5; produtor, identificador, versão, ambiente, fonte, destinatários, condição, ação permitida e forma de encerramento serão definidos só na retomada (campos do item I1 do comando). Dados já existentes no banco que servirão de fonte são citados somente como pista, sem validar a qualidade.

| # | Evento reservado | Grupo | Fonte provável (pista) | Observação de risco |
|---|---|---|---|---|
| 1 | Cadastro de produto | Produtos | `produtos`, `produto_fontes` | Identidade do produto |
| 2 | Custo de produto | Produtos | `produto_precos_historico`, `custo_ultimo` | Custo sem fonte; câmbio |
| 3 | Descontinuação de produto | Produtos | `produtos.situacao` | Catálogo incompleto |
| 4 | Estoque mínimo | Estoque | `estoque_movimentos`, faltas | Dados operacionais incompletos |
| 5 | Lead | Comercial | CRM/funil próprio | Nenhum lead real no VEOS (registro de 24/10) |
| 6 | Visita | Comercial | agenda | Sem padrão de registro |
| 7 | Proposta alterada | Comercial | `comercial_orcamentos_historico` | Revalidação |
| 8 | Proposta enviada | Comercial | mensagens/e-mails | Mensagem externa precisa de aprovação humana |
| 9 | Proposta vencida | Comercial | validade da proposta | Proposta expirada sem revalidação |
| 10 | Proposta recusada | Comercial | situação do orçamento | Motivo de perda não padronizado |
| 11 | Exceção de desconto | Comercial/Financeiro | alçada de desconto | Autoridade financeira indefinida |
| 12 | Contrato assinado | Contratos | contratos/pedidos | Assinatura eletrônica não existe |
| 13 | Entrada (sinal) | Financeiro | `parcelas`, `recebimentos` | Conciliação inexistente |
| 14 | Compra recebida | Compras | `compras`, recebimento | Identidade do produto |
| 15 | Atraso de fornecedor | Compras | prazo x data | Prazo cadastrado nem sempre existe |
| 16 | Atraso de obra | Obras | cronograma/projeto Zoho | Granularidade dos prazos P1 |
| 17 | Aditivo de obra | Obras | mudança de escopo | Sem fluxo de aditivo estruturado |
| 18 | Excesso de horas | Obras | `pedido_horas` | Dados incompletos |
| 19 | Entrega | Obras | aceite | Termo de aceite |
| 20 | Parcela vencida | Financeiro | `parcelas` | Autoridade financeira; cobrança externa |
| 21 | Chamado urgente | Pós-venda | suporte | Atendimento de urgências adiado; sem SLA definido |
| 22 | Chamado recorrente | Pós-venda | suporte | Idem |
| 23 | Insatisfação | Pós-venda | pesquisa/relato | Sem coleta estruturada |
| 24 | Renovação | Pós-venda/Contratos | `contratos_suporte` | Regras de renovação não aprovadas |

(24 eventos reservados.) Não implementar nenhum deles, nem em modo de observação, enquanto a seção 5 estiver adiada.

## 3. Riscos registrados (continuam abertos)

### R1. Identidade do produto entre orçamento e estoque
Descrição: o produto do orçamento (linha digitada, item do Zoho ou produto do VEOS) pode não ser o mesmo produto do estoque e da compra. Há tabela de vínculos com itens do Zoho (`produto_vinculos_zoho`) e "cadastro pendente" (`cadastro_pendente`), com duplicados a revisar. Impacto: custo, estoque, compra e margem errados. Mitigação futura: chave única de produto, regra para linha sem cadastro, revisão de duplicados com responsável.

### R2. Revalidação de propostas expiradas
Descrição: proposta com validade vencida pode ser aceita, convertida em pedido ou reaproveitada ("retomar do Zoho") com preço e custo antigos. Mitigação futura: exigir recálculo (preço, custo, câmbio, impostos) e aprovação antes de nova versão; manter a versão antiga visível.

### R3. Autoridade financeira
Descrição: a auditoria registra 9 alçadas com autoridade indefinida e decisões da Biblioteca ainda em consulta (por exemplo BIB-0037 a BIB-0040, BIB-0042). Quem aprova desconto, compra, cobrança, RT e pagamento não está definido de forma versionada. Mitigação futura: decisão do fundador registrada, alçada por valor e assunto, nenhuma automação decide valor.

### R4. Granularidade dos prazos P1
Descrição: os prazos por fase e item (P1) não têm granularidade suficiente para detectar atraso real de fornecedor, de obra ou de compra. Mitigação futura: definir o menor nível de prazo (por fase, por item, por data limite de pedido), com responsável.

### R5. Dados operacionais incompletos
Descrição: custos, horas, estoque, prazos e histórico comercial são parciais; zero e vazio podem ser confundidos. Mitigação futura: tratar ausente, vencido, parcial e vazio de forma distinta (já é regra do motor dos agentes); importação e saneamento só após reabertura.

### R6. Riscos transversais já presentes (para registro)
- Base mista TESTE/PRODUCAO nos relatórios operacionais (a auditoria encontrou tarefas ligadas a registros de teste); indicadores derivados podem sair distorcidos.
- Incidente BIB-0104 (exposição pública) aberto até comprovação do encerramento.
- Dados de clientes e parceiros em produção sem política de retenção aprovada.

## 4. Inventário reservado de dados operacionais (não importar, não sanear agora)

Dados de clientes e parceiros; catálogo e custos; estoque e fornecedores; histórico comercial; extratos e saldos; tributos; contratos; obras; instalações; garantias; plantões. Todos permanecem como estão. Nenhuma importação, limpeza, renumeração ou migração foi executada nesta etapa.

## 5. Critérios para retomada (ordem sugerida)

1. Fernando reabre a seção 5, por escrito, indicando o escopo (nem tudo de uma vez).
2. Decisões da Biblioteca pendentes destravadas (alçadas financeiras, regime tributário, RT, retenção).
3. Reconferir o estado real do código e do banco; tabelas e gatilhos podem ter mudado.
4. Consolidar a identidade do produto (R1) e a validação de propostas (R2) antes de qualquer evento novo.
5. Definir o evento conforme item I1 (nome, produtor, identificador, versão, ambiente, fonte, destinatários, condição, ação permitida, encerramento) e começar em modo observação com dados sintéticos.
6. Preparar casos de teste sintéticos; executar só quando Fernando pedir.
7. Evento por evento, não em bloco; cada um com responsável humano.

## 6. Dados envolvidos (LGPD)

Os eventos usarão dados de clientes, parceiros, fornecedores e funcionários. Tudo que for dado real fica fora do repositório público.

## 7. O que depende do Fernando

- Reabrir a seção 5 e escolher a ordem (primeiro quais eventos).
- Decidir alçadas financeiras e regras de comunicação externa.
- Nomear responsável por cada evento.
- Aprovar a retenção e o tratamento de dados operacionais antes de qualquer importação.
