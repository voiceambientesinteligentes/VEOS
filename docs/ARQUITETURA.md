---
type: Referência
title: "Arquitetura"
description: "Camadas do VEOS e do VOICE_360: site, API, vigia, MCP, banco e hospedagem."
tags: [arquitetura, supabase]
---

# Arquitetura — VEOS + VOICE_360

Atualizado: 30/09/2026. Itens marcados **(proposta)** ainda não foram decididos nem implantados.

## Camadas

```
            Fernando / equipe
     (navegador no site  |  cliente de IA via MCP)
                 │                    │
        ┌────────▼────────────────────▼────────┐
        │                VEOS                  │
        │  Portal  ·  API  ·  Servidor MCP     │
        │  Diretores (perfis): CEO CFO CMO …   │
        │  VIGIA: eventos → regras → avisos    │
        │  Ordens · tarefas · decisões         │
        └────────────────┬─────────────────────┘
                         │ leitura com permissão
        ┌────────────────▼─────────────────────┐
        │            VOICE_360 (cérebro)       │
        │ políticas por versão/hash · fontes · │
        │ decisões · cadastros compartilhados  │
        └──────────────────────────────────────┘
```

- **VOICE_360** guarda o que é verdade para a empresa: políticas aprovadas (ex.: Política de
  Saúde Financeira V1 e V1.1 em `04 - PADROES`), fontes, decisões e versões. Rascunho não vira
  regra sozinho.
- **VEOS** usa o cérebro para agir: cada diretor é um **perfil** (competência + permissões +
  fontes), não um servidor nem uma assinatura separada.

## Sistema vivo (vigia)

Objetivo do dono: o sistema reage sozinho quando algo contraria uma regra. Exemplo: o vendedor
salva um orçamento e o CFO avisa que a margem não fecha ou que a soma dos produtos não bate.

```
evento (orcamento.salvo) ──► vigia ──► regras do setor (código, com fonte) ──► avisos
                                                                   │
                                   diretor responsável · severidade · regra · fonte · lacunas
```

Princípios:
1. **Regras são código determinístico com fonte citada** (ex.: "Política V1 sec.9"). Não dependem
   de IA, logo não gastam tokens e funcionam online 24h.
2. **A IA entra depois, opcional**: redige o aviso na "voz" do diretor e responde perguntas. Se a
   IA falhar, o aviso determinístico continua valendo.
3. **Dado ausente = lacuna**, nunca zero. Sem custo ou impostos, a margem fica "não resolvida".
4. **Aviso não é aprovação.** Aprovar exige identidade autenticada e registro.

Implementado (protótipo, TESTE): [`apps/portal/veosportal/vigia.py`](../apps/portal/veosportal/vigia.py)
- evento `orcamento.salvo`: total × soma dos itens, item abaixo do custo, custo/impostos
  ausentes, margem e faixa (V1 sec.3/4/6), alçada de desconto (V1 sec.8/9), ticket desejado
  (V1 sec.2, alerta sem bloqueio);
- situação: `OK`, `REVISAR` ou `BLOQUEAR_ENVIO`;
- reutiliza `cfo_controls.py` sem alterá-lo. Testes: `tests/test_vigia.py`.

Próximos eventos candidatos (dependem de regra aprovada por setor): pagamento vencido,
exposição de caixa > 10% (V1.1), compra sem cobertura da fase (V1 sec.10), case sem
autorização de uso (CMO).

## Design: luxo orbital

Direção visual confirmada pelo Fernando (30/09 e 25/12/2026): futurista, luxuosa e orbital, sempre em fundo preto.
Regras, peças e como criar uma tela nova: **[DESENHO.md](DESENHO.md)**.
- A tela inicial é a conversa com o VEOS (`#/ia`), com o núcleo no centro. O menu só abre quando a pessoa chama.
- **Órbita** (`apps/web/js/ui/views/orbita.js`) mostra os setores em volta do núcleo e o que cada um tem para você, com dados reais.
- Sem biblioteca e sem estilo embutido (CSP): WebGL e canvas próprios, botões reais (teclado, Esc, leitor de tela), `prefers-reduced-motion` respeitado e pausa quando a aba fica oculta.

### Voz
- Reconhecimento de fala do **navegador** (pt-BR; Chrome/Edge): `ui/microfone.js`, com a tela em `ui/modo_voz.js`. O áudio pode ir ao fornecedor do navegador; o VEOS não grava áudio. Sem reconhecimento de fala, a mesma conversa funciona por texto.
- Pedidos simples ("abrir o funil") são resolvidos na hora, sem IA (`domain/comandos.js`, `domain/intencoes.js`); o resto vai para a IA do servidor.
- A resposta chega escrita e calada. O VEOS só fala quando a pessoa toca em "Ouvir" ou liga a "Conversa contínua" do modo voz (`ui/fala.js`).
- **Voz natural**: `POST /api/voz` (`api/voz.ts`, `_shared/ia/fala.ts`) manda o texto ao Gemini TTS, no nível gratuito, e devolve o som aos poucos (PCM, 24 kHz). Nada fica guardado no VEOS e o pedido vai com `store: false`. E-mail, telefone, CPF e CNPJ não saem: a voz diz "que está na tela". Se o som cair no meio, a tela toca o que veio e, no próximo "Ouvir", pede de novo. A fila tem três modelos, 10 falas por dia em cada um. O terceiro é o reserva: só entrega o som inteiro, é lento e só pega resposta de até 300 letras. Para conferir um modelo sem gastar a cota dos outros: `{texto, voz, modelo}`.
- **Cota gratuita** (vista no AI Studio em 26/12/2026): 10 falas por dia e 3 por minuto em cada modelo. São quatro modelos em fila, umas 40 falas por dia; dois deles o Google desliga em 30/01/2027 e ficam umas 20. Sem cota, sem internet ou sem a chave, fala a voz do próprio aparelho.
- A voz escolhida fica no aparelho e na conta da pessoa (`user_metadata.voz` do Supabase Auth): vale no computador e no celular.
- `Permissions-Policy`: microfone liberado só para o próprio site (`microphone=(self)`).

## MCP

MCP é o canal pelo qual um cliente de IA dá ordens ao VEOS. As ferramentas previstas estão no
Plano Mestre (listar_setores, obter_contexto_setor, buscar_conhecimento, registrar_ordem…).
Regras:
- autenticação e autorização pela identidade real; o argumento `setor=CFO` não concede nada;
- escrita com chave de idempotência;
- o MCP não é o modelo de IA nem o banco.

## Hospedagem (proposta, validar na etapa P05)

| Peça | Recomendação | Motivo |
|---|---|---|
| Código | GitHub `voiceambientesinteligentes/VEOS`, **privado** | decisão do dono: público só no final |
| Portal + API + MCP | Cloudflare Workers (+ Static Assets) | plano gratuito permite uso comercial |
| Banco | Cloudflare D1 (alternativa: Turso) | SQLite gerenciado, próximo do SQLite atual |
| Documentos | Cloudflare R2 | PDFs/XML privados |
| Login | Cloudflare Access ou OAuth do MCP | só identidades VOICE |
| Domínio | subdomínio, ex. `veos.<domínio>` | o site atual segue na Netlify sem mudança |

Vercel: o dono aceitou usar. Porém o plano Hobby (gratuito) é restrito a uso **não comercial**, e
o VEOS é uso comercial. Só serve no plano pago (Pro), o que exige decisão de custo. Por isso a
recomendação continua Cloudflare. Ver [DECISOES.md](DECISOES.md).

Portabilidade: o backend atual é Python só com biblioteca padrão. As regras (`cfo_controls`,
`vigia`) são puras e podem ir para Python Workers ou ser portadas para TypeScript. A escolha
depende da medição de CPU no P05.

## IA no servidor

Com o PC desligado, qualquer resposta gerada por IA exige uma API paga por uso (ex.: API da
Anthropic). A assinatura pessoal do Claude não serve para execução autônoma no servidor. O
vigia funciona sem IA. As respostas "na voz do diretor" dependem de orçamento aprovado.
(Atualização: desde 05/10 o motor usa provedores com nível gratuito — Gemini, Mistral, OpenRouter :free, Groq — ver ESTADO_ATUAL.)

## IA que executa (10/11/2026)

```
pessoa (chat, IA VEOS, voz)  ──►  interpretar (comandos.js): tela | pergunta | PEDIDO PARA FAZER
                                      │                          │
                                      ▼                          ▼
                    motor do diretor (ia/motor.ts)   modo execução: ferramentas do MCP (domain/mcp.js)
                                      │                          executadas pelas rotas da API (api/roteador.ts)
                                      │                          com o MEMBRO que pediu (ia/acoes_ia.ts)
                                      ▼
  registros de qualquer setor · tarefas · clientes · orçamento (rascunho) · conta a pagar · fornecedores
  pesquisa na web e contatos de empresas (_shared/web.ts: Tavily/Brave/Serper se houver chave → Parallel → DuckDuckGo)
  e-mail: PREPARA (rascunho) ──► cartão "Enviar" no chat / Caixa de saída / MCP confirmado=true ──► POST /mensagens/:id/enviar
                                     escolherViaEmail (domain/brevo.js) ─┬─► Brevo API v3 (padrão; _shared/brevo.ts)
                                                                        └─► ponte Gmail (Apps Script) ─► Gmail da VOICE
  avisos da Brevo (função brevo, webhook) ─► email_eventos + carimbos · voltou/spam/descadastro = lista de bloqueio + tarefa
  vigia das respostas (email_vigia.ts, a cada 10 min, pela ponte do Gmail; e-mail da Brevo = busca do remetente)
                                     ─► tarefa "Responder…" · "SAIR" = lista de bloqueio
```
- O modelo recebe só as ferramentas do assunto (`ia/assuntos.ts`, no máximo 18) e pede outras no meio da conversa; antes de gravar, `ia/travas.ts` confere se o dia, a hora e o valor foram ditos (28/12/2026).
- Uma fonte de ferramentas para o MCP (ChatGPT/Claude) e para a IA do VEOS; permissões e validações = as da tela.
- A IA nunca envia nem paga: o envio de e-mail exige uma pessoa (clique, "confirmo" ou `confirmado=true` no MCP).
- Minimização: contato pessoal de cliente não vai ao modelo (o servidor completa endereço e {{primeiro_nome}}).
- Segredos das integrações (ponte, chave da Brevo, chaves de pesquisa) cifrados no banco com `VEOS_CIFRA` (AES-GCM).
- Brevo (11/11): envia e avisa (entregue, aberto, clique, voltou, spam, descadastro); não recebe respostas (sem domínio
  próprio). Gmail: responde na conversa, lê respostas, caixa e agenda. Padrão de envio escolhido em Integrações.
- Catálogo do que dá para pedir por setor: `apps/web/js/domain/capacidades.js` (tela IA VEOS → "O que posso pedir").
