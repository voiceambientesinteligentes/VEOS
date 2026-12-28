---
type: Especificação
title: "Prontuário digital do imóvel"
description: "Histórico técnico do imóvel que acompanha a casa, não o dono."
tags: [imovel]
---

# Especificação: prontuário digital do imóvel

Data: 21/12/2026. Natureza: DESENHO. Nenhuma tabela, tela ou ligação operacional foi criada. A ligação com pedidos, obras e garantias fica ADIADO-SEÇÃO-5.

## 1. Finalidade

Manter um histórico técnico do imóvel que permaneça útil quando o proprietário mudar, quando o escritório trocar ou quando a VOICE deixar de atender. O prontuário pertence ao imóvel (e aos dados técnicos nele), não à pessoa; os dados pessoais de cada proprietário ficam em camada separada.

## 2. Situação atual (leitura do repositório)

- IMPLEMENTADO (mas fora deste escopo): `pedidos`, `pedido_itens`, `pedido_horas`, aceite e garantia no pedido (migração `20261001180000_obra_posvenda.sql`), `contratos_suporte`, `produtos` e `produto_fontes`. São fluxos da seção 5 e não devem ser alterados.
- NÃO EXISTE: entidade imóvel, equipamentos instalados com número de série, garantias por equipamento, histórico de configurações, titularidade.
- Observação: o catálogo (`produtos`) tem marca/modelo, mas série e instalação não existem como dado estruturado.

## 3. Modelo conceitual proposto (DECISÃO DA VOICE)

Entidades:

1. Imóvel: identificador interno, endereço (dado sensível), tipo, área, ciclo de vida.
2. Titularidade: período em que cada pessoa/empresa é titular, tipo (proprietário, locatário autorizado, administrador), início e fim. Troca de proprietário encerra o período e abre outro; o histórico técnico não é apagado.
3. Equipamento instalado: produto do catálogo, número de série, data de instalação, local no imóvel, versão de firmware, situação.
4. Garantia: por equipamento e por serviço, início, fim, quem presta, condições (prazo informado, nunca presumido, regra já seguida no módulo de obra).
5. Documento: plantas, projeto executivo, termo de aceite, notas, manuais, fotos. Cada um com classificação de sensibilidade.
6. Configuração protegida: parâmetros e credenciais de acesso do sistema do cliente. Regra: o prontuário NUNCA guarda senha, chave ou token em texto; guarda apenas o fato de existir, onde está guardada (cofre do cliente ou da VOICE) e quem pode pedir a redefinição. Credenciais de câmeras e redes ficam fora do VEOS.
7. Evento de manutenção: data, tipo (preventiva, corretiva, atualização), responsável, o que foi trocado, evidência.

## 4. Titularidade dos dados em cada transferência (proposta, a validar com o jurídico)

| Categoria | Fica com o imóvel (passa ao novo titular) | Fica com o titular anterior | Fica com a VOICE |
|---|---|---|---|
| Equipamentos, séries, garantias vigentes | sim | não | cópia para suporte e obrigação legal |
| Plantas e projeto de infraestrutura | sim, mediante autorização do autor (escritório) quando houver direito autoral | não | cópia |
| Configurações e acessos | redefinição obrigatória; o novo titular recebe acesso novo, o antigo é revogado | credenciais pessoais | nunca guarda a credencial |
| Dados pessoais do titular (contato, rotina, fotos de moradores) | não | sim (direito de eliminação/portabilidade, conforme LGPD) | só o mínimo para obrigação legal e garantia |
| Registros fiscais e financeiros | não | cópia do titular anterior | conforme retenção legal |

Procedimento de transferência (desenho): pedido do titular atual ou documento comprobatório da nova titularidade; verificação por pessoa autorizada da VOICE; corte da titularidade anterior; revogação de acessos; criação de novo vínculo; registro na trilha. DECISÃO DA VOICE: quem pode aprovar a transferência e qual comprovação é exigida.

## 5. Requisitos

- Histórico imutável (append-only) com correções por novo registro, no padrão já usado em `recusar_alteracao`.
- Cada dado com origem, data, responsável e nível de confiança (declarado pelo titular, verificado em campo, importado).
- Separação em camadas: técnico do imóvel, titular(es), pessoal.
- Exportação do prontuário em formato aberto para o titular.
- Retenção definida por categoria; eliminação a pedido quando cabível, preservando o mínimo legal.
- Acesso por vínculo (ver `perfis_externos.md`); nenhum perfil externo vê custo interno.
- Ambiente separado: imóveis de teste e de produção nunca misturados.
- Auditoria de leitura de qualquer documento que contenha planta ou fotos internas.

## 6. Escopo isolado agora x dependência ADIADO-SEÇÃO-5

Isolável agora: este desenho e o glossário; checklist de dados que um prontuário precisa ter; modelo de titularidade. Nenhuma importação de dados existentes.

ADIADO-SEÇÃO-5: ligar equipamentos a pedidos/compras/estoque; garantia a partir do aceite da obra; manutenção a partir de chamados; contratos de suporte; histórico de obras; criação de prontuário para clientes reais; leitura dos dados operacionais atuais para preenchê-lo.

## 7. Riscos

- Identidade do produto entre orçamento e estoque ainda não consolidada (risco registrado): série e modelo podem não bater com o catálogo.
- Endereço e plantas de imóvel de alto padrão são dados que habilitam crime; vazamento tem impacto de segurança física e reputação com o arquiteto.
- Garantia presumida em vez de informada gera passivo.
- Direito autoral das plantas do escritório.
- Transferência fraudulenta de titularidade (alguém se passa pelo novo dono).
- Dados antigos importados com erro viram "verdade" do prontuário.

## 8. Critérios para retomada

1. Fernando reabre a seção 5.
2. Perfis externos definidos (ver `perfis_externos.md`) e validados com dados sintéticos.
3. Identidade do produto consolidada entre orçamento, estoque e catálogo.
4. Parecer jurídico sobre titularidade, retenção, direito autoral e eliminação.
5. Decisão sobre quem pode aprovar transferências.
6. Piloto com um imóvel fictício.

## 9. Dados envolvidos (LGPD)

Endereço, titular, fotos e plantas internas, séries, garantias, histórico de manutenção, referências a credenciais (nunca o conteúdo). Base legal por categoria a definir com o jurídico. Retenção a decidir. Nenhum dado real no repositório público.

## 10. O que depende do Fernando

- Reabertura da seção 5.
- Política de titularidade e transferência (aprovar a tabela da seção 4 com o jurídico).
- Se a VOICE aceitará guardar documentos de terceiros (plantas) e sob qual contrato.
- Prazo de retenção e quem responde por pedidos de eliminação.
- Prioridade do prontuário no plano estratégico.
