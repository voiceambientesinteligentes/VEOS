---
type: Referência
title: "Publicação e verificações do GitHub"
description: "Como o site é publicado e como rodar os testes, que desde 29/12/2026 só rodam a pedido."
tags: [github, ci, publicacao]
---

# Publicação e verificações do GitHub

## Como é desde 29/12/2026: teste só a pedido

Decisão do Fernando. Substitui o desenho de 21/12/2026, guardado abaixo como histórico.

- `publicar-site.yml`: confere que o código abre, que o catálogo está em dia e que o site monta (segundos); publica; confirma a versão no ar.
- `publicar-funcoes.yml`: confere o catálogo e publica.
- `testes.yml`: só roda a pedido, em Actions → testes → Run workflow, ou `gh workflow run testes.yml`.
- **O que se perde**: um erro de regra ou de tela não é mais barrado antes de ir ao ar.
- **Para voltar**: `git revert` do commit de 29/12/2026 que mudou estes três arquivos.

## Desenho de 21/12/2026 (histórico, não vale mais)

Estado: **alteração local, não commitada, nenhum workflow foi executado**. Nada abaixo foi provado no GitHub:
a validação feita foi só a sintaxe YAML (carregada com PyYAML) e a leitura do desenho. Estado das verificações
no GitHub: AGUARDANDO TESTE (primeira execução real depois do commit).

## O problema antes

- `publicar-site.yml` publicava em todo push na main que tocasse `apps/**`, sem esperar nenhuma verificação. As
  suítes (`testes.yml`, job `local`) rodavam em paralelo e não impediam a publicação.
- Só rodava `gerar-catalogo.mjs --verificar` (e depois do build, antes do upload).
- Os testes online (`testes.yml`, job `online`) disparam por `workflow_run` quando a publicação "completa com
  sucesso", mas: (a) fazem checkout do HEAD atual da main, não do commit publicado; (b) uma publicação com jobs
  pulados também termina "success"; (c) não conferiam se o site no ar era o commit testado.

## O desenho novo (três etapas, mesmo commit)

```
push em main (apps/**, build-web, este workflow)
  publicar-site
    1. validar   (offline, sem segredos): gerar-catalogo --verificar, npm test, testar-telas
    2. implantar (needs: validar; exige ramo main e outputs.sha == github.sha): build, dist/versao.txt, Pages
    3. conferir  (always; needs validar+implantar): reprova se validar/implantar != success;
                 depois lê https://voiceambientesinteligentes.github.io/VEOS/versao.txt e compara com o SHA
  testes (workflow_run de publicar-site, só se conclusion == success e head_branch == main)
    online: checkout em workflow_run.head_sha, confere versao.txt == esse SHA, só então roda a API e o navegador
```

Sem dependência circular: as verificações **anteriores** são todas offline (não precisam do site). Os testes
**online** só existem depois da implantação e não bloqueiam a publicação da própria versão; eles reprovam a
verificação posterior daquela versão.

### O que conta como prova

| Situação | Conta? | Por quê |
|---|---|---|
| `validar` = success no mesmo SHA | sim | `checkout` com `ref: github.sha`; `implantar` compara `outputs.sha` com `github.sha` |
| `validar` cancelada, pulada ou falha | não | `implantar` não roda; `conferir` reprova a execução |
| `implantar` pulada (ex.: disparo manual fora da main) | não | `conferir` reprova a execução, então `workflow_run` não vê "success" |
| Execução de outro commit | não | os jobs usam `github.sha`; `versao.txt` e o online conferem o SHA |
| Site no ar com versão diferente | não | `conferir` e o job online comparam `versao.txt` com o SHA esperado |

Observações: a validação de `publicar-site` **duplica** os passos do job `local` de `testes.yml` (mesmos comandos). Uma
publicação demora o tempo da suíte local a mais. Se `testes.yml` mudar os comandos locais, mude os dois.

## O que mudou nos arquivos

- `.github/workflows/publicar-site.yml`: um job virou três (`validar`, `implantar`, `conferir`); permissões de Pages
  e `id-token` só no `implantar`; `dist/versao.txt` gerado no workflow (não altera `build-web.mjs`).
- `.github/workflows/testes.yml` (job `online`): `if` exige `head_branch == main`; `checkout` em `head_sha`; novo
  passo "Conferir que o site no ar é a versão deste commit". O job `local` não mudou.
- Não mudaram: `backup-semanal.yml` e `manter-ativo.yml` (não publicam nada).

## Limites conhecidos (não resolvidos aqui)

1. O filtro `paths` continua: mudança só em `tests/**`, `setores/**` ou `supabase/**` não republica o site. As suítes
   locais continuam rodando no push (job `local`), mas sem efeito de bloqueio em publicação que não ocorre.
2. Rodar `npm test` exige o Chrome do runner para as telas; já era assim em `testes.yml`.
3. Dois pushes seguidos: `cancel-in-progress: true` cancela a anterior; cancelada não conta como prova (intencional).
4. Se `versao.txt` ficar em cache da CDN, o `conferir` tenta 6 vezes (a cada 20 s) com parâmetro anti-cache.
5. Proteção de ramo (exigir o job `local`/`validar` antes do merge) é configuração do repositório no GitHub, a ser
   feita por Fernando; este desenho não a substitui. Decisão: Fernando.

## Como reverter

`git revert` do commit que contém este desenho restaura `publicar-site.yml` (publicação direta) e o job `online`
anterior. Reversão parcial: tirar `needs: validar` e a condição `if` do `implantar` volta a publicar sem prova, mas
mantém a conferência da versão.

## Como verificar (sem executar agora)

1. Depois do commit e do push, abrir Actions > publicar-site: devem aparecer três jobs na ordem validar, implantar,
   conferir, todos no mesmo SHA do commit.
2. Prova negativa recomendada, em ramo de teste (não na main): disparar `publicar-site` manualmente nesse ramo; o
   resultado esperado é `validar` success, `implantar` skipped, `conferir` **failure** (execução não vira "success").
3. Em `testes`, a execução disparada por workflow_run deve mostrar o SHA da publicação em "Testar exatamente o
   commit" (checkout) e passar o passo "Conferir que o site no ar é a versão deste commit".
4. `https://voiceambientesinteligentes.github.io/VEOS/versao.txt` deve devolver o SHA do último commit publicado.
5. Para a prova de que falha na validação impede a publicação: usar um ramo de teste com uma verificação quebrada
   de propósito (não aplicar na main). Não executado.

Resultados anteriores do GitHub (por exemplo a execução 50820617159: 228 de 229 testes aprovados, falha "sem nome
amigável: orcamento_do_veos") **não** são resultados desta mudança e não provam as suítes que não chegaram a rodar.

## Folga do banco antes dos testes online (28/12/2026)

Os testes online gravam no banco de verdade. Em 28/12/2026 duas baterias seguidas ajudaram a derrubá-lo por 23 minutos. O
job `online` agora mede a folga antes de começar (`scripts/banco-com-folga.mjs`: oito leituras de uma linha; o tempo do
meio tem de ficar abaixo de 0,7 s). Sem folga, espera e mede de novo por até 5 minutos; se não melhorar, deixa um aviso na
execução e **não roda**. Execução verde com esse aviso não é prova da versão: rode de novo por Actions → testes → Run workflow.
