// CAPTACAO: as ferramentas de quem traz cliente.
//   #/contato           Contato rapido: quem chegou (Instagram, WhatsApp, site, indicacao) vira lead
//                       em 30 segundos; a cadencia "lead novo" cria a tarefa de responder em 1 hora
//                       e o rascunho da mensagem. Daqui vira cliente + orcamento.
//   #/prospeccao        Prospeccao ativa: publico + cidade -> onde achar, como abordar, mensagem 1:1;
//                       o alvo vira parceiro "prospectado" (cadencia de parceiro).
//   #/prospeccao?aba=cnpj  Escritorios de arquitetura/interiores de SC pelos dados abertos do CNPJ (virar parceiro,
//                       adicionar a campanha em lote, aprovacao do material da campanha pela direcao).
//   #/conteudo          Calendario do Instagram: pautas com legenda, roteiro e hashtags; cada post
//                       vira registro de conteudo no Marketing (ideia -> publicado).
// O VEOS prepara; uma pessoa envia e publica.
import { api } from "../../data/api.js";
import { hojeSP as hoje } from "../../domain/dia.js";
import { FASES_OBRA, ORIGENS, TIPOS_IMOVEL } from "../../domain/clientes.js";
import { formatDate } from "../../domain/format.js";
import { gerarCalendario, registroConteudo, ROTINA_INSTAGRAM, rotuloFormato, rotuloPilar, textoPost, vazamentosDoConteudo } from "../../domain/conteudo.js";
import { MODELOS_ARQUITETO, modeloPreenchido } from "../../domain/modelos_arquitetos.js";
import { ESTILOS_EMAIL, montarEmail } from "../../domain/email_visual.js";
import { linkWhatsapp, MODELOS_WHATSAPP, whatsPreenchido } from "../../domain/modelos_whatsapp.js";
import { avisoVazamento, vazamentosDeCusto } from "../../domain/campanha.js";
import { CUIDADOS, enderecoCompleto, mensagemPara, ondeEncontrar, PUBLICOS, registroParceiro } from "../../domain/prospeccao.js";
import { legivel } from "../../domain/texto.js";
import { telaEscritoriosCnpj } from "./escritorios_cnpj.js";
import { clear, errorNotice, field, h, method, panel, stamp, table } from "../dom.js";

/** Endereco do parceiro com o mapa (para a visita); travessao se nao foi informado. */
const linkMapa = (d) => { const e = enderecoCompleto(d); return e ? h("a", { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e)}`, target: "_blank", rel: "noopener noreferrer" }, e) : "—"; };

const opc = (lista, atual, vazio) => [vazio ? h("option", { value: "" }, vazio) : null, ...lista.map(([v, t]) => h("option", { value: v, selected: v === atual }, t))];
const copiar = (texto, rotulo = "Copiar") => {
  const b = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, rotulo);
  b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(texto); b.textContent = "Copiado ✓"; } catch { b.textContent = "Selecione e copie"; } setTimeout(() => { b.textContent = rotulo; }, 2000); });
  return b;
};
// CMO-04: texto preenchido que fala de custo, margem ou preco de compra ganha um aviso antes de ser copiado.
const avisoCusto = (texto) => { const v = vazamentosDeCusto(texto); return v.length ? h("p", { class: "notice notice-warn", role: "alert" }, avisoVazamento(v)) : null; };

// ---------------------------------------------------------------- contato rapido
/** Telefone so com digitos e sem o 55 do pais, para comparar "(47) 99999-0000" com "5547999990000". */
export const telefoneComparavel = (v) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 12 && d.startsWith("55") ? d.slice(2) : d; };
/** Mesmo telefone? (com DDD; numero antigo de 8 digitos casa com o de 9 digitos pelo final) */
export function mesmoTelefone(a, b) {
  const x = telefoneComparavel(a), y = telefoneComparavel(b);
  if (x.length < 10 || y.length < 10) return false;
  return x === y || (x.slice(0, 2) === y.slice(0, 2) && x.slice(-8) === y.slice(-8));
}

export async function telaContatoRapido(root, eu = null) {
  const recepcao = eu?.papel === "secretaria"; // a recepcao registra e passa adiante: sem orcar nem abrir o funil
  const inp = (id, attrs = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", ...attrs });
  const nome = inp("ct-nome", { placeholder: "Nome da pessoa" });
  const tel = inp("ct-tel", { inputmode: "tel", placeholder: "(47) 99999-9999" });
  const email = inp("ct-email", { type: "email", placeholder: "opcional" });
  const origem = h("select", { class: "select", id: "ct-origem" }, opc(ORIGENS, "indicacao_arquiteto"));
  const imovel = h("select", { class: "select", id: "ct-imovel" }, opc(TIPOS_IMOVEL, "casa_alto_padrao"));
  const fase = h("select", { class: "select", id: "ct-fase" }, opc(FASES_OBRA, "", "Não sei ainda"));
  const cidade = inp("ct-cidade", { placeholder: "Cidade da obra" });
  const interesse = h("textarea", { class: "input", id: "ct-interesse", rows: 2, placeholder: "O que a pessoa quer: automação da casa, Wi-Fi, cinema, segurança…" });
  const parceiro = inp("ct-parceiro", { placeholder: "Arquiteto ou designer" });
  const erro = h("div", { role: "alert" });
  const resultado = h("div", { class: "stack-s", "aria-live": "polite" });
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Registrar contato");
  // telefone repetido (V37): o aviso vale para o numero conferido; trocou o numero, confere de novo
  let confirmadoPara = null;
  tel.addEventListener("input", () => { if (confirmadoPara && telefoneComparavel(tel.value) !== confirmadoPara) { confirmadoPara = null; botao.textContent = "Registrar contato"; } });
  async function jaCadastrados(digitos) {
    if (digitos.length < 10) return [];
    const fim = digitos.slice(-4); // a busca do servidor acha pelo trecho; a comparacao e feita aqui com o numero inteiro
    const [cli, leads] = await Promise.all([
      api.clientes(fim).then((r) => r.clientes ?? []).catch(() => []),
      api.setorFiltrado("vendas", { tipo: "lead", busca: fim }).then((r) => r.registros ?? []).catch(() => []),
    ]);
    return [
      ...cli.filter((c) => mesmoTelefone(c.telefone, digitos)).map((c) => ({ texto: `Cliente ${c.nome}${c.codigo ? ` (${c.codigo})` : ""}`, href: recepcao ? null : `#/clientes/${c.id}` })),
      ...leads.filter((l) => mesmoTelefone(l.dados?.telefone, digitos)).map((l) => ({ texto: `Lead ${l.titulo} (${legivel(l.estado)})`, href: recepcao ? null : "#/funil?aba=leads" })),
    ].slice(0, 5);
  }
  const form = h("form", { class: "stack-s", novalidate: true },
    h("div", { class: "form-grid" }, field("ct-nome", "Nome *", nome), field("ct-tel", "Telefone / WhatsApp *", tel), field("ct-origem", "Como chegou *", origem), field("ct-imovel", "Tipo de imóvel *", imovel),
      field("ct-fase", "Fase da obra", fase), field("ct-cidade", "Cidade", cidade), field("ct-email", "E-mail", email), field("ct-parceiro", "Quem indicou", parceiro)),
    field("ct-interesse", "Interesse", interesse), h("div", { class: "row" }, botao), erro);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    clear(erro); clear(resultado);
    const probs = [];
    if (nome.value.trim().length < 2) probs.push("Informe o nome.");
    if (tel.value.replace(/\D/g, "").length < 10) probs.push("Informe o telefone com DDD.");
    if (probs.length) return erro.append(h("ul", { class: "list-plain" }, probs.map((p) => h("li", { class: "field-error" }, p))));
    const dados = { nome_contato: nome.value.trim(), telefone: tel.value.trim(), origem: origem.value, tipo_imovel: imovel.value };
    if (email.value.trim()) dados.email = email.value.trim();
    if (fase.value) dados.fase_obra = fase.value;
    if (cidade.value.trim()) dados.cidade = cidade.value.trim();
    if (interesse.value.trim()) dados.interesse = interesse.value.trim();
    if (parceiro.value.trim()) dados.parceiro_indicador = parceiro.value.trim();
    botao.disabled = true;
    try {
      // mesmo telefone ja cadastrado (cliente ou lead): avisa antes e so grava no segundo clique
      const digitos = telefoneComparavel(tel.value);
      if (confirmadoPara !== digitos) {
        const ja = await jaCadastrados(digitos);
        if (ja.length) {
          confirmadoPara = digitos;
          botao.textContent = "Registrar mesmo assim";
          return erro.append(h("div", { class: "notice notice-warn" }, h("p", null, "Este telefone já está no VEOS:"),
            h("ul", { class: "list-plain" }, ja.map((x) => h("li", null, x.href ? h("a", { href: x.href }, x.texto) : x.texto))),
            h("p", { class: "field-hint" }, recepcao ? "Avise o Comercial em vez de registrar de novo. Se for outra pessoa, clique em “Registrar mesmo assim”." : "Abra o cadastro existente. Se for outra pessoa, clique em “Registrar mesmo assim”.")));
        }
      }
      const r = await api.criarRegistro({ setor: "vendas", tipo: "lead", titulo: `${nome.value.trim()}${cidade.value.trim() ? ` · ${cidade.value.trim()}` : ""}`.slice(0, 200), estado: "novo", responsavel: "sdr", dados });
      const virarCliente = h("button", { class: "btn btn-linha", type: "button" }, "Já é projeto: cadastrar como cliente e orçar");
      virarCliente.addEventListener("click", async () => {
        virarCliente.disabled = true;
        try {
          const c = await api.clienteSalvar({ tipo: "pf", nome: dados.nome_contato, telefone: dados.telefone, email: dados.email ?? "", cidade: dados.cidade ?? "", tipo_imovel: dados.tipo_imovel, fase_obra: dados.fase_obra ?? "", origem: dados.origem, parceiro: dados.parceiro_indicador ?? "", observacao: dados.interesse ?? "" });
          await api.alterarRegistro(r.id, { setor: "vendas", estado: "convertido", dados: { cliente_ref: c.codigo } }).catch(() => null);
          location.hash = `#/orcamentos/novo?cliente=${c.id}`;
        } catch (e) { virarCliente.disabled = false; resultado.append(errorNotice(e.message)); }
      });
      resultado.append(h("p", { class: "notice notice-ok" }, `Contato registrado. ${r.cadencia?.toques_gerados ? `A tarefa "responder em até 1 hora"${r.cadencia.rascunhos ? " e o rascunho da primeira mensagem" : ""} já ${r.cadencia.rascunhos ? "estão" : "está"} no Radar${r.cadencia.rascunhos ? " e na Caixa de saída" : ""}.` : "Ele entrou no funil do Comercial (Leads) com a cadência de primeiro contato."}`),
        recepcao ? h("p", { class: "field-hint" }, "O Comercial recebe o lead e a tarefa de retorno no Radar.")
          : h("div", { class: "row" }, virarCliente, h("a", { class: "btn btn-ghost", href: "#/mensagens" }, "Caixa de saída"), h("a", { class: "btn btn-ghost", href: "#/funil?aba=leads" }, "Ver no funil")));
      form.reset();
      confirmadoPara = null;
      botao.textContent = "Registrar contato";
      origem.value = dados.origem;
    } catch (e) { erro.append(errorNotice(e.message)); } finally { botao.disabled = false; }
  });
  root.append(panel({ title: "Contato rápido", subtitle: "Chegou alguém pelo Instagram, WhatsApp, site ou indicação? Registre aqui em 30 segundos. O VEOS cria a tarefa de responder em 1 hora e prepara a mensagem." }, form, resultado),
    // a recepcao registra e passa adiante (nao orca nem desqualifica): o roteiro dela e so avisar o Comercial
    panel({ title: "Depois de registrar", subtitle: "Roteiro do primeiro contato (cadência \"lead novo\")" }, recepcao
      ? h("ol", { class: "stack-s" }, h("li", null, "Avise o Comercial; a tarefa de retorno em 1 hora já está no Radar dele."))
      : h("ol", { class: "stack-s" },
        h("li", null, "Responder em até 1 hora: agradecer, perguntar cidade e fase da obra, oferecer a visita técnica."),
        h("li", null, "Se for projeto de verdade: cadastrar como cliente e montar o orçamento (botão que aparece após registrar)."),
        h("li", null, "Se não for perfil (avulso, fora da região): marcar o lead como desqualificado com o motivo — isso ensina quais canais trazem cliente bom."))));
  nome.focus();
}

// ---------------------------------------------------------------- prospeccao
// Duas abas: o guia de prospeccao ativa (padrao) e os escritorios pelo CNPJ (#/prospeccao?aba=cnpj, CSO-17).
export async function telaProspeccao(root) {
  const inicial = new URLSearchParams(location.hash.split("?")[1] ?? "").get("aba") === "cnpj" ? "cnpj" : "guia";
  const corpo = h("div", { class: "stack" });
  const abas = h("div", { class: "tabs", role: "tablist", "aria-label": "Prospecção" });
  const mostrar = async (k) => {
    for (const b of abas.children) b.setAttribute("aria-selected", String(b.dataset.aba === k));
    clear(corpo);
    await (k === "cnpj" ? telaEscritoriosCnpj(corpo) : guiaProspeccao(corpo));
  };
  for (const [k, t] of [["guia", "Prospecção ativa"], ["cnpj", "Escritórios pelo CNPJ"]]) {
    const b = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": String(k === inicial), dataset: { aba: k } }, t);
    b.addEventListener("click", () => { history.replaceState(null, "", k === "cnpj" ? "#/prospeccao?aba=cnpj" : "#/prospeccao"); mostrar(k); });
    abas.append(b);
  }
  root.append(abas, corpo);
  await mostrar(inicial);
}

async function guiaProspeccao(root) {
  const publico = h("select", { class: "select", id: "pp-publico" }, PUBLICOS.map((p) => h("option", { value: p.id }, p.nome)));
  const cidade = h("input", { class: "input", id: "pp-cidade", value: "Balneário Camboriú", autocomplete: "off" });
  const remetente = h("input", { class: "input", id: "pp-remetente", placeholder: "Seu nome", autocomplete: "off" });
  const guia = h("div", { class: "stack" });
  const lista = h("div");
  function desenharGuia() {
    const p = PUBLICOS.find((x) => x.id === publico.value);
    const vars = { cidade: cidade.value, remetente: remetente.value };
    const campos = { escritorio: h("input", { class: "input", id: "pa-esc", autocomplete: "off" }), contato: h("input", { class: "input", id: "pa-contato", autocomplete: "off", placeholder: "Nome (ou 'a descobrir')" }),
      telefone: h("input", { class: "input", id: "pa-tel", inputmode: "tel", autocomplete: "off" }), email: h("input", { class: "input", id: "pa-email", type: "email", autocomplete: "off" }), endereco: h("input", { class: "input", id: "pa-end", autocomplete: "off", placeholder: "Rua, número e sala" }),
      projeto: h("input", { class: "input", id: "pa-proj", autocomplete: "off", placeholder: "Ex.: casa na Praia Brava" }), detalhe: h("input", { class: "input", id: "pa-det", autocomplete: "off", placeholder: "O que gostou nele" }) };
    const nivel = h("select", { class: "select", id: "pa-nivel" }, [["A", "A — faz alto padrão com frequência"], ["B", "B — faz alto padrão às vezes"], ["C", "C — potencial a confirmar"]].map(([v, t]) => h("option", { value: v, selected: v === "B" }, t)));
    const msg = h("pre", { class: "rascunho-corpo" });
    // arquitetos: modelos por duvida, cada um com assunto e um unico convite para reuniao curta
    const modelo = p.id === "arquitetos" ? h("select", { class: "select", id: "pa-modelo", "aria-label": "Modelo de chamada" }, [h("option", { value: "" }, "Mensagem curta (padrão)"), ...MODELOS_ARQUITETO.map((m) => h("option", { value: m.id }, `${m.rotulo}`))]) : null;
    const duvida = h("small", { class: "field-hint" });
    const atualizarMsg = () => {
      const v = { ...vars, contato: campos.contato.value, projeto_visto: campos.projeto.value, detalhe: campos.detalhe.value };
      const m = modelo ? MODELOS_ARQUITETO.find((x) => x.id === modelo.value) : null;
      duvida.textContent = m ? `Responde à dúvida: ${m.duvida}` : "";
      if (m) { const t = modeloPreenchido(m, v); msg.textContent = `Assunto: ${t.assunto}\n\n${t.corpo}`; } else msg.textContent = mensagemPara(p, v);
    };
    for (const el of Object.values(campos)) el.addEventListener("input", atualizarMsg);
    modelo?.addEventListener("change", atualizarMsg);
    atualizarMsg();
    const bMsg = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Copiar mensagem");
    bMsg.addEventListener("click", async () => { try { await navigator.clipboard.writeText(msg.textContent); bMsg.textContent = "Copiado ✓"; } catch { bMsg.textContent = "Selecione e copie"; } setTimeout(() => { bMsg.textContent = "Copiar mensagem"; }, 2000); });
    const erro = h("div", { role: "alert" });
    const salvar = h("button", { class: "btn btn-primary", type: "button" }, "Adicionar alvo e iniciar a cadência");
    salvar.addEventListener("click", async () => {
      clear(erro);
      const { erros, registro } = registroParceiro(p, { escritorio: campos.escritorio.value, contato: campos.contato.value, telefone: campos.telefone.value, email: campos.email.value, endereco: campos.endereco.value, cidade: campos.endereco.value.trim() ? cidade.value : "", nivel: nivel.value });
      if (erros.length) return erro.append(h("ul", { class: "list-plain" }, erros.map((x) => h("li", { class: "field-error" }, x))));
      salvar.disabled = true;
      try {
        await api.criarRegistro(registro);
        erro.append(h("p", { class: "notice notice-ok" }, `${registro.dados.escritorio} adicionado. A cadência de parceiro criou o primeiro toque (e-mail 1:1) no Radar.`));
        for (const el of Object.values(campos)) el.value = "";
        atualizarMsg();
        await desenharLista();
      } catch (e) { erro.append(errorNotice(e.message)); } finally { salvar.disabled = false; }
    });
    clear(guia).append(
      panel({ title: `1. Onde encontrar: ${p.nome}`, subtitle: "Abre a busca pública numa nova aba. Escolha quem faz o perfil da VOICE (alto padrão na região)." },
        h("div", { class: "row pp-links" }, ondeEncontrar(p, cidade.value).map((l) => h("a", { class: "btn btn-ghost btn-mini", href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.rotulo))),
        h("p", null, h("strong", null, "Para qualificar: "), p.qualificar.join(" · "))),
      panel({ title: "2. Registrar o alvo e preparar a mensagem", subtitle: `Oferta: ${p.oferta}` },
        h("div", { class: "form-grid" }, field("pa-esc", "Escritório / empresa *", campos.escritorio), field("pa-contato", "Pessoa de contato *", campos.contato), field("pa-tel", "Telefone / WhatsApp", campos.telefone),
          field("pa-email", "E-mail", campos.email), field("pa-end", "Endereço", campos.endereco), field("pa-nivel", "Nível", nivel), field("pa-proj", "Projeto visto", campos.projeto), field("pa-det", "Detalhe que gostou", campos.detalhe)),
        modelo ? field("pa-modelo", "Modelo de chamada (cada um responde a uma dúvida de arquiteto e convida para uma reunião curta)", modelo) : null,
        h("div", { class: "stack-s" }, h("div", { class: "row" }, h("strong", null, "Mensagem 1:1 (revise antes de enviar)"), bMsg), duvida, msg),
        h("div", { class: "row" }, salvar), erro),
      panel({ title: "Cuidados" }, h("ul", { class: "stack-s" }, CUIDADOS.map((c) => h("li", null, c)))));
  }
  async function desenharLista() {
    try {
      const d = await api.setor("vendas");
      const parceiros = d.registros.filter((r) => r.tipo === "parceiro");
      const est = { prospectado: ["Prospectado", "neutral"], ativo: ["Ativo", "ok"], inativo: ["Inativo", "warn"], encerrado: ["Encerrado", "risk"] };
      clear(lista).append(panel({ title: "Parceiros e alvos", subtitle: `${parceiros.filter((p) => p.estado === "prospectado").length} em prospecção · ${parceiros.filter((p) => p.estado === "ativo").length} ativos (indicaram)` },
        parceiros.length ? table({ head: ["Escritório", "Contato", "Endereço", "Nível", "Situação", "Último contato", "Próximo"],
          rows: parceiros.map((p) => [p.dados?.escritorio ?? p.titulo, p.dados?.contato ?? "—", linkMapa(p.dados), p.dados?.nivel ?? "—", stamp(...(est[p.estado] ?? [p.estado, "neutral"])), p.dados?.ultimo_contato ? formatDate(p.dados.ultimo_contato) : "—", p.dados?.proximo_contato ? formatDate(p.dados.proximo_contato) : "—"]) })
          : h("p", { class: "result-empty" }, "Nenhum alvo ainda. Meta sugerida (PROPOSTA): 10 alvos novos por semana, 3 cafés técnicos por mês.")));
    } catch (e) { clear(lista).append(errorNotice(e.message)); }
  }
  for (const el of [publico, cidade, remetente]) el.addEventListener("change", desenharGuia);
  root.append(panel({ title: "Prospecção ativa", subtitle: "Quem indica obra de alto padrão: arquitetos, designers, construtoras, lojas. Escolha o público e a cidade." },
    h("div", { class: "form-grid" }, field("pp-publico", "Público", publico), field("pp-cidade", "Cidade", cidade), field("pp-remetente", "Quem assina a mensagem", remetente))), guia, lista);
  desenharGuia();
  await desenharLista();
}

// ---------------------------------------------------------------- calendario do Instagram
// Produtos com foto para as pautas de produto: pela VITRINE (nome e foto, sem custo; o perfil marketing tem acesso),
// com algumas buscas por tipo de produto; sem vitrine, o catalogo completo (perfis que o veem). Falhou: aviso na tela.
const BUSCAS_VITRINE = ["sensor", "fechadura", "interruptor", "teclado", "câmera", "som", "projetor", "roteador", "cortina", "tela"];
async function produtosDoCalendario() {
  const nomes = new Map();
  if (typeof api.produtosVitrine === "function") {
    const respostas = await Promise.allSettled(BUSCAS_VITRINE.map((b) => api.produtosVitrine(b)));
    for (const r of respostas) if (r.status === "fulfilled") for (const p of r.value?.produtos ?? []) if (p.tem_foto && !nomes.has(p.codigo)) nomes.set(p.codigo, { nome: p.nome_no_email || p.nome, codigo: p.codigo });
    if (nomes.size) return { produtos: [...nomes.values()].slice(0, 30), aviso: null };
  }
  try {
    const produtos = ((await api.produtos({ situacao: "ativo" })).produtos ?? []).filter((p) => p.foto).slice(0, 30);
    return { produtos, aviso: produtos.length ? null : "Nenhum produto ativo com foto no catálogo: o calendário sai sem as pautas de produto." };
  } catch (e) {
    return { produtos: [], aviso: `Não foi possível ler os produtos do catálogo (${e.message}). O calendário sai sem as pautas de produto.` };
  }
}

export async function telaConteudo(root) {
  const inicio = h("input", { class: "input", id: "ig-inicio", type: "date", value: hoje() });
  const semanas = h("select", { class: "select", id: "ig-semanas" }, [2, 4, 8].map((n) => h("option", { value: n, selected: n === 4 }, `${n} semanas`)));
  const ritmo = h("select", { class: "select", id: "ig-ritmo" }, [["1,3,5", "3 por semana (seg, qua, sex)"], ["2,4", "2 por semana (ter, qui)"], ["1,2,3,4,5", "5 por semana (seg a sex)"]].map(([v, t]) => h("option", { value: v }, t)));
  const cidade = h("input", { class: "input", id: "ig-cidade", value: "Balneário Camboriú", autocomplete: "off" });
  const gerar = h("button", { class: "btn btn-primary", type: "button" }, "Gerar calendário");
  const saida = h("div", { class: "stack" });
  const existentes = h("div");
  const { produtos, aviso: avisoProdutos } = await produtosDoCalendario();
  let deslocamento = 0;
  async function desenharExistentes() {
    try {
      const d = await api.setor("marketing");
      const cs = d.registros.filter((r) => r.tipo === "conteudo").sort((a, b) => String(a.dados?.data_publicacao).localeCompare(String(b.dados?.data_publicacao)));
      clear(existentes).append(panel({ title: "Conteúdos no Marketing", subtitle: "Ideia → produção → revisão da marca → aprovado → publicado. A regra viva avisa se as publicações caírem." },
        cs.length ? table({ head: ["Data", "Pauta", "Pilar", "Formato", "Situação"], rows: cs.map((c) => [c.dados?.data_publicacao ? formatDate(c.dados.data_publicacao) : "—", c.titulo, rotuloPilar(c.dados?.pilar), rotuloFormato(c.dados?.formato), c.estado]) })
          : h("p", { class: "result-empty" }, "Nenhum conteúdo no calendário ainda. Gere acima e clique em \"Levar ao Marketing\".")));
    } catch (e) { clear(existentes).append(errorNotice(e.message)); }
  }
  gerar.addEventListener("click", () => {
    const posts = gerarCalendario({ inicio: inicio.value || hoje(), semanas: Number(semanas.value), dias: ritmo.value.split(",").map(Number), cidade: cidade.value, produtos, deslocamento });
    deslocamento += 3;
    gerar.className = "btn btn-ghost"; // com o calendario pronto, o passo da vez e levar os posts
    gerar.textContent = "Gerar outras pautas";
    const todos = h("button", { class: "btn btn-primary", type: "button" }, `Levar os ${posts.length} posts ao Marketing`);
    const status = h("p", { class: "field-hint", "aria-live": "polite" });
    // legenda, roteiro e produto vao para o registro; custo, margem ou preco de compra no texto barram (o servidor confere de novo)
    const levar = (p) => {
      const r = registroConteudo(p);
      const v = vazamentosDoConteudo(r);
      if (v.length) throw new Error(avisoVazamento(v));
      return api.criarRegistro(r);
    };
    todos.addEventListener("click", async () => {
      todos.disabled = true;
      let ok = 0;
      for (const p of posts) { try { await levar(p); ok += 1; status.textContent = `${ok} de ${posts.length} criados…`; } catch (e) { status.textContent = `Parou no ${ok + 1}º: ${e.message}`; break; } }
      if (ok === posts.length) status.textContent = `${ok} conteúdos criados no Marketing (estado: ideia).`;
      await desenharExistentes();
    });
    clear(saida).append(h("div", { class: "row" }, todos, h("span", { class: "field-hint" }, "Ou leve um por um."), status),
      ...posts.map((p) => {
        const um = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Levar ao Marketing");
        um.addEventListener("click", async () => { um.disabled = true; try { await levar(p); um.textContent = "No Marketing ✓"; await desenharExistentes(); } catch (e) { um.disabled = false; um.after(errorNotice(e.message)); } });
        return panel({ title: `${formatDate(p.data)} · ${p.titulo}`, subtitle: `${rotuloPilar(p.pilar)} · ${rotuloFormato(p.formato)}${p.produto ? ` · produto: ${p.produto}` : ""}` },
          p.exigeAutorizacao ? h("p", { class: "notice notice-warn" }, "Só publique com o case autorizado pelo cliente (registro Case no Marketing) e crédito ao arquiteto se autorizado.") : null,
          h("pre", { class: "rascunho-corpo" }, textoPost(p)),
          avisoCusto(`${p.titulo}\n${textoPost(p)}\n${p.roteiro.join("\n")}`),
          p.roteiro.length ? h("div", null, h("strong", null, "Roteiro: "), h("ol", null, p.roteiro.map((r) => h("li", null, r)))) : null,
          h("div", { class: "row" }, copiar(textoPost(p), "Copiar legenda"), um));
      }));
  });
  root.append(
    panel({ title: "Calendário do Instagram", subtitle: "Pautas prontas por pilar, com legenda, roteiro de vídeo e hashtags. Revise, produza e publique; o VEOS não publica sozinho." },
      h("div", { class: "form-grid" }, field("ig-inicio", "A partir de", inicio), field("ig-semanas", "Período", semanas), field("ig-ritmo", "Ritmo", ritmo), field("ig-cidade", "Cidade (hashtag e textos)", cidade)),
      h("div", { class: "row" }, gerar),
      avisoProdutos ? h("p", { class: "notice notice-warn", role: "status" }, avisoProdutos) : null,
      method("De onde vêm as pautas", "Seis pilares do Marketing da VOICE (registro Conteúdo): tecnologia invisível, conforto, segurança, parceria com arquitetura, bastidores e cases.", "Pautas de produto usam produtos reais do catálogo com foto.", "Cases só com autorização de imagem do cliente (LGPD e direito de imagem).")),
    saida,
    panel({ title: "Rotina do Instagram: quem faz o quê", subtitle: "PROPOSTA: entra na estrutura do Marketing quando a direção aprovar." },
      table({ head: ["Quando", "Quem", "O que"], rows: ROTINA_INSTAGRAM.map((r) => [r.quando, r.quem, r.o_que]) })),
    existentes);
  await desenharExistentes();
}

// ---------------------------------------------------------------- modelos de e-mail para arquitetos
const codificarPrevia = (s) => { let bin = ""; new TextEncoder().encode(s).forEach((c) => { bin += String.fromCharCode(c); }); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const botaoAcao = (rotulo, fn) => {
  const b = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, rotulo);
  b.addEventListener("click", async () => { try { await fn(); b.textContent = "Feito ✓"; } catch { b.textContent = "Não deu: use Baixar .html"; } setTimeout(() => { b.textContent = rotulo; }, 2500); });
  return b;
};
// Todos os modelos a vista: preencha 4 campos no topo e copie o que quiser (assunto e texto separados).
export async function telaModelos(root) {
  const inp = (id, ph) => h("input", { class: "input", id, type: "text", autocomplete: "off", placeholder: ph });
  const campos = { remetente: inp("mo-rem", "Seu nome (ex.: Fernando)"), contato: inp("mo-con", "Nome do arquiteto(a)"), projeto: inp("mo-proj", "Projeto do escritório que você viu"), detalhe: inp("mo-det", "O que gostou nele") };
  const lista = h("div", { class: "stack" });
  const estiloDe = Object.fromEntries(MODELOS_ARQUITETO.map((m) => [m.id, m.visual.estilo])); // comeca no estilo pensado para cada modelo
  function desenhar() {
    const v = { remetente: campos.remetente.value, contato: campos.contato.value, projeto_visto: campos.projeto.value, detalhe: campos.detalhe.value, cidade: "Balneário Camboriú" };
    clear(lista).append(...MODELOS_ARQUITETO.map((m, i) => {
      const t = modeloPreenchido(m, v);
      const ver = h("a", { class: "btn btn-linha btn-mini", target: "_blank", rel: "noopener noreferrer" }, "Ver o e-mail bonito");
      let mail;
      const estilos = ESTILOS_EMAIL.map((e) => h("button", { class: "btn btn-ghost btn-mini", type: "button", title: e.resumo, onclick: () => vestir(e.id) }, e.nome));
      const vestir = (id) => {
        estiloDe[m.id] = id;
        mail = montarEmail({ texto: t.corpo, assunto: t.assunto, tipo: "prospeccao", titulo: m.titulo, chamada: m.chamada, visual: { ...m.visual, estilo: id } });
        ver.href = `email/previa.html#${codificarPrevia(mail.html)}`;
        estilos.forEach((b, k) => b.setAttribute("aria-pressed", String(ESTILOS_EMAIL[k].id === id)));
      };
      vestir(estiloDe[m.id]);
      return panel({ title: `${i + 1}. ${m.rotulo}`, subtitle: `Responde à dúvida: ${m.duvida}` },
        avisoCusto(`${t.assunto}\n${t.corpo}`),
        h("p", null, h("strong", null, "Assunto: "), t.assunto),
        h("div", { class: "row", role: "group", "aria-label": `Estilo do e-mail ${i + 1}` }, ...estilos),
        h("div", { class: "row" },
          ver,
          botaoAcao("Copiar e-mail bonito", async () => { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([mail.html], { type: "text/html" }), "text/plain": new Blob([mail.texto], { type: "text/plain" }) })]); }),
          botaoAcao("Baixar .html", async () => { const a = h("a", { href: URL.createObjectURL(new Blob([mail.html], { type: "text/html" })), download: `email-${m.id}.html` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }),
          copiar(t.assunto, "Copiar assunto"), copiar(mail.texto, "Copiar só o texto")),
        h("details", null, h("summary", null, "Ver o texto simples"), h("pre", { class: "rascunho-corpo" }, mail.texto)));
    }));
  }
  for (const el of Object.values(campos)) el.addEventListener("input", desenhar);
  desenhar();
  root.append(
    panel({ title: "Como usar", subtitle: "Para arquitetos. Cada modelo responde a uma dúvida e termina no mesmo convite: um técnico da VOICE no escritório por duas horas, sem custo (Balneário Camboriú)." },
      h("ol", { class: "stack-s" }, h("li", null, "Preencha os 4 campos abaixo: os textos se completam sozinhos."), h("li", null, "Clique em \"Ver o e-mail bonito\" para ver como o arquiteto recebe. Ele já abre no visual da campanha, Maquete. Quer outro? Toque em Revista, Prancha ou Noite antes de abrir."), h("li", null, "Para enviar: \"Copiar e-mail bonito\" e cole no Gmail (mantém o visual), copie o assunto e envie 1 a 1. Poucos por dia no início, para o domínio ganhar reputação.")),
      h("p", { class: "field-hint" }, "Quer registrar o escritório e iniciar o acompanhamento? Use a tela Prospecção. Comissão/RT: não prometer (aguarda o advogado)."),
      h("a", { class: "btn btn-ghost btn-mini", href: "#/prospeccao" }, "Ir para Prospecção"), " ", h("a", { class: "btn btn-ghost btn-mini", href: "#/whatsapp" }, "Ver modelos de WhatsApp")),
    panel({ title: "Dados do escritório" }, h("div", { class: "form-grid" }, field("mo-rem", "Seu nome", campos.remetente), field("mo-con", "Arquiteto(a)", campos.contato), field("mo-proj", "Projeto visto", campos.projeto), field("mo-det", "Detalhe que gostou", campos.detalhe))),
    lista);
}

// ---------------------------------------------------------------- modelos de WhatsApp para arquitetos
export async function telaModelosWhatsapp(root) {
  const inp = (id, ph, attrs = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", placeholder: ph, ...attrs });
  const campos = { remetente: inp("mw-rem", "Seu nome (ex.: Fernando)"), contato: inp("mw-con", "Nome do arquiteto(a)"), telefone: inp("mw-tel", "(47) 99999-9999", { inputmode: "tel" }), projeto: inp("mw-proj", "Projeto que você viu"), detalhe: inp("mw-det", "O que gostou nele"), assunto: inp("mw-ass", "Só no modelo Depois do e-mail") };
  const lista = h("div", { class: "stack" });
  function desenhar() {
    const v = { remetente: campos.remetente.value, contato: campos.contato.value, projeto_visto: campos.projeto.value, detalhe: campos.detalhe.value, assunto: campos.assunto.value, cidade: "Balneário Camboriú" };
    clear(lista).append(...MODELOS_WHATSAPP.map((m, i) => {
      const t = whatsPreenchido(m, v);
      return panel({ title: `${i + 1}. ${m.rotulo}`, subtitle: m.quando },
        avisoCusto(t),
        h("pre", { class: "rascunho-corpo" }, t),
        h("div", { class: "row" }, copiar(t, "Copiar mensagem"), h("a", { class: "btn btn-linha btn-mini", href: linkWhatsapp(campos.telefone.value, t), target: "_blank", rel: "noopener noreferrer" }, "Abrir no WhatsApp")));
    }));
  }
  for (const el of Object.values(campos)) el.addEventListener("input", desenhar);
  desenhar();
  root.append(
    panel({ title: "Como usar", subtitle: "Mensagens curtas para arquitetos. Quem envia é você: o botão só abre o WhatsApp com o texto pronto." },
      h("ol", { class: "stack-s" }, h("li", null, "Preencha os campos abaixo (o telefone é opcional: sem ele você escolhe o contato no WhatsApp)."), h("li", null, "Escolha o modelo e toque em \"Abrir no WhatsApp\" ou copie o texto."), h("li", null, "Revise e envie 1 a 1. Quem pedir para não receber mais contato, não escreva de novo.")),
      h("p", { class: "field-hint" }, "Os modelos de e-mail estão na aba \"Modelos de e-mail\". Comissão/RT: não prometer (aguarda o advogado)."),
      h("a", { class: "btn btn-ghost btn-mini", href: "#/modelos" }, "Ver modelos de e-mail")),
    panel({ title: "Dados do escritório" }, h("div", { class: "form-grid" }, field("mw-rem", "Seu nome", campos.remetente), field("mw-con", "Arquiteto(a)", campos.contato), field("mw-tel", "WhatsApp", campos.telefone), field("mw-proj", "Projeto visto", campos.projeto), field("mw-det", "Detalhe que gostou", campos.detalhe), field("mw-ass", "Assunto do e-mail enviado", campos.assunto))),
    lista);
}
