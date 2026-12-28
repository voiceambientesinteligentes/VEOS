---
type: Especificação
title: "Perfis externos"
description: "Acesso futuro de proprietário, escritório, arquiteto e equipe."
tags: [acesso, arquiteto]
---

# Especificação: perfis externos (proprietário, escritório, arquiteto, equipe)

Data: 21/12/2026. Natureza: DESENHO. Nada aqui está implementado. Nenhum portal, link externo, tabela ou tela foi criado.
Estados usados: IMPLEMENTADO, VALIDADO, AGUARDANDO TESTE, DECISÃO DA VOICE, BLOQUEADO, ADIADO-SEÇÃO-5.

## 1. Finalidade

Permitir, no futuro, que pessoas de fora da VOICE vejam apenas o que lhes cabe, por tempo limitado e com prova de consentimento. O modelo de negócio declarado pelo fundador (04/11/2026, ver `apps/web/js/domain/empresa.js`, CEO-09 ainda sem registro formal na Biblioteca) coloca o arquiteto/escritório como cliente principal e o proprietário (cliente final) como quem paga e mora. Portanto os perfis externos nunca podem permitir que o proprietário passe por cima do arquiteto, nem expor custo, margem ou RT.

## 2. Situação atual observada no código (leitura, sem alteração)

- IMPLEMENTADO: `membros` (migração 20260930130000) só aceita papéis internos (`direcao, financas, operacoes, tecnologia, marketing, vendas, secretaria`, ampliados depois). Cadastro público do Auth está desligado; só quem está em `membros` ativo usa a API. RLS ligado sem policies: acesso só por Edge Functions.
- IMPLEMENTADO: `mcp_links` e `entrevista_links` guardam apenas o hash (sha-256) de um link secreto, com `expira_em`, `revogado_em`, `ultimo_uso`, `usos` e trilha de chamadas (`mcp_chamadas`, 90 dias). Serve de molde para vínculos temporários.
- IMPLEMENTADO: `acessos_dados_pessoais` (append-only, trigger `recusar_alteracao`) registra leitura/exportação/edição de dados pessoais.
- IMPLEMENTADO: `membros_historico` guarda convite, mudança de papel, desativação, MFA.
- NÃO EXISTE: papel externo, vínculo por imóvel/projeto, consentimento, convite externo, visão filtrada sem custo. Nada foi verificado no banco real para esta especificação.

## 3. Perfis e o que cada um pode ver (proposta, DECISÃO DA VOICE)

| Perfil | Quem é | Vê (proposta) | Nunca vê |
|---|---|---|---|
| Proprietário | Cliente final, titular do imóvel | Propostas/contratos próprios em versão para cliente, cronograma de alto nível, garantias, manuais e prontuário do seu imóvel, chamados abertos por ele | Custo, margem, RT, desconto interno, fornecedores, notas internas, outros clientes |
| Escritório | Pessoa jurídica do arquiteto/designer | Projetos vinculados ao escritório, status, documentos técnicos que ele especificou, crédito/identidade do escritório | Dados pessoais do proprietário além do necessário ao projeto (a definir com o jurídico), custos internos, RT de outros escritórios |
| Arquiteto | Pessoa física dentro de um escritório | Mesmo escopo do escritório, restrito aos projetos em que está vinculado | Idem; não vê projetos de colegas sem vínculo |
| Equipe (do escritório ou do proprietário) | Auxiliares, gerentes de obra, caseiros | Subconjunto delegado por quem a convidou (ex.: agenda de visita, contato técnico) | Qualquer coisa não delegada expressamente |

Regra de ouro: o escritório não herda acesso do proprietário nem o contrário. Cada vínculo é um registro próprio.

## 4. Requisitos

1. Identidade separada: usuários externos em tabela própria (não em `membros`), com papel externo explícito. Nenhum perfil externo recebe papel interno. DECISÃO DA VOICE se usa o Auth atual do Supabase com claim específico ou outro mecanismo.
2. Acesso por vínculo: relação (pessoa externa, objeto, finalidade, escopo de campos, início, fim). Sem vínculo vigente, nenhuma leitura. Vínculo expira por padrão (prazo máximo a decidir).
3. Revogação: imediata, por quem concedeu, pela direção da VOICE ou pelo próprio titular. Revogação invalida sessões e links; fica na trilha.
4. Consentimento: registro com texto/versão do termo, finalidade, data, titular, canal. Retirada de consentimento tem o mesmo caminho. Base legal a validar com o jurídico (LGPD, texto oficial em planalto.gov.br).
5. Trilha: cada leitura de dado pessoal por perfil externo vai para tabela append-only, no molde de `acessos_dados_pessoais`, com ator, vínculo, recurso, ação e hora.
6. Restrição a custos internos: lista de campos permitidos por perfil (allowlist, nunca denylist) aplicada no servidor, em visão/função dedicada. Teste obrigatório: uma consulta externa a qualquer fluxo com custo nunca devolve custo, margem, RT, fornecedor.
7. MFA: exigir segundo fator para perfis com acesso a documentos sensíveis (decisão análoga à BIB-0046, ainda não decidida para externos).
8. Mínimo de dados: o perfil externo vê referências, não e-mail/telefone de terceiros.
9. Limites de abuso: limitação de taxa, bloqueio por tentativas, link de convite de uso único.
10. Separação de ambientes: perfis externos de teste nunca leem dados de PRODUCAO e vice-versa (a coluna `ambiente` já existe em tabelas centrais).

## 5. Escopo isolado agora x dependência ADIADO-SEÇÃO-5

Isolável agora (somente desenho, sem tela nem tabela): este documento; modelo conceitual; matriz perfil x campo; lista de testes de isolamento.

ADIADO-SEÇÃO-5 (não iniciar): portal do proprietário/escritório; compartilhamento de propostas e orçamentos; visão de obra; chamados e suporte; contratos; qualquer tela que mostre pedido, cliente ou parceiro; cadastro real de arquitetos e proprietários.

## 6. Riscos

- Vazar custo/margem/RT por campo esquecido (mitigação: allowlist e teste negativo).
- Proprietário e arquiteto com visões conflitantes do mesmo documento (definir qual versão cada um vê).
- Dados de terceiros no imóvel (moradores, rotina) tratados sem base legal.
- RT ao arquiteto: decisão pendente com advogado (BIB-0105); o portal não pode sugerir valor de RT.
- Link externo mal revogado ou compartilhado indevidamente.
- Reativar a seção 5 por inferência: proibido; só Fernando reabre.

## 7. Critérios para retomada

1. Fernando reabre a seção 5 expressamente.
2. Decisão registrada na Biblioteca sobre o papel do arquiteto (CEO-09) e sobre a RT (BIB-0105).
3. Parecer jurídico sobre consentimento, retenção e dados do proprietário.
4. Modelo de dados aprovado e testes de isolamento escritos (e executados somente quando Fernando pedir).
5. MFA da direção decidido (BIB-0046) e recuperação de acesso validada em ambiente isolado.
6. Piloto com dados sintéticos e uma conta de teste, sem convite real.

## 8. Dados envolvidos (privacidade/LGPD)

Nome, e-mail, telefone, vínculo com imóvel/projeto, endereço do imóvel, documentos técnicos, registros de acesso, consentimentos. O endereço de um imóvel de alto padrão associado ao proprietário é dado sensível na prática (segurança física). Retenção e prazo de guarda das trilhas: a definir com o jurídico. Nada disso deve entrar no repositório público.

## 9. O que depende do Fernando

- Reabrir ou não a seção 5 e quando.
- Registrar CEO-09 (papel do arquiteto) e decidir a RT (com o advogado, BIB-0105).
- Quais campos cada perfil externo pode ver (aprovar a tabela da seção 3).
- Prazo padrão e máximo de vínculo; quem pode conceder acesso.
- Exigência de MFA para externos.
- Responsável jurídico pelos termos de uso e consentimento.
