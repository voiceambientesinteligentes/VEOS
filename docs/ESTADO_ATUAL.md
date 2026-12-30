---
type: Situação
title: "Estado atual"
description: "O que mudou nos últimos dias, com evidência, o que falta e o que não foi testado. O mais antigo está em historico/."
tags: [estado, novidades]
---

# Estado atual — 29/12/2026 (as seções do topo são as mais recentes)

## 29/12/2026 — Painel visual com gráficos na abertura e testes só a pedido

- **Pedido do fundador**: manter o efeito de abertura e cair direto em um painel bonito, interativo e com gráficos do comercial e do financeiro. E parar de testar sem ele pedir.
- **Painel** (`#/inicio`): abre na Visão geral, com o anel do ponto de equilíbrio, vendas acumuladas contra o ritmo para empatar, rosca das propostas, funil, caixa e saídas fixas. Ponto de equilíbrio, Comercial e Financeiro têm os próprios gráficos.
- **Interativo**: passar o mouse ou o dedo mostra os valores; tocar em um mês ou dia abre aquele período; tocar em um número, fatia ou etapa abre a lista. Peças em `ui/graficos.js`, contas em `domain/inicio.js`.
- **Abertura**: os números começam a ser buscados enquanto o logo se escreve. O ícone instalado antes de 29/12, que ainda apontava para a IA, também cai no painel.
- **Testes**: o GitHub rodava as baterias a cada envio, a cada publicação e todo dia. Agora só a pedido (`docs/PUBLICACAO_E_VERIFICACOES.md` e `AGENTS.md`).
- **Sem custos fixos no Formulário do CFO** (situação de 29/12) não há ponto de equilíbrio: o destaque mostra o vendido e o fechamento de 12 meses, com o botão para informar. Sem extrato, entram as contas a pagar.
- **Conferido**: só o visual, com dados de exemplo e uma olhada no ar com os dados reais. **Não testado**: baterias de testes e o celular dele.

## 29/12/2026 — Guia de copy e vídeo curto

- **Pedido do fundador**: aprender os métodos de Hormozi, Érico Rocha e Fernando Miranda para a captação de arquitetos.
- **Onde está**: `docs/conhecimento/copy_e_videos.md`. A parte de Fernando Miranda tem só resumo de terceiro.
- **Falta**: o fundador definir a oferta que vale antes de qualquer publicação.

## 29/12/2026 — Tela inicial vira painel; a IA VEOS fica em segundo plano

- **Pedido do fundador**: depois da abertura, um deslize para o lado do menu e um painel interativo com dados comerciais e financeiros, menu com três campos, ponto de equilíbrio em destaque, visão diária, mensal e anual. A IA fica salva como está, para reativar quando ele pedir.
- **Onde está**: `#/inicio` (`ui/views/inicio.js`, contas em `domain/inicio.js`). Só leitura, com as rotas que já existiam. Abre para direção e finanças; os outros perfis seguem na IA VEOS.
- **Reativar a IA na abertura**: `PAINEL_NA_ABERTURA = false` em `data/navegacao.js`. Ela continua em Menu › Início › IA VEOS e no botão de falar.
- **Como lê**: ponto de equilíbrio é a conta do Painel do dono; obras = valor dividido pela venda média de 12 meses; dia útil não considera feriado; períodos passados usam os custos de hoje. O diário do ponto de equilíbrio é o acumulado do mês até o dia.
- **Junto**: o roteiro `prospeccao_arquiteto` voltou a ser o escolhido em "prospectar escritório de arquitetura" (o teste quebrado impedia a publicação).
- **Conferido**: testes de regras, telas em 1366 e 390 px e abertura com dados TESTE. **Falta**: ver com os dados reais e no celular dele.

## 29/12/2026 — Campanha nova de arquitetos reprovada e retirada

- **Decisão do fundador**: a campanha com bonequinhos de maquete ficou ruim. Apagar e não usar como referência.
- **O que saiu**: os arquivos da campanha no computador e, no VEOS, o visual Maquete e os textos dela. Os e-mails, o WhatsApp e o roteiro da visita voltaram ao que eram antes, com os estilos Revista, Prancha e Noite.
- **Continua valendo**: o objetivo de marcar uma visita gratuita de duas horas de um técnico em escritórios de Balneário Camboriú. Falta um desenho novo, aprovado por ele antes de produzir.

## 29/12/2026 — Entrega do apartamento: guia do cliente, planta que responde e a trava do backup

- **Pedido do fundador**: um playbook de entrega com todas as ordens e um guia para o cliente, com as frases da Alexa e a planta interativa. Cliente sem backup: fazer o backup para a entrega ser finalizada no painel.
- **Onde está**: Instalações → a casa → aba **Entrega**. Uma frase diz se dá para finalizar; embaixo ficam a conferência de cada ambiente, o guia do cliente, a planta do guia e o passo a passo.
- **A trava (única exceção ao "aviso, não trava")**: sem o backup completo (os dois lados, cada aparelho com o par) a entrega não finaliza. Vale na etapa Aceita e no passo do aceite (tela, bancada e IA), no aceite do pedido ligado à casa, na implantação da Alexa que vira "entregue" e na obra que vira "concluída" quando o cliente tem casa no VEOS. A tela diz o que falta e o botão abre o backup. Casa que já estava aceita não muda. Regra em `domain/entrega_casa.js` e `supabase/functions/api/entrega.ts`.
- **Guia do cliente**: página `/guia/` aberta por link privado, sem senha. A pessoa toca no ambiente, a luz acende e aparecem as frases; tocar na frase muda a luz, e o alto-falante diz a frase. Também sai em PDF. Tudo vem do backup e do cadastro: frase registrada sai como foi escrita; as outras usam o nome exato na Alexa.
- **O que nunca sai no guia**: portão, fechadura, alarme, câmeras e rotinas que abrem a casa (o link pode ser repassado), conta da Alexa, endereço, rede e notas.
- **Planta**: começa como desenho simples sem escala; quem entrega arrasta os ambientes para o lugar ou usa a planta anexada como fundo.
- **Playbook**: `entrega_apartamento` (veos_playbook) e a ferramenta `veos_preparar_entrega_casa` para a IA e o MCP.
- **Banco**: tabela `instalacao_guias` (migração 20261229120000). O código do link fica cifrado; trocar ou desligar vale na hora.
- **Falta**: a opinião do Fernando no celular e a primeira entrega de verdade com o guia.

## 29/12/2026 — Campanha para arquitetos guardada neste computador

- **Pedido do fundador**: trazer do Drive a campanha de captação de arquitetos, guardar na pasta do projeto e entender o conceito.
- **Onde está**: pasta `campanha-arquitetos/`, só no computador (fora do GitHub, no `.gitignore`). Começar por `index.html` (catálogo) e `plantas-instrucoes-skills/COMO-FOI-FEITO.md`.
- **Conceito**: a VOICE se aproxima do escritório como apoio técnico, com um encontro gratuito de cerca de 2 horas com o Fernando, no escritório ou na casa modelo, para até 10 escritórios na primeira edição. Sem preço, comissão, prazo ou resultado prometido.
- **O que há**: 4 artes de feed, 2 carrosséis, 9 stories, 3 reels, 3 PDFs, textos prontos, roteiro do vídeo e as plantas interativas em 3D.
- **Situação**: as plantas estão aprovadas; a campanha é material de trabalho, sem aprovação final registrada. Nada foi publicado nem enviado.
- **Falta**: quatro arquivos citados na mensagem (plano de orquestração, roteiros de gravação, levantamento de mercado e referências de reels) não estão no Drive nem no Gmail.

## 29/12/2026 — Cliente sem telefone e sem e-mail pode ser cadastrado

- **Pedido do fundador**: telefone e e-mail não obrigatórios; a ficha sem eles fica marcada com asterisco vermelho (DEM-00058).
- **O que mudou**: a regra saiu de `domain/clientes.js`; a lista de clientes e a ficha mostram o asterisco e dizem o que falta (o endereço da VOICE não conta como e-mail da pessoa).
- **Não testado**: a tela com o asterisco não foi conferida no navegador; a aba CRM (CRM VEOS) não mostra o asterisco.

## 29/12/2026 — Três estilos no que vai para o cliente: Revista, Prancha e Noite

- **Pedido do fundador**: o desenho anterior (seção abaixo) não ficou bom. Ele viu três mockups com referências do Pinterest e de fora, mandou publicar os três e refazer o resto.
- **E-mails**: os 7 modelos abrem no estilo pensado para cada um e a tela Modelos deixa trocar. O envio pelo VEOS usa o desenho do modelo. E-mail da proposta e carta simples refeitos.
- **Fotos**: sala, jantar e suíte criados para a VOICE, com a luz calculada; planta em linha com os eletrodutos se desenhando. A planta 3D saiu.
- **Página `/planta/`**: "Diga uma frase. A casa responde." A foto muda de luz por quatro frases da Alexa ou pelo comando da parede.
- **Proposta, contrato e termo de aceite**: capa marfim com foto na proposta, títulos em serifa e linhas finas nos três, com o logotipo no topo. Nenhum texto aprovado mudou.
- **Conferido em imagem**: 21 combinações de e-mail e mais três avulsos, no computador e no celular; página; tela Modelos; proposta (tela, celular e PDF A4); contrato e termo.
- **Falta**: ver um e-mail de verdade no Gmail e no Outlook; o arquivo do caderno técnico, que dois e-mails oferecem; fotos de obras reais autorizadas.
- Regras: [E-mail e proposta que vendem](conhecimento/email_que_vende.md).

## 29/12/2026 — E-mails, proposta e a planta que responde ao toque (desenho trocado na seção acima)

- **Pedido do fundador**: refazer o desenho de tudo que vai para o cliente, começando pela captação, com a planta animada pela Alexa.
- **E-mails**: os 7 modelos para arquitetos têm assunto novo, texto mais curto, a planta animada, três cartões com foto e P.S. O e-mail de
  proposta ganhou capa; resposta, cobrança e aviso continuam como carta simples.
- **Planta**: apartamento 3D próprio, sem dado de cliente. Página pública em `/planta/`: quatro frases da Alexa, toque em cada ambiente e os eletrodutos.
- **Proposta**: capa com a planta, resumo por sistema, etapas da obra, garantia, o que não está incluído e próximos passos, tudo editável antes do
  PDF. A validade saiu da frase do pagamento (aparecia duas vezes e podia dar datas diferentes).
- **Conferido em imagem**: e-mails no computador e no celular, página e proposta nos dois, PDF em 3 folhas com dados de teste.
- **Falta**: ver um e-mail de verdade no Gmail e no Outlook. Os testes automáticos rodam na publicação (GitHub), não no computador.
- Estudo e regras: [E-mail e proposta que vendem](conhecimento/email_que_vende.md).

## 29/12/2026 — CRM VEOS: clientes e orçamentos completos, sem os registros de teste

- **Pedido do fundador**: os clientes e orçamentos do Zoho não apareciam no CRM. Estavam copiados na aba VEOS Books, não nos módulos da aba CRM.
- **Feito no banco**: todo cliente do Books tem Conta e Contato no CRM; os orçamentos estão também em CRM > Orçamentos (valores e itens conferidos, iguais aos do Books).
- **Registros dos testes online**: foram para a lixeira do CRM (recuperáveis). A ponte não copia mais o que os usuários de teste criam, e orçamento novo passa a entrar também em CRM > Orçamentos.
- **Tela**: o orçamento aberto pelo CRM usa a mesma folha do Zoho (`app-v2.js`, programa guardado no banco).
- **Projetos ligados**: 33 dos 34 projetos do Books ao cliente; 2 dos 13 do Zoho Projects ao projeto do Books e à conta. Os outros 11 não trazem dado que aponte o cliente. A Jornada do cliente agora chega a projetos e tarefas.
- **Falta**: conferir a tela com o login do fundador. Os módulos do CRM são cópia: editar em um lugar não muda o outro.

## 28/12/2026 — avisos no aparelho: ligados no computador do Fernando

- O primeiro aviso chegou no Chrome dele às 19h46, mandado pelo servidor. É o primeiro aparelho real com os avisos ligados.
- **Defeito achado ao ligar**: o serviço de avisos do Google leva alguns segundos para reconhecer um aparelho novo e recusa o primeiro envio. O VEOS tentava uma vez só e dizia, errado, "Este aparelho só avisa com o VEOS aberto". Agora inscreve e manda de novo, até quatro vezes, antes de dizer isso.
- O botão passa a lembrar "Toque em Permitir quando o navegador perguntar": o pedido do Chrome aparece só na aba em que o botão foi tocado, e passou despercebido.
- **Sem teste**: ligar pelo celular.

## 28/12/2026 — contas antigas da Alexa: o VEOS reconhece o nome emendado

- O Muse mandou a lista das contas que já existiam (`veos_importar_contas_clientes`) e o VEOS deixou de achar vários clientes que estão no cadastro: comparava palavra por palavra, e no endereço o nome vem emendado (`voice.estudiolinha` e ESTUDIO LINHA).
- Agora o nome inteiro, ou as duas primeiras palavras dele, no endereço decide sozinho quando é de um cliente só. Só um dos nomes, cadastro repetido ou cadastro com menos nome que o endereço viram pergunta, com as opções. Endereço com número de apartamento continua valendo pela regra do prédio e do número.
- O que fica sem dono é anotado no pedido que esperava a lista (Gestão interna), para não ficar só na conversa da IA.

## 28/12/2026 — VEOS fora do ar das 17h33 às 17h56: memória do banco

- **O que houve**: o banco (plano grátis do Supabase, 0,4 GB de memória) ficou sem memória e parou de responder. Login, telas e IA pararam juntos. Reiniciado pelo painel do Supabase (Configurações → Geral → Restart project); nada foi apagado.
- **O que somou**: duas baterias online do GitHub seguidas (17h18 às 17h34), as consultas de duas sessões de trabalho e telas financeiras que liam o documento inteiro dos orçamentos do Zoho. A memória usada em disco já passava de 0,7 GB antes disso; depois do reinício, 0,19 GB.
- **Leitura leve** (`zoho_orcamentos_resumo`, migração `20261228210000`): seis telas e seis perguntas da IA recebem só os campos das contas. O banco entrega 414 KB em 0,05 s no lugar de 2,2 MB, e quem abre várias telas seguidas reaproveita a leitura por 1 minuto.
- **Baterias online só com folga** (`scripts/banco-com-folga.mjs`): antes de começar, medem o tempo de resposta do banco; sufocado, esperam até 5 minutos e, se não melhorar, avisam e não rodam.
- **Limite que continua**: 0,4 GB é o tamanho do plano grátis. Trabalho pesado (cópia do Zoho, baterias, relatórios grandes) deve ir em lotes e um de cada vez.
- **Como reconhecer**: painel do Supabase com "Unhealthy" e gráfico "Memory commitment" em "Severe" com a memória em disco perto de 1 GB. O remédio é reiniciar o projeto (leva uns 5 minutos).

## 28/12/2026 — custo do orçamento: fator de importação só no que é importado

- Pedido do Fernando: um orçamento retomado do Zoho saiu com margem baixa, com custo diferente do cadastro.
- Causa: a tela e a alçada aplicavam o fator de importação em tudo, inclusive mão de obra e compra no Brasil. Exemplo com números inventados: custo de R$ 150,00 no cadastro entrava como R$ 180,75. As ordens de compra do Zoho (fornecedores no Brasil, em reais) têm os mesmos valores do cadastro.
- Regra agora: fator e dólar só em produto de origem AliExpress; serviço e compra no Brasil entram com o custo do cadastro. Vale na tela, na alçada do servidor, na formação de preço e na conversa.
- Testes de regra 606/606. Não recalcula orçamento já gravado: para isso, nova versão.

## 28/12/2026 — Tela de descanso: o VEOS aberto e ninguém usando

**Pedido do Fernando**: "quando o VEOS estiver aberto sem nada, ele fica com a tela inicial parada com efeitos rolando", sem gastar IA.

- Com 1 minuto parado na tela inicial vazia (5 nas outras telas) entra a abertura viva: o núcleo, o nome VEOS se escrevendo, estrelas, riscos de luz em ouro e azul, a hora e uma linha do que espera por ele.
- **Não usa IA.** São as mesmas leituras do banco da tela inicial, ao entrar, a cada 30 minutos e quando chega aviso novo. A linha mostra só a contagem: quem passa perto da tela não lê nome nem valor.
- Sai no primeiro toque, tecla ou movimento do mouse, e tudo está como ficou. O toque que acorda não aperta o que está embaixo, e a primeira letra digitada não se perde. Depois de horas, a tela inicial confere os números e o "Bom dia" de novo.
- Não cobre quem está no meio de algo: resposta a caminho, voz, gravação, vídeo, janela aberta nem a Órbita.
- No "..." da tela inicial: depois de 1, 5 ou 15 minutos, "Nunca" (vale no aparelho) e "Ver a tela de descanso". Por voz: "mostre a tela de descanso".
- Peças: `ui/descanso.js`, bloco "tela de descanso" do `orbital.css`, `oQueEspera()` em `ui/views/ia.js`.

**Conferido**: a página de teste nova (3 casos, computador e celular) e o desenho na placa de vídeo dele: 60 quadros por segundo com cerca de 10% de um núcleo do processador. **Falta**: ver no uso real e no celular.

## 28/12/2026 — Margem do orçamento: uma conta só, a do painel do Fernando

**Pedido do Fernando**: "ver o que a conversa com nome Divergência está fazendo, pois está com algum erro na parte financeira".

**O que estava errado (fatos)**
- Na conversa, a IA respondia a margem de contribuição da Política com a mão de obra valendo **zero**: o custo da hora não está no Formulário do CFO. A Negociação ao vivo, que ele usa como painel, tira também 20% de estrutura, RT e impostos. Os dois números não tinham como bater.
- O custo de cada serviço está no cadastro de itens copiado do Zoho e ninguém usava: a tela dizia "sem base".
- Diagnóstico, preços, fluxo de caixa e Painel do dono seguiam no imposto do Simples. Só a Negociação trocava na virada do ano.
- A lista da Negociação ao vivo abria vazia ("Zoho não conectado") desde que o Zoho foi desligado.

**O que mudou**
- **Uma conta só** (`domain/margem_orcamento.js`): venda − produtos − mão de obra − 20% de estrutura − RT e comissão − impostos. Vale na conversa, no Diagnóstico, na Base de preços e na Negociação. A margem da Política fica só para a faixa e a alçada, com esse nome.
- **Custo da mão de obra**: o cadastrado em cada serviço; sem ele, horas × custo da hora do formulário. Sem nenhum dos dois, a margem sai "parcial" e diz quanto falta. Nunca zero calado, e nunca trava.
- **RT**: dita por ele, vale a dele; sem isso, a resposta traz sem RT e com RT de 10%. O programa entrega a frase pronta (`margem.frase_pronta`), para nenhum modelo escolher o número errado.
- **Imposto pela data do faturamento** (hoje + 7 dias): até 31/12/2026, Simples; depois, 11,33% no produto e 2,65% no serviço, os da tela que ele validou em 30/09/2026. O que foi fechado em 2026 continua com o Simples. O contador ainda precisa confirmar.
- **Negociação ao vivo**: a lista traz os orçamentos do VEOS e a cópia dos do Zoho; item sem custo avisa em vez de travar; o orçamento do VEOS leva à ficha dele para gravar.

**Conferido com dados reais, sem publicar**: no orçamento da reclamação, os três números (com nota, antes dos impostos e Política) são iguais aos do painel dele. Dos 186 orçamentos com total, 110 têm algum item sem custo cadastrado: neles a margem sai como parcial.

**Sem teste de tela** pelo computador (regra dele: só quando pedir). As verificações automáticas do GitHub rodam a cada publicação.

## 28/12/2026 — orçamento igual ao do Zoho, centavo por centavo (no ar)

- **Causas das diferenças**: "Retomar do Zoho" trocava os preços pelos de hoje, transformava quantidade 0 em 1 e não trazia desconto, imposto nem ajuste; o CRM ignorava o ajuste e não tinha a folha no layout do Zoho.
- **No ar**: banco (`20261228200000`), função `api`, site `veos-v67` e programa do CRM (cópia anterior em `VOS-CRM/copias-seguranca`).
- **Conferido**: os 193 orçamentos do espelho dão o mesmo total no VEOS e no CRM; na tela publicada, um orçamento retomado deu o mesmo total, itens, desconto e ajuste (sem salvar). A folha do CRM foi conferida fora do site; falta abrir com login.
- **Falta**: orçamento sem cliente cadastrado não chega ao CRM (defeito antigo da ponte). Correção pronta e NÃO aplicada em `docs/PENDENTE_ponte_crm_sem_cliente.sql`.

## 28/12/2026 — Nenhum pedido sem retorno

**Pedido do Fernando**: "faça varredura por que o Muse não conseguiu fazer o que foi pedido e não notificou ou enviou o e-mail; esses erros não podem acontecer".

**Por que aconteceu (fatos)**
- O aviso ao Claude Code só saía quando a IA lembrava de chamar `veos_pedir_funcao_nova`. O VEOS registrava a falha e ninguém olhava.
- O teste do e-mail do cliente saiu do próprio Gmail da VOICE, que esconde a cópia do que manda para si mesmo. O Muse procurou duas vezes, não achou e parou calado. O endereço estava recebendo: o teste feito de fora e o código da Amazon chegaram.
- As contas antigas da Alexa ficaram na área de trabalho do Muse: não havia ferramenta para mandar a lista ao VEOS.
- A IA do painel dizia "lancei" ou "não consigo" e nada mais acontecia.
- Nenhum aparelho do Fernando tem os avisos ligados, então nem os alertas graves tinham para onde ir. E o VEOS os marcava como avisados mesmo assim.
- Alerta de uma vigia era fechado por outra em até 10 minutos (saúde do sistema e acesso do Muse), e alerta que voltava não avisava de novo.
- A rodada que manda os avisos era pulada quando alguém gravava algo nos 10 minutos anteriores, e por segundos de oscilação do agendador: em 7 dias rodou 553 vezes das 1.008 previstas, e um aviso levava 20 minutos, às vezes 60.
- Se o e-mail do aviso falhasse, falhava em silêncio. E ninguém contava a ele quando o pedido ficava pronto.
- O acesso do Muse ao VEOS tem validade e, ao vencer, só devolveria um erro mudo.

**O que mudou**
- **O VEOS confere sozinho** (`domain/pedidos_dono.js`, `_shared/pedidos.ts`, tabela `pedidos_avisos`, migração `20261228180000`). No painel, cada resposta é conferida na hora: disse que fez e não gravou, disse que não consegue, prometeu passar adiante e não passou, fez só uma parte, ou ele reclamou de algo. No Muse, no Claude e no ChatGPT, cada conversa é conferida 15 minutos depois de parar (45 se pode estar esperando resposta dele): a ferramenta recusou e a IA parou, procurou duas vezes e não achou, ou o pedido era para gravar e nada foi gravado.
- **O que não saiu vira pedido ao Claude Code**: demanda "[FUNÇÃO NOVA]" e e-mail para tecnologia@, sem depender da IA. Pedido repetido não duplica: passa na frente.
- **O e-mail só vale quando chega**: o VEOS confere a caixa e manda de novo (Brevo; depois também pelo Gmail) até ele entrar. Uma hora sem chegar vira alerta alto.
- **Ele fica sabendo**: tela Hoje, "O que você pediu" (o que ficou pronto, com "Certo", e o que ainda não saiu); uma linha na tela inicial; aviso no aparelho; a IA do painel conta no fim da resposta; o Muse e o Claude recebem um "RECADO DO VEOS PARA O DONO" junto da próxima chamada. Ferramenta: `veos_retorno_dos_pedidos`.
- **Conector**: toda ferramenta pede `pedido_do_dono` (as palavras dele) e cada chamada fica registrada, com o motivo da falha ou "voltou vazia". O erro ensina o próximo passo. As instruções foram reescritas com a regra nº 1 no começo e cabem inteiras (os aplicativos cortam perto de 4.000 letras).
- **Acesso que vence**: alerta 10 dias antes e botão "Tirar a validade" em Integrações, com o mesmo link. Depois de vencido, a IA recebe a explicação do que fazer, em vez de um erro.
- **E-mail do cliente**: `veos_testar_email_cliente` manda uma mensagem por fora do Gmail e espera chegar; busca vazia já explica o motivo provável. `veos_importar_contas_clientes` recebe a lista das contas antigas e guarda cada uma na ficha certa; na dúvida, pergunta.
- **Avisos no aparelho**: a tela inicial oferece "Receber avisos neste aparelho" enquanto eles estiverem desligados; ao ligar, chega um na hora, e a tela diz se o aparelho não aceitou. Sem aparelho ligado, o alerta espera em vez de contar como avisado. O que se resolveu e voltou avisa de novo (gatilho `alertas_que_volta`, migração `20261228190000`).
- **Um alerta não apaga o outro**: `VIGIAS_PROPRIAS` (`_shared/setores/varredura.ts`) lista as vigias; o teste `tests/ia/vigias.test.ts` barra uma vigia nova fora da lista. Pedido, compra, conta e pergunta de robô de teste não geram mais alerta. "A IA parou de responder" só é grave quando nenhum provedor respondeu.
- **Rodada dos avisos** (função `saude`): só ela conta para o intervalo, então roda de 10 em 10 minutos de verdade. A `ia-fila` (5 em 5) também manda os avisos altos: se uma parar, a outra avisa. Uma hora sem rodada vira alerta alto (migração `20261228193000`).
- **Parado por falta de algo**: `vigia-pedidos.mjs --esperar <id> "o que falta e com quem está"` mostra o motivo ao Fernando e manda o recado à IA que pode resolver. E `--uma-vez` lista tudo o que está aberto: antes, o que uma sessão lia e não terminava sumia da lista na seguinte.

**Limite conhecido**: o que a IA de fora nem manda ao VEOS, ele não tem como ver. E o Claude Code lê a fila quando o Fernando o abre (decisão dele de 25/12: sem rotina automática de IA).

## 28/12/2026 — Documentos organizados: a IA lê o índice, não tudo

**Pedido do Fernando**: usar a skill do Google que organiza os documentos, para as IAs não lerem tudo. É o OKF (Open Knowledge Format), com as skills oficiais `okf-consume` e `okf-generate`, instaladas neste computador para o Claude Code e o Codex.

- **Índice**: `docs/index.md`, uma linha por documento, gerado por `node scripts/gerar-indice-docs.mjs` a partir do cabeçalho de cada um.
- **Este arquivo** foi dividido por período em `docs/historico/`, sem mudar o texto das seções.
- **Instruções para as IAs**: `AGENTS.md` (Codex e outras) e `CLAUDE.md` (Claude Code), com a mesma regra.
- **Conferido**: formato validado sem erros, nenhum link quebrado e uma sessão nova do Claude achou a resposta abrindo só o documento certo.
- **Atenção**: a Matriz de acompanhamento é de 21/12 e está desatualizada; o painel de pendências mudou de 114 para 50 tópicos.

## 28/12/2026 — A IA faz o que ele pede: contas, agenda e e-mail dos clientes

**Pedido do Fernando**: "veja os e-mails de ajustes, e veja as requisições do Muse, do Claude e do Gemini: o que podemos melhorar". Foram lidos os pedidos da fila, as chamadas do Muse e do Claude (MCP) e as conversas dele com a IA do painel.

**O que estava errado (fatos)**
- A IA dizia "lancei a despesa" e gravava um registro solto, fora de Contas a pagar. Nenhuma IA tinha função de despesa que se repete, e a de conta a pagar era barrada por engano.
- O modelo mais fraco respondia quase tudo, com umas 80 ferramentas de uma vez (o Google recomenda de 10 a 20).
- Lia "8.200" como 8,20; marcou evento num dia que ninguém disse; perdia o assunto quando a pergunta mudava de setor; não sabia dizer onde tinha gravado; respondia "neste modo eu não executo".
- O Muse errava campo obrigatório sem saber quais eram as opções e não achava as conversas com a IA do painel.

**O que mudou**
- **Modelos** (`_shared/ia/provedores.ts`): pergunta de pessoa começa pelos fortes do nível gratuito (3.8 e 3.6, cerca de 20 chamadas por dia cada) e cai no leve quando a cota acaba; trabalho de fundo começa pelo leve. Modelo lotado ou lento não segura a resposta: se o forte não responder em 7 segundos (14 nas perguntas de análise), o leve entra junto e vale quem responder antes; quem falhou fica 10 minutos no fim da fila. Em 28/12, com o Google lotado, a espera era de 40 a 50 segundos sem isso. Continua sem custo.
- **Ferramentas por assunto** (`_shared/ia/assuntos.ts`): o básico mais as do assunto, no máximo 18. Se faltar, o próprio modelo pede (`outras_ferramentas`); se no meio de uma pergunta ele pedir para fazer, o modelo libera as que gravam (`fazer_no_veos`).
- **Travas contra invenção** (`_shared/ia/travas.ts`): dia, hora e valor só os que ele disse ou os de um e-mail lido na hora. Reunião não vira tarefa; conta a pagar não vira registro.
- **"Onde foi parar?"** (`_shared/ia/feitos.ts`, ferramenta `o_que_foi_feito`): lista o que a IA gravou, com a tela onde ver, e permite corrigir ou desfazer.
- **Conversa**: a IA lembra o que ele falou nas últimas 12 horas, em qualquer setor.
- **Contas** (`domain/contas_fluxos.js`): despesa que se repete, conta de uma vez só, mudar, encerrar e cancelar pela conversa. Confere antes para não repetir. O dia do vencimento vai de 1 a 31, e 31 é o último dia do mês (migração `20261228120000`).
- **E-mail da VOICE do cliente** (`domain/contas_email.js`, `api/contas_email.ts`): uma chamada acha ou cadastra o cliente, escolhe o endereço (prédio e número do apartamento, ou primeiro nome) e guarda na ficha, sem perguntar. Só pergunta quando há um cliente parecido.
- **Tela nova** Hoje → E-mails dos clientes (`#/emails-clientes`): uma linha por casa, com o código da Amazon à vista. É uma busca do Gmail da VOICE separada por endereço; nada é copiado para o banco.
- **MCP**: campo que falta volta com as opções e o formato (também em tarefas e cadastros internos); o robô de teste, pelo conector remoto, só vê os dados dele; `veos_conversas_diretores` mostra o que foi conversado com a IA do painel.
- **"Resposta pronta"** deixou de aparecer com o "!" vermelho, que parecia alarme.
- **Aviso "Agendamento … com falhas"** (migração `20261228150000`): só aparece quando a tarefa automática para de verdade (três rodadas seguidas, ou mais de 5% das rodadas do dia). Antes, uma rodada perdida e recuperada no minuto seguinte deixava o aviso aceso o dia inteiro.

**Conferido no ar em 28/12**
- Tela E-mails dos clientes, na conta dele: abriu com a casa que já tem endereço e o código da Amazon.
- Com o robô de teste, separado dos dados reais: criar o e-mail da casa numa chamada, pedir de novo sem duplicar, achar o cliente pelo endereço e ler a caixa; pelo conector remoto (o que o Muse usa), as seis ferramentas novas e o aviso de campo que falta.
- Conversa com a IA: "lança o aluguel de 8.200 todo último dia do mês" escolheu a conta que se repete, com o valor e o dia certos; "marca uma reunião com o fornecedor" fez perguntar o dia e a hora; "amanhã às 15h" marcou certo, lembrando do que veio antes; perguntado em outro setor, sabia da reunião.
- A conta fixa no último dia do mês foi testada direto no banco, com tudo desfeito (27 de 27): o robô não grava no caixa.

**Não testado** (combinado: só quando ele pedir): o uso dele no dia a dia, celular de verdade e o cadastro de verdade na Amazon.

## 26 a 28/12/2026 — Azul da VOICE, resposta calada e voz natural

**Pedido do Fernando**: o azul do logotipo junto do dourado na abertura, na tela inicial e na Órbita; uma voz que não pareça de IA; e a IA responder sem falar sozinha ("acaba me atrapalhando"), só com um botão para ouvir. Ele viu a página de aprovação e mandou publicar. Como não disse o número da voz, ficou a 1 (Acolhedora); ele troca no "⋯" da tela inicial.

- **Azul**: o contorno e a esfera do centro são ouro em cima e azul embaixo. Na abertura, a barra acende um clarão azul e o "O" sai azul, como no logotipo. Na Órbita, quem está em dia tem luzes azuis, e cada luz que chega ao centro abre uma onda azul. O ciano antigo saiu do sistema: agora existe um azul só (`--cyan`, no começo do `orbital.css`).
- **Resposta calada**: em todo lugar onde a IA responde (tela inicial, conversa da barra de baixo e modo voz) a resposta chega escrita, com "Ouvir" embaixo; o mesmo botão para. Saiu a opção "Responder em voz". Só a "Conversa contínua" do modo voz fala sozinha, porque ali ele está sem as mãos.
- **Voz natural** (`ui/fala.js`, `api/voz.ts`, `_shared/ia/fala.ts`): Gemini TTS no nível gratuito, seis vozes (três femininas, três masculinas). Começa a tocar enquanto o resto ainda chega. Umas 30 falas por dia; a partir de 30/01/2027, umas 20 (o Google desliga o terceiro modelo). Esse terceiro é o reserva: demora de 5 a 13 s para começar e só pega resposta curta. Um quarto modelo ficou de fora porque passou de 25 s numa resposta comum. Acabou a cota ou a internet, fala a voz do aparelho e o botão diz isso. Ouvir de novo a mesma resposta não gasta.
- **A resposta aparece sozinha**: numa conversa comprida, a tela inicial ficava parada no começo e a resposta chegava abaixo da parte visível (defeito antigo, que a voz disfarçava). Agora a conversa vai até o que chegou, o menu e o "⋯" ficam sempre à mão e "O que posso pedir" abre também no meio de uma conversa.
- **A voz não esconde ressalva**: quando a tela diz "nada foi executado", "não consultou nenhum dado" ou que há valor a conferir, a voz também diz.
- **Conversa contínua**: começa desligada em todos os aparelhos. A opção antiga só reabria o microfone e estava ligada no Chrome dele; mantida, o VEOS voltaria a falar sem ele pedir. Com ela ligada, a resposta fica na tela até ele começar a falar, e a pergunta que ele escreveu antes de abrir a tela de voz também é respondida falando. Fechar a conversa da barra de baixo cala a voz.
- **Defeitos antigos corrigidos**: a voz do aparelho partia "R$ 8.420,00" em duas frases ("8." e "420,00"); celular escrito "(47) 9 9999-1234", ou sem o DDD, passava sem máscara para a IA.
- **Banco**: nada mudou. A voz escolhida fica nos dados da conta dele no Supabase Auth.
- **Conferido no ar** (sem som, no Chrome dele): a voz natural começa de 1 a 3,5 s depois do toque; com nove pedidos juntos, o segundo modelo entrou no lugar do primeiro; a reserva começou em 11,5 s numa resposta de 295 letras. A última conversa dele, que é comprida, abre direto na última resposta, com o menu e o "⋯" à mão.
- **Não testado** (combinado: só quando ele pedir): celular de verdade, Safari e Firefox; e como a voz soa, que só ele pode dizer. Com som simulado, em 1440 × 900 e 390 × 844, conferi: chega calada, ouvir, parar, repetir sem gastar, conversa contínua, troca de voz, a reserva do aparelho, fala que cai no meio e conversa comprida.

## 26/12/2026 — Conversas: WhatsApp e Instagram na mesma tela

**Pedido do Fernando**: ligar o webhook da Meta e ter, no Comercial, uma tela só para os dois canais, com o desenho do WhatsApp do computador. Fica em Vender → Conversas (`#/conversas`), só para a direção.

- **Tela** (`js/ui/views/conversas.js`, `ui/conversa_entrada.js`, `ui/conversa_pecas.js`, `ui/gravador.js`, `css/conversas.css`): lista com filtros, etiquetas, fixar, silenciar e arquivar; texto, voz, foto, vídeo, documento, figurinha, contato e localização; responder, reagir, encaminhar, favoritar, pesquisar; respostas rápidas com "/", modelos aprovados e ficha do contato ligada ao cliente.
- **Servidor** (`_shared/conversas.ts`, `api/conversas.ts`, migração `20261226150000`): o webhook grava em `conversas` e `conversa_mensagens`; os arquivos vão para o balde privado `conversas`. A chave de cada envio impede mandar duas vezes.
- **Voz**: o Chrome grava webm, que o WhatsApp recusa; `domain/voz_ogg.js` troca para ogg no aparelho. No Instagram vai em wav.
- **Limites da Meta**: texto livre só até 24 h depois da última mensagem da pessoa (depois, modelo aprovado no WhatsApp; nada no Instagram); a API não faz ligação nem apaga a mensagem no celular da pessoa; no Instagram, só a reação de coração.
- **App publicado na Meta** (26/12/2026) com a política em `privacidade.html`. O número definitivo, +1 555-337-4153 (virtual, da Meta), está ligado no VEOS no lugar do de teste. Para o VEOS enxergar uma conta nova, o usuário do sistema precisa de acesso à **conta de mensagens** e também à conta do WhatsApp; só a segunda dá "does not exist".
- **Busca no Instagram** (28/12/2026, `buscarNoInstagram`): com a tela aberta, no máximo uma vez por minuto, o VEOS lê os directs e comentários dos últimos 7 dias e grava só o que falta. Antes da aprovação do app, a Meta não avisa de comentário e só mostra direct de quem tem função no app, na página ou na empresa. Provado: comentário de conta de fora e direct da conta pessoal do Fernando apareceram; direct de conta de fora, não.
- **Envio pelo Instagram provado** (28/12/2026): resposta a direct e resposta particular a comentário saíram do VEOS e foram vistas no Instagram.
- **Análise do app enviada à Meta** (28/12/2026): `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments` e Human Agent. A Meta fala em até 20 dias. O vídeo não mostra foto ou arquivo, mensagem apagada pela pessoa, nem resposta depois de 24 h; se recusarem, começar por aí.
- **Passo a passo, riscos e o que foi declarado à Meta**: `docs/META_INSTAGRAM_WHATSAPP.md`.
- **Falta**: o resultado da análise; enviar e receber no WhatsApp de verdade; a Meta liberar o nome do número (até 5 dias úteis); forma de pagamento no WhatsApp para a empresa iniciar conversa; trocar as chaves pelas definitivas.

## 26/12/2026 — Órbita nova e abertura escrita

**Pedido do Fernando**, sobre a tela Órbita: ouro fosco nas linhas, mais forte em quem tem pendência; símbolos mais bonitos; o contorno do centro como o botão de ligar do logo da VOICE. Ele viu o mockup, aprovou e pediu as linhas um pouco mais suaves. Pediu também a tela de carregamento com esse mesmo logo e VEOS embaixo, surgindo como se fosse escrito.

- **Linhas**: um fio liga cada setor ao centro, sempre à vista e suave. Quem tem pendência tem o fio mais forte, que respira e manda a luz até o contorno. Nenhum fio passa por cima de um nome.
- **Símbolos**: nove desenhos novos em dois tons, dentro de um medalhão (`js/ui/simbolos.js`; Phosphor, licença MIT).
- **Centro**: o contorno é o "O" da marca VOICE, aberto no alto, com a barra mais clara. A forma não muda; só a luz (ouvindo, pensando, falando). Vale em todas as telas onde o núcleo aparece e na marca do menu.
- **Abertura**: a luz escreve o contorno e a barra, a esfera acende e o nome sai letra por letra, no traço das letras da VOICE. No fim, o logo vira o centro vivo da primeira tela. Fica 1,9 s na tela, mesmo que o sistema carregue antes; se demorar mais, a luz continua dando a volta no contorno. O aviso de falha e o "Tentar de novo" continuam.
- **Banco e servidor**: nada mudou.
- **Não testado** (combinado: só quando ele pedir): as telas simuladas e os testes não foram rodados neste computador. Só olhei o desenho, em 1536 × 703 e 390 × 844, com dados simulados. Falta celular de verdade, Safari e Firefox.

## Mais antigo

Cada período fica em um arquivo. Abra só o que interessa.

- [25 de dezembro de 2026](historico/estado-2026-12-25.md): Desenho novo do painel, cadastro completo do cliente, backup da casa, caixa tecnologia@ e pedidos por e-mail.
- [21 a 24 de dezembro de 2026](historico/estado-2026-12-21-a-24.md): Diretores-agentes, catálogo único, varreduras por setor, busca, e-mail na Cloudflare, playbooks, instalações, ponte com o CRM e Muse.
- [Novembro de 2026](historico/estado-2026-11.md): Orçamento próprio, operação comercial, menu por áreas, fornecedores, MCP remoto, IA que executa, Brevo e Gmail.
- [Outubro de 2026](historico/estado-2026-10.md): Base com segurança, precificação do CFO, plano da VOICE, financeiro, motores de IA, setor comercial e Biblioteca.
- [30 de setembro de 2026](historico/estado-2026-09.md): Primeira publicação: Supabase, setores, ferramentas do CFO, espelho do Zoho e o que funcionava ou não na época.
