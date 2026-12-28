---
type: Especificação
title: "Integrações: fiscal, cobrança, assinatura e WhatsApp"
description: "Comparação de opções, sem nada contratado."
tags: [fiscal, cobranca, assinatura, whatsapp]
---

# Especificação: comparação de integrações (fiscal, cobrança, assinatura, WhatsApp oficial)

Data: 21/12/2026. Natureza: COMPARAÇÃO e DESENHO. Nenhuma conta foi criada, nada foi contratado, conectado, testado ou configurado. Nenhum preço, plano, cobertura ou permissão foi assumido. Todas as integrações tocam fluxos financeiros e comerciais: a ligação operacional é ADIADO-SEÇÃO-5.

## 1. Como esta especificação foi feita

Abri em 21/12/2026 as quatro páginas indicadas no comando e registrei somente o que o texto delas diz (via leitura automática da página, que resume o conteúdo; por isso, antes de decidir, o responsável deve reler a página original). Onde a página não informa, está escrito "não informado na página". Para o WhatsApp oficial o comando não indicou página; NÃO li nenhuma fonte, então tudo sobre WhatsApp está marcado "a confirmar".

Fontes lidas:

1. Focus NFe, NFS-e: https://focusnfe.com.br/produtos/nota-fiscal-servico-nfse/
2. Asaas, webhooks: https://docs.asaas.com/docs/webhooks-2
3. Asaas, idempotência em webhooks: https://docs.asaas.com/docs/como-implementar-idempotencia-em-webhooks
4. Clicksign, introdução a webhooks: https://developers.clicksign.com/docs/introducao-a-webhooks

Fonte não aberta: documentação da API oficial do WhatsApp Business (a confirmar; o provedor e o modelo de acesso também são a definir).

## 2. Situação atual no VEOS (leitura do repositório)

- IMPLEMENTADO: nota fiscal manual registrada no pedido (`notas_fiscais`); o Zoho Books não tem faturas em uso (`independencia.js`: "Emissão integrada de NF (P2.15, decisão de custo)").
- IMPLEMENTADO: parcelas e recebimentos nos pedidos; importação de extrato (OFX/CSV) com hash para evitar duplicidade (`movimentos_bancarios`, `extrato_importacoes`); conciliação bancária está listada como lacuna.
- IMPLEMENTADO: modelos de mensagem de WhatsApp como texto para o humano enviar (`apps/web/js/domain/modelos_whatsapp.js`), fila `mensagens_saida` e e-mail por Brevo/Gmail com confirmação humana. Não há envio automático de WhatsApp.
- NÃO EXISTE: assinatura eletrônica, cobrança automática, emissão fiscal automática, webhook de terceiros recebendo eventos de negócio.
- Decisões em aberto relacionadas: regime tributário e confirmação contábil (BIB-0040, ainda em consulta), alçadas financeiras (9 alçadas com autoridade indefinida, conforme a auditoria), RT ao arquiteto (BIB-0105).

## 3. Comparação

### 3.1 Fiscal: Focus NFe (NFS-e)

- Finalidade (página): API REST em JSON para emitir NFS-e com "padrão único para todo o Brasil".
- Cobertura (página): informa "mais de 4.000 prefeituras" integradas, expansão semanal, menção à NFS-e Nacional; novos municípios integrados em 15 dias por "R$199" (valor citado na página, sujeito a confirmação). A lista de municípios fica em outra página. Não informado: se o município da VOICE está coberto. A CONFIRMAR com o contador e com a lista.
- Funcionalidades (página): geração de XML e PDF, envio por e-mail ao destinatário, armazenamento por 5 anos, cadastro de empresas via API (múltiplos CNPJs).
- Retorno de eventos (página): atualização de status por webhook ou consulta; eventos específicos, formato e configuração não informados.
- Custos: a página cita "30 dias de testes sem compromisso" e "sem setup nem fidelidade"; valores dos planos e cobrança por nota não informados na página (link para /precos/ não aberto). CUSTO A CONFIRMAR.
- Dependências: contador (regime, códigos de serviço, município), certificado digital da empresa (não verificado na página; a confirmar), cadastro da empresa na prefeitura, decisão de custo.
- Dados compartilhados (a confirmar com a documentação): dados da empresa, do tomador (nome, documento, endereço), descrição e valor do serviço, impostos.
- Não informado na página: autenticação, endpoints, limites, regras de cancelamento e substituição, SLA.
- Ligação com o VEOS: ocorreria pelo pedido e parcela (seção 5).

### 3.2 Cobrança: Asaas

- Finalidade: cobranças e eventos de cobrança, assinaturas, transferências, notas, Checkout, Pix Automático são categorias citadas na página de webhooks. Não li documentação de meios de pagamento, tarifas nem requisitos cadastrais: CUSTOS E COBERTURA A CONFIRMAR.
- Retorno de eventos (página): POST para a URL configurada; até 10 webhooks por conta; cada webhook recebe só eventos escolhidos; endpoint deve aceitar POST e responder HTTP 200; se usar `authToken`, validar o header `asaas-access-token`; restringir à lista oficial de IPs (IPs não listados na página).
- Entrega e prevenção de duplicidade (páginas 2 e 3): entrega "at least once": o mesmo evento pode chegar mais de uma vez; cada evento tem `id` estável entre reenvios; recomenda-se persistir o `id` com restrição UNIQUE antes de processar, responder 200 só depois de persistir, processar de forma assíncrona com reivindicação atômica (`FOR UPDATE SKIP LOCKED`), tornar o efeito idempotente e verificar se o efeito já foi aplicado antes de reprocessar um item parado.
- Falhas (página): novas tentativas com possível penalização da fila; após 15 falhas consecutivas a fila pode ser interrompida; eventos pendentes ficam disponíveis por até 14 dias.
- Não informado nas páginas: formato exato do payload, lista completa de eventos de cobrança, intervalos de reenvio, assinatura criptográfica, ordem dos eventos, tempo de guarda dos `id`s, o que fazer se o mesmo `id` chegar com conteúdo diferente.
- Dados compartilhados (a confirmar): cliente pagador (nome, documento, contato), valor, vencimento, descrição.
- Ligação com o VEOS: parcelas dos pedidos e recebimentos (seção 5); o VEOS já tem padrão de idempotência (`chave_idempotencia`, hash de extrato) reaproveitável.

### 3.3 Assinatura: Clicksign

- Finalidade (página): enviar documentos para assinatura e receber webhooks sobre o ciclo do documento.
- Eventos (página): cita, como exemplos, documento assinado, finalizado e cancelado; a lista completa está em outra página ("Eventos do Documento"); eventos do aceite via WhatsApp são mencionados, sem detalhe.
- Formato (página): POST HTTP enviado pela Clicksign a uma URL configurada, com JSON do evento.
- Restrição (página): não é permitido fazer polling em documentos sem autorização prévia do suporte; chamadas com falha ou 429 pedem integração resiliente.
- Não informado na página: lista completa de eventos, campos do payload, validação de autenticidade (HMAC, cabeçalhos, segredo; a página remete a "Segurança de Webhooks", não lida), política de reenvio, passo a passo de cadastro, IPs, limites. Preços e validade jurídica da assinatura: não lidos. A CONFIRMAR com o jurídico.
- Dados compartilhados (a confirmar): documento (contrato/proposta), nome, e-mail, CPF/telefone dos signatários.
- Ligação com o VEOS: contratos e propostas (seção 5).

### 3.4 WhatsApp oficial

- Nenhuma fonte aberta. Tudo a confirmar: provedor (API oficial direta ou intermediário), requisitos de cadastro da empresa, modelos de mensagem aprovados, regras de consentimento e janela de atendimento, custos por conversa/mensagem, limites, retorno de eventos (entrega, leitura, resposta), tratamento de números.
- Regras do VEOS que prevalecem: mensagens externas só com confirmação humana (decisão de 10/11/2026 registrada em `docs/DECISOES.md`), comunicação a arquitetos 1 a 1 e respeito a `contatos_bloqueio` e descadastro. Nenhuma mensagem foi enviada nesta etapa.
- Dados compartilhados (a confirmar): número de telefone, conteúdo, metadados de entrega. Dado pessoal do contato.

## 4. Quadro comparativo

| Item | Focus NFe | Asaas | Clicksign | WhatsApp oficial |
|---|---|---|---|---|
| Finalidade | NFS-e por API | Cobrança e eventos de cobrança | Assinatura eletrônica | Mensageria oficial |
| Cobertura | Citada: mais de 4.000 prefeituras; município da VOICE a confirmar | A confirmar | A confirmar | A confirmar |
| Custos | Citado: R$199 por novo município; planos não lidos | Não lido | Não lido | Não lido |
| Retorno de eventos | Webhook ou consulta; detalhes não informados | POST, at least once, `id` do evento | POST JSON; autenticidade não lida | A confirmar |
| Prevenção de duplicidade | Não informado | UNIQUE no `id` do evento, 200 só após persistir | Não informado (reenvio não tratado na página) | A confirmar |
| Contingência | Emitir manualmente como hoje | Registro manual da parcela como hoje | Assinatura fora do sistema | Texto copiado e enviado por humano como hoje |
| Reversão | Desligar webhook, manter nota manual | Desligar webhook, preservar eventos já gravados | Idem | Idem |

## 5. Requisitos comuns de desenho (quando houver retomada)

1. Tabela única de eventos externos: provedor, `id_evento` com UNIQUE (provedor, id), recebido_em, payload (sem segredos), estado (PENDING, PROCESSING, DONE, FALHA), tentativas, ambiente. Responder rápido, processar depois (alinhado às recomendações da página do Asaas).
2. Autenticação do remetente validada (token e, quando existir, assinatura), lista de IPs quando o provedor a fornecer. Segredos só em variável do servidor, nunca em arquivo versionado.
3. Efeito idempotente e reconciliação periódica por consulta para eventos perdidos (porque fila pode pausar).
4. Ambiente sandbox/teste separado do real; eventos de teste nunca afetam indicadores reais.
5. Reversão: a integração poder ser desligada sem perder histórico; o fluxo manual atual continua disponível durante todo o período de convivência.
6. Contingência: se o provedor cair, o VEOS continua com registro manual e fila de reprocessamento; alerta ao CIO.
7. Minimização de dados: enviar ao provedor só o necessário e registrar a finalidade; nada de dados de saúde de pessoas da obra.
8. Aprovação humana registrada para qualquer ato externo (emitir nota, gerar cobrança, enviar para assinatura, mandar mensagem). Alçadas financeiras ainda indefinidas: nenhuma automação emite valores sem decisão.
9. Contrato de tratamento de dados com cada provedor (LGPD) e revisão jurídica.

## 6. Escopo isolado agora x ADIADO-SEÇÃO-5

Isolável agora: este comparativo; desenho da tabela de eventos externos e do endpoint receptor, sem implementar; lista de perguntas para o contador, jurídico e provedores.

ADIADO-SEÇÃO-5: qualquer emissão, cobrança, assinatura ou mensagem ligada a pedido, parcela, contrato, orçamento, cliente, pós-venda; webhooks que alterem esses registros; conciliação de pagamentos; cadastro de contas; importação de clientes para provedores.

## 7. Riscos

- Duplicidade (evento ou cobrança duplicados) sem idempotência.
- Evento perdido com fila pausada.
- Emissão fiscal incorreta por regime tributário ainda não confirmado (BIB-0040).
- Divergência entre valor cobrado e saldo do pedido; autoridade financeira indefinida.
- Dados pessoais enviados a terceiros sem base legal.
- Dependência de fornecedor e custo recorrente; mudança de preço ou API.
- Assinatura sem validade jurídica ou de forma diferente da esperada (parecer jurídico).
- Mensagem enviada sem consentimento.
- Segredos de integração vazarem em repositório público (incidente BIB-0104 ainda aberto).

## 8. Critérios para retomada

1. Fernando reabre a seção 5.
2. Contador confirma regime, códigos de serviço e município; certificado digital definido.
3. Jurídico confirma validade da assinatura escolhida, termos de consentimento e contratos de tratamento.
4. Fernando decide custo e escolhe provedor após confirmar preços e coberturas diretamente com cada um.
5. Alçadas financeiras definidas.
6. Ambiente sandbox e casos sintéticos (duplicidade, evento fora de ordem, falha prolongada, reversão) preparados; execução só quando Fernando pedir.
7. Plano de segredos (cofre do servidor) aprovado pelo CIO.

## 9. Dados envolvidos (LGPD)

Cliente (nome, CPF/CNPJ, endereço, e-mail, telefone), valores, descrição de serviços, documentos de contrato, número de WhatsApp e conteúdo das mensagens. Todos são dados pessoais ou de negócio sensíveis; nada disso entra em repositório público ou em logs.

## 10. O que depende do Fernando

- Reabrir a seção 5.
- Decisão de custo e escolha de provedor (nenhuma conta foi aberta).
- Confirmação do contador (BIB-0040) e do jurídico (assinatura, consentimento, RT em BIB-0105).
- Definição das alçadas financeiras.
- Quem será o responsável técnico pela integração e pelos segredos.
