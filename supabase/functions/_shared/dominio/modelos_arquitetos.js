// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/modelos_arquitetos.js - nao editar a mao.
// MODELOS DE CHAMADA PARA ARQUITETOS (sem DOM): cada modelo responde UMA duvida tipica de quem projeta e
// termina com um unico convite: reuniao curta (cafe tecnico de 20 a 40 min). Ficam como PROPOSTA ate o
// Fernando aprovar o tom. Regras: 1:1 e personalizado; nada de preco, prazo ou comissao inventados;
// comissao/RT so depois do advogado (BIB-0105); sempre com a opcao de nao receber mais contato.
//
// De onde vieram as duvidas (pesquisa de 12/11/2026, trabalhos academicos e blogs do setor; NAO ha pesquisa
// com arquitetos, entao sao HIPOTESES a validar nas primeiras conversas):
//  - infraestrutura prevista ja no projeto eletrico/dados, senao se perde o potencial do sistema;
//  - compatibilizacao projeto x obra e equipamentos que nao conversam entre si;
//  - custo percebido como "artigo de luxo" e duvida de quanto reservar;
//  - pouca mao de obra especializada e falta de padrao entre solucoes (quem responde pela obra e pelo suporte);
//  - estetica: casas novas ja saem sem interruptores tradicionais (paineis limpos, sensores ocultos).

// Texto refeito em 29/12/2026 (estudo em docs/conhecimento/email_que_vende.md): assunto curto, com o nome e uma pergunta; uma ideia por
// e-mail; um convite so. O que a VOICE faz sai das falas do Fernando (docs/conhecimento/instagram_videos_voice.md); nada de numero inventado.
export const MODELOS_ARQUITETO = [
  { id: "infraestrutura", rotulo: "O que prever na planta", duvida: "O que preciso deixar previsto no projeto elétrico e de dados para a automação funcionar depois?",
    assunto: "{{contato}}, isso já está na planta?",
    corpo: "Olá, {{contato}}!\n\nVi o projeto {{projeto_visto}} e um detalhe me chamou a atenção: {{detalhe}}.\n\nUma pergunta rápida: os eletrodutos, o neutro nos comandos e o lugar do rack já estão na planta? Quando estão, a automação entra sem quebrar parede.\n\nMontamos um caderno técnico com tudo isso, com blocos para o CAD. Posso deixar com você e mostrar em 20 minutos, no escritório ou por vídeo?\n\nQual dia da próxima semana fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "estetica", rotulo: "Parede limpa, sem brigar com o projeto", duvida: "A automação vai estragar o desenho das paredes e o acabamento?",
    assunto: "{{contato}}, quantos interruptores nessa parede?",
    corpo: "Olá, {{contato}}!\n\nEm projetos como {{projeto_visto}}, o acabamento é parte do desenho. E uma fila de interruptores estraga qualquer parede.\n\nA gente resolve isso junto com o projeto: poucos pontos de comando, com acabamento que combina com o ambiente, e o resto embutido.\n\nPosso te mostrar exemplos reais em 20 minutos? Tem um horário na próxima semana?\n\nAbraço,\n{{remetente}}" },
  { id: "compatibilidade", rotulo: "Sistemas que conversam entre si", duvida: "E se cada equipamento for de uma marca e nada conversar?",
    assunto: "{{contato}}, três aplicativos para uma casa só?",
    corpo: "Olá, {{contato}}!\n\nAcontece muito em obra de alto padrão: um fornecedor entrega a luz, outro o som, outro a cortina. No fim, o morador tem três aplicativos e nenhum fala com o outro.\n\nA VOICE projeta e integra tudo como um sistema só, e responde pelo conjunto.\n\nPosso te mostrar como funciona em 20 minutos e ver se serve para o próximo projeto de vocês?\n\nQual dia da próxima semana é melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "custo", rotulo: "Quanto reservar no orçamento", duvida: "Quanto devo reservar para a automação no orçamento da obra do cliente?",
    assunto: "{{contato}}, quanto reservar para automação?",
    corpo: "Olá, {{contato}}!\n\nQuando o cliente pergunta \"quanto custa automatizar?\", a resposta depende do que ele quer. Só luz e cortina é bem diferente da casa inteira. Aí o arquiteto acaba reservando um valor no chute.\n\nPosso te mostrar em 20 minutos como separamos a automação por nível, para você conversar com o cliente com segurança e sem prometer o que não cabe.\n\nQue tal na próxima semana?\n\nAbraço,\n{{remetente}}" },
  { id: "obra", rotulo: "Obra sem atraso e suporte depois", duvida: "Quem responde pela instalação e pelo suporte, e como isso não atrasa a obra?",
    assunto: "{{contato}}, em que hora da obra a automação entra?",
    corpo: "Olá, {{contato}}!\n\nDuas preocupações de quem projeta: a automação atrasar a obra e ninguém atender quando algo falha depois da entrega.\n\nPor isso a VOICE entra em quatro momentos, cada um no tempo certo da obra, e continua responsável pelo suporte depois.\n\nPosso te mostrar esse cronograma em 20 minutos? Tem um horário na próxima semana?\n\nAbraço,\n{{remetente}}" },
  { id: "cliente_pediu", rotulo: "Cliente pediu casa inteligente", duvida: "Meu cliente pediu casa inteligente e não quero depender de quem não conheço.",
    assunto: "{{contato}}, seu cliente pediu casa inteligente?",
    corpo: "Olá, {{contato}}!\n\nQuando o cliente pede \"casa inteligente\" no meio do projeto, sobra para o arquiteto achar alguém de confiança.\n\nA VOICE pode ser essa pessoa: atendemos o cliente, entregamos a proposta técnica, e o escritório continua conduzindo o projeto.\n\nPosso me apresentar em 20 minutos? Qual dia fica bom?\n\nAbraço,\n{{remetente}}" },
  { id: "retomada", rotulo: "Segundo toque (sem resposta)", duvida: "Retomar quem não respondeu ao primeiro e-mail, sem insistir.",
    assunto: "{{contato}}, deixo o caderno técnico com você?",
    corpo: "Olá, {{contato}}!\n\nSei que a agenda de obra é corrida, então vou direto: posso só enviar o caderno técnico de infraestrutura para automação, sem reunião.\n\nSe preferir conversar, bastam 20 minutos. Qual dos dois é melhor para você?\n\nAbraço,\n{{remetente}}" },
];

export const AVISO_SAIR = "\n\nSe preferir não receber mais contato, é só me avisar.";

/** Preenche as variaveis; o que falta fica entre colchetes para a pessoa completar antes de enviar. */
export function modeloPreenchido(modelo, vars = {}) {
  const sub = (t) => String(t).replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] && String(vars[k]).trim()) || `[${k.replace(/_/g, " ")}]`);
  return { assunto: sub(modelo.assunto), corpo: sub(modelo.corpo) + AVISO_SAIR };
}

// O desenho de cada e-mail (montarEmail em domain/email_visual.js): titulo em duas linhas, uma frase, a planta animada, cartoes com foto
// e o P.S. O botao abre o WhatsApp da VOICE com a mensagem pronta: o arquiteto responde com um toque.
const pedido = (rotulo, mensagem) => ({ rotulo, mensagem: `Olá! Recebi o e-mail da VOICE ${mensagem}` });
const VISUAL = {
  infraestrutura: { titulo: "O que prever na planta para a automação funcionar", chamada: pedido("Quero o caderno técnico", "e quero o caderno técnico de infraestrutura para automação."),
    visual: { titulo: "A automação começa", destaque: "na sua planta", frase: "Três itens previstos agora evitam quebrar parede depois.", imagem: "dutos", previa: "Eletrodutos, neutro e rack: o que prever agora.", sobre: "O que deixar previsto",
      linhas: [{ foto: "jantar", titulo: "Eletrodutos", texto: "Caminho livre do quadro até cada comando, cortina e caixa de som." }, { foto: "suite", titulo: "Neutro nos comandos", texto: "Sem ele, boa parte dos interruptores inteligentes não funciona." }, { foto: "rack", titulo: "Rack e rede", texto: "Um lugar ventilado para os equipamentos e cabo de rede até as TVs." }],
      ps: "O caderno já vem com os blocos para o CAD. É abrir e usar no próximo projeto." } },
  estetica: { titulo: "Parede limpa: automação sem brigar com o projeto", chamada: pedido("Marcar 20 minutos", "sobre automação e acabamento e quero marcar 20 minutos."),
    visual: { titulo: "O projeto aparece.", destaque: "A tecnologia, não.", frase: "Menos pontos na parede e uma cena para cada momento.", imagem: "voz", previa: "Poucos comandos, acabamento que combina, o resto embutido.", sobre: "Como a automação some",
      linhas: [{ foto: "suite", titulo: "Poucos comandos", texto: "Um ponto chama a cena inteira, no lugar de uma fila de interruptores." }, { foto: "cozinha", titulo: "Acabamento do projeto", texto: "Comandos em cores e materiais que combinam com o ambiente." }, { foto: "sala", titulo: "O resto embutido", texto: "Equipamentos no rack. No ambiente fica só a luz, o som e o conforto." }],
      ps: "Se quiser, traga um projeto em andamento e olhamos juntos parede por parede." } },
  compatibilidade: { titulo: "Luz, som, cortina e rede em um só comando", chamada: pedido("Marcar 20 minutos", "sobre integração dos sistemas e quero marcar 20 minutos."),
    visual: { titulo: "Uma frase.", destaque: "A casa inteira responde.", frase: "Luz, som, cortina, clima e rede como um sistema só.", imagem: "voz", previa: "Luz, som, cortina e rede no mesmo comando.", sobre: "Uma cena para cada momento",
      linhas: [{ foto: "sala", titulo: "Alexa, cinema", texto: "A TV liga, a luz baixa e a sala fica pronta para o filme." }, { foto: "jantar", titulo: "Alexa, jantar", texto: "A mesa acende e o resto da casa fica suave." }, { foto: "suite", titulo: "Alexa, boa noite", texto: "Tudo apaga, ambiente por ambiente. Só a suíte espera por você." }],
      ps: "Um sistema só também quer dizer um telefone só quando precisar de suporte." } },
  custo: { titulo: "Quanto reservar para automação no orçamento", chamada: pedido("Marcar 20 minutos", "sobre quanto reservar para automação e quero marcar 20 minutos."),
    visual: { titulo: "Quanto reservar", destaque: "sem chutar", frase: "Três perguntas ajudam a chegar perto do valor certo.", imagem: "casa", previa: "Três perguntas que ajudam a chegar no valor certo.", sobre: "O que muda o valor",
      linhas: [{ foto: "sala", titulo: "Quantos ambientes?", texto: "Só a área social, ou a casa inteira." }, { foto: "cozinha", titulo: "O que entra?", texto: "Luz, cortina, som, clima, câmeras e rede somam de formas diferentes." }, { foto: "rack", titulo: "Com cabo ou sem fio?", texto: "Depende da fase da obra e do que já está previsto na planta." }],
      ps: "Com essas três respostas já dá para conversar com o cliente antes de pedir orçamento." } },
  obra: { titulo: "Automação sem atrasar a obra e com suporte depois", chamada: pedido("Marcar 20 minutos", "sobre obra e suporte e quero marcar 20 minutos."),
    visual: { titulo: "Cada etapa", destaque: "na hora certa da obra", frase: "Quatro momentos, junto com a sua equipe, sem travar ninguém.", imagem: "dutos", previa: "Os quatro momentos em que a automação entra na obra.", sobre: "Os quatro momentos",
      linhas: [{ foto: "rack", titulo: "Estrutura", texto: "Cabos e eletrodutos, no início da obra." }, { foto: "cozinha", titulo: "Instalação", texto: "Dispositivos, rede e TVs, junto com a marcenaria e a marmoraria." }, { foto: "jantar", titulo: "Configuração", texto: "No fim da obra: cenas prontas e comandos de voz com nome certo." }, { foto: "suite", titulo: "Personalização", texto: "Depois da mudança, voltamos para ajustar à rotina de quem mora." }],
      ps: "Se a obra já começou, também dá: me diga em que fase está e eu digo o que ainda cabe." } },
  cliente_pediu: { titulo: "Seu cliente pediu casa inteligente?", chamada: pedido("Falar com a VOICE", "e tenho um cliente pedindo casa inteligente."),
    visual: { titulo: "Seu cliente pediu", destaque: "casa inteligente?", frase: "Você conduz o projeto. A parte técnica fica com a gente.", imagem: "voz", previa: "Você conduz o projeto; a parte técnica fica com a gente.", sobre: "Como dividimos",
      linhas: [{ foto: "sala", titulo: "Ouvimos o morador", texto: "Uma entrevista para entender rotina, prioridades e o que ele espera sentir." }, { foto: "escritorio", titulo: "Entregamos a proposta técnica", texto: "Por ambiente, para você conferir com o projeto." }, { foto: "jantar", titulo: "O escritório conduz", texto: "Nada muda no desenho sem passar por você." }],
      ps: "Pode encaminhar este e-mail ao cliente: a planta acima mostra a ideia em segundos." } },
  retomada: { titulo: "Caderno técnico de infraestrutura, sem reunião", chamada: pedido("Quero o caderno técnico", "e quero o caderno técnico de infraestrutura para automação."),
    visual: { titulo: "O caderno técnico,", destaque: "sem reunião", frase: "O que prever na planta, com os blocos para o CAD.", imagem: "dutos", previa: "Posso só enviar o caderno, sem reunião." } },
};
for (const m of MODELOS_ARQUITETO) Object.assign(m, VISUAL[m.id]);
