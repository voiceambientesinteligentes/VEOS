---
type: Conhecimento da VOICE
title: "Design da VOICE"
description: "Famílias visuais da marca por finalidade, cores e regras (25/12/2026)."
tags: [marca, design, proposta]
---

# Design da VOICE consolidado (25/12/2026)

Fonte: acervo visual (71 peças, ~92 MB, fora do repositório), anexos de design do Claude e do Manus e o ChatGPT. Só a proposta FORMMA escura tem aprovação explícita ("ok, pode fechar essa será a versão final"); o resto é "aprovação não confirmada" ou conceito. Logos e dois manuais leves estão em `docs/conhecimento/marca/`.

## Regra principal
**Não existe paleta única: existem famílias por finalidade.** O que é comum a todas: o símbolo power (o "O" em ciano), tecnologia invisível, estética editorial de arquitetura, nada de aparência de catálogo.

## Logo
- Oficial: wordmark geométrico de traço fino, V em ângulo, "O" = símbolo power (anel aberto com haste) em ciano ~#0098C8, demais letras em grafite ~#181818, assinatura "AMBIENTES INTELIGENTES" em caixa alta com espaçamento largo. Arquivos: `marca/Logo_oficial.png|pdf`. **Falta o SVG vetorial**; vetorizar a partir do PDF.
- Variantes: sobre branco; branco/marfim sobre escuro ou foto (com o "O" ciano); **Instalações Técnicas** (chave de fenda no lugar do power; PNGs transparentes em `marca/`); Signature (grafite com champagne): só direção visual, a validar.
- Recusado: redesenhar o logo por IA (usar o arquivo oficial), logo duplicado no canto, texto ou logo embutido na imagem de fundo.

## Famílias de cor
| Família | Uso | Cores |
|---|---|---|
| Marca/site/e-mail | acentos, linhas, botões | azul #2FA8D5, botão de e-mail #1A6E8E, preto de e-mail #080808, creme #F5F2EE |
| Editorial escuro FORMMA (aprovada) | proposta de mão de obra | fundo #111A20, painel #1C2A32, linhas #34434A, ciano #00B5E5 / #00A9D6, texto #F4F6F7, secundário #B8C3C8; claro: papel #F7F8F6, texto #1A2930 |
| Loft Gallery (claro, amadeirado) | proposta/portfólio de projeto | marfim #F5F2ED, areia #D8CFC2, madeira #916B4B, champagne #C4AE8A, grafite #282522, azul #2FA8D5 (65% claros, 25% madeira/pedra, 8% grafite/champagne, 2% azul) |
| BlueView (portfólio B2B claro) | portfólio de produtos | tinta #11263A, azul #1199EF, azul suave #68B9EF, dourado #C69B52, papel #F8F8F5 |
| Granja / FG | proposta de escritório | azul-marinho #263D5B, azul-acinzentado #5D7188, laranja #E56A2F só pontual |
| Painel soft (UI) | painel do morador, site soft | fundo #E7E5E1, texto #252322, realce #FC5939 (painel do morador); site soft: #E3E7E4 e azul #0A7CA8 |
| Premium escuro (Home Assistant) | dashboard | ouro #C6A96B sobre #0D0D0E |
| VEOS (equipe) | sistema interno | fundo #0A0B0D, dourado #C9A54C, texto #ECE8DF |

O ciano aparece em pelo menos 6 tons diferentes entre as peças: ao criar peça nova, escolher a família e **não misturar direções premium**. O símbolo (#0098C8) e o azul de UI (#2FA8D5) não precisam ser iguais, mas não inventar um terceiro.

## Tipografia
- Loft: **Montserrat** só (Light 300 títulos, Medium 500 subtítulos e valores, Regular 400 corpo 10,5–11 pt, entrelinha 1,45).
- FORMMA escuro: Arial/Helvetica; títulos peso 400, kicker 7 pt bold com tracking 2 px em ciano.
- Proposta de projeto (slides): Cormorant Garamond + Inter; alternativas Bodoni Moda + Manrope. Painel do morador: Inter.
- Padrão de ênfase: título em duas linhas, a segunda (ou uma palavra) em cor de destaque.

## Layout de documento
- A4 vertical, sangria 3 mm, margem segura 15 mm, grade de 6 colunas, topo e rodapé fixos com "n / total"; capa sem número, logo no topo esquerdo (40–45 mm). Slides 16:9 1920×1080 com margem 128.
- Fotografia de arquitetura sangrada com painéis translúcidos escuros; linhas finas (0,5 pt champagne ou 2 px × 30 mm em ciano). Azul só em linhas e acentos; nunca em texto longo.
- Imagens conceituais levam a legenda "Imagem conceitual". Prompt de imagem: sem pessoas, palavras, logos, UI, ícones flutuantes nem brilho azul futurista.

## Aprovado × recusado
- Aprovado: editorial, "hotel boutique", materiais naturais, tecnologia invisível, versões clara e escura, editável em camadas, impressão suave, capa de impacto com miolo claro.
- Recusado: vídeo no hero do site, "prints crus", aparência de catálogo, excesso de ícones, imagem de fundo duplicando o texto, página inteira rasterizada por IA (Canva é o master), fita de LED no "E" da marca Instalações.

## Ordem de seções dos documentos
- **Proposta de mão de obra (FORMMA)**: capa; visão do projeto; frentes de execução; quantitativos por ambiente; investimento; limites do escopo (exclusões padrão: produtos, materiais, infra até os pontos, gesso/marcenaria, dimerização); formalização; encerramento.
- **Proposta de projeto (Loft)**: manifesto; experiências (até 5 cenas); conectividade; áudio; investimento (fundo marfim, 4 linhas de sistemas, total em destaque); encerramento com condições e assinatura.
- **Briefing pré-proposta**: objetivo, propriedade, escopo, quantitativos preliminares, responsabilidades, exclusões, fases, horas, condições, mobilização, pendências da visita, aceite.
- **Smart Living Map**: protocolo de mapa de sistemas sobre a planta (G0 recebimento → conciliação → geometria → entrega); PDF em `marca/`.

## Painel do morador e VEOS
- Reaproveitar do acervo o padrão e a organização dos popups do card de HA (luzes, clima, TV, áudio, cortinas). **Não** reaproveitar o código: tem ids de entidades de uma instalação real e depende de CDN externo. Ícones PNG do acervo estão fora da marca: redesenhar em SVG.
- O Manual de Voz serve de modelo para a tela de comandos por ambiente (o `GUIA-DO-MORADOR.md` já gera a versão em texto).

## Fica fora do repositório
Propostas em PDF (preços e dados de cliente), HTML com imagens embutidas, PNG de FG NEOG e do site Casa VOICE, Manual de Voz (12 MB), JS dos cards, logos Signature.
