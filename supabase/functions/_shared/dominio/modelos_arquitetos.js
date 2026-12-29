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
// e-mail; um convite so. O ULTIMO PARAGRAFO antes do "Abraço" e o convite: nos e-mails bonitos ele vai para junto do botao. O que a VOICE faz
// sai das falas do Fernando (docs/conhecimento/instagram_videos_voice.md); nada de numero inventado.
export const MODELOS_ARQUITETO = [
  { id: "infraestrutura", rotulo: "O que prever na planta", duvida: "O que preciso deixar previsto no projeto elétrico e de dados para a automação funcionar depois?",
    assunto: "{{contato}}, isso já está na planta?",
    corpo: "Olá, {{contato}}!\n\nVi o projeto {{projeto_visto}} e um detalhe me chamou a atenção: {{detalhe}}.\n\nUma pergunta rápida: os eletrodutos, o neutro nos comandos e o lugar do rack já estão na planta? Com eles no projeto, a automação entra sem quebrar parede.\n\nNosso caderno técnico reúne tudo isso, com blocos para o CAD. Posso mostrar em 20 minutos, no escritório ou por vídeo?\n\nAbraço,\n{{remetente}}" },
  { id: "estetica", rotulo: "Parede limpa, sem brigar com o projeto", duvida: "A automação vai estragar o desenho das paredes e o acabamento?",
    assunto: "{{contato}}, quantos interruptores nessa parede?",
    corpo: "Olá, {{contato}}!\n\nEm projetos como {{projeto_visto}}, o acabamento é parte do desenho. E uma fila de interruptores estraga qualquer parede.\n\nA gente resolve isso junto com o projeto, antes da obra.\n\nPosso te mostrar em 20 minutos como a parede fica? Tem um horário na próxima semana?\n\nAbraço,\n{{remetente}}" },
  { id: "compatibilidade", rotulo: "Sistemas que conversam entre si", duvida: "E se cada equipamento for de uma marca e nada conversar?",
    assunto: "{{contato}}, três aplicativos para uma casa só?",
    corpo: "Olá, {{contato}}!\n\nAcontece muito em obra de alto padrão: um fornecedor entrega a luz, outro o som, outro a cortina. No fim, o morador tem três aplicativos e nenhum fala com o outro.\n\nA VOICE projeta e integra tudo como um sistema só, e responde pelo conjunto.\n\nPosso te mostrar em 20 minutos? Qual dia da próxima semana é melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "custo", rotulo: "Quanto reservar no orçamento", duvida: "Quanto devo reservar para a automação no orçamento da obra do cliente?",
    assunto: "{{contato}}, quanto reservar para automação?",
    corpo: "Olá, {{contato}}!\n\nQuando o cliente pergunta \"quanto custa automatizar?\", a resposta depende do que ele quer. Aí o arquiteto acaba reservando um valor no chute.\n\nTrês perguntas já aproximam do valor certo.\n\nPosso te mostrar em 20 minutos como separamos a automação por nível, para você conversar com o cliente com segurança?\n\nAbraço,\n{{remetente}}" },
  { id: "obra", rotulo: "Obra sem atraso e suporte depois", duvida: "Quem responde pela instalação e pelo suporte, e como isso não atrasa a obra?",
    assunto: "{{contato}}, em que hora da obra a automação entra?",
    corpo: "Olá, {{contato}}!\n\nDuas preocupações de quem projeta: a automação atrasar a obra e ninguém atender quando algo falha depois da entrega.\n\nPor isso a VOICE entra em quatro momentos, junto com a sua equipe, e continua responsável pelo suporte depois.\n\nPosso te mostrar esse cronograma em 20 minutos? Se a obra já começou, me diga em que fase está.\n\nAbraço,\n{{remetente}}" },
  { id: "cliente_pediu", rotulo: "Cliente pediu casa inteligente", duvida: "Meu cliente pediu casa inteligente e não quero depender de quem não conheço.",
    assunto: "{{contato}}, seu cliente pediu casa inteligente?",
    corpo: "Olá, {{contato}}!\n\nQuando o cliente pede \"casa inteligente\" no meio do projeto, sobra para o arquiteto achar alguém de confiança.\n\nA VOICE pode ser essa pessoa: atendemos o cliente e entregamos a proposta técnica. O escritório continua conduzindo o projeto.\n\nPosso me apresentar em 20 minutos? Qual dia fica bom?\n\nAbraço,\n{{remetente}}" },
  { id: "retomada", rotulo: "Segundo toque (sem resposta)", duvida: "Retomar quem não respondeu ao primeiro e-mail, sem insistir.",
    assunto: "{{contato}}, deixo o caderno técnico com você?",
    corpo: "Olá, {{contato}}!\n\nSei que a agenda de obra é corrida, então vou direto: posso só enviar o caderno técnico, com o que prever na planta e os blocos para o CAD. Sem reunião.\n\nSe preferir conversar, bastam 20 minutos. Qual dos dois é melhor para você?\n\nAbraço,\n{{remetente}}" },
];

export const AVISO_SAIR = "\n\nSe preferir não receber mais contato, é só me avisar.";

/** Preenche as variaveis; o que falta fica entre colchetes para a pessoa completar antes de enviar. */
export function modeloPreenchido(modelo, vars = {}) {
  const sub = (t) => String(t).replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] && String(vars[k]).trim()) || `[${k.replace(/_/g, " ")}]`);
  return { assunto: sub(modelo.assunto), corpo: sub(modelo.corpo) + AVISO_SAIR };
}

// O desenho de cada e-mail (montarEmail em domain/email_visual.js): estilo que ja vem escolhido (a tela deixa trocar), titulo em duas linhas,
// a foto do ambiente (revista e noite), a planta (prancha) e a lista. "titulos" troca o titulo conforme o estilo. O botao abre o WhatsApp da
// VOICE com a mensagem pronta: o arquiteto responde com um toque.
const pedido = (rotulo, mensagem) => ({ rotulo, mensagem: `Olá! Recebi o e-mail da VOICE ${mensagem}` });
const l = (titulo, texto) => ({ titulo, texto });
const VISUAL = {
  infraestrutura: { chamada: pedido("Quero o caderno técnico", "e quero o caderno técnico de infraestrutura para automação."),
    visual: { estilo: "prancha", titulo: "Três itens para prever", destaque: "antes da alvenaria", titulos: { revista: ["A parede limpa", "começa na planta."], noite: ["Do dia para a noite", "em um toque"] }, ambiente: "sala", planta: "dutos", previa: "Eletrodutos, neutro e rack: o que prever agora.",
      linhas: [l("Eletrodutos", "Caminho livre do quadro até cada comando, cortina e caixa de som."), l("Neutro nos comandos", "Sem ele, boa parte dos interruptores inteligentes não funciona."), l("Rack e rede", "Lugar ventilado para os equipamentos e cabo de rede até as TVs.")] } },
  estetica: { chamada: pedido("Marcar 20 minutos", "sobre automação e acabamento e quero marcar 20 minutos."),
    visual: { estilo: "revista", titulo: "O projeto aparece.", destaque: "A tecnologia, não.", ambiente: "sala", planta: "limpa", previa: "Poucos comandos, acabamento que combina, o resto embutido.",
      linhas: [l("Poucos comandos", "Um ponto chama a cena inteira, no lugar de uma fila de interruptores."), l("Acabamento do projeto", "Comandos em cores e materiais que combinam com o ambiente."), l("O resto embutido", "Equipamentos no rack. No ambiente ficam a luz, o som e o conforto.")] } },
  compatibilidade: { chamada: pedido("Marcar 20 minutos", "sobre integração dos sistemas e quero marcar 20 minutos."),
    visual: { estilo: "noite", titulo: "Uma frase.", destaque: "A casa inteira responde.", ambiente: "jantar", planta: "cenas", previa: "Luz, som, cortina e rede no mesmo comando.",
      linhas: [l("Alexa, cinema", "A TV liga, a luz baixa e a sala fica pronta para o filme."), l("Alexa, jantar", "A mesa acende e o resto da casa fica suave."), l("Alexa, boa noite", "Tudo apaga, ambiente por ambiente. Só a suíte espera por você.")] } },
  custo: { chamada: pedido("Marcar 20 minutos", "sobre quanto reservar para automação e quero marcar 20 minutos."),
    visual: { estilo: "revista", titulo: "Quanto reservar,", destaque: "sem chutar.", ambiente: "jantar", planta: "limpa", previa: "Três perguntas que ajudam a chegar no valor certo.",
      linhas: [l("Quantos ambientes?", "Só a área social, ou a casa inteira."), l("O que entra?", "Luz, cortina, som, clima, câmeras e rede somam de formas diferentes."), l("Com cabo ou sem fio?", "Depende da fase da obra e do que já está previsto na planta.")] } },
  obra: { chamada: pedido("Marcar 20 minutos", "sobre obra e suporte e quero marcar 20 minutos."),
    visual: { estilo: "prancha", titulo: "Cada etapa", destaque: "na hora certa da obra", ambiente: "suite", planta: "limpa", ordem: true, previa: "Os quatro momentos em que a automação entra na obra.",
      linhas: [l("Estrutura", "Cabos e eletrodutos, no início da obra."), l("Instalação", "Dispositivos, rede e TVs, junto com a marcenaria e a marmoraria."), l("Configuração", "No fim da obra: cenas prontas e comandos de voz com nome certo."), l("Personalização", "Depois da mudança, voltamos para ajustar à rotina de quem mora.")] } },
  cliente_pediu: { chamada: pedido("Falar com a VOICE", "e tenho um cliente pedindo casa inteligente."),
    visual: { estilo: "revista", titulo: "Seu cliente pediu", destaque: "casa inteligente?", ambiente: "suite", planta: "limpa", ordem: true, previa: "Você conduz o projeto; a parte técnica fica com a gente.",
      linhas: [l("Ouvimos o morador", "Uma entrevista para entender rotina, prioridades e o que ele espera sentir."), l("Entregamos a proposta técnica", "Por ambiente, para você conferir com o projeto."), l("O escritório conduz", "Nada muda no desenho sem passar por você.")] } },
  retomada: { chamada: pedido("Quero o caderno técnico", "e quero o caderno técnico de infraestrutura para automação."),
    visual: { estilo: "prancha", titulo: "O caderno técnico,", destaque: "sem reunião", ambiente: "sala", planta: "limpa", previa: "Posso só enviar o caderno, sem reunião." } },
};
for (const m of MODELOS_ARQUITETO) Object.assign(m, VISUAL[m.id], { titulo: `${VISUAL[m.id].visual.titulo} ${VISUAL[m.id].visual.destaque}` });

/** O modelo a que um assunto pertence ("Marina, isso já está na planta?"): no envio pelo VEOS, o e-mail sai com o desenho do modelo. */
export function modeloDoAssunto(assunto) {
  const fim = (t) => String(t ?? "").replace(/^[^,]*,/, "").replace(/\s+/g, " ").trim().toLowerCase(), a = fim(assunto);
  return a ? MODELOS_ARQUITETO.find((m) => fim(m.assunto) === a) ?? null : null;
}
