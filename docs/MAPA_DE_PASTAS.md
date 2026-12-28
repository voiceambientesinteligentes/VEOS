---
type: Referência
title: "Mapa de pastas do computador antigo"
description: "Onde ficava cada coisa no disco em 30/09/2026, no computador anterior."
tags: [pastas]
---

# Mapa de pastas — C:\Users\voice

Levantado em 30/09/2026. **Congelada** = não mover nem editar (o caminho ou o conteúdo participa
de hash, baseline ou evidência).

## C:\Users\voice\VOICE_360 (raiz do ecossistema, 614 MB)

| Pasta | Função | Estado |
|---|---|---|
| `VEOS/` | **produto**: repositório Git (portal, vigia, docs) | ativo |
| `CLAUDE.md`, `VOICE_ECOSYSTEM.code-workspace` | entrada no VS Code | ativo |
| `00 - HOME` … `09 - IDEIAS` | acervo por tipo de memória (9 categorias canônicas) | ativo; **não renomear** |
| `04 - PADROES` | políticas (ex.: Saúde Financeira V1/V1.1 ativas; V2 em rascunho) | **canônico**: só muda com decisão |
| `90 - INBOX IA` | entrada de capturas | ativo |
| `98 - ARQUIVO` | arquivo (inclui `BACKUP - OBSIDIAN ANTIGO`) | preservar |
| `99 - SISTEMA/SCRIPTS` | busca, hook, avaliadores (PowerShell) | ativo; usado pelo hook do Claude Code |
| `99 - SISTEMA/SHADOW` | filas, replays, evidências (6,7 mil arquivos, 214 MB) | **congelada** |
| `VOICE360-V2/` | pipeline V2 (C#), contratos, relatórios, `scratch/` | código + evidências |
| `VOICE360-V2/scratch/VEOS-LOCAL/portal` | portal **original** | histórico; a versão ativa está em `VEOS/apps/portal` |
| `VOICE360-V2/scratch/VEOS-PILOTO` | 2 execuções piloto de 27/09 | histórico |
| `VOICE360-V2/scratch/prewriter-blockers-20260930` | PreWriter 1.5, build `run-20260930-091224` | **congelada** (evidência) |
| `VOICE360-V2/scratch/native-cfo-20260929-01/whole-source-type-clarified-20260930` | auditoria do item 30 | **congelada** (evidência) |
| `VOICE360-V2/scratch/references/knowledge-work-plugins` | clone Git de skills de referência | referência externa |
| `VOICE360-V2-PLANNING` | especificações (ex.: `08-V2-PIPELINE-SPEC.md`) | referência |
| `VOICE360-V2-SEALED`, `-SEALED-STAGING`, `-SEALED-TEST`, `-SEALED-TEST-STAGING` | versões seladas e staging | **congeladas** |
| `.obsidian` | configuração do Obsidian (sem plugins da comunidade) | a arquivar (ver MIGRACAO_VSCODE) |
| `.claude/settings.local.json` | permissões locais do Claude Code | preservar |

## Fora da raiz

| Caminho | Função |
|---|---|
| `C:\Users\voice\VOICE_SITE` | site da VOICE: Git `voiceambientesinteligentes-site`, hospedado na Netlify |
| `C:\Users\voice\VOICE_360_BACKUPS` | backups (inclui `transicao-vscode-20260930-*` desta migração) |
| `C:\Users\voice\VOICE360-BACKUP-20260929-*`, `VOICE_360.zip` | backups anteriores: **não remover** |
| `C:\Users\voice\VOICE_TESTE_EXTERNO` | vazia |
| `C:\Users\voice\.claude\settings.json` | hooks globais do Claude Code (busca VOICE_360) |
