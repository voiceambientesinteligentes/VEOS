---
type: Segurança e backup
title: "Minimização de dados para a IA"
description: "Que campos saem para os provedores de IA, riscos e lista permitida."
tags: [ia, lgpd, privacidade]
---

# Minimização de dados para provedores de IA: campos que saem, riscos e lista permitida

Lote E, tarefa 7. Base: `supabase/functions/_shared/ia/ferramentas.ts`, `acoes_ia.ts`, `agentes.ts`, `motor.ts`, `texto.ts`, `provedores.ts`. **Nenhum código foi alterado**: este é o documento de especificação para a implementação do filtro (feita por Fernando). Consultas ao banco: nenhuma sobre este tema.

Estados: IMPLEMENTADO (o que o código já faz), PROPOSTA (o que se recomenda), DECISÃO DA VOICE.

## 1. Como os dados chegam ao provedor hoje (fato)

1. Provedores configuráveis (`motor.ts`, `CATALOGO_IA`): Gemini (Google AI Studio), Mistral, OpenRouter (modelos `:free`), Groq, NVIDIA NIM (todos marcados `gratuito: true`) e OpenAI (pago). O primeiro disponível responde; falhando, passa ao seguinte (`responderComFallback`). Isto significa que o mesmo texto pode ser enviado a vários provedores gratuitos em sequência.
2. O prompt contém: instrução do sistema (persona do diretor, regras, manual do setor, lições aprovadas pelo fundador, exemplos fictícios), a pergunta da pessoa ou o enunciado do evento, histórico da conversa (até 6 trocas, com as respostas anteriores) e os resultados de cada ferramenta que o modelo chama (cada resultado até 6.000 caracteres; resumo de dados levantados até 24.000).
3. Hoje o único controle automático de privacidade é: (a) clientes pelo código (`CLI-…`) nas ferramentas de leitura; (b) `semContato()` só no ASSUNTO dos orçamentos do Zoho (remove e-mail, CPF/CNPJ e telefone por expressão regular, não remove nomes); (c) `semContatoPessoal()` na saída das ações de cliente/registro/fornecedor (troca e-mail, telefone, documento e endereço por `tem_<campo>`); (d) o painel executivo remove chaves com "cliente/contato/email/telefone"; (e) a entrevista exclui respostas sensíveis por prefixo de pergunta; (f) a flag `gratuito` só acrescenta uma instrução ao modelo ("clientes não estão disponíveis"), NÃO bloqueia nada.
4. O texto do aviso em `motor.ts` já registra: nos níveis gratuitos o provedor pode usar o conteúdo enviado.

## 2. Termos do Gemini (consulta feita em 21/12/2026)

- Aberto e lido: `https://aistudio.google.com/docs/terms` (a página `ai.google.dev/gemini-api/terms` redireciona para ela). Resumo literal do que consta:
  - Serviço GRATUITO (unpaid): o Google usa o conteúdo enviado e as respostas para "provide, improve, and develop Google products and services and machine learning technologies"; revisores humanos podem ler, anotar e processar entradas e saídas (desvinculadas da conta, da chave e do projeto antes da revisão). Texto: "Do not submit sensitive, confidential, or personal information to the Unpaid Services." Exceção descrita: na UE, Suíça e Reino Unido as regras dos serviços pagos valem também para os gratuitos (VOICE está no Brasil: não se aplica; a confirmar com jurídico).
  - Serviço PAGO (projeto Cloud com faturamento ativo): o Google não usa os prompts e as respostas para melhorar produtos; mantém registros por tempo limitado para segurança, prevenção de abuso e obrigações legais; sem menção a revisão humana para treinamento. O grounding com a Pesquisa Google/Maps retém prompts e saídas por 30 dias, inclusive no gratuito.
  - A página não informa prazo de retenção do gratuito.
- Cotas: aberta `https://aistudio.google.com/docs/rate-limits`. Limites são por projeto (RPM, TPM, RPD; RPD zera à meia-noite do Pacífico) e "não garantidos". A página lista tabelas por modelo, mas nenhum dos modelos de texto configurados no VEOS (`gemini-3.8-flash`, `3.7`, `3.6`, `3.5`, `3.5-flash-lite`) aparece com valores nessa leitura. Os limites efetivos precisam ser consultados no painel do AI Studio (link indicado pela página: a conferir logado). **Cotas dos modelos do VEOS: a confirmar.**
- Não abertos: termos de Mistral, OpenRouter, Groq, NVIDIA e OpenAI (não foi pedido abrir; a nota do código sobre a Mistral — treino desligado em 07/10/2026 — e a do OpenRouter vêm de `motor.ts`, sem verificação externa aqui). **Status: a confirmar.**

Consequência prática: enquanto o Gemini estiver no nível gratuito, qualquer dado pessoal, confidencial ou financeiro enviado pode ser lido por revisores humanos e usado para treinamento. A recomendação do próprio Google é não enviar. A mesma lógica vale para os provedores `:free`.

## 3. Classificação proposta (PROPOSTA)

| Classe | Exemplos | Pode ir a provedor gratuito? | Pode ir a provedor pago com termo de não treinamento? |
|---|---|---|---|
| C0 público/ficção | conhecimento do manual, exemplos fictícios, políticas da empresa já públicas no repositório | sim | sim |
| C1 interno-operacional sem pessoa | códigos de pedido/orçamento/contrato, estados, datas, quantidades, saúde do sistema | sim, SOMENTE pela lista permitida (seção 5) | sim |
| C2 financeiro/confidencial da empresa | custos, margens por item, saldos, extrato, DRE, dívidas, impostos, fornecedores nominais, alçadas pendentes | NÃO | sim, mínimo necessário, por decisão da direção |
| C3 pessoal ou sensível | nome, e-mail, telefone, endereço, CPF/CNPJ de pessoa, observações livres, assuntos e títulos digitados, conteúdo de e-mails recebidos, agenda com convidados, dados de saúde ou de funcionários | NÃO | NÃO, salvo base legal e decisão formal (DECISÃO DA VOICE) |

Regra de ouro: o filtro age no SERVIDOR, antes da chamada, por LISTA PERMITIDA de campos (o que não está na lista não sai), nunca por lista de proibidos.

## 4. Inventário: o que sai por ferramenta e o risco

Obs.: "texto livre" = campo digitado por pessoa (assunto, observação, título, nome de produto/serviço, condição). Em orçamentos, o assunto e o nome da linha costumam conter nome do cliente, endereço da obra ou ambiente da casa.

### 4.1 Ferramentas de leitura (`ferramentas.ts`)

| Ferramenta (setores) | Campos que saem | Risco | Classe |
|---|---|---|---|
| `manual_do_diretor`, `procedimento_do_manual`, `conhecimento_senior` (todos) | texto do manual e do conhecimento do setor | nenhum dado pessoal | C0 |
| `consultar_precedentes`, `ler_registro_da_biblioteca` (todos) | código, tipo, estado, título, conteúdo (até 6.000 caracteres), autoridade, versão | texto livre da Biblioteca pode ter nome de cliente, parceiro, valores, incidentes (BIB-0104) e decisões confidenciais; hoje filtrado só por setor/restrição | C2/C3 conforme o registro |
| `politica_financeira` | texto integral da Política | confidencial da empresa (alçadas e margens) | C2 |
| `plano_da_voice` | código, área, fase, tipo, título, estado, alvo, indicador, prazo | títulos digitados | C1 |
| `parametros_financeiros` (finanças, direção) | impostos, faturamento 12 meses, canais e % de RT, custo da hora e da equipe, custos fixos, dívidas e saldo, saídas do mês, metas, mix | financeiro da empresa; custo de equipe pode identificar remuneração | C2 |
| `buscar_orcamentos`, `diagnostico_dos_orcamentos`, `analisar_orcamento`, `simular_correcao_orcamento`, `qualidade_dos_orcamentos` (finanças, direção) | número, data, validade, situação, total, desconto, `cliente` = código do contato do Zoho ou "cliente-XXXXX" (final do id), `assunto` (texto livre do orçamento, só e-mail/telefone/documento mascarados), nome da linha (até 120 caracteres), quantidades, preços, custo de aquisição, margem | assunto e nome de linha podem conter nome do cliente, endereço da obra, ambiente; custo e margem são C2; identificadores do Zoho (final do id) | C2 + C3 (assunto) |
| `previsao_de_caixa`, `fluxo_13_semanas`, `caixa_e_contas`, `fechamento_do_mes`, `indicadores_da_politica` (finanças, direção) | saldos por conta, nome das contas, extrato classificado por categoria e DRE, parcelas e contas a pagar | financeiro e bancário (C2); nome de conta e de categoria podem trazer termos de terceiros | C2 |
| `painel_executivo`, `custo_real_do_produto`, `preco_pela_politica`, `margem_de_um_preco` | indicadores do painel (chaves com cliente/contato/e-mail/telefone removidas, listas até 24 itens), custo e preço de produtos | C2 | C2 |
| `pedidos_e_recebiveis` (finanças, direção) | número do pedido, orçamento, estado, total, custo total, datas, parcelas (vencimento, valor, recebido), margem | `cliente_zoho_id` é lido do banco; confirmar que não é repassado ao modelo (o retorno mostra número e valores). Valores por parcela e prazos | C2 |
| `base_comercial`, `funil_comercial`, `canais_e_cadencias`, `implantacao_comercial`, `metas_comerciais`, `funil_reverso` (vendas, marketing, direção) | contagens e valores por segmento, etapas, origem, cadências, metas; clientes só pelo código | quase só agregados; origem e parceiro podem identificar escritórios pequenos | C1/C2 |
| `orcamento_do_veos` (finanças, direção, operações, vendas) | número, versão, estado, total, desconto, `condicao` e `observacao` (TEXTO LIVRE), linhas (nome, tipo, quantidade, unidade, preço, e para finanças custo e margem) | observação e condição são texto livre digitado: podem trazer nome, telefone, endereço; custo e margem C2 | C2 + C3 (observação) |
| `estoque_e_compras` (operações, finanças, direção) | número da compra, estado, nome do fornecedor, previsão, valor, itens (nome, quantidade, custo unitário), parcelas a pagar, faltas de estoque | nome do fornecedor (empresa, podendo ser pessoa física); custo | C2 |
| `pedido_operacional` (operações, secretaria, posvenda, vendas, direção) | número, orçamento, estado, valor, datas, itens (nome, tipo, quantidade, unidade), contagem de anexos, horas, compras ligadas | nome de item é texto livre | C1 |
| `saude_do_sistema`, `entregabilidade_de_email` (tecnologia, marketing, direção) | contagens, alertas técnicos (título e mensagem), uso do banco, falhas | mensagens de alerta podem citar números de pedido ou erros de integração | C1 |
| `contratos_de_suporte` (posvenda, finanças, direção) | código, descrição (texto livre), cliente (código), valor mensal, vigência, cobranças | descrição livre | C2 |
| `equipe_e_horas` (pessoas, operações, direção) | contagem de membros por papel, horas por pedido | sem nomes; horas por pedido sem pessoa (ok) | C1 |
| `pendencias_e_agenda` (secretaria, direção, posvenda, pessoas) | contagens e, para as 8 vencidas mais antigas, setor, título (até 120 caracteres) e prazo | título de tarefa é texto livre digitado (pode conter nome de cliente) | C1 com C3 no título |
| `cliente_novo` (vendas, marketing, secretaria, posvenda, direção) | código, tipo, cidade, UF, tipo de imóvel, fase da obra, origem, parceiro (mascarado como "informado"), aceita contato, data | cidade + tipo de imóvel + data em carteira pequena reidentifica a pessoa | C3 (quase-identificador) |
| `entrevista_da_empresa` (todos) | respostas do Fernando (até 700 caracteres) filtradas por prefixo de pergunta | declarações livres sobre a empresa; as perguntas de impostos, custos fixos, dívidas e retirada já ficam fora | C2 |

### 4.2 Ferramentas de ação e leitura externa (`acoes_ia.ts`, espelham o MCP)

| Ferramenta | Campos que saem | Risco |
|---|---|---|
| `veos_emails_recebidos`, `veos_ler_conversa_email` (direção, vendas, secretaria) | busca e conversa do Gmail devolvidas SEM minimização (a função `minimizar` só trata clientes, registros, fornecedores, caixa de saída e preparar_email) | remetente, assunto e corpo integral de e-mails recebidos: pessoal e sensível; além disso é conteúdo externo (injeção de instruções). RISCO ALTO |
| `veos_agenda`, `veos_criar_evento` | compromissos (título, hora, local, convidados) | e-mails e nomes de terceiros; sem minimização |
| `veos_clientes`, `veos_criar_cliente`, `veos_registros`, `veos_criar_registro`, `veos_atualizar_registro`, `veos_fornecedores`, `veos_criar_fornecedor` | objeto devolvido pela API, sem as chaves de contato (`email`, `telefone`, `documento`, `cpf`, `cnpj`, `endereco`, `endereco_obra`, `whatsapp`, `celular`, `contato_telefone`, `contato_email`, `chave_acesso`); nomes e texto livre PERMANECEM | nome do cliente e observações continuam saindo, pois só as chaves da lista são removidas |
| `veos_caixa_de_saida`, `veos_preparar_email` | destinatário mascarado (`…@domínio`), assunto, trecho do corpo (até o limite), tipo | o trecho do corpo de e-mail para cliente pode conter dados; o assunto também |
| `veos_encontrar_contatos`, `veos_pesquisar_web`, `veos_ler_pagina`, `veos_buscar_produtos` | contatos públicos de empresas achados na web, resultados e páginas | dado público, mas é conteúdo externo (instrução dentro da página); e-mails de pessoas físicas de sites |
| `veos_criar_conta_a_pagar`, `veos_criar_contrato_suporte`, `veos_criar_orcamento_rascunho`, `veos_criar_tarefa`, `veos_concluir_tarefa`, `veos_registrar_ideia_ou_proposta` | resposta da API ao criar (registro criado) | valores e descrições livres; o corpo enviado pelo modelo vira dado do sistema |

### 4.3 Entradas que NÃO passam por nenhuma ferramenta

1. **Texto da pergunta** (`perguntas_diretores.pergunta`): enviado cru. Não passa por `semContato`. A pessoa pode digitar nome, telefone, valores.
2. **Nome do autor**: `quem: "<nome> (papel: ...)"` no sistema e nos turnos do histórico (`Nome: pergunta`). O NOME do membro vai ao provedor. Substituir por "Solicitante (papel: financas)".
3. **Histórico**: até 6 trocas anteriores, incluindo respostas do diretor com números e códigos. Sem filtro.
4. **Lições** (`licoes_agentes.texto`) e retornos do fundador: texto livre digitado; entram no prompt.
5. **Enunciado do evento**: número e valor (`brl(...)`) e `d.codigo` (cliente). Baixo risco.
6. **Resposta falada** (IMPLEMENTADO em 26/12/2026, `api/voz.ts`): só quando a pessoa toca em "Ouvir" ou usa a "Conversa contínua", o texto da resposta vai ao Gemini TTS (nível gratuito). Passa por `minimizarTexto` (sem e-mail, telefone, CPF e CNPJ) e vai com `store: false`; nomes e valores escritos na resposta vão.
7. **Endereço da VOICE criado para o cliente** (IMPLEMENTADO em 28/12/2026, `minimizar.ts`): `…@voiceambientesinteligentes.com` não é mascarado, porque é da empresa e a IA precisa dizê-lo. Qualquer outro e-mail continua saindo como `[e-mail]` ou `[omitido]`. Quando o endereço usa o primeiro nome, esse nome vai ao modelo.
8. **Rastros locais**: `ia_execucoes.passos` guarda os ARGUMENTOS de cada chamada de ferramenta; `perguntas_diretores`/`respostas_diretores` guardam texto e resposta integrais; `pareceres_agentes.evidencia` guarda o evento e as ferramentas. Isso é armazenamento do próprio VEOS (não é provedor), mas segue as mesmas classes (seção 6).

## 5. Lista permitida de campos por classe (PROPOSTA para implementação)

### 5.1 Princípios
1. Referências internas no lugar de identificadores: cliente = `CLI-xxxxx`, fornecedor = `FOR-xxxxx` (código), orçamento = `ORV-xxxxx`, pedido = `PED-xxxxx`, contato = `ref:<id curto>`; pessoa solicitante = `Solicitante (papel)`; nunca nome, e-mail, telefone, endereço, CPF/CNPJ de pessoa, `customer_id`/`cliente_zoho_id`, nem sufixos de identificadores externos.
2. Texto livre (assunto, título, observação, condição, descrição, nome de linha digitado, conteúdo de e-mail, resposta de entrevista fora do roteiro) NÃO sai para provedor gratuito. Para provedor pago, passar por filtro de entidades (nomes, telefones, e-mails, endereços, documentos) e truncar; preferir categorias/códigos (ex.: tipo de linha "produto|serviço", código do produto do catálogo no lugar do nome digitado).
3. Valores: para provedores gratuitos, enviar apenas razões e faixas (ex.: margem % e faixa da Política, desconto %), não preço, custo e saldo absolutos; valores absolutos só para provedor pago.
4. Datas: manter; e-mail de terceiros: nunca.

### 5.2 Por ferramenta (provedor GRATUITO)

| Ferramenta | Campos permitidos | Retirar / transformar |
|---|---|---|
| manual, procedimento, conhecimento sênior | todos | - |
| plano_da_voice | código, área, fase, tipo, estado, prazo, indicador | título livre -> só código |
| consultar_precedentes | código, tipo, estado, vale_como_regra | título e conteúdo: só para registros marcados públicos/C0 |
| ler_registro_da_biblioteca | BLOQUEAR em gratuito (conteúdo) | enviar só código, tipo, estado, versão |
| politica_financeira | BLOQUEAR em gratuito | enviar só faixas públicas já na instrução (35/30/25%) |
| orcamento_do_veos | número, versão, estado, `valor_total` em faixa, `desconto_pct`, `tem_condicao_pagamento` (booleano), por linha: ordem, tipo, quantidade, unidade, margem % e faixa | condição, observação, nome da linha, preço e custo absolutos |
| buscar/diagnóstico/qualidade/análise/simulação de orçamentos | número, situação, data, total em faixa, desconto %, margem %, faixa, sinais, `cliente` = código | assunto, nome de linha (usar código do produto), `cliente_id`, finais de id |
| pedidos_e_recebiveis | número, estado, datas, % recebido, atraso em dias, margem % | valores absolutos, cliente |
| caixa_e_contas, fechamento_do_mes, fluxo_13_semanas, previsao_de_caixa | BLOQUEAR absolutos em gratuito; só indicadores (semanas de caixa, razão, tendência) | saldo por conta, nome da conta, categorias com termos livres |
| parametros_financeiros | nomes de campos e "falta/ok", percentuais de política | custo de equipe, dívidas, faturamento, saldo |
| estoque_e_compras, pedido_operacional | número, estado, datas, atraso, quantidades, código do item | nome do fornecedor (usar `FOR-xxxxx`), custo unitário, nomes digitados |
| contratos_de_suporte | código, estado, vigência, atraso, MRR agregado | descrição, valores individuais |
| cliente_novo | código, tipo, fase da obra, origem, aceita_contato (booleano), data (só mês) | cidade, UF, tipo de imóvel (opcionalmente região ampla), parceiro |
| pendencias_e_agenda | contagens e setor | títulos das tarefas vencidas |
| saude_do_sistema, entregabilidade_de_email, equipe_e_horas, funil/base/metas comerciais | agregados já existentes | títulos de alerta que citem número de pedido: manter só código |
| entrevista_da_empresa | só respostas marcadas públicas | resto |
| e-mails recebidos, conversa, agenda | BLOQUEAR sempre em gratuito | só resumo local sem dados pessoais (feito no servidor) ou nada |
| clientes/registros/fornecedores (ações) | código, tipo, estado, etapa, origem, datas, contagens | nome, título livre, observações, qualquer `dados` livre |
| pergunta, histórico, nome do autor, lições | pergunta: passar por filtro de entidades e truncar; autor: "Solicitante (papel)"; histórico: só as perguntas filtradas e as respostas do diretor | nome do membro, telefones e e-mails digitados |

### 5.3 Provedor PAGO com termo de não treinamento (DECISÃO DA VOICE)
Pode receber a classe C2 conforme tabela acima (valores absolutos de política, custo e margem), sempre sem C3. A direção precisa decidir: (i) se o nível pago do Gemini (projeto com faturamento) será contratado para dados financeiros; (ii) se mantém os provedores gratuitos apenas para C0/C1; (iii) se OpenAI/Mistral pagos entram na lista. Contratação de qualquer serviço fica com a VOICE; nada foi contratado.

## 6. Controles complementares (PROPOSTA)

1. **Bloqueio por provedor:** `Provedor.gratuito` deve decidir o NÍVEL máximo de classe permitida; cada ferramenta declara sua classe; ao chamar com provedor gratuito uma ferramenta C2/C3, o servidor devolve `{erro: "indisponível com provedor gratuito"}` em vez de dados. O mesmo para provedores alternativos de fallback: o fallback não pode subir de classe (se o primeiro era pago e C2, o fallback gratuito não recebe o mesmo prompt).
2. **Filtro único de saída** em `executarAcao`/`executarFerramenta` (um ponto, por lista permitida), com teste automatizado de contrato (caso sintético que injeta nome, e-mail, telefone, CPF e endereço e confere que nada passa). Casos prontos para escrever: pergunta com telefone; assunto de orçamento com nome e endereço; observação de orçamento; e-mail recebido com instrução maliciosa; nome do membro no sistema.
3. **Conteúdo externo ou importado é dado, não instrução:** já consta no prompt; reforçar com delimitadores e testes de injeção para e-mails, páginas, descrições do Zoho e respostas de entrevista.
4. **Logs e histórico:** `ia_execucoes.passos` (argumentos) e `perguntas_diretores` seguem a mesma classificação; mascarar entidades antes de gravar e definir retenção (por exemplo, 90 dias para argumentos de ferramenta). Registrar `provedor`, `classe_maxima` e `bloqueado_por_classe` em `ia_execucoes`.
5. **Referências internas:** tabela de equivalência (código -> pessoa) existe só no banco; o provedor nunca recebe a tabela.
6. **Trava de volume:** limitar o tamanho por ferramenta (já há corte em 6.000/12.000 caracteres) e por conversa.
7. **Auditoria:** relatório semanal com contagem de chamadas por provedor e classe (sem conteúdo).

## 7. O que não foi verificado

- Não foram abertos os termos de Mistral, OpenRouter, Groq, NVIDIA e OpenAI.
- As cotas dos modelos `gemini-3.x` do VEOS não constam na página lida; precisam ser vistas no painel do AI Studio.
- Não foi testado o conteúdo real devolvido por cada ferramenta (nenhum dado de negócio foi lido). O inventário vem da leitura do código; campos como `cliente_zoho_id` em `pedidos_e_recebiveis` são lidos do banco e a repassagem ao modelo está inferida do código de retorno (a confirmar em teste sintético).
- Não foi avaliada a base legal (LGPD) do envio de dados a provedores estrangeiros: pendência jurídica da VOICE.
