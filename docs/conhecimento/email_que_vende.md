---
type: Conhecimento da VOICE
title: "E-mail e proposta que vendem"
description: "Como a VOICE escreve e desenha e-mail e proposta para arquiteto e cliente. Ler antes de criar ou mudar um modelo."
tags: [email, proposta, design, marketing]
---

# E-mail e proposta que vendem (29/12/2026)

Estudo pedido pelo Fernando: o post da Wellcopy no Instagram (seis e-mails lado a lado), Neil Patel, referências do Pinterest e de fora do Brasil e as bibliotecas de animação.
As páginas do Neil Patel recusam leitura automática: o que está aqui veio dos resumos da busca, não do texto completo.

## Os quatro estilos

**Maquete** é o da campanha "O calunga azul" (29/12/2026) e vem marcado em todos os modelos para arquiteto: bonecos de maquete em pé na própria
folha do e-mail, letra grande e um convite só. Calunga é o bonequinho que dá a escala na maquete; o único azul é o técnico da VOICE. O convite:
um técnico vai ao escritório por duas horas, de graça, tira as dúvidas da equipe e analisa um projeto (Balneário Camboriú).

O fundo das fotos é igual ao do e-mail (`#e9e7e3`): por isso não há moldura. Imagens: `apps/web/email/maquete-*.jpg` e `maquete-pinca.gif`. O
programa que fotografa as maquetes fica só no computador do Fernando, em `campanha-arquitetos/_producao-calunga-azul/`.

Os outros três, para quando a pessoa quiser trocar:

O primeiro desenho (planta 3D em fundo escuro, vários cartões) não agradou ao Fernando. Em 29/12/2026 ele viu três mockups feitos a partir de
referências do Pinterest e de fora do Brasil e mandou publicar os três:

| Estilo | Como é | Quando usar |
|---|---|---|
| Revista | Foto grande de ambiente, papel marfim, título com serifa, muito respiro | Estética, investimento, cliente que pediu. É também o do e-mail da proposta |
| Prancha | Folha de projeto: planta em linha, eletrodutos azuis que se desenham, carimbo no fim | Infraestrutura, obra, caderno técnico |
| Noite | Uma foto só, que passa do dia para a noite, e o texto mais curto | Integração e conforto |

Cada modelo abre em Maquete; em Modelos de e-mail a pessoa troca. Quando o VEOS envia um desses modelos, reconhece o
assunto (`modeloDoAssunto()`) e usa o desenho do modelo. Resposta, cobrança e aviso saem como carta: o papel marfim, sem foto.

O que as boas referências têm em comum: uma imagem forte, poucas palavras, uma cor de destaque, nada de caixa dentro de caixa.

## O e-mail

1. **Um objetivo por e-mail.** Uma dúvida do arquiteto, um convite, um botão.
2. **Assunto curto, com o nome e uma pergunta**, abaixo de 50 letras: "Marina, isso já está na planta?". Não repetir a mesma fórmula com a mesma pessoa.
3. **Antes de rolar a tela**: logo pequeno, uma imagem e o título em duas linhas (a segunda na cor de destaque).
4. **Texto como se fala**, frases curtas. Um detalhe real do projeto da pessoa vale mais que elogio.
5. **Até quatro itens**, com título de poucas palavras e uma frase cada.
6. **Nada inventado**: preço, prazo, número, depoimento e comissão ficam fora. O rodapé diz "Imagens conceituais".

Onde mexer: textos em `apps/web/js/domain/modelos_arquitetos.js`, desenho em `apps/web/js/domain/email_visual.js`. Depois, `node scripts/gerar-catalogo.mjs`.

## Animação em e-mail

- Só GIF anda. Animação de CSS e desenho SVG não funcionam em e-mail.
- O Outlook clássico do Windows mostra só o primeiro quadro: ele precisa valer sozinho (a sala já acesa, os eletrodutos já prontos).
- GIF perto de 1 MB, texto sempre fora da imagem, HTML abaixo de 100 KB (o Gmail corta o que passa de 102 KB).

## As fotos da VOICE

Sala, jantar e suíte inventados, sem dado de cliente, com a luz calculada (`scripts/ambiente/`). Cada grupo de luz é gravado em separado: a
mesma foto vira dia, noite acesa, luz baixa ou tudo apagado sem calcular de novo.

| Onde | O que é |
|---|---|
| E-mail | `apps/web/email/`: `<ambiente>-dia.jpg`, `<ambiente>-anoitece.gif`, detalhes (`comando`, `canto`, `globos`, `cabeceira`) e `prancha-*.gif` |
| Página pública `/planta/` | A pessoa escolhe a frase ou toca no comando da parede e a luz muda (`js/ui/casa_responde.js`) |
| Capa da proposta | `sala-dia.jpg`, com o link da página |

Para refazer uma foto (usa a placa de vídeo):

1. `AMBIENTE=sala node scripts/ambiente/tracar.mjs <pasta> aberta 1 120` grava as camadas de luz. Ambientes: `sala`, `jantar`, `suite`. Câmeras em `cena.mjs`.
2. `python scripts/ambiente/revelar.py <pasta> <saida.png> sol=.6 ceu=1.05 --exp=.62` revela a cena de dia; trocar os pesos dá as outras.
3. `python scripts/ambiente/montar.py foto|anoitece|pranchas ...` corta e grava no tamanho do e-mail. A planta em linha vem de `prancha.mjs`.

Imagens antigas em `apps/web/email/` (`casa-*.gif`, `foto-*.jpg`, `voice-cabecalho.png`) ficam: e-mail já enviado ainda aponta para elas.
Quando houver foto de obra real com autorização do cliente e do arquiteto, ela vale mais que qualquer imagem conceitual.

## A proposta

Ordem: capa com a foto; o que inclui, por sistema; escopo e investimento; como a obra anda; condições e garantia; o que não está
incluído; próximos passos; aceite. Os textos prontos podem ser mudados antes de gerar o PDF, e o que os termos já dizem não se repete.

O resumo por sistema só junta o que está escrito nos itens: não promete função. O que não está incluído é o que mais evita discussão depois.

## Fontes

- Neil Patel: [assuntos](https://neilpatel.com/blog/email-marketing-subject-lines/), [boas práticas](https://neilpatel.com/blog/email-marketing-best-practices/), [e-mails frios](https://neilpatel.com/blog/11-types-of-cold-emails-that-generate-a-response/)
- GIF: [Litmus](https://www.litmus.com/blog/a-guide-to-animated-gifs-in-email), [Email on Acid](https://www.emailonacid.com/blog/article/email-development/gifs-and-outlook-what-can-we-do/)
- Movimento: skills `greensock/gsap-skills` e `emilkowalski/skills`, Magic UI e 21st.dev (estudados, nada instalado nem copiado)
