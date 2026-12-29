// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/modelos_arquitetos.js - nao editar a mao.
// MODELOS DE CHAMADA PARA ARQUITETOS (sem DOM): cada modelo responde UMA duvida tipica de quem projeta e
// termina com um unico convite, o da campanha "O calunga azul" (pedido do Fernando, 29/12/2026): um tecnico da VOICE vai ao escritorio por
// duas horas, de graca, responde as duvidas e analisa um projeto (Balneario Camboriu). Regras: 1:1 e personalizado; nada de preco, prazo ou comissao inventados;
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
  { id: "convite", rotulo: "O convite das duas horas", duvida: "Quem vem, quanto tempo leva e quanto custa?",
    assunto: "{{contato}}, duas horas com um técnico aí?",
    corpo: "Olá, {{contato}}!\n\nTenho um convite simples: um técnico da VOICE vai ao seu escritório, fica duas horas, responde às dúvidas da equipe sobre automação e analisa um projeto de vocês. Não custa nada.\n\nCostuma ajudar com o que aparece tarde demais na obra: cortineiro raso, rack sem lugar, parede com interruptor demais.\n\nTerça ou quinta da próxima semana, à tarde, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "gesso", rotulo: "Cinco perguntas antes do gesso", duvida: "O que preciso resolver antes de o forro fechar?",
    assunto: "{{contato}}, antes de fechar o gesso",
    corpo: "Olá, {{contato}}!\n\nDepois que o forro fecha, cada resposta custa uma abertura. Antes, custa uma pergunta. Estas cinco valem a pena agora:\n\nFicou alguma sem resposta em um projeto de vocês? Um técnico nosso vai aí e responde com a planta aberta. Duas horas, sem custo. Qual dia é melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "infraestrutura", rotulo: "O que prever na planta", duvida: "O que preciso deixar previsto no projeto elétrico e de dados para a automação funcionar depois?",
    assunto: "{{contato}}, isso já está na planta?",
    corpo: "Olá, {{contato}}!\n\nVi o projeto {{projeto_visto}} e um detalhe me chamou a atenção: {{detalhe}}.\n\nUma pergunta rápida: os eletrodutos, o neutro nos comandos e o lugar do rack já estão na planta? Com eles no projeto, a automação entra sem quebrar parede.\n\nUm técnico nosso pode ir ao seu escritório: são duas horas, sem custo, com um projeto de vocês na mesa. Terça ou quinta da próxima semana, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "estetica", rotulo: "Parede limpa, sem brigar com o projeto", duvida: "A automação vai estragar o desenho das paredes e o acabamento?",
    assunto: "{{contato}}, quantos interruptores nessa parede?",
    corpo: "Olá, {{contato}}!\n\nEm projetos como {{projeto_visto}}, o acabamento é parte do desenho. E uma fila de interruptores estraga qualquer parede.\n\nVários comandos cabem numa tecla só, se isso entrar no projeto antes da obra.\n\nUm técnico nosso pode ir ao seu escritório: são duas horas, sem custo, com um projeto de vocês na mesa. Terça ou quinta da próxima semana, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "compatibilidade", rotulo: "Sistemas que conversam entre si", duvida: "E se cada equipamento for de uma marca e nada conversar?",
    assunto: "{{contato}}, três aplicativos para uma casa só?",
    corpo: "Olá, {{contato}}!\n\nAcontece muito em obra de alto padrão: um fornecedor entrega a luz, outro o som, outro a cortina. No fim, o morador tem três aplicativos e nenhum fala com o outro. E, quando a internet cai, ninguém sabe o que continua funcionando.\n\nA VOICE projeta e integra tudo como um sistema só, e responde pelo conjunto.\n\nUm técnico nosso pode ir ao seu escritório: são duas horas, sem custo, com um projeto de vocês na mesa. Terça ou quinta da próxima semana, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "custo", rotulo: "Quanto reservar no orçamento", duvida: "Quanto devo reservar para a automação no orçamento da obra do cliente?",
    assunto: "{{contato}}, quanto reservar para automação?",
    corpo: "Olá, {{contato}}!\n\nQuando o cliente pergunta \"quanto custa automatizar?\", a resposta depende do que ele quer. Aí o arquiteto acaba reservando um valor no chute.\n\nTrês perguntas já aproximam do valor certo.\n\nUm técnico nosso pode ir ao seu escritório: são duas horas, sem custo, com um projeto de vocês na mesa. Terça ou quinta da próxima semana, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "obra", rotulo: "Obra sem atraso e suporte depois", duvida: "Quem responde pela instalação e pelo suporte, e como isso não atrasa a obra?",
    assunto: "{{contato}}, em que hora da obra a automação entra?",
    corpo: "Olá, {{contato}}!\n\nDuas preocupações de quem projeta: a automação atrasar a obra e ninguém atender quando algo falha depois da entrega.\n\nPor isso a VOICE entra em quatro momentos, junto com a sua equipe, e continua responsável pelo suporte depois.\n\nUm técnico nosso pode ir ao seu escritório: são duas horas, sem custo, com um projeto de vocês na mesa. Terça ou quinta da próxima semana, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "cliente_pediu", rotulo: "Cliente pediu casa inteligente", duvida: "Meu cliente pediu casa inteligente e não quero depender de quem não conheço.",
    assunto: "{{contato}}, seu cliente pediu casa inteligente?",
    corpo: "Olá, {{contato}}!\n\nQuando o cliente pede \"casa inteligente\" no meio do projeto, sobra para o arquiteto achar alguém de confiança.\n\nA VOICE pode ser essa pessoa: atendemos o cliente e entregamos a proposta técnica. O escritório continua conduzindo o projeto.\n\nUm técnico nosso pode ir ao seu escritório: são duas horas, sem custo, com um projeto de vocês na mesa. Terça ou quinta da próxima semana, qual fica melhor?\n\nAbraço,\n{{remetente}}" },
  { id: "retomada", rotulo: "Último toque (sem resposta)", duvida: "Encerrar com quem não respondeu, deixando o convite aberto.",
    assunto: "{{contato}}, fica o convite",
    corpo: "Olá, {{contato}}!\n\nEste é o meu último e-mail sobre o assunto. O convite continua valendo: duas horas com um técnico da VOICE no seu escritório, com um projeto de vocês na mesa. Sem custo.\n\nQuando aparecer aquele projeto com dúvida, é só me chamar.\n\nAbraço,\n{{remetente}}" },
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
const DUAS_HORAS = pedido("Escolher o dia", "e quero marcar as duas horas com o técnico no meu escritório.");
const l = (titulo, texto) => ({ titulo, texto });
const VISUAL = {
  convite: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "pinca", titulo: "Coloque este calunga", destaque: "no seu projeto.", titulos: { revista: ["Duas horas", "na sua mesa."], prancha: ["Duas horas", "na sua mesa"], noite: ["Duas horas", "na sua mesa."] }, ambiente: "sala", planta: "limpa", previa: "Um técnico, todas as dúvidas e um projeto de vocês. Sem custo." } },
  gesso: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "gesso", titulo: "Segura", destaque: "o gesso.", ambiente: "jantar", planta: "dutos", ordem: true, previa: "Cinco perguntas que valem a pena agora.",
      linhas: [l("Onde a cortina se esconde?", "Cortineiro com folga e energia na ponta do trilho."), l("Quantas teclas nesta parede?", "Uma tecla de cena pode acender vários ambientes."), l("Onde mora o rack?", "Com ventilação, energia e acesso."), l("O que funciona sem internet?", "Depende do sistema que entrou no projeto."), l("Por onde passa o som?", "Espaço acima do forro e cabo lançado antes.")] } },
  infraestrutura: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "projeto", titulo: "Três itens para prever", destaque: "antes da alvenaria.", titulos: { revista: ["A parede limpa", "começa na planta."], prancha: ["Três itens para prever", "antes da alvenaria"], noite: ["Do dia para a noite", "em um toque"] }, ambiente: "sala", planta: "dutos", previa: "Eletrodutos, neutro e rack: o que prever agora.",
      linhas: [l("Eletrodutos", "Caminho livre do quadro até cada comando, cortina e caixa de som."), l("Neutro nos comandos", "Sem ele, boa parte dos interruptores inteligentes não funciona."), l("Rack e rede", "Lugar ventilado para os equipamentos e cabo de rede até as TVs.")] } },
  estetica: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "teclas", titulo: "A parede", destaque: "era bonita.", titulos: { revista: ["O projeto aparece.", "A tecnologia, não."], prancha: ["O projeto aparece.", "A tecnologia, não."], noite: ["O projeto aparece.", "A tecnologia, não."] }, ambiente: "sala", planta: "limpa", previa: "Poucos comandos, acabamento que combina, o resto embutido.",
      linhas: [l("Poucos comandos", "Um ponto chama a cena inteira, no lugar de uma fila de interruptores."), l("Acabamento do projeto", "Comandos em cores e materiais que combinam com o ambiente."), l("O resto embutido", "Equipamentos no rack. No ambiente ficam a luz, o som e o conforto.")] } },
  compatibilidade: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "internet", titulo: "A internet caiu.", destaque: "E a casa?", titulos: { revista: ["Uma frase.", "A casa inteira responde."], prancha: ["Uma frase.", "A casa inteira responde."], noite: ["Uma frase.", "A casa inteira responde."] }, ambiente: "jantar", planta: "cenas", previa: "Três fornecedores, três aplicativos. Dá para evitar no projeto.",
      linhas: [l("Um projeto só", "Luz, som, cortina e rede pensados juntos, com um responsável."), l("Um aplicativo só", "O morador não precisa lembrar qual abrir."), l("E sem internet?", "Com central na casa, interruptor e cena continuam. Comando de voz, em geral, para.")] } },
  custo: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "duas", titulo: "Quanto reservar,", destaque: "sem chutar.", titulos: { revista: ["Quanto reservar,", "sem chutar."], prancha: ["Quanto reservar,", "sem chutar."], noite: ["Quanto reservar,", "sem chutar."] }, ambiente: "jantar", planta: "limpa", previa: "Três perguntas que ajudam a chegar no valor certo.",
      linhas: [l("Quantos ambientes?", "Só a área social, ou a casa inteira."), l("O que entra?", "Luz, cortina, som, clima, câmeras e rede somam de formas diferentes."), l("Com cabo ou sem fio?", "Depende da fase da obra e do que já está previsto na planta.")] } },
  obra: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "gesso", titulo: "Cada etapa", destaque: "na hora certa.", titulos: { revista: ["Cada etapa", "na hora certa da obra"], prancha: ["Cada etapa", "na hora certa da obra"], noite: ["Cada etapa", "na hora certa da obra"] }, ambiente: "suite", planta: "limpa", ordem: true, previa: "Os quatro momentos em que a automação entra na obra.",
      linhas: [l("Estrutura", "Cabos e eletrodutos, no início da obra."), l("Instalação", "Dispositivos, rede e TVs, junto com a marcenaria e a marmoraria."), l("Configuração", "No fim da obra: cenas prontas e comandos de voz com nome certo."), l("Personalização", "Depois da mudança, voltamos para ajustar à rotina de quem mora.")] } },
  cliente_pediu: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "pinca", titulo: "Seu cliente pediu", destaque: "casa inteligente?", titulos: { revista: ["Seu cliente pediu", "casa inteligente?"], prancha: ["Seu cliente pediu", "casa inteligente?"], noite: ["Seu cliente pediu", "casa inteligente?"] }, ambiente: "suite", planta: "limpa", ordem: true, previa: "Você conduz o projeto; a parte técnica fica com a gente.",
      linhas: [l("Ouvimos o morador", "Uma entrevista para entender rotina, prioridades e o que ele espera sentir."), l("Entregamos a proposta técnica", "Por ambiente, para você conferir com o projeto."), l("O escritório conduz", "Nada muda no desenho sem passar por você.")] } },
  retomada: { chamada: DUAS_HORAS,
    visual: { estilo: "maquete", maquete: "mesa", titulo: "A visita é gratuita.", destaque: "O café é com vocês.", titulos: { revista: ["Fica", "o convite."], prancha: ["Fica", "o convite"], noite: ["Fica", "o convite."] }, ambiente: "sala", planta: "limpa", previa: "Duas horas, um técnico e um projeto de vocês. Quando quiser." } },
};
for (const m of MODELOS_ARQUITETO) Object.assign(m, VISUAL[m.id], { titulo: `${VISUAL[m.id].visual.titulo} ${VISUAL[m.id].visual.destaque}` });

/** O modelo a que um assunto pertence ("Marina, isso já está na planta?"): no envio pelo VEOS, o e-mail sai com o desenho do modelo. */
export function modeloDoAssunto(assunto) {
  const fim = (t) => String(t ?? "").replace(/^[^,]*,/, "").replace(/\s+/g, " ").trim().toLowerCase(), a = fim(assunto);
  return a ? MODELOS_ARQUITETO.find((m) => fim(m.assunto) === a) ?? null : null;
}
