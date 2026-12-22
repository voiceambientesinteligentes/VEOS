// PENDENCIAS DO PROJETO VEOS, por diretor. Aba provisoria: acompanha o que ja foi feito, o que falta
// para terminar a estrutura de cada diretor e os proximos passos. Sai do menu quando o projeto fechar.
// So entra aqui pendencia do PROJETO (construir/validar o VEOS), nunca tarefa de rotina da empresa.
// Atualizar: mudar o "estado" do topico (ou acrescentar um) e publicar. Sem dados reais da empresa.
//
// estado : feito | andamento | pendente | bloqueado
// dono   : Claude (constroi) | Fernando (decide/faz) | Contador | Juridico
// quando : agora | depois | final
// fonte  : documento onde a pendencia foi registrada (para conferir antes de agir)

export const ESTADOS = {
  feito: ["Feito", "ok"],
  andamento: ["Em andamento", "live"],
  pendente: ["Falta fazer", "warn"],
  bloqueado: ["Bloqueado", "risk"],
};
export const QUANDO = { agora: "Agora", depois: "Depois", final: "No final do projeto" };

const t = (id, titulo, estado, dono, quando, detalhe, passos, pronto, fonte) => ({ id, titulo, estado, dono, quando, detalhe, passos, pronto, fonte });

export const DIRETORES = [
  {
    id: "financas", sigla: "CFO", nome: "Ricardo Menezes Prado", cargo: "Diretor Financeiro",
    resumo: "Política, preço, caixa, fluxo de 13 semanas, DRE, indicadores e receita recorrente prevista prontos. A empresa começa zerada: dados entram pelo Tour guiado.",
    topicos: [
      t("CFO-01", "Política V1/V1.1 como regras no sistema", "feito", "Claude", "agora", "Margem de contribuição, faixas 35/30/25, alçada, posição e exposição de caixa, cobertura por fase, com paridade entre TypeScript e Python.", [], "Testes de paridade passando (500 + 300 casos).", "ESTADO_ATUAL · Setor Financeiro online"),
      t("CFO-02", "Precificação, diagnóstico e correção de orçamento", "feito", "Claude", "agora", "Preço mínimo pela Política, cobrado × o que deveria item a item, base de preços e ferramentas do CFO usando a mesma conta.", [], "Cálculo do EST-000966 reproduzido pela ferramenta.", "ESTADO_ATUAL · 07/10"),
      t("CFO-03", "Caixa e extrato, contas fixas, fluxo de 13 semanas, DRE, indicadores e vigia do caixa", "feito", "Claude", "agora", "Importação OFX/CSV sem duplicar, conciliação, recorrentes, projeção semanal, DRE pelo caixa, 15 indicadores e alertas CAIXA_*.", [], "Banco 25/25, tela 12/12, online 9/9.", "PLANO_EXECUCAO · Financeiro completo"),
      t("CFO-04", "Compras, contas a pagar, RT/comissão, margem realizada e painel executivo", "feito", "Claude", "agora", "Compra → recebimento → parcelas a pagar; RT 10% e comissão 5% como contas a pagar automáticas; margem realizada vira aprendizado.", [], "Bancos 16/16, 9/9 e 5/5.", "ESTADO_ATUAL · P1"),
      t("CFO-13", "Receitas recorrentes de contratos de suporte", "feito", "Claude", "agora", "Feito em 22/12: previsão mensal da receita recorrente (12 meses) a partir dos contratos de suporte: cobranças geradas + projeção dos ativos nos meses sem cobrança; suspensos e encerrados fora. Aparece em Contratos de suporte e na Visão geral do financeiro. Sem contrato: \"sem dados\", nunca R$ 0,00. As cobranças abertas seguem no fluxo de 13 semanas.", [], "Domínio (previsão) 4/4, telas contratos 8/8 e Visão geral 4/4.", "Pedido de 22/12 · estrutura do projeto"),
    ],
  },
  {
    id: "vendas", sigla: "CSO", nome: "Eduardo Albuquerque Meirelles", cargo: "Diretor Comercial",
    resumo: "Negociação, proposta, orçamentos, funil próprio com agenda e lembrete, clientes e fornecedores próprios prontos. Fora do escopo de construção: procedimento do funil no manual e lista de escritórios por CNPJ.",
    topicos: [
      t("CSO-01", "Negociação ao Vivo, Calculadora e proposta em PDF", "feito", "Claude", "agora", "Desconto, custos e Simples → margem e alçada; proposta com a identidade VOICE sem custo/margem; condição de pagamento sugerida.", [], "Testes de domínio e telas passando.", "ESTADO_ATUAL"),
      t("CSO-02", "Plano comercial: funil, canais, roteiros, showroom e eventos", "feito", "Claude", "agora", "Funil da meta à semana com taxas editáveis, canais com RT/comissão, calculadora de showroom e agenda.", [], "Tela #/comercial testada.", "ESTADO_ATUAL · 02/10"),
      t("CSO-03", "Setor comercial (captação, atendimento, follow-up, pós-venda)", "feito", "Claude", "agora", "Tela #/comercial com abas (visão da base real, implantação com 29 itens, 14 canais, follow-up, metas e donos, base por segmento, plano e roteiros); cadências de follow-up que viram tarefa + rascunho (envio humano); lista de bloqueio; CSO e CMO com 6 ferramentas de dados (base, funil, canais, implantação, metas, funil reverso). Pesquisa e propostas na Biblioteca (BIB-0101 a BIB-0110).", [], "Publicado em 07/10 e 24/10; testes de domínio, banco, motor e telas passando; CSO respondeu com dados reais.", "ESTADO_ATUAL · 24/10"),
      t("CSO-04", "Orçamento criado e salvo no VEOS", "feito", "Claude", "agora", "Montador de orçamento do zero (#/orcamentos/novo): cliente, ambientes, produtos do catálogo com foto e preço sugerido pela Política, mão de obra, desconto, condição; margem e alçada ao vivo; PDF; enviado → aceito (vira pedido) ou recusado; novas versões. Testado de ponta a ponta na API real em 04/11 (21 verificações) e banco 18/18.", [], "Orçamento nasce, é versionado, vira proposta e pedido sem o Zoho.", "ESTADO_ATUAL · Operação comercial do zero (04/11)"),
      t("CSO-05", "Funil comercial próprio (leads e negócios) e agenda de atividades", "feito", "Claude", "agora", "Feito em 22/12: Vender → Funil (#/funil). Quadro de negócios e de leads por etapa (no celular, uma etapa por vez), + Adicionar negócio/lead, mover de etapa (pede o motivo quando perde ou descarta; lead convertido abre o negócio já preenchido), ficha com atividades e histórico, e Agenda de atividades (ligação, WhatsApp, e-mail, reunião, visita, follow-up) com lembrete: vira tarefa em Hoje/Radar e aviso no navegador. O próximo passo do negócio já entra na agenda. Visão geral mostra o funil do VEOS no lugar do CRM do Zoho.", [], "Domínio 5/5, telas 12/12, API real 14/14 (e2e_funil, no CI).", "Pedido de 22/12 · estrutura do projeto"),
      t("CSO-06", "Clientes e fornecedores próprios (unificando Books e CRM)", "feito", "Claude", "agora", "Feito em 22/12: cadastro único no VEOS. A ficha do cliente reúne orçamentos, pedidos, contas a receber (parcelas, só direção/financeiro), contratos de suporte, negócios do funil e atividades (com + Atividade). Fornecedores próprios com compras e contas a pagar. Nenhuma tela exige contato do Zoho (o módulo de contatos não é mais espelhado).", [], "Telas da ficha do cliente 24/24.", "Pedido de 22/12 · estrutura do projeto"),
      t("CSO-08", "Procedimento do funil comercial no manual do CSO", "pendente", "Claude", "depois", "O manual do CSO não tem o procedimento do funil.", ["Pesquisar com fontes.", "Escrever perguntas, passos, entrega e quando escalar.", "Validar pelo gerador de catálogo."], "Procedimento no manual e aparecendo em \"O que você precisa?\".", "PROXIMA_SESSAO · Manuais"),
      t("CSO-14", "Operação comercial do zero: ferramentas de cada etapa", "feito", "Claude", "agora", "Contato rápido (lead em 30 s + cadência), Clientes, Orçamentos (montador, ficha, PDF, aceite → pedido), Retomar do Zoho (121 orçamentos não fechados), Prospecção (onde achar, mensagem 1:1, alvo vira parceiro), Calendário do Instagram (pautas com legenda e roteiro) e Começar a operar. Robôs de teste fora da visão real e numeração real começando do 1.", [], "Telas 172/172, domínio 152, banco 18/18, API real 21/21.", "ESTADO_ATUAL · Operação comercial do zero (04/11)"),
      t("CSO-18", "IA que executa: achar arquitetos, pegar o e-mail, preparar e enviar a apresentação", "feito", "Claude", "agora", "Pedido do Fernando (10/11). Na IA VEOS, no chat ou no ChatGPT/Claude (MCP): \"ache 3 escritórios de arquitetura em Itajaí e mande nossa apresentação\". O CSO pesquisa na web (Parallel, grátis), lê os sites, pega o e-mail, cadastra cada escritório como parceiro prospectado (a cadência de follow-up começa sozinha) e prepara um e-mail 1:1 por escritório. Você confirma o envio (botão Enviar ou \"confirmo\"). Testado no servidor real com a IA gratuita: 2 escritórios de Balneário Camboriú e 2 de Itajaí achados, e-mails preparados, nada enviado.", [], "Servidor: 18/18 verificações; uso real da IA 2/2 (Gemini e Mistral). Falta conectar a Brevo (CIO-17) ou o Gmail (CIO-15).", "ESTADO_ATUAL · 10/11 (noite) — IA que executa"),
      t("CSO-17", "Lista de escritórios de arquitetura pelos dados abertos do CNPJ", "pendente", "Claude", "agora", "Captação automatizada e legal: a Receita publica todo mês as empresas por atividade (CNAE 7111-1/00 arquitetura, 7410-2/02 design de interiores) e município. Um job gratuito no GitHub Actions baixa, filtra SC/região e grava os escritórios como alvos para a Prospecção (sem raspagem de Instagram).", ["Confirmar com o Fernando (regra de prospecção BIB-0107).","Job mensal: baixar, filtrar por CNAE e município, gravar alvos novos.","Tela Prospecção: lista de alvos do CNPJ para qualificar e abordar 1:1."], "Escritórios da região na Prospecção, atualizados todo mês.", "ESTADO_ATUAL · 04/11 (estimativas, modelo de negócio, captação)"),
    ],
  },
  {
    id: "marketing", sigla: "CMO", nome: "Camila Arantes Rocha", cargo: "Diretora de Marketing",
    resumo: "Estrutura, manual, plano de captação e indicadores calculados (inclusive captação por origem) prontos. O piloto de campanha é operação.",
    topicos: [
      t("CMO-01", "Setor, manual e modelos de mensagem", "feito", "Claude", "agora", "Catálogo do setor, manual de atuação, modelos de WhatsApp e rascunhos (envio sempre por pessoa).", [], "Validado pelo gerador de catálogo.", "ESTADO_ATUAL · Setores vivos"),
      t("CMO-02", "Captação: gráficos de contatos, geração de contatos e showroom", "feito", "Claude", "agora", "Contatos do CRM por mês no painel do dono; BIB-0089 e calculadora de showroom.", [], "Tela do painel do dono testada.", "ESTADO_ATUAL · 02/10"),
      t("CMO-04", "Piloto de campanha revisável sem vazar custos", "pendente", "Claude", "depois", "O plano mestre previa um piloto do CMO (P11) com campanha revisável sem expor custos. Na tabela de PLANO_EXECUCAO consta NÃO INICIADA; conferir se ainda vale.", ["Confirmar com o Fernando se o piloto continua no escopo.", "Se sim: escolher uma campanha e montar o rascunho no VEOS.", "Testar que nenhuma tela do CMO mostra custo ou margem."], "Campanha revisada pelo Fernando sem custo exposto.", "PLANO_EXECUCAO · P11"),
      t("CMO-06", "Valores dos indicadores calculados sozinhos", "feito", "Claude", "agora", "Feito em 22/12: indicador novo Captação por origem (leads do Comercial por origem e quantos viraram negócio); cases e publicações viram lacuna quando nada foi registrado (antes mostravam zero). Os demais indicadores do Marketing já eram calculados com fonte ou lacuna.", [], "Domínio indicadores 6/6, telas 8/8.", "Pedido de 22/12 · estrutura do projeto"),
      t("CMO-08", "Calendário do Instagram e rotina de publicação", "feito", "Claude", "agora", "20 pautas em 6 pilares com legenda, roteiro de vídeo e hashtags por cidade; produtos reais do catálogo; cada post vira conteúdo no Marketing. Rotina do Instagram (quem faz o quê) como proposta.", [], "Telas e domínio testados.", "ESTADO_ATUAL · Operação comercial do zero (04/11)"),
    ],
  },
  {
    id: "operacoes", sigla: "COO", nome: "Rogério Tavares Mendonça", cargo: "Diretor de Operações",
    resumo: "Pedido → estoque → parcelas → NF, compras e obra no pedido prontos. Falta mesclar o catálogo com os itens do Zoho e escrever o procedimento de obra nova.",
    topicos: [
      t("COO-01", "Pedidos, estoque próprio, compras e recebimento", "feito", "Claude", "agora", "Reserva, saída, custo médio, compra registrada, recebimento com entrada no estoque.", [], "Bancos 17/17 e 16/16.", "ESTADO_ATUAL"),
      t("COO-02", "Obra no pedido, aceite, garantia e termo em PDF", "feito", "Claude", "agora", "Checklist do Zoho Projects, horas da equipe, alertas de aceite pendente e garantia terminando.", [], "Banco 11/11.", "ESTADO_ATUAL · P1"),
      t("COO-03", "Catálogo de produtos próprio e estoque estratégico", "feito", "Claude", "agora", "139 produtos importados do inventário, fichas, fotos, simulador de preço; lote sugerido pelo CFO.", [], "Importação idempotente testada.", "ESTADO_ATUAL · Catálogo"),
      t("COO-04", "Mesclar o catálogo do VEOS com os itens do Zoho (BIB-0077)", "pendente", "Claude", "final", "Plano completo na Biblioteca. Só quando o Fernando pedir.", ["Revisar duplicados e itens \"Conferir\" (PRD-0005, PRD-0101, PRD-0119).", "Definir preços de venda (hoje é lacuna).", "Enviar ou aposentar itens no Zoho.", "Ligar estoque, compras e pedidos ao catálogo do VEOS.", "Importar os demais itens e desligar o módulo de itens."], "Um único catálogo, sem item duplicado.", "PROXIMA_SESSAO · Para o FINAL"),
      t("COO-07", "Procedimento de planejamento de obra nova no manual do COO", "pendente", "Claude", "depois", "Faltante no manual.", ["Pesquisar com fontes.", "Escrever o procedimento completo.", "Validar pelo gerador de catálogo."], "Procedimento publicado no manual.", "PROXIMA_SESSAO · Manuais"),
    ],
  },
  {
    id: "tecnologia", sigla: "CIO", nome: "Beatriz Nogueira Sampaio", cargo: "Diretora de Tecnologia e Engenharia",
    resumo: "Base técnica pronta. Falta construir o roteiro de independência do Zoho, o MCP ampliado, o aviso com a aba fechada e o procedimento de Wi-Fi lento.",
    topicos: [
      t("CIO-01", "Base: API, banco com RLS, Zoho espelho e edição, PWA e busca", "feito", "Claude", "agora", "Funções api, saude, zoho, zoho-sync e vigia; pg_cron a cada 2 minutos; edição nos dois sentidos sem excluir.", [], "Online api 15, financeiro 12, sistema 56.", "ESTADO_ATUAL"),
      t("CIO-02", "P0: validação guiada, saúde, usuários e MFA, exportação, backup e CI", "feito", "Claude", "agora", "Backup semanal criptografado, CI com telas e testes online, vigia SIS_*.", [], "Segredos do GitHub criados em 01/10; backup e CI executados.", "ESTADO_ATUAL · P0"),
      t("CIO-03", "Motores de IA gratuitos com fila do Claude Code", "feito", "Claude", "agora", "Mistral → Gemini → OpenRouter (só :free) → Groq → fila (Mistral primeiro desde 24/10: respondeu 5 de 5; Gemini gratuito 9% no modelo 3.8, BIB-0110). Custo zero, sem cartão.", [], "Testes ia 23; teste online com chave real.", "PROXIMA_SESSAO · Motores de IA"),
      t("CIO-05", "Independência do Zoho: roteiro de desligamento", "pendente", "Claude", "depois", "Mapa por módulo mostra o que falta (catálogo, clientes/fornecedores, funil). Cada módulo só desliga quando o VEOS cobre o uso.", ["Seguir Sistema → Independência do Zoho.", "Fechar CSO-04/05/06 e COO-04.", "Desligar a sincronização do módulo coberto e acompanhar uma semana."], "Todos os módulos com cobertura e Zoho dispensável.", "PROXIMA_SESSAO · Backlog 1"),
      t("CIO-06", "MCP do VEOS ampliado (criar pelo Claude)", "pendente", "Claude", "final", "Pedido de 07/10: tudo que pedir no Claude ele cria no VEOS. O MCP atual tem 17 ferramentas e ainda não está configurado neste computador.", ["Minha conta → Acesso do Claude Code → node scripts/mcp/veos-mcp.mjs --configurar <código>.", "Criar ferramentas: orçamento/simulação, pedido em rascunho, contas a pagar, recorrentes, item, extrato, PDF.", "Sempre pela API com a permissão do usuário; rascunho + confirmação humana; sem enviar ao cliente."], "Ferramentas de criação testadas online.", "PROXIMA_SESSAO · Para o FINAL"),
      t("CIO-08", "Aviso com a aba fechada (Web Push)", "andamento", "Claude", "depois", "Hoje o aviso só funciona com a aba aberta. Web Push com VAPID é gratuito e exige chave nos segredos.", ["Gerar o par VAPID.", "Guardar a chave privada nos segredos do Supabase.", "Assinar o navegador e enviar pelo vigia."], "Alerta alto chega com o navegador fechado.", "PROXIMA_SESSAO · Backlog 6"),
      t("CIO-09", "Trocar as chaves de IA expostas", "feito", "Fernando", "final", "As chaves do Gemini, Mistral, OpenRouter e Groq apareceram em conversa/imagem. A do OpenRouter vence em 05/04/2027.", ["Gerar chave nova em cada provedor.", "Cadastrar direto nos segredos do Supabase (nunca no chat).", "Rodar o teste online de IA.", "Conferir custo zero: OpenRouter créditos = 0, Mistral Gratuito, Google sem faturamento."], "Chaves novas ativas e as antigas revogadas. (Fernando deu como resolvido em 09/11/2026: não lembrar mais.)", "PROXIMA_SESSAO · Pendente no final"),
      t("CIO-12", "Procedimento de diagnóstico de Wi-Fi lento no manual", "pendente", "Claude", "depois", "Faltante no manual do CIO.", ["Pesquisar com fontes.", "Escrever o procedimento.", "Validar pelo gerador de catálogo."], "Procedimento publicado.", "PROXIMA_SESSAO · Manuais"),
      t("CIO-13", "Site da VOICE expõe chave da API da Anthropic e a senha da área interna (BIB-0104)", "feito", "Fernando", "agora", "Já removidas do código do site (repositório privado), mas a Netlify não republicou: o site no ar ainda mostra a chave (conferido em 24/10).", ["Revogar a chave em console.anthropic.com → Settings → API Keys.", "Trocar a senha da área \"Equipe Interna\" e não reutilizá-la.", "Republicar o site (Netlify ou outra hospedagem gratuita: decisão sua)."], "Chave revogada e site no ar sem a chave. (Fernando confirmou como feito em 09/11/2026.)", "Biblioteca · BIB-0104"),
      t("CIO-15", "Conectar o Gmail da VOICE ao VEOS (para a IA enviar e ver as respostas)", "feito", "Claude", "agora", "Feito em 11/11: projeto \"Ponte VEOS\" (versão 2) criado no Apps Script da conta voiceambientesinteligentes@gmail.com, implantado como App da Web (executar como: eu; acesso: qualquer pessoa, protegido pelo código secreto), permissões de Gmail, Agenda e envio autorizadas, e conectado em Integrações (teste da ponte ok). O VEOS vê as respostas (também dos e-mails que saem pela Brevo), lê a caixa e a agenda e pode enviar pelo próprio Gmail. Para desligar: Integrações → Desconectar e, no Apps Script, Implantar → Gerenciar implantações → Arquivar.", ["Ajustes → Integrações → \"E-mail e agenda — Gmail da VOICE\" → Gerar o código da ponte → Copiar.", "script.google.com (conta da VOICE) → Novo projeto → apagar tudo → colar → Salvar.", "Implantar → Nova implantação → App da Web → Executar como: Eu; Quem pode acessar: Qualquer pessoa → Implantar → Autorizar (Avançado → Acessar Ponte VEOS).", "Copiar o URL do app da Web (termina em /exec), colar no VEOS e Conectar."], "Integrações mostra \"Conectado\" com a conta da VOICE e o teste passa.", "ESTADO_ATUAL · 10/11 (noite) — IA que executa"),
      t("CIO-17", "Conectar a Brevo (envio de e-mails com aviso de entregue, aberto, voltou e spam)", "feito", "Claude", "agora", "Feito em 11/11: conta grátis da Brevo criada com o Gmail da VOICE (login pelo Google; o Fernando confirmou o celular), chave \"VEOS\" com acesso restrito (e-mail transacional, conta, webhooks, organização; sem vencimento fixo), conectada em Integrações com os avisos ligados e teste enviado para o próprio Gmail. O bloqueio de IP da Brevo já vem desligado para chaves de API. O VEOS consulta a Brevo 1 vez por semana para a chave não expirar (a Brevo desativa chave sem uso por 90 dias). Remetente @gmail: a Brevo mostra um endereço dela (@brevosend.com) com o nome VOICE Ambientes Inteligentes; as respostas voltam para o Gmail.", ["Integrações → “Envio de e-mails — Brevo” → Abrir a Brevo → Cadastrar com o Google (conta da VOICE) e completar o perfil.", "Na Brevo: menu com o seu nome → SMTP e API → Chaves de API → Gerar uma nova chave (nome VEOS) → copiar (começa com xkeysib-).", "Na Brevo: menu com o seu nome → Segurança → IPs autorizados → desativar o bloqueio de IPs desconhecidos.", "No VEOS: colar a chave e Conectar. Se pedir, digitar o código de 6 números que a Brevo mandar.", "Mandar um teste para mim e conferir o aviso “entregue” (botão Atualizar)."], "Integrações mostra a Brevo “Conectada”, avisos ligados e o teste entregue.", "ESTADO_ATUAL · 11/11 — Brevo e Gmail"),
      t("CIO-18", "E-mail profissional: sair como contato@ da VOICE e com o visual da marca", "feito", "Claude", "agora", "Feito em 12/11, a pedido do Fernando (o 1º teste chegou só em texto e no lixo eletrônico): domínio voiceambientesinteligentes.com autenticado na Brevo (registros só acrescentados no DNS do Squarespace; DKIM e DMARC ok), remetente contato@voiceambientesinteligentes.com e e-mail com logotipo, foto do produto, botão do WhatsApp, assinatura e rodapé com a opção de sair. As respostas continuam chegando no Gmail da VOICE. Teste real entregue no Hotmail do Fernando em 10 s.", [], "Integrações mostra o remetente contato@ e o teste chegou com o visual novo.", "ESTADO_ATUAL · 12/11"),
    ],
  },
  {
    id: "posvenda", sigla: "CXO", nome: "Juliana Castro Lacerda", cargo: "Diretora de Experiência do Cliente",
    resumo: "Aceite, garantia, alertas de pós-obra, receita recorrente prevista e indicadores de satisfação e retrabalho prontos.",
    topicos: [
      t("CXO-01", "Setor, manual e catálogo de pós-venda", "feito", "Claude", "agora", "Registros, regras vivas e modelos de mensagem do setor.", [], "Validado pelo gerador de catálogo.", "ESTADO_ATUAL · Setores vivos"),
      t("CXO-02", "Aceite, garantia e aprendizado ao concluir o pedido", "feito", "Claude", "agora", "Alertas de aceite pendente (7 dias) e garantia terminando (60 dias); conclusão vira aprendizado (hipótese).", [], "Banco 11/11 e 5/5.", "ESTADO_ATUAL · P1"),
      t("CXO-05", "Receita recorrente dos contratos de suporte", "feito", "Claude", "agora", "Feito em 22/12 junto com o CFO-13: o painel do Pós-venda mostra a receita recorrente prevista (6 meses) e o indicador fica \"sem dados\" quando não há contrato.", [], "Telas setor_indicadores 8/8.", "Pedido de 22/12 · estrutura do projeto"),
      t("CXO-06", "Indicadores de satisfação e retrabalho calculados", "feito", "Claude", "agora", "Feito em 22/12: indicador novo Retrabalho de instalação (chamados fechados com causa raiz falha de instalação ou configuração); satisfação pelo NPS das pesquisas; reincidência, SLA e garantia já calculados. Sem dado: lacuna com o motivo.", [], "Domínio indicadores 6/6, telas 8/8.", "Pedido de 22/12 · estrutura do projeto"),
    ],
  },
  {
    id: "pessoas", sigla: "CHRO", nome: "Mariana Figueiredo Lins", cargo: "Diretora Administrativa e de Pessoas",
    resumo: "Usuários, papéis, MFA e histórico de acesso prontos. Cadastros de pessoas e treinamentos já estão em Cadastros internos.",
    topicos: [
      t("CHRO-01", "Usuários e acessos por setor, MFA e histórico", "feito", "Claude", "agora", "Dar acesso sem enviar e-mail, desativar com motivo, nunca ficar sem direção, MFA TOTP.", [], "Banco 13/13, telas 14/14.", "ESTADO_ATUAL · P0"),
      t("CHRO-02", "Registro de acesso a dados pessoais (LGPD)", "feito", "Claude", "agora", "Quem abriu fichas, pedidos e exportações, visível para a direção.", [], "Tela de acessos testada.", "ESTADO_ATUAL · P1 e P2"),
    ],
  },
  {
    id: "secretaria", sigla: "SEC", nome: "Luciana Ferraz Assunção", cargo: "Secretária Executiva da Direção",
    resumo: "Caixa de saída, resumo do dia, avisos e agenda interna prontos. Falta mostrar o histórico por registro nas telas dos setores.",
    topicos: [
      t("SEC-01", "Caixa de saída, resumo do dia e avisos", "feito", "Claude", "agora", "Mensagens preparadas, revisadas e marcadas como enviadas por uma pessoa; resumo por setor no Radar.", [], "Banco 8/8.", "ESTADO_ATUAL · P1"),
      t("SEC-02", "Radar de alertas e tarefas por setor", "feito", "Claude", "agora", "Alertas criados, reativados e resolvidos pela varredura; tarefas e rascunhos.", [], "Online setores 9.", "ESTADO_ATUAL · Setores vivos"),
      t("SEC-04", "Agenda de atividades", "feito", "Claude", "depois", "Reuniões e compromissos internos já têm cadastro com data, hora, participantes e aviso de conflito (Empresa → Cadastros internos → Reunião na agenda). Follow-up comercial com lembrete segue junto com CSO-05.", [], "Agenda interna funcionando.", "PROXIMA_SESSAO · Backlog 4"),
      t("SEC-05", "Histórico visível por registro nas telas dos setores", "pendente", "Claude", "depois", "A trilha existe no banco, mas a tela do registro não mostra o histórico.", ["Mostrar a linha do tempo na ficha do registro.", "Teste de tela."], "Ficha mostra quem mudou o quê e quando.", "ESTADO_ATUAL · Setores vivos (Ainda não)"),
    ],
  },
  {
    id: "direcao", sigla: "CEO", nome: "Helena Vasconcellos", cargo: "Diretora Geral · exercida por Fernando (BIB-0045)",
    resumo: "Governança, Biblioteca, Plano da VOICE e painel do dono prontos. Decisões e metas entram pelo Tour guiado e pela Entrevista.",
    topicos: [
      t("CEO-01", "Biblioteca e governança", "feito", "Claude", "agora", "Registros tipados, versões, pareceres, autoridade, consulta a precedentes e trilha append-only.", [], "Banco 20/20.", "ESTADO_ATUAL · Biblioteca"),
      t("CEO-02", "Plano da VOICE, painel do dono, conselho e perguntas aos diretores", "feito", "Claude", "agora", "Metas, ações e rotinas com decisão do fundador; ponto de equilíbrio e perguntas com os manuais.", [], "Telas testadas.", "ESTADO_ATUAL"),
    ],
  },
];

// 21/12/2026: o que dependia de dados e decisoes do Fernando saiu daqui. Virou passo do Tour guiado (Hoje -> Tour guiado) ou cadastro feito no uso.
// Este painel guarda so o que ainda e CONSTRUCAO do software.
