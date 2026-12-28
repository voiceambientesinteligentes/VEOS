---
type: Referência
title: "Situação do VOICE_360 original"
description: "O que restou do projeto VOICE_360 e onde está (21/12/2026)."
tags: [voice360]
---

# VOICE_360 original: situação (21/12/2026)

Levantamento somente de leitura/listagem, nesta máquina (usuário `ferna`). Nada foi restaurado, movido, regravado nem lido
em conteúdo. Contagens do banco: só agregados (SELECT).

## Onde o VOICE_360 deveria estar

Caminhos citados em `docs/MAPA_DE_PASTAS.md`, `docs/MIGRACAO_VSCODE.md` e `scripts/carregar-politicas.mjs`:

| Caminho citado | Existe aqui? |
|---|---|
| `C:\Users\voice\VOICE_360` (raiz, 614 MB), incluindo `04 - PADROES`, `99 - SISTEMA\SHADOW`, `VOICE360-V2*` | **Não** (o diretório `C:\Users\voice` não existe) |
| `C:\Users\voice\VOICE_360_BACKUPS\...` e `VOICE360-BACKUP-20260929-*`, `VOICE_360.zip` | **Não** |
| `C:\Users\voice\VOICE_SITE` | **Não** |
| `..\04 - PADROES` (relativo ao repositório, usado por `carregar-politicas.mjs`) | **Não** (o repositório está em `C:\Users\ferna\VEOS`; a pasta acima dele é `C:\Users\ferna`) |

Também procurei (listagem de nomes, até 4 níveis em `C:\Users\ferna` e a raiz de C:) por pastas ou arquivos com
`VOICE_360`, `VOICE360` e `04 - PADROES`, em Desktop, Documents, Downloads, OneDrive e `C:\Temp`. Só apareceram arquivos
sem relação (por exemplo `voice-signature-card*.zip` em Downloads) e `apps/portal/CONSOLIDACAO-VOICE360-RASCUNHO.md` dentro
do próprio repositório. Não há outra unidade com esse nome (só `C:`).

**Conclusão: o VOICE_360 original NÃO está disponível neste computador.** O repositório foi clonado em `C:\Users\ferna\VEOS`
(troca de máquina registrada em `docs/CONTINUIDADE.md`); o acervo (fora do Git por decisão de 30/09) não veio junto, ou
está em outro computador/backup que não foi localizado. **A localização do acervo e dos backups depende do Fernando** (não confirmado).

## Relação com a Biblioteca (contagens agregadas de 21/12, projeto Supabase vinculado)

- `biblioteca_registros`: 2 políticas vigentes; 20 decisões vigentes (+1 substituída); 14 propostas em consulta, 4 rascunhos,
  1 aprovada; 23 referências ativas; 2 ideias abertas; incidentes: 1 aberto, 2 corrigidos, 2 verificados; aprendizados: 4
  hipóteses, 1 em verificação, 2 validados.
- `biblioteca_fontes`: 109 fontes, das quais 39 internas (todas "fato verificado"); 2 mencionam VOICE_360/PADROES no
  título, versão/período ou data (contagem por texto; não li o conteúdo).
- `documentos_canonicos`: 2 linhas, ambas com origem `04 - PADROES/...` (POL-FIN-V1 e POL-FIN-V1-1, BIB-0011 e BIB-0012).
  O **texto integral dessas duas políticas está no banco**, então o motor continua funcionando sem o acervo.
- Não consegui conferir hash nem frontmatter dos arquivos originais (ausentes). O `carregar-politicas.mjs` **não pode ser
  reexecutado** aqui (ele lê `..\04 - PADROES`); isso não é problema enquanto as linhas do banco não precisarem de nova versão.

## O que ficou sem correspondência (com o acervo ausente)

| Fonte/decisão do VOICE_360 | Correspondência na Biblioteca/VEOS | Situação |
|---|---|---|
| Política de Saúde Financeira V1 e V1.1 (ativas) | BIB-0011, BIB-0012 e `documentos_canonicos` | Coberta pelo banco; originais não conferíveis |
| Política V2 (rascunho/não verificada) | nenhuma | Sem correspondência (intencional: rascunho não é canônico) |
| Padrões em rascunho de `04 - PADROES` (CFO-11: estrutura de recebimento por fase, posição de caixa, classificação de custos, indicadores corporativos, provisão de risco) | nenhuma | Sem correspondência; depende de decisão de promover ou descartar |
| Evidências do pipeline V2 (PreWriter 1.5 `run-20260930-091224`, auditoria do item 30, `VOICE360-V2-SEALED*`, `99 - SISTEMA\SHADOW`) | só descritas em `docs/ESTADO_ATUAL.md` (tabela final) | Não localizadas; **congeladas, não regravar**; CIO-11 segue BLOQUEADO |
| `VOICE360-V2-PLANNING/08-V2-PIPELINE-SPEC.md` | citada em docs | Não localizada |
| Memórias derivadas, hook de busca (`99 - SISTEMA/SCRIPTS`), acervo `00 - HOME` a `09 - IDEIAS` | não importado (decisão de 30/09: acervo fica fora do Git) | Sem correspondência na Biblioteca |
| Portal original `VOICE360-V2/scratch/VEOS-LOCAL/portal` | cópia em `apps/portal` | Cópia no repositório; origem não localizada |

Não consegui determinar, sem o acervo, quais das 20 decisões vigentes nasceram de notas do VOICE_360: o registro não
guarda essa ligação de forma estruturada (apenas as 2 fontes acima mencionam o acervo). Para uma lista decisão a decisão
é preciso ou o acervo, ou ler o conteúdo das fontes internas (não feito, por ser conteúdo privado da Biblioteca).

## Próximos passos (a confirmar com Fernando)

1. Informar onde está o `VOICE_360` (outro PC, `VOICE_360.zip`, `VOICE_360_BACKUPS`, nuvem).
2. Se for restaurado, fazê-lo **em pasta nova e somente leitura**, conferir os hashes registrados (V1.1 cita
   `4888E7BA…9D68` para a V1) antes de tocar em qualquer evidência congelada.
3. Até lá: não executar `carregar-politicas.mjs`, e tratar CFO-11 e CIO-11 como BLOQUEADOS.
