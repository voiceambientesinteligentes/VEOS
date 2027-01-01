---
type: Guia
title: "Funções da IA"
description: "Lista do que a IA do painel, o Muse e o Claude já sabem fazer pelo VEOS. Conferir antes de criar função nova."
tags: [ia, mcp, funcoes]
---

# O que a IA do VEOS e o muse já sabem fazer (28/12/2026)

Fonte: `apps/web/js/domain/mcp.js` (as mesmas funções valem para a IA do painel, o muse e o Claude Code). Tudo passa pela API do VEOS, com as permissões do Fernando. Pedir/fazer algo que não está aqui = `veos_pedir_funcao_nova`.

## Conta Alexa e e-mails
- Criar o e-mail da VOICE do cliente para a conta Amazon/Alexa numa chamada só, sem perguntar (`veos_email_conta_alexa`): acha ou cadastra o cliente, escolhe o endereço (prédio e número, ou primeiro nome), guarda na ficha e devolve o link da Amazon. A pessoa só resolve o captcha e o código do SMS (28/12).
- Ver o que chegou nos e-mails dos clientes, por casa, com o código da Amazon em destaque (`veos_emails_dos_clientes`); na tela: Hoje → E-mails dos clientes (28/12).
- O e-mail novo já sai testado sozinho, sem perguntar (30/12).
- Testar de verdade se o endereço está recebendo (`veos_testar_email_cliente`): manda por fora do Gmail e espera chegar, até 30 segundos (28/12).
- Guardar de uma vez as contas da Alexa que já existiam (`veos_importar_contas_clientes`, até 100 por chamada): acha o cliente pelo nome ou pelo prédio e apartamento; a dúvida volta como pergunta (28/12).
- Roteiro de implantação da Alexa de uma casa: dispositivos, nomes e rotinas padrão (`veos_roteiro_alexa`).
- Preparar e-mail 1:1 com o visual da VOICE, produtos com foto e prospecção (`veos_preparar_email`); enviar pela Brevo ou pelo Gmail, só com o OK do Fernando (`veos_enviar_email`); ver a caixa de saída (`veos_caixa_de_saida`).
- Ler a caixa de entrada e as conversas do Gmail da VOICE (`veos_emails_recebidos`, `veos_ler_conversa_email`); rascunho de WhatsApp (`veos_rascunho_mensagem`).
- Ler os pedidos de melhoria que chegaram em tecnologia@ (`veos_correio_tecnologia`) e marcar como feito (`veos_concluir_correio`, só pelo MCP). Essa caixa não passa pelo Gmail (25/12).

## Vendas e funil
- Funil, leads, negócios e atividades com lembrete (`veos_funil`, `veos_criar_lead`, `veos_criar_negocio`, `veos_criar_atividade`, `veos_atualizar_atividade`).
- Clientes e rascunho de orçamento (`veos_clientes`, `veos_criar_cliente`, `veos_criar_orcamento_rascunho`); pedidos e itens (`veos_pedidos`, `veos_pedido`).
- Cancelar orçamento duplicado ou errado, pelo número, com motivo; dá para reabrir (`veos_cancelar_orcamento`) (30/12).
- Achar empresas e escritórios de arquitetura com contato público (`veos_encontrar_contatos`); pesquisar na web e ler páginas (`veos_pesquisar_web`, `veos_ler_pagina`).
- Pesquisa ampla: `veos_pesquisar_web` aceita variações da pergunta e mais resultados, sem repetidos, e avisa que é amostra (25/12).
- Mercado de uma cidade: `veos_mercado` (Receita + o que já foi achado, com fonte e data) e `veos_guardar_mercado` (guarda uma lista; não cria parceiro nem manda mensagem) (25/12).
- Buscar produtos do catálogo, com código e foto (`veos_buscar_produtos`).

## Agenda e tarefas
- Ver a agenda do Google e criar compromisso (`veos_agenda`, `veos_criar_evento`); convite a terceiros só com OK.
- Criar e concluir tarefas do Radar (`veos_criar_tarefa`, `veos_concluir_tarefa`); alertas e tarefas abertas (`veos_radar`); resumo do dia (`veos_resumo_do_dia`).
- Demandas internas: solicitação, tarefa, projeto, decisão, incidente (`veos_demandas`, `veos_criar_demanda`).

## Operação, compras e finanças
- Faltas de estoque e compras em andamento (`veos_faltas_e_compras`); fornecedores (`veos_fornecedores`, `veos_criar_fornecedor`).
- O que há para pagar: em atraso, a vencer e o que se repete (`veos_contas_a_pagar`) (28/12).
- Margem de um orçamento, na IA do painel (`analisar_orcamento`, `orcamento_do_veos`, `simular_correcao_orcamento`): a mesma conta da Negociação ao vivo; responde com `margem.frase_pronta`. Aceita a RT dita por ele (`rt_pct`); sem ela, traz sem RT e com RT de 10% (28/12).
- Despesa que se repete todo mês, com o dia de 1 a 31 (31 = último dia) (`veos_criar_conta_recorrente`); mudar valor ou dia, ou encerrar (`veos_atualizar_conta_recorrente`) (28/12).
- Conta de uma vez só (`veos_criar_conta_a_pagar`) e cancelar a lançada por engano (`veos_cancelar_conta_a_pagar`). Pagar é do Fernando. Contrato de suporte (`veos_criar_contrato_suporte`).
- Despesa ou receita avulsa, sem orçamento, em parcelas, em aberto ou já paga/recebida, com centro de custo opcional (`veos_lancar_avulso`); ver e cancelar as receitas avulsas (`veos_contas_a_receber`, `veos_cancelar_conta_a_receber`) (30/12). Mesmo valor no mesmo dia, ou cliente que já tem recebimento em aberto: não grava, mostra e pergunta; só repete com o "é outro" do dono (`repetir`).
- Ligar um recebimento avulso à venda de onde o dinheiro vem, para o painel não somar duas vezes (`veos_ligar_recebimento`) (30/12).
- Excluir despesa mensal que nunca foi paga, com motivo no histórico (`veos_excluir_conta_recorrente`); trocar a categoria (`veos_atualizar_conta_recorrente` com `tipo`) (30/12).
- Saldo que a empresa já tem, no banco ou em espécie, numa data (`veos_atualizar_saldo`); o painel mostra separado e somado (01/01/2027).
- Previsão de caixa e painel executivo (`veos_previsao_caixa`, `veos_painel`); leitura livre de telas de dados (`veos_ler`).
- Resultado de um ano ou de um período: `veos_painel` com `ano` ou `de`/`ate`; "resultado do ano passado" abre a tela pronta (25/12).

## Cadastros de qualquer setor
- Ver o que se pode cadastrar e criar/atualizar registros (lead, parceiro, obra, compra, chamado, colaborador, treinamento, reunião, risco...) (`veos_tipos_de_registro`, `veos_registros`, `veos_criar_registro`, `veos_atualizar_registro`).
- Cadastros internos (colaborador, treinamento, equipamento...) (`veos_cadastros_tipos`, `veos_cadastros`, `veos_criar_cadastro`).

## Direção e conhecimento
- Agir como diretor de um setor, com o manual de atuação (`veos_manual_diretor`); consultar precedentes antes de recomendar (`veos_consultar_precedentes`); Biblioteca (`veos_biblioteca_listar`, `veos_biblioteca_registro`); registrar ideia ou proposta (`veos_registrar_ideia_ou_proposta`).
- Perguntas pendentes dos diretores (`veos_perguntas_pendentes`, `veos_responder_pergunta`); saúde do sistema (`veos_saude`).

## Pedir o que não existe
- `veos_pedir_funcao_nova`: abre a demanda e manda o e-mail; o Claude Code cria, testa e publica. Pedido repetido não duplica.
- `veos_retorno_dos_pedidos`: o que ele pediu e ainda não saiu, e o que ficou pronto, com o que foi feito (28/12).
- Mesmo que a IA esqueça, o VEOS confere cada resposta e cada conversa e abre o pedido sozinho (`_shared/pedidos.ts`). Regras em `domain/pedidos_dono.js`; ferramenta nova que grava precisa começar com um dos prefixos de `ESCRITA` nesse arquivo.

## Sempre com o Fernando (a IA só registra como ideia/proposta)
- Pagar, aceitar orçamento, gerar pedido, decidir política, meta, alçada ou imposto, enviar a terceiros sem OK, apagar dados.

## Playbooks e cadeias de uma frase (24/12/2026)
Sem agente ligado e sem gastar IA no servidor: o **playbook** é dado (`apps/web/js/domain/playbooks.js`) e as **cadeias** (`fluxos.js`) são passos fixos sobre a mesma API. Quem raciocina e escreve é o ChatGPT/Claude (ou a IA grátis do painel).
- **`veos_playbook`**: passo a passo de cada atendimento (prospecção de arquitetos com 6 modelos de e-mail, lead, visita técnica, orçamento da planta, cliente novo, protocolo Zigbee/Alexa, entrega e pós-venda, follow-up de orçamento, conta a pagar do e-mail, fechamento). O que a VOICE ainda não definiu fica em `perguntas_em_aberto`/`perguntas_ao_tecnico` e NÃO é inventado.
- **`veos_historico_contato`**: "já falamos com esse escritório?" Cruza parceiros, e-mails enviados/rascunhos/descartados e o Gmail e devolve a situação (nunca contatado, aguardando, hora de ligar, follow-up, esgotou os toques, em conversa, pediu para sair) e o modelo de e-mail certo. Apoia-se na cadência `parceiro_prospeccao` (dias 0, 4, 10, 20, 45).
- **`veos_tudo_sobre`**: pesquisa completa de um cliente/escritório (ficha única, funil, pós-venda, Alexa, caixa de saída, Gmail).
- **`veos_onboarding_cliente`**: cliente (sem duplicar) + negócio + e-mail da Alexa + visita (agenda sem convidados, atividade com lembrete, tarefa de preparo) + pré-programação e implantação quando há ambientes. O que falta volta em `pendencias`.
- **`veos_agendar_visita`**, **`veos_projeto_automacao`** (planta → nomes, rotinas, infraestrutura Zigbee/Wi-Fi, checklist da planta e perguntas ao técnico; `registrar=true` só após o OK), **`veos_fechamento`** (dia/semana), **`veos_contas_no_email`** (boletos no Gmail; confirmar lendo a conversa).
- **`veos_instalacoes`** (lista), **`veos_instalacao`** (pasta técnica de um imóvel; com `equipamento`, localiza ambiente, circuito, etiqueta e posição na planta; diz o backup certo), **`veos_preparar_instalacao`** (acha o cliente, nunca duplica o imóvel), **`veos_atualizar_instalacao`** (etapa, observação e teste por voz; cada mudança vira revisão) e **`veos_solicitar_protocolo`** (falta o passo a passo: devolve na hora se outra casa já tem; se não, manda o pedido por e-mail ao Claude, sem confirmação). **`veos_protocolos_pendentes`** lista o que falta criar; **`veos_responder_protocolo`** é do Claude Code (só MCP): passo a passo com teste e fonte, ou uma pergunta ao técnico. Nome ambíguo devolve as opções. Código: `apps/web/js/domain/instalacao_fluxos.js`.
- **`veos_checklist_cliente`** (o que falta no cadastro, com até 3 perguntas prontas por vez) e **`veos_guardar_cadastro_cliente`** (uma frase preenche dados, obra, quem é quem, orçamento de terceiros mesmo sem papel e links de planta ou projeto; campo errado vira aviso e não derruba os outros). Código: `cadastro_cliente.js` e `cadastro_fluxos.js`.
- **`veos_preparar_entrega_casa`** (a entrega do apartamento: diz se dá para finalizar, o que falta, as frases de cada ambiente e o que explicar pessoalmente; `finalizar=true` encerra e `link=true` devolve o link do guia do cliente). Sem o backup completo não finaliza e o link não sai; `veos_atualizar_instalacao` com a etapa Aceita segue a mesma trava. Código: `entrega_casa.js` e `entrega_fluxos.js`. Playbook: `entrega_apartamento`.
- **`veos_backup_alexa`** (situação, o que falta e cada parte), **`veos_guardar_backup_alexa`** (guarda aos poucos os dois lados: Alexa e central, uma linha por tecla, com o par) e **`veos_preparar_migracao_alexa`** (refazer a casa em outra conta, passo a passo, lembrando onde parou). Só diz "completo" quando tudo foi lido até o fim e todo aparelho tem par. Código: `casa_backup.js` e `backup_fluxos.js`. A skill `backup-alexa-home-assistant` (`.claude/skills/`) usa estas ferramentas.
- Arrumar a lista de aparelhos da casa: renomear, juntar repetidos ou apagar linha errada (`veos_arrumar_aparelhos`) (30/12).
- **`veos_remarcar_evento`** (remarca/cancela, sem convidar ninguém) e **`veos_atualizar_cliente`**.
- Responder e-mail: ler a conversa e preparar com `veos_preparar_email(responder_a)`; enviar só com o OK. Mover etapa do negócio: `veos_atualizar_registro`.
- Fora do escopo por decisão do Fernando (24/12): contas a receber, extrato/conciliação; cadastro de produto novo é pedido por texto à IA (a IA pergunta o que falta).

## Conversas com a IA do painel (28/12)
- O que ele perguntou à IA do painel, o que ela respondeu e o que fez, por dia, setor ou assunto (`veos_conversas_diretores`).
- Só na IA do painel: `o_que_foi_feito` (o que ela já gravou para a pessoa e em que tela ver), `outras_ferramentas` e `fazer_no_veos` (pedem mais ferramentas no meio da conversa).
- Só na IA do painel (30/12): `numeros_que_faltam`: o que o dono ainda não informou no painel, para que serve, qual diretor cuida e onde digitar. Não traz valores nem grava.
