---
type: Guia
title: "Desenho do VEOS"
description: "Regras visuais do painel e onde mexer. Ler antes de criar ou mudar uma tela."
tags: [telas, css, design]
---

# Desenho do VEOS

Como o painel é desenhado e onde mexer. Leia antes de criar ou mudar uma tela. Vigente desde 25/12/2026 (pedido do Fernando:
redesenho com liberdade total, com as animações de que ele gosta).

## O que o Fernando quer

- Futurista, luxuoso e orbital, sempre em fundo preto. **Nunca tema claro.**
- Ele comanda por áudio e quase não clica. **Desde 29/12/2026 (pedido dele) a primeira tela é o painel** (`#/inicio`, `ui/views/inicio.js`):
  visual, com gráficos em que se toca. Abre sempre na Visão geral; depois ponto de equilíbrio, comercial e financeiro, por trimestre, 6 meses ou ano (nunca por mês ou dia: pedido dele em 30/12/2026). A tela da IA (só o VEOS e a conversa) está guardada, sem mudança, em
  `#/ia`; para voltar a abrir por ela, `PAINEL_NA_ABERTURA = false` em `data/navegacao.js`. Na IA VEOS continuam não entrando blocos novos.
- **Dado que só ele tem e ainda não informou** (30/12/2026, pedido dele): traço vermelho que pulsa no lugar do número, com o convite ("Digite a meta"). Tocar abre a
  janela (`ui/preencher.js`) que grava e refaz o painel. Nunca zero no lugar do que falta. Com movimento reduzido, o traço fica parado.
- Pouca coisa à vista. O resto fica a um toque, nunca some.
- No painel, o menu (abas, visão e período) fica guardado num botão de filtro; cada dado é um cartão, sem título ou subtítulo que só repita o período (pedido dele em 02/01/2027).
- Nome primeiro, código pequeno (`CLI-`, `ORC-`, `DEM-`). Resposta curta, sem dizer quem respondeu.

## As regras

1. **A cor diz quem age.** Ouro = o que VOCÊ faz (o botão principal, o que espera por você). Azul da VOICE = o que o VEOS está fazendo
   (ouvindo, pensando, falando) ou o que está em ordem. O que está selecionado fica branco/cinza (`--marca`). Vermelho só para o que é grave.
   O azul é o do logotipo (`#049CD0`), clareado para ler no preto: nas telas use `--cyan` (o nome é antigo; o ciano saiu em 26/12/2026).
2. **Um botão de ouro por vez.** Os outros são cinza. Numa lista, a ação de cada item é `btn-linha` (só o contorno). Quando um
   formulário ou uma ficha abre, a vez passa para ele (classe `da-vez`) e o ouro de fora fica cinza. Aba ou opção escolhida é branca,
   nunca ouro. O teste de telas confere.
3. **O topo da página diz o nome do que abriu** ("Casa Itacorubi"), com os botões da ficha ao lado, e não o tipo ("Cliente").
4. **Só o primeiro painel nasce aberto.** Explicação fica no "?". Legenda de tabela que só repete o título do painel some da tela
   (o leitor de tela continua lendo); a que traz contagem ou informação nova fica.
5. **Sem faixa colorida na lateral e sem moldura à toa.** O estado é uma bolinha ou um selo; a separação é uma linha fina.
6. **Texto como se fala.** Nada de `casa_alto_padrao` nem sigla de setor na tela: passe por `legivel()`. Dinheiro dentro de um aviso
   passa por `reais()`: "-R$ 7.962,90", nunca "-7962.90". As duas ficam em `domain/texto.js`. Código citado no meio de uma frase (aviso,
   parecer da IA, manual) passa por `emPalavras()`. Situação do Zoho passa por `situacaoZoho()`: "Aceito", nunca "accepted". Escreva "margem",
   não "MC". O teste de telas acusa código, situação em inglês e data ao contrário em qualquer texto, mesmo em painel fechado.
7. **Movimento curto e com motivo.** Mostra de onde veio e para onde foi. Tudo para com "movimento reduzido" ligado no aparelho.
8. **Celular é o mesmo VEOS.** Conferir sempre em 390 px e **como aparelho de toque** (sem mouse aparecem controles que no computador
   ficam escondidos): sem rolagem para o lado, alvo de toque com pelo menos 40 px, campo com letra de 16 px
   (menor que isso o iPhone aproxima a tela sozinho), nenhuma palavra partida em botão. O teste de telas
   já abre assim. Palavra comprida (e-mail, endereço de site) quebra a linha sozinha; não precisa de regra por tela. Tabela vira
   cartão, e a aba escolhida fica sempre à vista. **Nenhuma tabela esconde coluna para o lado, em largura nenhuma**: no tablet, na janela pela
   metade ou com a letra aumentada, a que não cabe também vira cartão, sozinha.
9. **Hoje é o dia do Brasil.** Use `hojeSP()` (`domain/dia.js`). O `toISOString()` é o relógio de Londres: às 21h daqui já é amanhã lá.
10. **Número digitado se lê de um jeito só**: `numeroDigitado()` (`domain/compras.js`). "12.500" é doze mil e quinhentos em qualquer campo; "12,5" e
   "12.5" são doze e meio. O campo é de texto com teclado numérico: `type="number"` lê "500.000" como 500 e só serve para dia e parcelas. Onde a
   conta muda enquanto se digita, o campo não mostra ponto de milhar. E a tela mostra o que vai ser gravado: 3 casas na quantidade, 2 no dinheiro.
11. **O que está escrito num campo se lê inteiro.** Frase (condição de pagamento, próximo passo, endereço, nome de item) vai em `frase()`, que
   cresce com o texto; a que passa de uma linha quase sempre ganha a classe `larga` e ocupa a largura do formulário. A caixa de escolha usa duas
   linhas quando precisa: opção que passa disso está comprida demais, e a explicação vai na dica embaixo. A dica de dentro do campo cabe inteira no celular: até umas
   30 letras. E o formulário mostra só o que a escolha pede (em Demandas, "Por que parou" só aparece ao bloquear).

## As peças

| Peça | Arquivo (`apps/web/js/ui/`) | O que faz |
|---|---|---|
| Núcleo | `nucleo.js` | A esfera viva dentro do "O" da marca VOICE (o botão de ligar: contorno aberto no alto e a barra mais clara). É uma só: vai da tela inicial para a barra de baixo, o modo voz e o centro da Órbita. As proporções estão em `MARCA`; a forma nunca muda, só a luz. |
| Abertura | `index.html` + `css/abertura.css` | O logo e o nome VEOS se escrevem (contorno, barra, a esfera acende, V-E-O-S) e o logo vira o núcleo da primeira tela. Dura 1,9 s; a primeira tela espera a escrita acabar (`escrita()` em `main.js`), com limite de tempo. |
| Tela de descanso | `descanso.js` | A abertura, viva, quando ninguém está usando: núcleo, o nome, estrelas, riscos de luz, a hora e uma linha do que espera por ele (só a contagem, sem nome nem valor). Entra com 1 minuto parado na tela inicial vazia e 5 nas outras; o tempo, "Nunca" e "Ver a tela de descanso" ficam no "..." da tela inicial, e dá para pedir por voz. Sai no primeiro toque, tecla ou movimento do mouse. **Não usa IA.** Não cobre resposta a caminho, voz, gravação, vídeo, janela aberta nem a Órbita (`livre()`). |
| Símbolos dos setores | `simbolos.js` | Um desenho por setor, em dois tons, para o medalhão da Órbita (Phosphor, licença MIT em `icons/LICENSE-Phosphor.txt`). |
| Modo voz | `modo_voz.js`, `microfone.js` | Tela cheia ao falar (tocar no núcleo ou Ctrl + Espaço). Mostra o que entendeu e o que está fazendo. Só com "Conversa contínua" ligada ele responde falando e volta a ouvir sozinho; a resposta fica na tela até a pessoa começar a falar. |
| Fala | `fala.js` + `domain/voz.js` | **O VEOS não fala sozinho.** `botaoOuvir(texto, id)` põe o "Ouvir" embaixo de um texto (o mesmo botão para) e `falar()` fala. A voz é natural, vem do servidor e começa a tocar enquanto o resto ainda chega; sem ela, fala a voz do aparelho e o botão avisa. Quem desenha a fala usa `assinarFala()`, que traz o volume de verdade. |
| Barra de baixo ("doca") e conversa | `assistente.js` | Início, Hoje, falar, Conversa e Menu, em todas as telas. Encolhe ao rolar. A mensagem que chega aparece sozinha, com a pergunta em cima e a resposta desde o começo (`desenharMensagens`); quem está relendo não é puxado por um aviso. |
| Pedidos prontos da tela | `data/sugestoes.js` | Três exemplos que mudam com a tela aberta, no modo voz e na conversa; numa ficha, o primeiro é "Tudo sobre <nome>". Tocar pede na hora: ali só entram perguntas e "abrir tela" (um teste confere). |
| Menu e abas | `moldura.js` | O menu mostra as áreas e as telas de cada uma. As abas do topo são as telas da área atual. |
| Troca de tela | `movimento.js` | `transicao()`; também a contagem de números e o aviso de negócio ganho. |
| Título da ficha | `titulo.js` | `painelFicha()` e `noTopo()` levam o nome e os botões para o topo. |
| Painéis recolhidos | `calma.js` + `domain/calma.js` | A regra 4, para todas as telas. |
| Linha que abre | `linhas.js` | Tocar em qualquer parte da linha abre a ficha. |
| Teclado do celular | `teclado.js` | Mede a parte da tela que sobra com o teclado aberto; a conversa e a busca cabem nela (classe `teclado`). |
| Voltar do Android | `voltar.js` | O que abre por cima da tela (menu, conversa, ficha ao lado) fecha com o botão voltar, sem trocar de tela. |
| Espera | `esqueleto.js`, `segurarLugar()` em `main.js` | O desenho da tela enquanto os dados chegam. Entra sozinho em qualquer tela que passe de 0,16 s sem nada para mostrar e sai com o primeiro conteúdo. |
| Histórico de uma ficha | `passos.js` + `domain/historico.js` | Linha do tempo em palavras, o mais novo em cima. Passo novo gravado pelo banco: dê o nome dele em `PASSOS`. |
| Aviso em palavras | `emPalavras()` em `componentes.js` | Ferramenta, regra viva e tarefa automática pelo nome. Fora das telas (notificação, resumo do dia): `alertaDoSistema()` em `domain/sistema.js`. |
| Texto legível | `domain/texto.js` | `legivel("casa_alto_padrao")` → "Casa de alto padrão"; `noMeio("Rotinas")` → "rotinas", para nome no meio da frase. |
| Janela de digitar | `preencher.js` | `janelaDePreencher()`: uma janela para cada dado que falta no painel. Dado novo que falta entra em `FALTAS` (`domain/inicio_decisao.js`) e em `TIPOS`. |
| Gráficos | `graficos.js` (estilo em `inicio.css`) | Colunas, linhas, rosca, anel e barras deitadas do painel inicial. Mostram o valor ao passar o mouse ou o dedo, e tocar abre o mês, o dia ou a lista de clientes. Azul = vendas e entradas; ouro = saídas e o que espera; violeta = não fechou; vermelho = vencido. Use estes em tela nova; `grafico.js` é o antigo. |
| Formulário no lugar | `abre_form.js` | `abreForm()` abre o formulário logo abaixo do botão que o chamou, com o cursor no primeiro campo, e fecha no segundo toque. |
| Abas que rolam | `abas.js` | No celular, traz a aba escolhida para a vista. Vale para todas as telas, sem chamar. |
| Tabela que não cabe | `tabelas.js` | Mede cada tabela e, se faltar largura, mostra cada linha como cartão; volta a ser tabela quando couber. Vale para todas as telas, sem chamar. A lista do histórico do Zoho fica de fora: ali a pessoa escolhe as colunas. |
| Tabela de preencher | `tabelaAberta()` em `dom.js` | Linhas com campos que entram e saem; no celular cada linha vira cartão. A tabela só de leitura é `table()`. |
| Número que muda | `contarAte()` em `movimento.js` | Conta até o valor novo. Se outro valor chegar no meio, vale o último: total de dinheiro nunca para no valor antigo. |
| Total sempre à vista | `.orc-pilula` em `operacao.css` | No Novo orçamento, no celular e no tablet, o total e a margem acompanham a rolagem até o Resumo aparecer. |
| Campo de frase | `frase.js` | Cresce com o texto e junta numa linha o que se cola. Enter salva o formulário, como num campo comum. |
| Caixa de escolha | `select` comum + `escolha.js` | O CSS cuida da caixa e, no computador, da lista que abre; no celular a lista é a do aparelho. Com ela aberta, Esc e "/" ficam nela. Vale para todas as telas, sem chamar. |
| Itens marcados | classe `barra-marcados` | A ação para vários itens acompanha a rolagem, logo acima da barra de baixo. |
| Peça que pode faltar | `h()` e `por()` em `dom.js` | Pulam o vazio. O `append` do navegador escreveria "null" na tela (um teste confere). |
| Plural, seção e dinheiro | `comNumero()` em `domain/format.js` | "3 pedido(s)" vira "3 pedidos", "sec.5" vira "seção 5", e o "R$" não se separa do número no fim da linha. O `h()` já faz isso com os textos do sistema. |
| Dia e hora | `formatDateTime()` em `domain/format.js` | O ano só aparece quando não é o atual. |
| Texto da pessoa | `aoPeDaLetra()` em `dom.js` | O que alguém escreveu ou colou sai palavra por palavra: contrato, termo e proposta montam dentro dele; `pre`, `textarea` e `.zoho-texto` já são assim. |
| Guia da casa | `guia_casa.js` (estilo em `guia_casa.css`) | A planta em que se toca e as frases da Alexa de cada ambiente: papel marfim, planta de noite para a luz aparecer. O mesmo desenho serve à página `guia/`, à prévia da equipe e ao PDF. Cores próprias, prefixo `gc-`. |
| A casa responde | `casa_responde.js` (estilo em `planta/pagina.css`) | A foto do ambiente muda de luz pela frase da Alexa ou pelo toque no comando da parede. Está na página pública `planta/`. As fotos nascem em `scripts/ambiente/`. |

O `dom.js` e o `format.js` ficam em `apps/portal/web/js/`: valem para o painel e para o portal do cliente.

Documentos que vão para o cliente (proposta, contrato, termo de aceite): bloco "documentos" do `orbital.css`, com folha branca, títulos em
serifa, linhas finas e o logotipo (`email/logo-branco.png`). A proposta abre com capa marfim e foto, que no PDF ocupa a primeira folha A4 inteira. E-mail para cliente: ler
[E-mail e proposta que vendem](conhecimento/email_que_vende.md). O texto aprovado que foi colado não pode mudar nem uma letra (`aoPeDaLetra()`; o teste de telas confere).
Ao mexer ali, gere o PDF e olhe: na impressão, o que é do app some por `@media print`.

Estilo: `css/orbital.css` é o último da fila e vence os outros; `css/orbita.css` é só da tela Órbita; `css/abertura.css` é a
abertura, antes de tudo. As medidas e cores comuns estão no começo do `orbital.css`.

O logo está desenhado em quatro lugares que precisam combinar: `nucleo.js` (o de verdade), o núcleo em CSS do `orbital.css` (aparelho sem placa de
vídeo), a abertura no `index.html` e a marca do menu. As letras VEOS estão na abertura e na tela de descanso (um teste confere). A esfera da abertura é uma foto do núcleo (`icons/nucleo.webp`): se a esfera mudar, tire outra
com `node scripts/foto-nucleo.mjs`, senão o logo dá um salto ao virar o núcleo.

O logo é ouro em cima e azul embaixo à direita, no contorno e na esfera. Quando o VEOS ouve ou pensa, o azul toma tudo; falando ou parado, volta o ouro.

Órbita: um fio de ouro fosco liga cada setor ao centro, sempre à vista e suave. Em quem tem pendência o fio é mais forte, respira e manda a luz até o
contorno, que acende e abre uma onda azul. Nenhum fio passa por cima de um nome (o nome sobe quando precisa).

## Para criar uma tela nova

1. A tela é uma função em `ui/views/<arquivo>.js`. No `main.js` ela entra com `de("arquivo", (m, root) => m.telaX(root))`, e só é
   baixada quando alguém abre (o teste `telas_sob_demanda` confere o nome).
2. Entre no menu por `data/navegacao.js`: no máximo 9 áreas.
3. Use `panel`, `table`, `stat`, `stamp` e `painelFicha`; não escreva estilo no JavaScript. A segurança do site bloqueia o
   atributo `style`; o `h()` já trata `style:`, mas prefira uma classe.
4. **Teste só quando o Fernando pedir** (`AGENTS.md`). Quando pedir, crie ou atualize a página de teste em `tests/telas/` com dados TESTE, copiando o começo de outra: ela usa `_site.css`, o visual do site inteiro.
   O teste acusa erro de JavaScript, rolagem para o lado, "null" na tela, palavra partida, botão ou campo fora do quadro, número
   ou frase cortada no campo, dica cortada, escolha cortada na caixa, mais de um botão de ouro à vista, aba escolhida escondida, coluna de tabela escondida para o lado e código do sistema no texto.
5. Ao publicar, suba o número do `CACHE` em `apps/web/sw.js`: sem isso, com internet lenta, a tela pode misturar arquivo novo com velho.

## De onde vieram as ideias

Estudados: Magic UI, 21st.dev, ElevenLabs UI e Paper Shaders (licenças MIT e Apache-2.0), e os produtos Josh.ai, Control4 e
Linear. Nenhum código foi copiado: o site não aceita React nem arquivo de fora, então as técnicas foram refeitas em
JavaScript e CSS puros. O React Bits ficou de fora porque a licença não é clara.

## Desempenho

Medido em 1920 × 879 na placa de vídeo do computador dele (Intel HD 630): Órbita a 60 quadros por segundo, sem engasgo.
O núcleo desenha a 30 quadros em repouso e para quando sai da tela. Em aparelho lento ele se vigia: desenha menor e,
se nem assim resolver, fica parado; sem placa de vídeo, entra o desenho em CSS. Na montagem do site, os arquivos da primeira tela são pedidos
todos de uma vez (`scripts/lib/pre-carga.mjs`): cerca de meio segundo a menos na abertura com internet simulada de 120 ms.
