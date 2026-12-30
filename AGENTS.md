# VEOS: instruções para as IAs

Sistema de gestão da VOICE. Responda sempre em português do Brasil. O repositório é público: nunca grave senha, chave, token nem dado de cliente.

## Documentos: leia o índice primeiro

1. Leia só [docs/index.md](docs/index.md). Cada documento tem uma linha com o assunto.
2. Abra apenas o que serve ao pedido. Em arquivo grande, busque o trecho em vez de ler tudo.
3. Para saber o que mudou: a primeira seção de `docs/ESTADO_ATUAL.md`. Períodos anteriores estão em `docs/historico/`.
4. Antes de mexer em tela, leia `docs/DESENHO.md`. Antes de criar função para a IA, `docs/FUNCOES_DA_IA.md`.

## Testes: só quando o Fernando pedir

Decisão dele, vale para toda conversa e toda IA. Mudou, publicou, conferiu no ar, acabou.

- Não rode `npm test`, `testar-telas`, testes do banco, online nem no navegador por conta própria. Não agende nem ligue teste automático no GitHub.
- Pode: `node --check` no arquivo mexido, `gerar-catalogo`, montar o site e uma olhada rápida na tela que mudou.
- Diga em uma linha o que ficou sem testar. Quando ele pedir "testa", rode tudo desde o último teste: `gh workflow run testes.yml`.

## Ao escrever documentos

- Novidade entra no topo de `docs/ESTADO_ATUAL.md`, logo abaixo do título, em uma seção `## data — assunto`.
- Quando esse arquivo passar de uns 40 KB, mova as seções mais antigas, sem alterar o texto, para `docs/historico/estado-AAAA-MM.md` e ponha o link em "Mais antigo".
- Documento novo começa com o cabeçalho: `type`, `title`, `description` (uma frase dizendo quando usar) e `tags`.
- Depois de criar, mover ou mudar a descrição, rode `node scripts/gerar-indice-docs.mjs`. Não edite `index.md` à mão.
- `MANUAL_DO_DONO.md` e `MATRIZ_ACOMPANHAMENTO.md` são gerados por programa (`scripts/gerar-manual-dono.mjs` e `scripts/gerar-matriz.mjs`).
