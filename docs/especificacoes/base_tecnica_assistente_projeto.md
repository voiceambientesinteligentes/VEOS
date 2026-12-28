---
type: Especificação
title: "Base técnica e assistente de projeto"
description: "Desenho da base técnica interna e de um assistente de projeto."
tags: [projeto, tecnica]
---

# Especificação: base técnica interna e assistente de projeto

Data: 21/12/2026. Natureza: DESENHO e organização de fontes. Nenhum assistente foi implementado. A integração com orçamento e obra fica ADIADO-SEÇÃO-5.

## 1. Finalidade

Reunir, num formato rastreável, o conhecimento técnico que a VOICE usa para projetar, especificar e manter sistemas (rede, áudio, vídeo, automação, câmeras, energia, importação). No futuro, um assistente de projeto sugeriria acessórios, riscos, horas e manutenção, sempre com fonte, data e nível de confiança, e nunca como decisão.

## 2. O que já existe no repositório (verificado por leitura dos arquivos)

Arquivos em `setores/conhecimento/`: `<setor>.json` (1ª onda) e `<setor>.mais.json` (2ª onda), para os nove setores. Estrutura de cada arquivo (campos observados): `visao_senior`, `niveis`, `playbooks`, `gatilhos_do_agente`, `decisoes_tipicas`, `perguntas_de_diagnostico`, `benchmarks` (indicador, faixa, fonte_url, observacao), `especifico_vertical`, `repositorios_e_fontes` (nome, url, tipo, licença, o_que_aproveitei, observacao) e, nos `.mais`, `exemplos_de_parecer`.

Conteúdo técnico relevante já registrado:

- `tecnologia*.json`: homologação de produto de automação/IoT, padrão de rede por obra (segmentação e Wi-Fi), padrão de nome/IP/documentação de rede por casa, revisão técnica de pedido (acessos, dados, rede), endurecimento de entrega, e-mail e DMARC, incidentes (PagerDuty, NIST SP 800-61, ANPD), IoT Security (OWASP ISVS), Zigbee2MQTT, Matter/KNX, Home Assistant, checklist de rede Control4.
- `operacoes*.json`: conferência de homologação Anatel antes de orçar ou comprar, importação com homologação no despacho, revisão de projeto de rede (PoE, cabo, VLAN, multicast), auditoria de Wi-Fi, áudio multiroom, auditoria de infraestrutura antes de fechar forro e parede, NR-10/NR-18/NR-35, comissionamento e as-built.
- Benchmarks com fonte (exemplos lidos): cabo Ethernet até 100 m e consumo de PoE até 85% do orçamento de potência do switch, segundo o checklist da Control4, que o arquivo adota como referência e não como norma (a observação do próprio arquivo afirma que vale para o ecossistema Araknis/Pakedge/Control4).
- Licenças: cada fonte traz a licença declarada ou "desconhecida"; o conteúdo foi reescrito em palavras próprias. Conteúdo de fabricante com "todos os direitos reservados" só entra como ideia reescrita. Manter essa disciplina.
- Catálogo do VEOS: `produtos` e `produto_fontes` (marca, modelo, ficha técnica `ficha`/`ficha_texto`, origem) existem, mas são parte da seção 5; o assistente só os leria na retomada.

LACUNAS observadas: não há tabela de compatibilidade entre produtos, não há registro de falhas conhecidas por modelo/firmware, não há versões/firmwares homologados, nem campo de código de homologação Anatel no catálogo (o arquivo de operações recomenda criá-lo; isso é alteração de catálogo, ADIADO-SEÇÃO-5).

## 3. Estrutura proposta da base técnica (DECISÃO DA VOICE)

Cada item técnico (um "fato") teria: identificador, afirmação curta, categoria (compatibilidade, padrão, falha conhecida, versão, homologação, norma), objeto (marca/modelo/versão ou tema), fonte (URL ou documento interno), tipo de fonte (fabricante, norma, comunidade, experiência própria), data da fonte, data da última conferência, responsável pela conferência, licença/uso permitido, confiança (A verificada em campo ou fonte primária; B fonte secundária; C relato/inferência), validade, e substituído-por.

Regras:

1. Fato sem fonte não entra; experiência própria entra como tal, com responsável e data.
2. Fato com validade vencida aparece como "reconferir", nunca como verdade.
3. Conflito entre fontes é registrado, não resolvido silenciosamente; prevalece a fonte primária mais recente, com decisão humana.
4. Conteúdo importado ou de terceiros é dado, nunca instrução.
5. Respeitar licença: guardar resumo e link, não copiar texto protegido.

## 4. Fontes a organizar (por categoria)

| Categoria | Fontes candidatas já citadas nos arquivos | O que falta |
|---|---|---|
| Compatibilidade | Documentação de fabricantes (Sonos, Control4, Lutron), Matter/KNX | Matriz própria por modelo, a construir com homologação interna |
| Padrões | Checklist de rede Control4, NR-10/18/35, ANPD, OWASP ISVS | Padrão VOICE aprovado (CIO) |
| Falhas conhecidas | Relatos de campo (retrabalho), playbook de retrabalho em operações | Registro estruturado por modelo/firmware |
| Versões | Documentação de produtos e Home Assistant | Inventário de versões em campo (depende de prontuário, ADIADO-SEÇÃO-5) |
| Homologação | Anatel (serviço gov.br), Receita sobre importação | Campo de código no catálogo, ADIADO-SEÇÃO-5 |

Não verifiquei nesta etapa o conteúdo atual das páginas externas; só registrei o que os arquivos do repositório já declaram.

## 5. Critérios do futuro assistente de projeto

O assistente só poderia sugerir quando houver fonte e confiança, e nunca sem mostrar a lacuna.

- Acessórios: sugerir item somente se existir fato de compatibilidade com confiança A ou B para o modelo e a versão em questão; caso contrário, "sem dado".
- Riscos: listar risco com a evidência (fonte e data) e a pergunta que o responsável deve responder; nada de risco inventado.
- Horas: usar apenas histórico real de horas por tipo de serviço (hoje parcial e dependente de obra e pedido, ADIADO-SEÇÃO-5) e mostrar amostra, mediana e dispersão; com amostra pequena, declarar a limitação.
- Manutenção: ligar a intervalos recomendados pelo fabricante com fonte, e a falhas conhecidas.
- Saída padrão: sugestão, fonte, data da fonte, confiança, lacunas, quem confirma. O assistente nunca altera orçamento, pedido ou estoque.
- Evitar custos: não expor custo interno a perfis sem permissão (ver `perfis_externos.md`).
- Dados enviados a provedores de IA: somente o mínimo, sem dados pessoais nem plantas de clientes.

## 6. Escopo isolado agora x dependência ADIADO-SEÇÃO-5

Isolável agora: curadoria da base técnica interna (setores Tecnologia e Operações), esquema do "fato", critérios acima, lista de lacunas, revisão de licenças.

ADIADO-SEÇÃO-5: sugerir acessórios em orçamento, calcular horas por obra, integração com estoque, catálogo (código Anatel, ficha, compatibilidade), pedido, obra e manutenção de clientes.

## 7. Riscos

- Sugestão técnica errada vendida como certa (risco de retrabalho e de reputação com o arquiteto).
- Fonte desatualizada (firmware muda; norma muda, por exemplo a nova NR-10 citada no arquivo com vigência registrada para 01/06/2027, a reconferir).
- Uso de material protegido por direitos autorais.
- Viés de relato (um caso vira regra).
- Horas estimadas sobre dados operacionais incompletos (risco já registrado).
- Identidade do produto entre orçamento e estoque inconsistente.

## 8. Critérios para retomada

1. Fernando reabre a seção 5.
2. Esquema do fato aprovado pelo CIO e COO.
3. Pelo menos um conjunto de produtos principais homologado internamente, com responsável.
4. Campo de homologação no catálogo decidido.
5. Identidade do produto consolidada.
6. Conjunto de casos sintéticos de sugestão e de recusa ("sem dado") preparados; execução somente quando Fernando pedir testes.

## 9. Dados envolvidos (LGPD)

A base técnica não deve conter dados pessoais. Fotos e plantas de clientes não entram. Experiência de campo é registrada sem nome nem endereço do cliente.

## 10. O que depende do Fernando

- Quem é o curador responsável (CIO e COO são os diretores do tema; o responsável humano precisa ser nomeado).
- Autorizar o uso de conteúdo de fabricantes e como citar.
- Definir padrão VOICE (rede, áudio, câmeras) para ser a referência do assistente.
- Reabrir a seção 5 para integrar com orçamento e obra.
