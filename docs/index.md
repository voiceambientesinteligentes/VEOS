---
okf_version: "0.3"
title: "Documentos do VEOS"
description: "Situação, guias, decisões, segurança e histórico do VEOS, o sistema de gestão da VOICE. Comece por aqui e abra só o documento ligado ao pedido."
---

# Documentos do VEOS

Leia só esta página e abra o documento que serve ao pedido. Em arquivo grande, busque o trecho. Este índice é gerado: `node scripts/gerar-indice-docs.mjs`.

## Situação

* [Continuidade](CONTINUIDADE.md) - Diário das sessões: última ação, resultado e próximo passo, do mais novo para o mais antigo. Ler só a primeira seção.
* [Estado atual](ESTADO_ATUAL.md) - O que mudou nos últimos dias, com evidência, o que falta e o que não foi testado. O mais antigo está em historico/.
* [Próxima sessão](PROXIMA_SESSAO.md) - Ponto de partida de cada retomada, o que falta no programa e como rodar. Ler as primeiras seções; as de baixo são históricas.
* [Reconciliação das pendências (21/12/2026)](RECONCILIACAO_PENDENCIAS.md) - Diferenças entre o painel de pendências e a realidade, duplicatas e decisões do Fernando.

## Guia

* [Conectar o claude.ai ao VEOS](CLAUDE_AI_COMO_CONECTAR.md) - Passo a passo para usar o claude.ai como cabine de comando do VEOS.
* [Desenho do VEOS](DESENHO.md) - Regras visuais do painel e onde mexer. Ler antes de criar ou mudar uma tela.
* [Funções da IA](FUNCOES_DA_IA.md) - Lista do que a IA do painel, o Muse e o Claude já sabem fazer pelo VEOS. Conferir antes de criar função nova.
* [Manual do dono](MANUAL_DO_DONO.md) - Como o Fernando comanda o VEOS falando: frases de exemplo, o que o sistema faz sozinho e o que volta para ele. Gerado por programa.
* [Instagram e WhatsApp (Meta)](META_INSTAGRAM_WHATSAPP.md) - Ligação com a Meta: o que foi feito, o que falta, o que pode dar errado e o que foi declarado na análise do app.
* [Exportar o conhecimento das outras IAs](PROMPT_EXPORTAR_CONHECIMENTO_IAS.md) - Comando para colar em cada IA e trazer o que ela sabe da VOICE.

## Referência

* [Arquitetura](ARQUITETURA.md) - Camadas do VEOS e do VOICE_360: site, API, vigia, MCP, banco e hospedagem.
* [Comparativo com sistemas de gestão](COMPARATIVO_GESTAO.md) - O que o VEOS tem e o que falta diante de sistemas de gestão de empresa (21/12/2026).
* [Decisões](DECISOES.md) - Decisões confirmadas pelo Fernando, com data e origem, separadas das propostas.
* [Informações faltantes por diretoria](INFORMACOES_FALTANTES_POR_DIRETORIA.md) - Campos que cada diretoria ainda precisa receber da VOICE, com a finalidade de cada um.
* [Mapa de pastas do computador antigo](MAPA_DE_PASTAS.md) - Onde ficava cada coisa no disco em 30/09/2026, no computador anterior.
* [Publicação e verificações do GitHub](PUBLICACAO_E_VERIFICACOES.md) - Como a publicação do site e os testes automáticos se encadeiam (desenho de 21/12/2026).
* [Esquema dos setores](SETORES_ESQUEMA.md) - Formato dos catálogos de setor: registros, rotinas, indicadores e regras vivas.
* [Situação do VOICE_360 original](VOICE_360_SITUACAO.md) - O que restou do projeto VOICE_360 e onde está (21/12/2026).

## Segurança e backup

* [Auditoria do backup semanal](AUDITORIA_BACKUP.md) - O que o backup guarda, o que não guarda e os riscos.
* [Repositório público: achados e opções](BIB-0104_OPCOES_VISIBILIDADE.md) - Varredura do repositório público e opções de visibilidade (BIB-0104).
* [MFA e recuperação de acesso](MFA_E_RECUPERACAO.md) - Segundo fator da direção, recuperação de acesso e efeito no MCP.
* [Minimização de dados para a IA](MINIMIZACAO_DE_DADOS_IA.md) - Que campos saem para os provedores de IA, riscos e lista permitida.
* [Restauração em projeto isolado](PROCEDIMENTO_RESTAURACAO_ISOLADA.md) - Passo a passo para testar a restauração do backup em um projeto separado. Preparado, ainda não executado.
* [Mapa de leituras e escritas](SEGURANCA_MAPA_LEITURAS_ESCRITAS.md) - Que parte do sistema lê e grava cada dado, e como TESTE fica separado do real.
* [Matriz de acesso](SEGURANCA_MATRIZ_DE_ACESSO.md) - Quem pode ver e fazer o quê, por papel e por agente, e conferência das regras do banco.

## Histórico

* [Teste do CFO com orçamentos antigos](BACKTEST_AGENTES_2026-12-21.md) - Resultado do agente CFO em 12 orçamentos antigos (21/12/2026).
* [Checklist da execução de 21/12/2026](CHECKLIST_EXECUCAO_2026-12-21.md) - O que foi feito no comando de 21/12/2026, por lote.
* [Matriz de acompanhamento (21/12/2026)](MATRIZ_ACOMPANHAMENTO.md) - Fotografia de 21/12/2026 de cada tópico do projeto, por ID e diretoria; substituída pela tela Pendências do projeto. Grande: buscar pelo ID (ex.: CFO-01).
* [Migração do Obsidian para o VS Code](MIGRACAO_VSCODE.md) - Inventário e reversão da migração de 30/09/2026.
* [Plano dos diretores-agentes](PLANO_AGENTES_REATIVOS.md) - Plano de 21/12/2026 para os diretores agirem sozinhos quando algo acontece.
* [Plano de execução original](PLANO_EXECUCAO.md) - Plano de 30/09/2026. Não reflete o estado atual; ver Estado atual e Próxima sessão.
* [Prompt para terminar a estrutura](PROMPT_PENDENCIAS_ESTRUTURA.md) - Texto usado para abrir a conversa que terminou a estrutura do VEOS (22/12/2026).

## Pastas

* [Conhecimento da VOICE](conhecimento/index.md) - O negócio, a marca, as falas do Fernando e as rotinas de cada setor.
* [Especificações](especificacoes/index.md) - Desenhos do que ainda não foi construído.
* [Histórico do estado](historico/index.md) - O Estado atual dos períodos anteriores, um arquivo por período.
* [Painel residencial](entrega-painel-residencial/sistema/CONECTAR-VEOS.md) - Bancada do técnico e painel do morador; os protocolos de instalação estão na mesma pasta.
