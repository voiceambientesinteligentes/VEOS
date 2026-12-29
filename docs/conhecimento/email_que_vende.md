---
type: Conhecimento da VOICE
title: "E-mail e proposta que vendem"
description: "Como a VOICE escreve e desenha e-mail e proposta para arquiteto e cliente. Ler antes de criar ou mudar um modelo."
tags: [email, proposta, design, marketing]
---

# E-mail e proposta que vendem (29/12/2026)

Estudo pedido pelo Fernando: o post da Wellcopy no Instagram (seis e-mails lado a lado), Neil Patel e as bibliotecas de animação.
As páginas do Neil Patel recusam leitura automática: o que está aqui veio dos resumos da busca, não do texto completo.

## O e-mail

1. **Um objetivo por e-mail.** Uma dúvida do arquiteto, um convite, o mesmo botão no começo e no fim.
2. **Assunto curto, com o nome e uma pergunta**, abaixo de 50 letras: "Marina, isso já está na planta?". Não repetir a mesma fórmula com a mesma pessoa.
3. **Antes de rolar a tela**: logo pequeno, título em duas linhas (a segunda em azul), uma frase, o botão e a planta.
4. **Texto como se fala**, frases curtas. Um detalhe real do projeto da pessoa vale mais que elogio.
5. **Três cartões**: foto à esquerda, título de até quatro palavras e uma frase.
6. **P.S.** com uma utilidade, não com pressão.
7. **Nada inventado**: preço, prazo, número, depoimento e comissão ficam fora.
8. Resposta de conversa, cobrança e aviso continuam como carta simples: só o logo e o texto.

Onde mexer: textos em `apps/web/js/domain/modelos_arquitetos.js`, desenho em `apps/web/js/domain/email_visual.js`. Depois, `node scripts/gerar-catalogo.mjs`.

## Animação em e-mail

- Só GIF anda. Animação de CSS e desenho SVG não funcionam em e-mail.
- O Outlook clássico do Windows mostra só o primeiro quadro: ele precisa valer sozinho (a casa já acesa, os eletrodutos já prontos).
- GIF perto de 1 MB, texto sempre fora da imagem, HTML abaixo de 100 KB (o Gmail corta o que passa de 102 KB).

## A planta da VOICE

Apartamento inventado, sem dado de cliente, com a luz calculada ambiente por ambiente (`scripts/planta/`). Serve para três lugares:

| Onde | O que é |
|---|---|
| E-mail | `apps/web/email/casa-voz.gif` (as frases da Alexa) e `casa-dutos.gif` (os eletrodutos) |
| Página pública `/planta/` | A pessoa escolhe a frase, toca nos ambientes e vê os eletrodutos (`js/ui/planta_viva.js`) |
| Capa da proposta | Responde na tela; no PDF vai a foto, com o link da página |

Para refazer: `node scripts/planta/tracar.mjs <pasta> 1200 900` (usa a placa de vídeo) e depois
`python scripts/planta/animar.py <pasta> <destino> voz dutos fotos` (e-mail) ou `web` (página). Os móveis e as luzes estão em `cena.mjs`.

## A proposta

Ordem: capa com a planta; o que inclui, por sistema; escopo e investimento; como a obra anda; condições e garantia; o que não está
incluído; próximos passos; aceite. Os textos prontos podem ser mudados antes de gerar o PDF, e o que os termos já dizem não se repete.

O resumo por sistema só junta o que está escrito nos itens: não promete função. O que não está incluído é o que mais evita discussão depois.

## Fontes

- Neil Patel: [assuntos](https://neilpatel.com/blog/email-marketing-subject-lines/), [boas práticas](https://neilpatel.com/blog/email-marketing-best-practices/), [e-mails frios](https://neilpatel.com/blog/11-types-of-cold-emails-that-generate-a-response/)
- GIF: [Litmus](https://www.litmus.com/blog/a-guide-to-animated-gifs-in-email), [Email on Acid](https://www.emailonacid.com/blog/article/email-development/gifs-and-outlook-what-can-we-do/)
- Movimento: skills `greensock/gsap-skills` e `emilkowalski/skills`, Magic UI e 21st.dev (estudados, nada instalado nem copiado)
