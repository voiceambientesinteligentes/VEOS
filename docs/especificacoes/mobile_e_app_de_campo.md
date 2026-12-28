---
type: Especificação
title: "Celular e aplicativo de campo"
description: "Navegação no celular e plano do aplicativo de campo."
tags: [celular, campo]
---

# Especificação: navegação móvel e aplicação de campo

Data: 21/12/2026. Natureza: DESENHO. Nada foi implementado nesta especificação. O fluxo de campo é ADIADO-SEÇÃO-5.

## 1. Finalidade

(a) Melhorar o uso do VEOS no celular nas áreas internas permitidas. (b) Planejar, só no papel, uma futura aplicação de campo com trabalho offline, sem implementar fluxo de campo.

## 2. Situação atual observada (leitura)

- IMPLEMENTADO: PWA com `apps/web/manifest.webmanifest` (modo standalone, `start_url` na Órbita, atalhos para Radar, Pedidos e Caixa de saída) e `apps/web/sw.js` (cache `veos-v15`, rede primeiro, cache como reserva só para arquivos do próprio site; dados da API do Supabase nunca são guardados no cache). Web Push tratado no mesmo service worker.
- IMPLEMENTADO: `<meta viewport>` em `apps/web/index.html`; folhas de estilo com pontos de quebra (por exemplo 960, 720, 600 e 560 px em `tema.css`, `g4.css`, `setores.css`, `orbita.css`, `operacao.css`).
- IMPLEMENTADO: navegação por 9 áreas com visibilidade por perfil em `apps/web/js/data/navegacao.js`.
- NÃO VERIFICADO nesta especificação: qualidade real da experiência no celular (não abri o site em aparelho nem rodei `test:telas`). AGUARDANDO TESTE.
- Registro anterior de pendência na documentação: Web Push sem nenhuma inscrição real (pelo ponto de partida do comando).

## 3. Parte A: melhoria da navegação móvel (escopo permitido)

Aplicável apenas às áreas internas permitidas (Hoje, Órbita, IA VEOS, Empresa, Sistema, Secretaria, Pessoas, Tecnologia, Biblioteca), sem alterar telas da seção 5 (Vender, Operação, Financeiro operacional).

Requisitos propostos:

1. Barra de navegação inferior no celular com as áreas mais usadas (Hoje, Órbita, IA, Empresa) e menu "mais"; o menu lateral permanece no computador.
2. Alvos de toque de pelo menos 44 px, espaçamento seguro para polegar, sem exigir hover.
3. Tabelas largas com rolagem horizontal contida ou visão em cartões, sem quebrar o layout.
4. Abas por área rolando horizontalmente com indicação de continuidade.
5. Formulários com teclado apropriado (numérico, e-mail, data) e rótulos visíveis.
6. Estados de carregamento, vazio e erro legíveis; mensagem clara quando offline.
7. Respeitar `prefers-reduced-motion` e o tema escuro vigente; preservar a Órbita e a navegação.
8. Contraste e tamanho de fonte mínimos; zoom do navegador não bloqueado.
9. Teste visual em larguras 360, 390, 768 e 1024 px, nos navegadores principais; prova por captura sem dado pessoal. Preparar o roteiro; executar quando Fernando pedir.
10. Nenhuma tela da seção 5 é reorganizada por este item.

Critério de aceite: cada tela interna permitida abre, rola e executa sua ação principal no celular sem rolagem horizontal da página inteira e sem elemento cortado, a ser comprovado em AGUARDANDO TESTE.

## 4. Parte B: aplicação de campo (somente desenho, ADIADO-SEÇÃO-5)

Quando a seção 5 for reaberta, a aplicação de campo atenderia técnicos em obra. Decisão de plataforma (PWA ampliada, app híbrido ou nativo) é DECISÃO DA VOICE; o desenho abaixo é independente dela.

### 4.1 Offline e sincronização

- Princípio: modo offline só para um conjunto mínimo e explícito de dados baixados antes (agenda do dia, lista de tarefas da visita, checklists), nunca a base inteira.
- Fila local de ações com identificador único por ação (chave de idempotência, como já usada em `registrar_orcamento` pela coluna `chave_idempotencia` de `eventos`), reenviada ao voltar a rede sem duplicar.
- Sincronização por registro com versão; servidor é a fonte de verdade.
- Indicador visível: pendente, enviado, conflito, falhou.
- Anexos (fotos) em fila separada, comprimidos, com limite de tamanho e retomada.

### 4.2 Conflitos

- Detecção por versão ou data de modificação; nunca sobrescrever silenciosamente (mesmo princípio de `modificadoEm` já usado em `zoho_escrita.ts`).
- Estratégia por tipo: campos independentes mesclam; campo editado nos dois lados vira conflito para decisão humana; registro excluído de um lado e editado do outro vira conflito.
- Preservar as duas versões e a trilha até a decisão.

### 4.3 Privacidade local

- Dados offline criptografados no aparelho; chave ligada ao bloqueio do aparelho; nenhum segredo guardado no código.
- Minimização: o aparelho recebe só o que o técnico precisa; sem custos, margens, RT nem dados bancários.
- Sem dado pessoal em logs, capturas de tela de notificações ou cache do navegador.
- Prazo máximo de validade do cache offline; expurgo após sincronizar e após expirar.
- Bloqueio por tempo de inatividade e PIN/biometria do aparelho; sessão curta.

### 4.4 Perda ou roubo de dispositivo

- Cadastro de dispositivos autorizados; revogação remota pela direção ou CIO.
- Após a revogação, a próxima sincronização é recusada e o cache local é apagado quando o aparelho voltar à rede; dados já criptografados tornam o roubo menos grave, mas não nulo.
- Procedimento: o técnico avisa o responsável, que revoga, registra o incidente e avalia obrigação de comunicação (playbooks de incidente de dados pessoais já existem em `setores/conhecimento/tecnologia.json`).
- Ações offline ainda não sincronizadas do aparelho perdido são tratadas como não confiáveis até conferência.

### 4.5 Outros requisitos

- Perfil de campo com permissões mínimas, separado de `membros` internos de gestão (ver `perfis_externos.md` para equipe de terceiros).
- Geolocalização e fotos só com consentimento e finalidade registrada.
- Trilha de ações por dispositivo.
- Janela de suporte a versões antigas do app e atualização forçada quando houver falha de segurança.

## 5. Escopo isolado agora x ADIADO-SEÇÃO-5

Isolável agora: Parte A (somente áreas internas permitidas, quando Fernando autorizar a implementação) e este desenho da Parte B.

ADIADO-SEÇÃO-5: qualquer tela de campo, checklist de obra, apontamento de horas, uso de materiais, aceite, fotos de obra, agenda de técnico despachada, aplicativo de campo, sincronização offline de pedidos/obras/estoque.

## 6. Riscos

- Perda de dados por conflito mal tratado.
- Vazamento por aparelho perdido.
- Duplicação de ações ao reenviar.
- Cache antigo exibindo informação desatualizada como atual.
- Aumento de superfície de ataque com novos tipos de cliente.
- Custo de manter app nativo para equipe pequena.
- Mudanças de CSS globais quebrarem telas da seção 5 sem querer (risco para a Parte A; limitar o CSS às áreas permitidas).

## 7. Critérios para retomada da Parte B

1. Fernando reabre a seção 5 e prioriza campo.
2. Decisão de plataforma e de orçamento.
3. Modelo de dispositivo autorizado e revogação aprovado.
4. Conjunto mínimo de dados offline aprovado.
5. Casos de teste sintéticos (conflito, perda de dispositivo, reenvio duplicado, aparelho sem rede por dias) preparados; execução só a pedido.
6. Revisão jurídica sobre geolocalização e fotos.

## 8. Dados envolvidos (LGPD)

Localização, fotos de interiores, nomes de clientes e de moradores, endereços, horários, identificador do aparelho. Dados de dispositivo e de técnicos (empregados/terceiros) também são pessoais.

## 9. O que depende do Fernando

- Autorizar a Parte A e a ordem das telas.
- Decidir plataforma e verba para a Parte B.
- Quais técnicos terão aparelho (próprio ou da empresa) e política de uso (BYOD).
- Política de perda de dispositivo e responsável pela revogação.
- Reabrir a seção 5.
