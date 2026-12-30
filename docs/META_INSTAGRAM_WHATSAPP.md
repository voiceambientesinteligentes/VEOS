---
type: Guia
title: "Instagram e WhatsApp (Meta)"
description: "Ligação com a Meta: o que foi feito, o que falta, o que pode dar errado e o que foi declarado na análise do app."
tags: [meta, instagram, whatsapp, conversas]
---

# Instagram e WhatsApp no VEOS: o que foi feito, o que falta e o que pode dar errado

Situação em 28/12/2026. Tela: Vender → Conversas (`#/conversas`, só direção). Ligação: Integrações → "Instagram e WhatsApp — Meta".
Nenhuma chave fica neste arquivo: estão cifradas no banco. Detalhes técnicos em `ESTADO_ATUAL.md`, seção "Conversas: WhatsApp e Instagram na mesma tela".

## O que foi feito

- App "VOICE Automacao" publicado na Meta, na empresa VOICE, com a política em `privacidade.html`.
- Instagram @voiceambientesinteligentes e WhatsApp +1 555-337-4153 (número americano da Meta) ligados ao VEOS. O número de sempre da VOICE não foi mexido.
- Tela única para os dois canais, com o desenho do WhatsApp do computador.
- Busca ativa no Instagram: com a tela aberta, no máximo uma vez por minuto, o VEOS lê directs e comentários dos últimos 7 dias.
- Análise do app enviada à Meta em 28/12/2026 pelo Fernando: `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments` e Human Agent. Status: "Análise em andamento".

**Provado com mensagem real (Instagram):** receber direct e comentário; responder direct; responder comentário em particular.
**WhatsApp pronto para receber (28/12/2026, 15h22):** número "Conectado" na Meta, ligação renovada sem erro e avisos da conta chegando ao VEOS. Falta só a primeira mensagem real.
**Não testado:** enviar e receber mensagem no WhatsApp; resposta depois de 24 horas (Human Agent); direct de cliente comum.

## Anúncios (30/12/2026)

- App com a API de Marketing; `ads_management`, `ads_read` e `pages_manage_ads` prontas para a conta própria, sem análise.
- A conta de anúncios é da empresa VOICE e foi atribuída ao usuário do sistema "Integracao VEOS", junto com a página.
- A chave precisa ter as permissões de anúncios e ser colada em Integrações → "Trocar as chaves". Na Business Suite, o gerador de token deve ser aberto pelo perfil pessoal do Facebook (o botão dos perfis troca sem sair).
- Antes de pôr saldo, conferir campanhas antigas marcadas como ativas: podem voltar a rodar.

## O que falta

| O quê | Quem | Quando |
|---|---|---|
| Resultado da análise do Instagram | Meta | até cerca de 17/01/2027 |
| Forma de pagamento no WhatsApp | Fernando, na Meta | antes de a VOICE iniciar conversas ou passar de 1.000 respostas no mês |
| Teste real do WhatsApp, ida e volta | Fernando e Claude Code | já pode: mandar um "oi" para +1 555-337-4153 |
| Trocar as chaves provisórias pelas definitivas | Fernando cola em Integrações → "Trocar as chaves" | no fim, e antes de 24/02/2027 |

## WhatsApp sem cartão

Regra da Meta desde 01/10/2026 ([preços](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)):

- Receber mensagem não é cobrado.
- Responder em até 24 h: 1.000 mensagens grátis por mês. Depois disso, sem cartão, a Meta não entrega.
- A Meta não diz se a falta do cartão atrapalha o recebimento; o teste real confirma.

## Quando a Meta responder

- **Aprovou:** pedir a alguém sem função no app que mande um direct e um comentário. Conferir se aparecem em Conversas e responder.
- **Recusou ou pediu mais:** ler o motivo em Análise do app, no painel da Meta. Corrigir só o que foi apontado e enviar de novo.

## O que pode dar errado

| Sinal | Causa provável | O que fazer |
|---|---|---|
| Análise recusada por causa do vídeo | O vídeo não mostra foto ou arquivo, mensagem apagada pela pessoa, login nem resposta após 24 h. O guia da Meta pede os dois primeiros | Gravar uns 30 segundos com a foto e a mensagem apagada, juntar ao vídeo e reenviar |
| Human Agent recusado | Só há uma legenda explicando; o recurso não funciona antes da aprovação | Explicar isso na resposta. Sem ele, a resposta livre vale até 24 h |
| Direct de cliente não aparece no VEOS | Antes da aprovação, a Meta só mostra quem tem função no app, na página ou na empresa | Responder pelo Instagram até aprovar |
| Comentário demora ou não aparece | Antes da aprovação não há aviso; depende da busca, com a tela aberta | Abrir Conversas e esperar um minuto. Só entram os últimos 7 dias |
| Segunda resposta ao comentário é recusada | A Meta permite uma resposta particular por comentário, em até 7 dias | Esperar a pessoa responder |
| Texto recusado depois de 24 h | Regra da Meta | WhatsApp: usar modelo aprovado. Instagram: só com Human Agent aprovado |
| Tudo para em 24/02/2027 | O token vence nesse dia | Gerar outro e usar "Trocar as chaves" |
| "does not exist" ao trocar a conta do WhatsApp | O usuário do sistema "Integracao VEOS" não tem acesso à conta de mensagens | Dar acesso à conta de mensagens e à do WhatsApp, e clicar em "Atualizar a ligação" |
| A VOICE não consegue iniciar conversa no WhatsApp | Falta a forma de pagamento | Resolver na Meta |

## O que foi declarado à Meta

Se algo daqui mudar, a declaração precisa ser atualizada.

- Responsável pelos dados: VOICE AUTOMACAO LTDA, Brasil.
- Quem trata os dados: só o Supabase, nos Estados Unidos (banco) e no Brasil (funções).
- Dados entregues a autoridades nos últimos 12 meses: nenhum. Regra interna para esses pedidos: nenhuma.
- Hoje a IA do VEOS não lê as conversas do Instagram. **Antes de ligar a IA a elas**, declarar o provedor de IA à Meta e rever `privacidade.html`.

## Vídeo

Na pasta Downloads do Fernando: `VOICE-VEOS-Instagram-editado.mp4` (o enviado) e `screen-capture.webm` (a gravação original, sem cortes). A original mostra nomes de outras pessoas: não publicar.
