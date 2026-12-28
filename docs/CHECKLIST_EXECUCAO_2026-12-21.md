---
type: Histórico
title: "Checklist da execução de 21/12/2026"
description: "O que foi feito no comando de 21/12/2026, por lote."
tags: [checklist]
---

# Checklist da execução do comando de 21/12/2026 (ramo `trabalho/escopo-2026-12-21`)

Estado: **tudo abaixo está só no ramo local. Nada foi enviado ao GitHub (que dispararia testes e publicação) nem publicado no Supabase.** A seção 5 da auditoria ficou integralmente adiada.

## Versões observadas (lote D)
| Ambiente | Observado em 21/12/2026 |
|---|---|
| Repositório (main = origem) | `1f8f8ca`; este trabalho está no ramo local `trabalho/escopo-2026-12-21`, sem envio |
| Supabase · funções | mcp v21, api v109, agentes v9, entrevista v4, ia-fila v41 (todas atualizadas em 21/12 a partir de `1f8f8ca`); zoho-sync v16, zoho v12, saude v39, vigia v10, brevo v3 (sem mudança) |
| Supabase · migrações | aplicadas até `20261221140000`. **Não aplicadas (no ramo local):** `20261222100000_agentes_evidencia_fila_controle`, `20261222110000_endurecer_grants`, `20261222120000_gestao_interna`, `20261222130000_entrevista_conferencia` |
| Catálogo gerado | `node scripts/gerar-catalogo.mjs --verificar` → em dia (conferido por mim) |
| GitHub | última execução de testes citada pelo comando: `0a891c7`, 228/229 na etapa executada (falha "sem nome amigável: orcamento_do_veos"). Não reexecutei |

## 1. IMPLEMENTADO (local) — AGUARDANDO TESTE e/ou publicação
| Lote | Item | Arquivos | Como verificar (quando o Fernando pedir testes) |
|---|---|---|---|
| D | Matriz de acompanhamento dos 114 tópicos + reconciliação | `scripts/gerar-matriz.mjs`, `docs/MATRIZ_ACOMPANHAMENTO.md`, `docs/RECONCILIACAO_PENDENCIAS.md` | `node scripts/gerar-matriz.mjs` e conferir os estados. Nenhum item é VALIDADO: não há evidência executada por mim |
| D | Mapa de nomes das ferramentas corrigido (`orcamento_do_veos` e +10) e teste ampliado para a união dos 9 setores + permissões por setor | `apps/web/js/data/ferramentas_ia.js`, `tests/ia/ferramentas.test.ts` | `node --test tests/ia/ferramentas.test.ts` |
| D | Publicação só depois das verificações do MESMO commit (validar → implantar → conferir versão) e testes online só após publicação bem-sucedida | `.github/workflows/publicar-site.yml`, `testes.yml`, `docs/PUBLICACAO_E_VERIFICACOES.md` | YAML validado por leitura (PyYAML). Prova real: disparar a publicação num ramo fora do `main` e esperar `implantar` pulado e `conferir` falhando |
| D | Situação do VOICE_360 | `docs/VOICE_360_SITUACAO.md` | acervo **não existe neste computador**; só as 2 políticas financeiras estão no banco |
| E | Auditorias: mapa de leituras/escritas, matriz de acesso, MFA, BIB-0104, backup, restauração isolada, minimização | `docs/SEGURANCA_*.md`, `MFA_E_RECUPERACAO.md`, `BIB-0104_OPCOES_VISIBILIDADE.md`, `AUDITORIA_BACKUP.md`, `PROCEDIMENTO_RESTAURACAO_ISOLADA.md`, `MINIMIZACAO_DE_DADOS_IA.md` | leitura; consultas só agregadas. Nenhum teste de papel/MFA/restauração foi executado |
| E | Minimização de dados antes do provedor de IA (e-mail, telefone, CPF, CNPJ, segredos; campos pessoais omitidos; nome da pessoa não vai a provedor gratuito) | `_shared/ia/minimizar.ts`, `agentes.ts`, `motor.ts`, `tests/ia/minimizar.test.ts` | `node --test tests/ia/minimizar.test.ts`. **Atenção:** ao conferir a sintaxe, carreguei esse arquivo de teste e ele pode ter rodado (saída descartada, sem efeitos no banco; não conto como validação) |
| E | Classificador de dados de teste ESTRITO (falha vira indisponibilidade, não mistura de bases) para os fluxos novos; os fluxos existentes ficam no padrão antigo (ADIADO-SEÇÃO-5) | `_shared/teste.ts` | revisão |
| E | Isolamento do agente: usa o PAPEL DO SEU SETOR (não o da direção) e só um membro de direção ATIVO; registros da Biblioteca reservados a outros setores não chegam ao agente | `agentes.ts`, `ferramentas.ts` (`registrosPermitidosAoSetor`) | simulação sintética: agente comercial não recebe custos de `orcamento_do_veos` |
| E | Privilégios: revoke das funções de gatilho/auxiliares e da visão de uso; novas tabelas sem concessão a anon/authenticated | `migrations/20261222110000_endurecer_grants.sql` | **não aplicada**; reversão no próprio arquivo |
| E | Limpeza do repositório: e-mail pessoal de teste e tamanho da senha do backup saíram dos docs; comentário errado sobre RLS corrigido; `backup/` e `docs/privado/` no .gitignore | `docs/*`, `config.js`, `.gitignore` | o histórico do Git continua guardando o texto antigo (parte do BIB-0104) |
| F | Alerta dos agentes **não é mais resolvido pela varredura de outro módulo** (bug real: a varredura de 10 min resolvia os alertas `agente_ia`) | `_shared/setores/varredura.ts` | caso "A varredura de outro módulo é executada" |
| F | Identidade, CMO sem acesso à saúde do sistema (nova leitura limitada `entregabilidade_de_email`), dado ausente classificado (`ok`/`vazio`/`sem_acesso`/`falha_consulta`/`parcial`), parecer verificável (evidência, versão da regra, fontes, campos, lacunas, risco, ação, responsável, prazo, separação cálculo × opinião × decisão humana), veredito validado no código (CRITICO exige evidência; número sem origem bloqueia e vai para revisão) | `_shared/ia/parecer.ts`, `agentes.ts`, `ferramentas.ts`, `tests/ia/parecer.test.ts` | `node --test tests/ia/parecer.test.ts` + simulação sintética de 3 diretorias |
| F | Fila: tempo reservado antes de cada diretor, **adiamento ≠ falha ≠ falha transitória** (espera progressiva), evento desconhecido registrado, alerta recuperável sem refazer o parecer, controle por setor/evento (ativo, só observação, pausado) com trilha, verificação sem IA para o CFO/orçamento quando nenhum provedor responde | `agentes.ts`, `agentes/index.ts`, `migrations/20261222100000_...sql`, `api/sistema.ts` | **depende da migração** (o código volta ao comportamento antigo se ela faltar) |
| F | Painel: gravidade do parecer × severidade do Radar, evidência, controle dos agentes | `sistema.js`, `api.js`, SW `veos-v16` | abrir Sistema → Saúde depois da publicação |
| H1 | Lista única de informações faltantes por diretoria | `docs/INFORMACOES_FALTANTES_POR_DIRETORIA.md` | leitura |
| I2 | Especificações (perfis externos, prontuário do imóvel, base técnica, mobile/campo, integrações fiscal/cobrança/assinatura/WhatsApp, independência do Zoho, fila de retomada) | `docs/especificacoes/*.md` | leitura; são DESENHOS, nada é funcionalidade |


### Acrescentado depois da delegação das decisões (21/12, tarde)
| Lote | Item | Arquivos | Como verificar |
|---|---|---|---|
| Decisões | 9 decisões registradas como DELEGADAS (IA só gratuita; MFA adiado; BIB-0104 opção A; backup RPO 24 h/RTO 8 h; VOICE_360; proteção de ramo depois da publicação; publicação depois dos testes; RT/alíquota sem regra nova; seção 5 adiada) | `docs/DECISOES.md` | leitura |
| IA | **Provedor pago ou modelo pago ignorado em qualquer função**, mesmo com chave nos segredos | `_shared/ia/motor.ts` | `provedores()` só devolve gratuitos |
| Backup | Backup **diário** (RPO 24 h), `integracoes_segredos` fora do backup | `.github/workflows/backup-semanal.yml`, `scripts/backup.mjs` | próxima execução do workflow |
| G | **Gestão interna** (módulo transversal): caixa "Minha caixa" por perfil, demandas (5 tipos, triagem→atribuição→aceite→andamento→bloqueio justificado→revisão→encerramento com evidência→reabertura), comentários com @menção, subtarefas, atas (decisão ≠ aprovação; ação vira demanda ao revisar), revisão semanal de metas (sem dado ≠ zero; atraso ≠ resultado ruim; tendência só com produção), painel de exceções e resumo diário (só leitura) | `migrations/20261222120000_gestao_interna.sql`, `api/gestao.ts`, `domain/demandas.js`, `ui/views/gestao.js`, `tests/web/demandas.test.mjs` | `node --test tests/web/demandas.test.mjs`; depois da migração, abrir Empresa → Gestão interna |
| H1 | Entrevista: origem, aceite individual e versões (resposta estimada ou recuperada só vale para os módulos depois do aceite; cada alteração guarda a versão anterior e zera o aceite) | `migrations/20261222130000_entrevista_conferencia.sql`, `api/entrevista.ts`, `ui/views/entrevista.js` | depois da migração, Ajustes → Entrevista da empresa |
| I1 | 4 dos 8 eventos internos existem como **exceção calculada** (demanda sem responsável/bloqueada/vencida, meta sem atualização ou abaixo, decisões pendentes na Biblioteca, sincronização do Zoho, provedor de IA, pareceres corrigidos); 4 não têm fonte de dados (ausência de colaborador, certificado/treinamento, backup ausente, regra substituída) e aparecem como "sem fonte" | `api/gestao.ts` (`/gestao/excecoes`) | painel Exceções |

## 2. Itens do comando NÃO executados nesta sessão (PENDENTE, escopo permitido)
- **Lote G (restante):** agenda interna por cargo/disponibilidade, cadastro de funções/competências/ausências/férias/treinamentos/certificados/avaliação/bens do CHRO, planejamento editorial e biblioteca de imagens do CMO, inventário de integrações/mudanças/incidentes do CIO, base de conhecimento do CXO, capacidade por papel do COO, plano estratégico e Conselho mensal do CEO, resumos semanal/mensal. (Feitos: caixa, demandas, atas, metas, exceções e resumo diário.)
- **Lote F3:** memória individual por setor com validade/versão, demanda principal intersetorial com subtarefas, nível de autonomia por ato (só o nível leitura/parecer existe), indicadores completos (falsos alertas, tempo até resolução).
- **Lote H1 (restante):** consulta prévia à Biblioteca, ao formulário do CFO e ao espelho do Zoho para oferecer a resposta com origem e data; divergência entre fontes. (Feitos: tela de responder, origem, aceite individual e versões.)
- **Lote H2:** leitura do conteúdo de cada registro da Biblioteca (agrupamento por decisão sucessora). Só foi feito o mapa de contagens.
- **Lote I1 (restante):** transformar as exceções em eventos com produtor, versão, destinatário e encerramento, em modo de observação (hoje são consultas calculadas), e os 4 eventos sem fonte de dados.
- **Lote E:** MFA preparado só como documento (ativar depende de BIB-0046); isolamento TESTE/real aplicado só nos fluxos novos; relatório de inconsistências e simulação de reconciliação não feitos; ensaio de restauração em projeto isolado não feito.
- **Lote J:** matriz de validação executável (casos prontos nos arquivos de teste novos; nada executado).

## 3. Decisões e cadastros da VOICE (Fernando)
1. **Seção 5:** reabrir ou não (só ele; as decisões delegadas NÃO incluem isso). Hoje 38 tópicos estão ADIADO-SEÇÃO-5.
2. **BIB-0046:** só ativar MFA com segundo fator ou segunda pessoa na direção e recuperação validada em projeto isolado.
3. **BIB-0104:** manter público com saneamento ou migrar (impacto no GitHub Pages em `docs/BIB-0104_OPCOES_VISIBILIDADE.md`).
4. **Backup:** RTO, RPO, retenção e segunda cópia independente; manter ou excluir `integracoes_segredos` do backup.
5. **Provedores de IA:** manter gratuitos só para dados não sensíveis ou liberar um pago para dados financeiros; teto vigente e revisão em ~21/01/2027 mantidos.
6. **VOICE_360:** onde está o acervo original ou o backup dele (destrava CFO-11 e CIO-11).
7. **Proteção de ramo no GitHub** exigindo as verificações antes do merge.
8. **Autorizar a publicação** deste ramo (migrações `20261222100000` e `20261222110000` + funções) e pedir a rodada de testes.
9. Grupos de decisão da Biblioteca (CEO-03 a CEO-07), papel do arquiteto (CEO-09), RT com o advogado (BIB-0105), alíquotas com o contador (BIB-0094).
10. Responder a entrevista (66 perguntas) e os campos novos de `INFORMACOES_FALTANTES_POR_DIRETORIA.md`.

## 4. Bloqueios técnicos
- **Publicação:** o `main` dispara testes e publicação; por isso nada foi enviado. Alternativa: aprovar o envio do ramo após rodar as suítes locais.
- **Migrações pendentes:** o código dos agentes tem retorno ao comportamento antigo se faltarem as colunas, mas o ganho (adiamento sem consumir tentativa, alerta recuperável, controle) só vem com a migração.
- **Acesso às funções agendadas** (`agentes`, `ia-fila`, `zoho-sync`, `saude`) por quem tem a chave anon pública (gasto de cota): exige segredo próprio no cabeçalho; não implementado porque muda o agendador (pg_cron) em produção.
- **Os testes online escrevem na base de produção** (achado da auditoria): o desenho dos workflows reduz, mas não elimina; exige ambiente de homologação separado.

## 5. ADIADO-SEÇÃO-5 e dependências reservadas
Ver `docs/especificacoes/fila_de_retomada_secao5.md` (24 eventos reservados e 5 riscos). O adiamento não valida esses fluxos para uso real.

## Atualização de 21/12/2026 (tarde): empresa começa zerada, tour guiado e cadastros

- Dados históricos arquivados no schema `arquivo_pre_zero_20261221` (restauráveis) e as tabelas operacionais zeradas. **Ficam só produtos e orçamentos do Zoho** (`books/items`, `books/estimates`); o espelho do Zoho foi reduzido a esses dois módulos.
- **Tour guiado** (`#/tour`, Hoje → Tour guiado): 84 passos com andamento "feitos/total"; perguntas gravam na Entrevista, ações são percebidas pelo sistema, "+ adicionar" é opcional. A direção cai nele no primeiro acesso até concluir ou dispensar por um dia.
- **Cadastros internos** (`#/cadastros`, 20 tipos: equipe, treinamentos, equipamentos, reuniões, etc.), começam vazios.
- **Projetos e registros reais**: fim da trava TESTE para quem usa de verdade (robôs de teste seguem separados). Projeto com código opcional (PRJ-001...). Telas financeiras vazias mostram "+ Adicionar".
- **Painel de Pendências** só guarda construção de software; o que dependia de dado/decisão do Fernando virou passo do tour.
- Pendente de construção (Claude): CFO-13, CSO-05/06/08/17, CMO-04/06, COO-04/07, CIO-05/06/08/12, CXO-05/06, SEC-05.

## Atualização de 22/12/2026: estrutura do projeto
- **Feitos e publicados** (commits f94bf21 e 4b97ff2): CSO-05 funil próprio com agenda e lembrete; CSO-06 ficha única do cliente; CFO-13/CXO-05 receita recorrente prevista; CMO-06/CXO-06 indicadores; COO-04 catálogo único (ferramenta pronta, mesclagem ainda não executada nos dados reais); CIO-05 independência do Zoho; CIO-06 MCP ampliado; SEC-05 histórico com o que mudou. Migrações `20261222180000`, `20261222190000`, `20261222200000` aplicadas.
- **CIO-08 (Web Push)**: envio pelo servidor, service worker e renovação da inscrição prontos; falta o teste num navegador real (o Fernando precisa permitir avisos em Minha conta → Ligar avisos e usar "Enviar aviso de teste").
- **Voz da IA (Gemini TTS)**: aprovada por ele e no ar desde 26/12/2026 (ver `docs/ESTADO_ATUAL.md`).
- Fora do escopo de construção (conteúdo/operação): CSO-08, COO-07, CIO-12, CSO-17, CMO-04.
