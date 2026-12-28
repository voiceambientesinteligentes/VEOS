---
type: Referência
title: "Informações faltantes por diretoria"
description: "Campos que cada diretoria ainda precisa receber da VOICE, com a finalidade de cada um."
tags: [setores, dados]
---

# Informações faltantes por diretoria

Data: 21/12/2026. Documento versionável e público: contém apenas CAMPOS, FINALIDADES e EXEMPLOS FICTÍCIOS. Nenhum dado real da VOICE, de pessoas, de clientes, de saldos ou da Biblioteca foi copiado. Exemplos com nomes como "Fulana Exemplo" ou "R$ 0,00" são inventados só para mostrar o formato.

## Regras de uso

1. Nunca informe senhas, chaves de API, tokens, números de cartão, códigos de verificação, dados de terceiros pelo chat ou documentos privados neste repositório. O que for sensível vai para o VEOS (tela de entrevista), para a Biblioteca ou para `docs/privado/` (pasta ignorada pelo git), conforme o caso.
2. "Quem confirma" é uma função (por exemplo, Fernando, contador, advogado), não uma pessoa inventada. Nomes reais de pessoas não entram neste arquivo.
3. Cada resposta deve dizer se é confirmada, estimada ou "não sei" (mesma regra da entrevista). Uma resposta "não sei" vira lacuna registrada, não é erro.
4. Toda informação entra como PROPOSTA até Fernando aprovar na tela. Silêncio não é aprovação.
5. Linhas com dependência ADIADO-SEÇÃO-5 não devem ser coletadas agora: a seção 5 está adiada e nenhuma entrevista externa nem cadastro real de pessoas deve ser iniciado.
6. Antes de perguntar, o responsável consulta a Biblioteca, o formulário do CFO, a entrevista e o espelho do Zoho; resposta já disponível em outra fonte é oferecida para confirmação com origem e data, sem substituir resposta aprovada.

## Situação da entrevista (somente contagem, 21/12/2026)

- O roteiro em `apps/web/js/domain/entrevista.js` tem 98 perguntas (80 do roteiro base e 18 complementos "cpl-"), das quais 73 são obrigatórias, organizadas em 17 seções (empresa 6, modelo 7, metas 5, impostos 7, compras 7, equipe 7, você 4, fixos 5, vendas 6, comercial 4, marketing 5, operação 5, pós-venda 3, pessoas 3, tecnologia 3, decisões 3, complementos 18).
- Há 32 respostas gravadas na tabela de respostas da entrevista (consulta de contagem): 15 como confirmadas, 17 como estimadas, 0 como "não sei". A auditoria de 21/12 contava 7; a entrevista avançou depois. Não verifiquei quais perguntas foram respondidas, para não copiar conteúdo. Antes de coletar, usar a ferramenta de leitura da entrevista (que mostra o que já foi respondido).
- O roteiro cobre pouco os temas de gestão interna a seguir: papéis e substitutos (apenas emp-06), competências e disponibilidade (não há pergunta), políticas (parcial), comunicação interna (não há), gestão documental (não há), sistemas (tec-01 a tec-03) e pessoas (pes-01 a pes-03). Por isso a lista abaixo propõe campos novos; eles NÃO foram adicionados ao roteiro (arquivo fora do meu lote). Sugestão: criar um bloco "gestão interna" no roteiro quando Fernando aprovar.

## Prioridade (ordem de coleta recomendada)

1. Modelo de negócio e metas (Direção).
2. Papéis, responsáveis e substitutos (Pessoas, Direção).
3. Disponibilidade e competências (Pessoas, Operações).
4. Políticas, gestão documental e comunicação interna (Secretaria, jurídico, Direção).
5. Sistemas e continuidade (Tecnologia).
6. Itens financeiros de premissas (Finanças).
7. Itens comerciais, marketing, operação e experiência que não dependem da seção 5.

Prazos sugeridos: P1 até 15 dias após aprovação deste documento; P2 até 30 dias; P3 até 60 dias. "Prazo sugerido" é proposta de Claude, sujeita à decisão de Fernando.

## Legenda de colunas

ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obrigatório (S/N) | Prazo | Dependência | Agente afetado

---

## 1. Direção (CEO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| DIR-01 | Missão e posicionamento em uma frase | Base de toda recomendação | Fundador; entrevista emp-04 | Fernando | Texto até 300 caracteres | "Integrar tecnologia invisível em residências de alto padrão." | S | P1 | Nenhuma | CEO, CMO, CSO |
| DIR-02 | Segmentos e regiões prioritários | Foco de metas e captação | Entrevista emp-03, mod-04 | Fernando | Lista | "Residências; capital e litoral" | S | P1 | Nenhuma | CEO, CSO, CMO |
| DIR-03 | Horizonte estratégico (1, 3 e 5 anos) | Plano e revisão semanal | Fundador | Fernando | Texto + ano | "Em 3 anos, 3 técnicos próprios" | S | P1 | Nenhuma | CEO |
| DIR-04 | Metas anuais com dono e unidade | Revisão semanal de metas | Entrevista met-01 a met-05 | Fernando | Número, unidade, data, dono | "Meta X: 10 escritórios ativos até 31/12; dono: CSO" | S | P1 | Metas comerciais e financeiras tocam a seção 5: só a definição; medição ADIADO-SEÇÃO-5 | CEO, CSO, CFO |
| DIR-05 | Capacidade de investimento | Limite para propostas | Fundador/contador | Fernando e contador | Faixa em R$ por trimestre | "Entre R$ 0 e R$ 0 (exemplo)" | N | P2 | Nenhuma | CEO, CFO |
| DIR-06 | Decisões reservadas ao fundador | Fronteira de autonomia | Biblioteca; dec-02 | Fernando | Lista | "Pagar, assinar, mudar preço" | S | P1 | Nenhuma | todos |
| DIR-07 | Substituto do fundador por assunto | Continuidade na ausência | emp-06 | Fernando | Assunto -> função | "Compras até R$ 0: função X" | S | P1 | Alçadas (BIB aberto) | CEO, SEC |
| DIR-08 | Papel formal do arquiteto (CEO-09) | Regras de relacionamento | Declaração de 04/11/2026 | Fernando | Decisão registrada na Biblioteca | "Arquiteto é cliente principal; RT conforme advogado" | S | P1 | RT: ADIADO-SEÇÃO-5 (BIB-0105) | CEO, CSO, CMO, CXO |
| DIR-09 | Frequência e pauta do Conselho mensal | Rotina de governança | Fundador | Fernando | Dia/hora, pauta | "Primeira segunda do mês, 1 h" | N | P2 | Nenhuma | CEO, SEC |

## 2. Pessoas (CHRO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| PES-01 | Organograma: cargos e funções reais, inclusive vagas | Ligar cada responsabilidade a cargo ou vaga | Fundador; eqp, pes-01/03 | Fernando | Tabela cargo, função, ocupado/vaga | "Cargo: Técnico; ocupado" | S | P1 | Nenhuma | CHRO, COO, SEC |
| PES-02 | Vínculos (CLT, PJ, diarista, sócio) por função, sem nome | Custo e cobertura | eqp-01 | Fernando e contador | Contagem por vínculo | "2 PJ, 1 diarista" | S | P1 | Custo por hora ADIADO-SEÇÃO-5 | CHRO, CFO |
| PES-03 | Disponibilidade por função (dias, horários, sazonalidade) | Planejamento interno de capacidade | Gestor | Fernando | Dias/horas por semana | "Seg a sex, 8 h" | S | P1 | Despacho de técnicos fora do escopo | COO, CHRO, SEC |
| PES-04 | Competências e habilitações por função (ex.: NR-10, NR-35), com validade | Plano de renovação | Certificados | CHRO (humano) | Função, habilitação, validade | "Técnico A: NR-10 até 01/01/2028" | S | P2 | Dados de terceiros só no VEOS | CHRO, CIO, COO |
| PES-05 | Substituto de cada função | Cobertura de ausência | Gestor | Fernando | Função -> função | "Técnico -> Técnico B" | S | P1 | Nenhuma | CHRO, COO |
| PES-06 | Calendário de férias e ausências previstas | Agenda | Gestor | Cada responsável | Datas | "10/02 a 20/02" | N | P2 | Nenhuma | SEC, CHRO |
| PES-07 | Treinamentos obrigatórios e periodicidade | Vencimentos | Normas; jurídico | Jurídico/CHRO | Treinamento, periodicidade | "Reciclagem a cada 2 anos" | N | P3 | Nenhuma | CHRO |
| PES-08 | Bens em custódia (ferramentas, aparelhos) por função | Inventário e devolução | Gestor | CHRO | Tipo de bem, função | "Notebook, função X" | N | P3 | Nenhuma | CHRO, CIO |
| PES-09 | Quem usa o VEOS e com qual perfil (função, não nomes aqui) | Permissões por função | pes-01/02 | Fernando | Função -> perfil -> o que não vê | "Orçamentista: sem custo" | S | P1 | MFA (BIB-0046) | CIO, CHRO |

## 3. Tecnologia (CIO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| TEC-01 | Sistemas usados hoje (sem credenciais) | Inventário interno | tec-01 | Fernando | Sistema, finalidade, responsável | "Sistema Y; e-mails; responsável: função Z" | S | P1 | Nenhuma | CIO |
| TEC-02 | Responsável e substituto por integração | Continuidade | Fernando | Fernando | Integração -> função | "Brevo -> CIO; substituto SEC" | S | P1 | Nenhuma | CIO |
| TEC-03 | Dispositivos e política de acesso (celular, notebook, MFA) | Política de acesso | tec-03 | Fernando | Tipo, política | "Celulares com bloqueio" | S | P2 | BIB-0046 | CIO |
| TEC-04 | Padrões técnicos adotados (rede, nomes, documentação) | Base técnica | Fundador | Fernando | Texto curto por padrão | "Rede com 3 segmentos" | N | P2 | Nenhuma | CIO, COO |
| TEC-05 | Meta de recuperação (tempo máximo e perda de dados aceitável) | Plano de continuidade | Decisão | Fernando | Horas e dias | "4 h; 1 dia" | S | P1 | Backup | CIO, CFO |
| TEC-06 | Responsável pela manutenção periódica | Rotina | Fundador | Fernando | Função | "CIO" | N | P2 | Nenhuma | CIO |
| TEC-07 | Domínio e e-mails oficiais em uso | Comunicação e entregabilidade | tec-02 | Fernando | Domínio, finalidade | "dominio.exemplo" | S | P2 | Sem senhas | CIO, CMO |
| TEC-08 | Decisão sobre visibilidade do repositório e site público (incidente BIB-0104) | Fechar incidente | Fernando | Fernando | Opção A/B | "Manter privado" | S | P1 | Nenhuma | CIO |

## 4. Secretaria (SEC) e jurídico

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| SEC-01 | Responsável por documentos e Biblioteca | Gestão documental | Fundador | Fernando | Função | "SEC" | S | P1 | Nenhuma | SEC |
| SEC-02 | Tipos de documento, dono, retenção e revisão | Gestão documental | Jurídico | Jurídico | Tipo, prazo | "Ata: 5 anos" | S | P2 | Parecer jurídico | SEC, CEO |
| SEC-03 | Regras de aprovação de documentos | Fluxo | Fernando | Fernando | Documento -> aprovador | "Política: fundador" | S | P2 | Nenhuma | SEC |
| SEC-04 | Termos de uso, imagem e comunicação | Conformidade | Jurídico | Jurídico | Texto aprovado | "Modelo v1" | N | P3 | Jurídico | SEC, CMO |
| SEC-05 | Canais de comunicação interna e frequência (reuniões, avisos) | Rotina | Fernando | Fernando | Canal, frequência | "Reunião semanal, segunda" | S | P1 | Nenhuma | SEC, todos |
| SEC-06 | Regras de resposta a demandas internas (prazo, escalonamento) | Fila de demandas | Fernando | Fernando | Prioridade -> prazo | "Alta: 1 dia" | S | P2 | Nenhuma | SEC |
| SEC-07 | Política de retenção e uso de dados pessoais (LGPD) | Privacidade | Jurídico | Jurídico | Política | "Retenção 5 anos" | S | P2 | BIB-0051/0052 | SEC, CIO |

## 5. Finanças (CFO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| FIN-01 | Autoridade por assunto (quem aprova o quê e até quanto) | Alçadas | Fernando | Fernando | Assunto, valor, aprovador | "Compra até R$ 0: função X" | S | P1 | 9 alçadas sem autoridade; decisão ADIADO-SEÇÃO-5 quando operacional | CFO, CEO |
| FIN-02 | Regime tributário e plano para 2027 | Premissas | Contador | Contador | Texto | "Regime X, conforme contador" | S | P1 | BIB-0040; ADIADO-SEÇÃO-5 quanto à aplicação | CFO |
| FIN-03 | Procedência e validade das premissas (câmbio, impostos, taxas) | Pareceres sem valores inventados | Formulário do CFO | CFO | Premissa, fonte, validade | "Câmbio: fonte X, validade 7 dias" | S | P2 | Aplicar a orçamentos: ADIADO-SEÇÃO-5 | CFO |
| FIN-04 | Calendário de revisão das premissas | Rotina | CFO | Fernando | Datas | "Todo dia 1" | N | P2 | Nenhuma | CFO |
| FIN-05 | Reserva mínima de caixa | Alerta | fix-04 | Fernando | R$ | "R$ 0,00 (exemplo)" | S | P2 | Saldos reais ADIADO-SEÇÃO-5 | CFO |
| FIN-06 | Contador: função e canal | Revisões | imp-01 | Fernando | Função e canal oficial | "Escritório contábil, e-mail corporativo" | S | P1 | Nenhuma | CFO |
| FIN-07 | Limite do gasto com IA (teto vigente) | Governança | Biblioteca | Fernando | R$/mês | "R$ 0,00 (exemplo)" | S | P1 | Revisão perto de 21/01/2027 | CFO, CIO |

## 6. Comercial (CSO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| COM-01 | Dono de cada indicador comercial | Responsabilidade | Fernando | Fernando | Indicador -> função | "Escritórios ativos -> CSO" | S | P1 | Medição ADIADO-SEÇÃO-5 | CSO |
| COM-02 | Metas propostas (separadas do verificável) | Revisão semanal | com-01, met-04 | Fernando | Número e prazo | "12 cafés técnicos por trimestre" | S | P2 | Dados reais ADIADO-SEÇÃO-5 | CSO |
| COM-03 | Roteiro de reunião comercial | Rotina | Fernando | CSO (humano) | Pauta | "Funil, metas, bloqueios" | N | P3 | Nenhuma | CSO, SEC |
| COM-04 | Regras de consentimento de contato (1 a 1) | Compliance | Jurídico | Jurídico | Regra | "Só contato público e 1 a 1" | S | P2 | Nenhuma | CSO, CMO |
| COM-05 | Qualificação de oportunidades e motivos de perda | Funil | mod-07 | Fernando | Lista | "Preço; prazo" | N | P3 | ADIADO-SEÇÃO-5 | CSO |

## 7. Marketing (CMO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| MKT-01 | Aprovador de publicações externas | Evitar publicação sem autorização | mkt-02 | Fernando | Função | "Fundador" | S | P1 | Nenhuma | CMO |
| MKT-02 | Autorização de uso de imagem de obras | Biblioteca de imagens | Cada autor/cliente, via jurídico | Jurídico | Termo e escopo, sem nome aqui | "Termo v1" | S | P2 | Dados de clientes: só dentro do VEOS | CMO |
| MKT-03 | Calendário editorial interno | Planejamento | mkt-01 | CMO | Semana, tema | "Quinta: bastidores" | N | P3 | Nenhuma | CMO |
| MKT-04 | Dono das métricas e período de leitura | Indicadores com fonte | Fernando | Fernando | Métrica, fonte, período | "Seguidores, 30 dias" | N | P3 | Nenhuma | CMO |
| MKT-05 | Tom e regras de comunicação | Texto externo | Fernando | Fernando | Diretrizes | "Formal, sem gírias" | S | P2 | Nenhuma | CMO, SEC |

## 8. Operações (COO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| OPE-01 | Capacidade por papel e limite de carga | Sobrecarga demonstrável | ope-02 | Fernando | Número por papel | "3 obras simultâneas" | S | P2 | Despacho e obras reais ADIADO-SEÇÃO-5 | COO |
| OPE-02 | Restrições de disponibilidade (sazonalidade, deslocamento) | Planejamento | Gestor | COO | Texto | "Dezembro reduzido" | N | P3 | Nenhuma | COO, CHRO |
| OPE-03 | Padrões de qualidade internos por tipo de entrega | Critérios | ope-04 | Fernando | Checklist | "Teste final obrigatório" | N | P3 | Aplicação em obra ADIADO-SEÇÃO-5 | COO, CXO |
| OPE-04 | Dados de produtividade existentes (fonte e período) | Revisão | COO | Gestor | Fonte | "Registro de horas, mês" | N | P3 | ADIADO-SEÇÃO-5 | COO |

## 9. Experiência (CXO)

| ID | Campo | Finalidade | Fonte provável | Quem confirma | Formato | Exemplo FICTÍCIO | Obr. | Prazo | Dependência | Agente |
|---|---|---|---|---|---|---|---|---|---|---|
| CXO-01 | Critérios de qualidade do atendimento | Catálogo | pos-02 | Fernando | Lista | "Resposta em 1 dia útil" | N | P3 | SLA/atendimento ADIADO-SEÇÃO-5 | CXO |
| CXO-02 | Base de conhecimento: temas e responsável | Conhecimento | CXO | Fernando | Tema, responsável | "Garantia: função X" | N | P3 | Nenhuma | CXO |
| CXO-03 | O que NÃO deve ser prometido a cliente | Limite | Jurídico | Jurídico | Lista | "Prazos sem confirmação" | S | P2 | Nenhuma | CXO, CSO |

## 10. Informações dependentes da seção 5 (NÃO coletar agora; reservadas)

| ID | Campo | Finalidade | Dependência | Agente |
|---|---|---|---|---|
| S5-01 | Clientes e parceiros (cadastro) | Funil e relacionamento | ADIADO-SEÇÃO-5 | CSO, CXO |
| S5-02 | Catálogo, custos e fornecedores | Preço e compras | ADIADO-SEÇÃO-5 | CFO, COO |
| S5-03 | Estoque e prazos | Compras e entrega | ADIADO-SEÇÃO-5 | COO |
| S5-04 | Histórico comercial e orçamentos antigos | Retomada | ADIADO-SEÇÃO-5 | CSO |
| S5-05 | Extratos, saldos e tributos | Caixa e fiscal | ADIADO-SEÇÃO-5 | CFO |
| S5-06 | Contratos, obras, instalações, garantias | Pós-venda | ADIADO-SEÇÃO-5 | COO, CXO |
| S5-07 | Plantões e chamados urgentes | Suporte | ADIADO-SEÇÃO-5 | CXO |

Os temas das perguntas já presentes no roteiro e ligados à seção 5 (impostos, compras, equipe de obra, custo da hora, fixos, vendas, operação, pós-venda) permanecem na entrevista; este documento não os repete nem os remove.

## Observações

- Quantidade de linhas ativas (não adiadas): 9 + 9 + 8 + 7 + 7 + 5 + 5 + 4 + 3 = 57; 7 reservadas da seção 5.
- Nenhum campo pede senha, chave, cartão ou dado de terceiros no chat. Linhas que tratam de pessoas pedem função, não nome.
- Este arquivo não é decisão nem aprovação; é lista de coleta.
